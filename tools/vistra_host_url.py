#!/usr/bin/env python3
"""Synchronize the hosting webhook URL with the running VISTRA tunnel."""
from datetime import datetime,timezone,timedelta
import hmac
import json
import os
import re
import time
from urllib.parse import urlsplit

TARGET='backend/php/register_webhook.local.php'
INVITATION_TARGET='backend/php/invitation_webhook.local.php'
INVITATION_ROUTE='/webhook/vistra-invite-pegawai'
REGISTER_ROUTE='/webhook/vistra-register'


def canonical(base):
    p=urlsplit(base)
    if p.scheme!='https' or not p.hostname or p.username or p.password or p.query or p.fragment or p.path not in ('','/') or p.port not in (None,443):raise ValueError('Invalid public base URL')
    return base.rstrip('/')


def hosting_targets(supervisor):
    import manage_register_host as host
    from vistra_services import read_json
    cfg=read_json(supervisor.path(supervisor.config['gateway_config']))
    targets={TARGET: ('url', REGISTER_ROUTE, cfg.get('inbound_key'))}
    if cfg.get('invitation_enabled') is True and cfg.get('invitation_registration_url') == host.DOMAIN+'/#daftar-karyawan':
        targets[INVITATION_TARGET]=('gateway_url', INVITATION_ROUTE, cfg['invitation_inbound_key'])
    return targets


def hosting_url_matches(root,runtime,base,targets):
    from vistra_services import read_json
    current=read_json(root/'secrets/register-production/connection.local.json')
    receipt=read_json(runtime/'hosting-applied.json')
    previous=receipt.get('webhook_url') or current.get('webhook_url')
    if previous!=base+REGISTER_ROUTE:return False
    return all(
        receipt.get('webhook_urls',{}).get(name)==base+route
        for name,(_,route,_) in targets.items() if name!=TARGET
    )


def prepare_update(root,runtime,base,targets=None):
    from vistra_services import private_json,read_json
    base=canonical(base);endpoint=base+REGISTER_ROUTE
    current=read_json(root/'secrets/register-production/connection.local.json')
    receipt=read_json(runtime/'hosting-applied.json')
    previous=receipt.get('webhook_url') or current.get('webhook_url')
    proposal={'base_url':base,'webhook_url':endpoint,'previous_recorded_webhook_url':previous,
        'hosting_update_required':not hosting_url_matches(root,runtime,base,targets or {}),
        'target':TARGET,'only_url_changes':True,'production_changed':False,
        'legacy_base_url_inconsistent':bool(current.get('base_url') and current.get('base_url')!=base)}
    private_json(runtime/'hosting-update.json',proposal)
    return proposal


def settings_value(data,key):
    text=data.decode('utf-8')
    pattern=r"(['\"])"+re.escape(key)+r"\1\s*=>\s*'((?:\\.|[^'\\])*)'"
    matches=list(re.finditer(pattern,text))
    if len(matches)!=1:raise ValueError('Unsupported private settings format')
    return matches[0],matches[0].group(2).replace("\\'","'").replace('\\\\','\\')


def replacement(data,endpoint,gateway_secret,field='url',route=REGISTER_ROUTE):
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


def verify_webhook(supervisor,endpoint,secret):
    from vistra_services import TRANSIENT_HTTP,SafeError

    def verified():
        timestamp = str(int(time.time()))
        body = b'{}'
        signature = hmac.digest(secret.encode(),timestamp.encode()+b'.'+body,'sha256')
        code,response = supervisor.sys.signed_webhook_probe(endpoint,body,{
            'Content-Type': 'application/json', 'X-VISTRA-Key': secret,
            'X-VISTRA-Timestamp': timestamp, 'X-VISTRA-Signature': signature.hex(),
        })
        if code in TRANSIENT_HTTP:return False
        # An authenticated empty event fails schema validation before dispatch.
        if code==422:
            try:
                if json.loads(response)=={'status':'invalid_event'}:return True
            except (ValueError,UnicodeError):
                pass
        raise SafeError(f'Pemeriksaan webhook {urlsplit(endpoint).path} gagal (HTTP {code}).')

    supervisor.wait(verified,f'Webhook {urlsplit(endpoint).path} belum terjangkau untuk verifikasi bertanda tangan.',30)


def apply_update(root,runtime,supervisor):
    import manage_register_host as host
    from vistra_services import read_json,private_json,SafeError
    proposal=read_json(runtime/'hosting-update.json')
    live=supervisor.tunnel_info()
    if not live or proposal.get('base_url')!=live:raise SafeError('URL tunnel berubah sejak persiapan; jalankan start ulang sebelum persetujuan.')
    endpoint=live+REGISTER_ROUTE
    if supervisor.sys.http(live+'/rest/credentials')[0]!=404:
        raise SafeError('Validasi koneksi/isolasi publik gagal; hosting tidak diubah.')
    targets=hosting_targets(supervisor)
    for _,route,secret in targets.values():
        if not secret:raise SafeError('Kunci webhook gateway belum terkonfigurasi.')
        verify_webhook(supervisor,live+route,secret)

    backup = None
    with host.connect() as ftp:
        originals = {name: host.read(ftp, name) for name in targets}
        updates = {}
        manifest = {'files': {}}
        for name, (field, route, secret) in targets.items():
            new, old = replacement(originals[name], live+route, secret, field, route)
            if new != originals[name]:
                updates[name] = new
                manifest['files'][name] = {'old_url': old, 'new_url': live+route}
        if updates:
            stamp = datetime.now(timezone(timedelta(hours=7))).strftime('%Y%m%d-%H%M%S-%f')
            backup = runtime/'hosting-backups'/stamp
            backup.mkdir(parents=True, mode=0o700)
            for name in updates:
                path = backup/name
                path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with os.fdopen(fd, 'wb') as file:
                    file.write(originals[name])
            private_json(backup/'manifest.json', manifest)
        attempted = []
        try:
            for name, data in updates.items():
                if host.read(ftp, name) != originals[name]:
                    raise SafeError('Konfigurasi hosting berubah setelah backup.')
                attempted.append(name)
                host.atomic_put(ftp, name, data)
            for _,route,secret in targets.values():
                verify_webhook(supervisor,live+route,secret)
        except Exception as error:
            restored = True
            for name in reversed(attempted):
                try:
                    current = host.read(ftp, name)
                    if current == updates[name]:
                        host.atomic_put(ftp, name, originals[name])
                    elif current != originals[name]:
                        restored = False
                except Exception:
                    restored = False
            if not restored:
                raise SafeError('Pembaruan gagal dan pemulihan belum terkonfirmasi. Backup: '+str(backup)) from None
            reason = str(error) if isinstance(error, SafeError) else 'Koneksi atau verifikasi hosting gagal.'
            if attempted:
                reason += ' Konfigurasi sebelum pembaruan telah dipulihkan.'
            raise SafeError(reason) from None

    receipt = {'webhook_url': endpoint, 'backup_directory': str(backup) if backup else None,
        'webhook_urls': {name:live+route for name,(_,route,_) in targets.items()}}
    private_json(runtime/'hosting-applied.json', receipt)
    connection = root/'secrets/register-production/connection.local.json'
    private_json(connection, {**read_json(connection), 'base_url': live, 'webhook_url': endpoint})
    proposal.update(hosting_update_required=False, production_changed=bool(updates))
    private_json(runtime/'hosting-update.json', proposal)
    return {'updated': bool(updates), 'hosting_verified': True, 'backup_directory': receipt['backup_directory']}
