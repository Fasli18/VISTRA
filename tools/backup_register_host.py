#!/usr/bin/env python3
"""Read-only FTPS backup for the existing VISTRA hosting account. Never uploads.

Credentials are read from a private JSON file, never command line arguments/logs.
All downloaded files, including config.php, stay under ignored secrets/ (0700/0600).
"""
import argparse
from datetime import datetime,timezone,timedelta
import ftplib
import hashlib
import json
import os
from pathlib import Path
import ssl
import socket

ROOT=Path(__file__).resolve().parents[1]
ACCOUNT='if0_43420750'


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--credentials',required=True,type=Path)
    args=parser.parse_args()
    os.umask(0o077)
    private=args.credentials.resolve()
    if ROOT/'secrets' not in private.parents:parser.error('Use a credentials file under ignored secrets/')
    c=json.loads(private.read_text())
    if c.get('username')!=ACCOUNT or c.get('host')!='ftpupload.net':parser.error('Refusing a different hosting account or FTP host')
    stamp=datetime.now(timezone(timedelta(hours=7))).strftime('%Y%m%d-%H%M%S')
    destination=ROOT/'secrets/hosting-backups'/stamp
    destination.mkdir(parents=True,mode=0o700)
    runtime=[l.strip() for l in (ROOT/'deployment/public-files.txt').read_text().splitlines() if l.strip() and not l.lstrip().startswith('#')]
    names=runtime+['backend/php/config.php','backend/php/register_webhook.local.php']
    optional={'backend/php/register_webhook.php','backend/php/register_webhook.local.php'}
    manifest={'account':ACCOUNT,'domain':'vistra-bi.freehosting.dev','remote_root':'/htdocs',
              'mode':'read-only explicit FTPS, verified TLS, encrypted data channel', 'files':{}}
    try:
        with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=30) as ftp:
            # This host rejects IPv6 EPSV. Use its IPv4 record, retaining the real
            # hostname for TLS SNI/certificate verification; never disable TLS checks.
            address=socket.getaddrinfo(c['host'],21,socket.AF_INET,socket.SOCK_STREAM)[0][4][0]
            ftp.connect(address,21);ftp.host=c['host'];ftp.login(c['username'],c['password']);ftp.prot_p();ftp.set_pasv(True)
            ftp.cwd('/htdocs')
            if ftp.pwd().rstrip('/')!='/htdocs':raise RuntimeError('Unexpected remote root')
            manifest['tls_version']=ftp.sock.version()
            for name in names:
                target=destination/name;target.parent.mkdir(parents=True,exist_ok=True)
                try:
                    with target.open('wb') as file:ftp.retrbinary('RETR /htdocs/'+name,file.write)
                except ftplib.error_perm as error:
                    if name in optional and str(error).startswith('550'):
                        target.unlink(missing_ok=True);manifest['files'][name]={'exists':False};continue
                    raise
                manifest['files'][name]={'exists':True,'size':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()}
            if 'VISTRA' not in (destination/'index.html').read_text():raise RuntimeError('VISTRA site branding not found')
        manifest['complete']=True
        (destination/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
        (ROOT/'secrets/hosting-backup-latest.local.json').write_text(json.dumps({'directory':str(destination)})+'\n')
        print(json.dumps({'backup_directory':str(destination),'runtime_files':sum(manifest['files'][n]['exists'] for n in runtime),
                          'private_config_backed_up':manifest['files']['backend/php/config.php']['exists'],
                          'complete':True,'uploads':0,'tls_verified':True}))
    except Exception as error:
        # FTP replies may repeat credentials. Do not print raw errors.
        print('Read-only backup incomplete: '+type(error).__name__+'. No hosting files changed.')
        raise SystemExit(1)


if __name__=='__main__':main()
