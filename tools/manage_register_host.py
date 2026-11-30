#!/usr/bin/env python3
"""Prepare/review a minimal VISTRA update; mutations require --approved explicitly.

Only api.php, register_webhook.php and the private registration settings may change.
The original DB/JWT config and all UI files are preserved. No SQL import or DB writes.
"""
import argparse
from datetime import datetime,timezone,timedelta
import ftplib
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import secrets
import socket
import ssl
import time
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
PRIVATE=ROOT/'secrets/register-production'
DOMAIN='https://vistra-bi.freehosting.dev'
FILES=['backend/php/register_webhook.php','backend/php/register_webhook.local.php','backend/api.php']


def sha(data):return hashlib.sha256(data).hexdigest()
def quote(value):return "'"+value.replace('\\','\\\\').replace("'","\\'")+"'"
def load(name):return json.loads((PRIVATE/name).read_text())


def connect():
    c=json.loads((ROOT/'secrets/hosting-ftps.local.json').read_text())
    if c['host']!='ftpupload.net' or c['username']!='if0_43420750':raise ValueError('Unexpected hosting account')
    f=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=30)
    ip=socket.getaddrinfo(c['host'],21,socket.AF_INET,socket.SOCK_STREAM)[0][4][0]
    f.connect(ip,21);f.host=c['host'];f.login(c['username'],c['password']);f.prot_p();f.set_pasv(True)
    f.cwd('/htdocs')
    if f.pwd().rstrip('/')!='/htdocs':raise ValueError('Unexpected web root')
    return f


def read(f,name,optional=False):
    data=bytearray()
    try:f.retrbinary('RETR /htdocs/'+name,data.extend)
    except ftplib.error_perm as error:
        if optional and str(error).startswith('550'):return None
        raise
    return bytes(data)


def atomic_put(f,name,data):
    if name not in FILES + ['backend/php/evaluation_webhook.php','backend/php/evaluation_webhook.local.php','backend/php/invitation_webhook.local.php']:raise ValueError('Refusing an unapproved runtime path')
    staging='backend/php/.vistra-stage-'+secrets.token_hex(12)+'.php'
    f.storbinary('STOR /htdocs/'+staging,BytesIO(data))
    if sha(read(f,staging))!=sha(data):raise ValueError('Staging checksum mismatch')
    # Staging stays inside the HTTP-denied private directory until the rename.
    f.rename('/htdocs/'+staging,'/htdocs/'+name)
    if sha(read(f,name))!=sha(data):raise ValueError('Remote checksum mismatch')


def prepare():
    PRIVATE.mkdir(parents=True,exist_ok=True)
    url=load('connection.local.json')['webhook_url'];p=urlsplit(url)
    if p.scheme!='https' or not p.hostname or p.username or p.password or p.query or p.fragment \
            or p.port not in (None,443) or p.path!='/webhook/vistra-register':raise ValueError('Invalid endpoint')
    gateway=load('register-gateway.json')
    backup=Path(json.loads((ROOT/'secrets/hosting-backup-latest.local.json').read_text())['directory'])
    manifest=json.loads((backup/'manifest.json').read_text())
    if not manifest.get('complete') or manifest['account']!='if0_43420750':raise ValueError('Completed hosting backup required')
    for enabled,name in [(False,'settings-disabled.local.php'),(True,'settings-enabled.local.php')]:
        source="<?php\n// Private VISTRA registration integration; DB/JWT settings remain in config.php.\nreturn ['enabled'=>%s,'url'=>%s,'secret'=>%s];\n"%('true' if enabled else 'false',quote(url),quote(gateway['inbound_key']))
        (PRIVATE/name).write_text(source)
    probe_id=secrets.token_hex(16);probe='backend/vistra_probe_'+probe_id+'.php'
    source=(ROOT/'tools/fixtures/register_host_probe.php').read_text()
    source=source.replace('$expires = 0; // REPLACE_EXPIRY','$expires = %d;'%(int(time.time())+3600))
    source=source.replace("$endpoint = ''; // REPLACE_ENDPOINT",'$endpoint = '+quote(url)+';')
    source=source.replace("$probeId = ''; // REPLACE_PROBE_ID",'$probeId = '+quote(probe_id)+';')
    (PRIVATE/'hosting-probe.local.php').write_text(source)
    plan={'domain':DOMAIN,'account':'if0_43420750','backup_directory':str(backup),'endpoint':url,
          'runtime_paths':FILES,'source_sha256':{n:sha((ROOT/n).read_bytes()) for n in FILES if not n.endswith('.local.php')},
          'expected_api_before':manifest['files']['backend/api.php']['sha256'],
          'expected_config_before':manifest['files']['backend/php/config.php']['sha256'],
          'probe_path':probe,'probe_url':DOMAIN+'/'+probe,'probe_id':probe_id,
          'ui_files_modified':False,'db_migration_required':False,'deployment_performed':False}
    (PRIVATE/'deployment-plan.local.json').write_text(json.dumps(plan,indent=2)+'\n')
    print(json.dumps({k:plan[k] for k in ['domain','runtime_paths','endpoint','probe_url','ui_files_modified','db_migration_required']},indent=2))


def baseline(f,plan):
    if sha(read(f,'backend/api.php'))!=plan['expected_api_before']:raise ValueError('API changed since backup; refusing overwrite')
    if sha(read(f,'backend/php/config.php'))!=plan['expected_config_before']:raise ValueError('Private configuration changed since backup')
    manifest=json.loads((Path(plan['backup_directory'])/'manifest.json').read_text())
    for name in FILES[:2]:
        expected=manifest['files'][name]
        current=read(f,name,optional=True)
        if (current is not None)!=expected['exists'] or (current is not None and sha(current)!=expected['sha256']):
            raise ValueError('Integration file changed since backup; refusing overwrite')


def rollback(f,plan):
    backup=Path(plan['backup_directory'])
    atomic_put(f,'backend/api.php',(backup/'backend/api.php').read_bytes())
    old=backup/'backend/php/register_webhook.local.php'
    atomic_put(f,'backend/php/register_webhook.local.php',old.read_bytes() if old.exists() else b"<?php return ['enabled'=>false];\n")
    if sha(read(f,'backend/php/config.php'))!=plan['expected_config_before']:raise ValueError('Original private configuration unexpectedly differs')
    (PRIVATE/'rollback-result.local.json').write_text(json.dumps({'api_restored':True,'db_jwt_config_preserved':True,'database_restore_performed':False})+'\n')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['prepare','upload-probe','remove-probe','deploy-disabled','activate','rollback'])
    parser.add_argument('--approved',action='store_true')
    args=parser.parse_args();os.umask(0o077)
    if args.action=='prepare':prepare();return
    if not args.approved:parser.error('Hosting mutations require explicit user approval and --approved')
    plan=load('deployment-plan.local.json')
    with connect() as f:
        if args.action=='upload-probe':
            baseline(f,plan)
            if read(f,plan['probe_path'],optional=True) is not None:raise ValueError('Probe path already exists')
            data=(PRIVATE/'hosting-probe.local.php').read_bytes();f.storbinary('STOR /htdocs/'+plan['probe_path'],BytesIO(data))
            if sha(read(f,plan['probe_path']))!=sha(data):raise ValueError('Probe checksum mismatch')
            print('Short-lived read-only hosting probe uploaded; no account/email/AI triggered.')
        elif args.action=='remove-probe':
            data=read(f,plan['probe_path'],optional=True)
            if data is not None:
                if sha(data)!=sha((PRIVATE/'hosting-probe.local.php').read_bytes()):raise ValueError('Probe changed; refusing cleanup')
                f.delete('/htdocs/'+plan['probe_path'])
            print('Generated hosting probe removed; existing application files untouched.')
        elif args.action=='deploy-disabled':
            # Legacy three-file deployment cannot install new PHP dependencies.
            helper='backend/php/evaluation_webhook.php'
            if b'evaluation_webhook.php' in (ROOT/'backend/api.php').read_bytes():
                deployed=read(f,helper,optional=True)
                if deployed is None or sha(deployed)!=sha((ROOT/helper).read_bytes()):
                    raise ValueError('Deploy the reviewed full runtime package including evaluation_webhook.php first')
            result=load('hosting-probe-result.local.json')
            if not result.get('ready') or result.get('probe_id')!=plan['probe_id']:raise ValueError('Matching successful hosting probe required')
            baseline(f,plan)
            for name,digest in plan['source_sha256'].items():
                if sha((ROOT/name).read_bytes())!=digest:raise ValueError('Local reviewed source changed')
            try:
                atomic_put(f,FILES[0],(ROOT/FILES[0]).read_bytes())
                atomic_put(f,FILES[1],(PRIVATE/'settings-disabled.local.php').read_bytes())
                atomic_put(f,FILES[2],(ROOT/FILES[2]).read_bytes())
                if sha(read(f,'backend/php/config.php'))!=plan['expected_config_before']:raise ValueError('DB/JWT configuration changed')
            except Exception:
                rollback(f,plan)
                raise
            (PRIVATE/'deployed-disabled.local.json').write_text(json.dumps({'verified':True,'paths':FILES,'db_jwt_config_preserved':True})+'\n')
            print('Reviewed registration backend deployed and hash-verified; email integration remains disabled.')
        elif args.action=='activate':
            if not load('deployed-disabled.local.json').get('verified'):raise ValueError('Verified disabled deployment required')
            for name,digest in plan['source_sha256'].items():
                if sha(read(f,name))!=digest:raise ValueError('Deployed source changed; refusing activation')
            atomic_put(f,FILES[1],(PRIVATE/'settings-enabled.local.php').read_bytes())
            print('Owner-registration webhook enabled; UI and DB/JWT configuration unchanged.')
        else:
            rollback(f,plan);print('Original API restored; registration email disabled; database data preserved.')


if __name__=='__main__':
    try:main()
    except Exception as error:
        print('Hosting action stopped: '+(str(error) if isinstance(error,ValueError) else type(error).__name__));raise SystemExit(1)
