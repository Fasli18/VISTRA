#!/usr/bin/env python3
"""Prepare URL-only changes locally. apply_update is called only after interactive approval."""
from datetime import datetime,timezone,timedelta
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

TARGET='backend/php/register_webhook.local.php'
PROTECTED=['backend/api.php','backend/php/register_webhook.php','backend/php/config.php']
INVITATION_TARGET='backend/php/invitation_webhook.local.php'
INVITATION_HELPER='backend/php/invitation_webhook.php'
INVITATION_ROUTE='/webhook/vistra-invite-pegawai'


def digest(data):return hashlib.sha256(data).hexdigest()
def canonical(base):
    p=urlsplit(base)
    if p.scheme!='https' or not p.hostname or p.username or p.password or p.query or p.fragment or p.path not in ('','/') or p.port not in (None,443):raise ValueError('Invalid public base URL')
    return base.rstrip('/')


def prepare_update(root,runtime,base):
    from vistra_services import private_json,read_json
    base=canonical(base);endpoint=base+'/webhook/vistra-register'
    current=read_json(root/'secrets/register-production/connection.local.json')
    receipt=read_json(runtime/'hosting-applied.json')
    previous=receipt.get('webhook_url') or current.get('webhook_url')
    proposal={'base_url':base,'webhook_url':endpoint,'previous_recorded_webhook_url':previous,
        'hosting_update_required':previous!=endpoint,'requires_explicit_approval':True,
        'target':TARGET,'only_url_changes':True,'production_changed':False,
        'legacy_base_url_inconsistent':bool(current.get('base_url') and current.get('base_url')!=base)}
    private_json(runtime/'hosting-update.json',proposal)
    # Candidate fixes stale base_url too; it never overwrites the existing connection/config.
    candidate=dict(current);candidate.update({'base_url':base,'webhook_url':endpoint})
    private_json(runtime/'connection-candidate.json',candidate)
    return proposal


def settings_value(data,key):
    text=data.decode('utf-8')
    pattern=r"(['\"])"+re.escape(key)+r"\1\s*=>\s*'((?:\\.|[^'\\])*)'"
    matches=list(re.finditer(pattern,text))
    if len(matches)!=1:raise ValueError('Unsupported private settings format')
    return matches[0],matches[0].group(2).replace("\\'","'").replace('\\\\','\\')


def replacement(data,endpoint,gateway_secret,field='url',route='/webhook/vistra-register'):
    from manage_register_host import quote
    text=data.decode('utf-8');match,old=settings_value(data,field);_,secret=settings_value(data,'secret')
    if secret!=gateway_secret:raise ValueError('Gateway key differs from hosting; URL-only update refused')
    if not re.search(r"['\"]enabled['\"]\s*=>\s*true\b",text):raise ValueError('Hosting integration is not enabled; URL-only update refused')
    p=urlsplit(endpoint)
    if p.path!=route:raise ValueError('Invalid webhook path')
    canonical(endpoint.removesuffix(route))
    # Only the value of the unique URL field changes; all secrets/flags remain byte-equivalent.
    start,end=match.span(2)
    escaped=quote(endpoint)[1:-1]
    return (text[:start]+escaped+text[end:]).encode(),old


def apply_update(root,runtime,supervisor):
    import manage_register_host as host
    from vistra_services import read_json,private_json,SafeError
    proposal=read_json(runtime/'hosting-update.json')
    live=supervisor.tunnel_info()
    if not live or proposal.get('base_url')!=live:raise SafeError('URL tunnel berubah sejak persiapan; jalankan start ulang sebelum persetujuan.')
    if not proposal.get('hosting_update_required'):
        print('URL hosting yang tercatat sudah cocok; tidak ada upload.');return {'updated':False}
    endpoint=proposal['webhook_url']
    if supervisor.sys.http(endpoint,b'{}')[0]!=401 or supervisor.sys.http(live+'/rest/credentials')[0]!=404:
        raise SafeError('Validasi koneksi/isolasi publik gagal; hosting tidak diubah.')
    cfg=read_json(supervisor.path(supervisor.config['gateway_config']))
    invitation_enabled = (cfg.get('invitation_enabled') is True
        and cfg.get('invitation_registration_url') == host.DOMAIN+'/#daftar-karyawan')
    protected = PROTECTED + ([INVITATION_HELPER] if invitation_enabled else [])
    targets = [TARGET] + ([INVITATION_TARGET] if invitation_enabled else [])
    if invitation_enabled and supervisor.sys.http(live+INVITATION_ROUTE,b'{}')[0]!=401:
        raise SafeError('Validasi autentikasi webhook undangan gagal; hosting tidak diubah.')
    stamp=datetime.now(timezone(timedelta(hours=7))).strftime('%Y%m%d-%H%M%S-%f')
    backup=runtime/'hosting-backups'/stamp;backup.mkdir(parents=True,mode=0o700)
    with host.connect() as ftp:
        originals={name:host.read(ftp,name) for name in targets+protected}
        manifest={'files':{},'domain':host.DOMAIN,'target':TARGET,'old_url':None,'new_url':endpoint,'tls_verified':True}
        for name,data in originals.items():
            p=backup/name;p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);p.write_bytes(data);p.chmod(0o600)
            manifest['files'][name]={'sha256':digest(data),'size':len(data)}
        new,old=replacement(originals[TARGET],endpoint,cfg['inbound_key']);manifest['old_url']=old
        updates={TARGET:new}
        if invitation_enabled:
            invite=originals[INVITATION_TARGET]
            if settings_value(invite,'registration_url')[1] != cfg['invitation_registration_url']:
                raise SafeError('Tautan registrasi undangan hosting berbeda dari gateway; URL tidak diubah.')
            updates[INVITATION_TARGET],manifest['old_invitation_url']=replacement(
                invite,live+INVITATION_ROUTE,cfg['invitation_inbound_key'],'gateway_url',INVITATION_ROUTE)
            manifest['new_invitation_url']=live+INVITATION_ROUTE
        # Validate the deployed API/helper against this checkout; never redeploy them here.
        for name in PROTECTED[:2]+([INVITATION_HELPER] if invitation_enabled else []):
            if digest(originals[name])!=digest((root/name).read_bytes()):raise SafeError('Source hosting berbeda dari versi lokal; perlu review sebelum pembaruan URL.')
        private_json(backup/'manifest.json',manifest)
        if any(host.read(ftp,name)!=originals[name] for name in targets):
            raise SafeError('Konfigurasi berubah saat backup; tidak ditimpa.')
        attempted=[]
        try:
            for name,data in updates.items():
                attempted.append(name)
                host.atomic_put(ftp,name,data)
            if any(digest(host.read(ftp,name))!=digest(originals[name]) for name in protected):raise ValueError('Protected file changed')
        except Exception:
            # Restore only the actual settings backup; never import a DB or overwrite API/JWT.
            for name in reversed(attempted):
                host.atomic_put(ftp,name,originals[name])
            private_json(backup/'result.json',{'updated':False,'rollback_verified':all(host.read(ftp,name)==originals[name] for name in attempted)})
            raise SafeError('Pembaruan gagal; konfigurasi URL lama dipulihkan dan diverifikasi.') from None
    private_json(backup/'result.json',{'updated':True,'sha256_before':digest(originals[TARGET]),'sha256_after':digest(new),'protected_hashes_unchanged':True})
    private_json(runtime/'hosting-applied.json',{'webhook_url':endpoint,'backup_directory':str(backup),'sha256_after':digest(new)})
    # Preserve the old connection file as another private backup before metadata changes.
    connection=root/'secrets/register-production/connection.local.json'
    if connection.exists():
        data=connection.read_bytes();(backup/'connection-before.json').write_bytes(data);(backup/'connection-before.json').chmod(0o600)
    candidate=read_json(runtime/'connection-candidate.json');private_json(connection,candidate)
    proposal['hosting_update_required']=False;proposal['production_changed']=True
    private_json(runtime/'hosting-update.json',proposal)
    print('URL webhook hosting diperbarui. Backup, hash dan file DB/JWT/API tetap terjaga.')
    return {'updated':True,'database_changed':False,'api_changed':False,'backup_directory':str(backup)}
