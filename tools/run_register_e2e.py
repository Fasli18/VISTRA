#!/usr/bin/env python3
"""Send ONE explicitly authorized test email through the real local automation.

Uses the actual API file with a temporary SQLite adapter, never the project's DB.
Start gateway in n8n_test_mode and click Execute workflow in n8n first.
"""
import argparse
import json
from pathlib import Path
import shutil
import socket
import sqlite3
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--email', required=True)
    parser.add_argument('--name', required=True)
    parser.add_argument('--sector', required=True)
    parser.add_argument('--send-test-email', action='store_true', required=True)
    args = parser.parse_args()
    config = json.loads((ROOT/'secrets/register-gateway.json').read_text())
    if args.email not in config['allowed_recipients'] or not config.get('n8n_test_mode'):
        parser.error('Requires an explicitly allowed recipient and n8n manual test mode')
    with tempfile.TemporaryDirectory(prefix='vistra-register-e2e-') as temp:
        root = Path(temp)
        for path in ['backend/api.php','backend/php/security.php','backend/php/validator.php','backend/php/register_webhook.php','backend/php/evaluation_webhook.php','backend/php/invitation_webhook.php']:
            target = root/path; target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/path,target)
        # Same tested SQLite fixture adapter; no real DB credentials are loaded.
        shutil.copyfile(ROOT/'tools/fixtures/register_db.php', root/'backend/php/db.php')
        seed = int(time.time())
        with sqlite3.connect(str(root/'registration.sqlite3')) as db:
            db.executescript('''
CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT,umkm_id INTEGER,umkm_name TEXT,email TEXT UNIQUE,password_hash TEXT,role TEXT,lokasi TEXT,sektor TEXT,omzet INTEGER,is_active INTEGER);
CREATE TABLE umkms(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_user_id INTEGER,name TEXT,lokasi TEXT,sektor TEXT,omzet INTEGER);
CREATE TABLE evaluation_periods(id INTEGER PRIMARY KEY AUTOINCREMENT,umkm_id INTEGER,period_name TEXT,status TEXT,min_employee_responses INTEGER,started_at TEXT,created_by INTEGER);
''')
            db.execute('INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)',('users',seed))
            db.execute('INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)',('umkms',seed))
        private = "<?php\ndefine('APP_ENV','test');define('APP_DEBUG',false);define('JWT_SECRET','fixture-only-never-production');define('JWT_EXPIRE',3600);define('VISTRA_REGISTER_WEBHOOK_ENABLED',true);define('VISTRA_REGISTER_WEBHOOK_URL','http://127.0.0.1:8790/webhook/vistra-register');define('VISTRA_REGISTER_WEBHOOK_SECRET',%s);" % repr(config['inbound_key'])
        (root/'backend/php/config.php').write_text(private)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
        with (root/'php.log').open('w+') as log:
            process = subprocess.Popen(['php','-S','127.0.0.1:%d'%port,'-t',str(root)],stdout=log,stderr=log)
            try:
                for _ in range(50):
                    try:
                        with socket.create_connection(('127.0.0.1',port),timeout=.1):break
                    except OSError:time.sleep(.05)
                payload={'role':'owner','email':args.email,'umkm_name':args.name,'sektor':args.sector,'password':'FixtureOnly-DoNotForward-573!'}
                req=Request('http://127.0.0.1:%d/backend/api.php?action=register'%port,data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
                with urlopen(req,timeout=8) as response:
                    result=json.load(response)
                    uid=result['data']['user_id'];mid=result['data']['umkm_id']
                    # Only safe evidence: never print login token or password.
                    print(json.dumps({'api_status':response.status,'success':result['success'],'event_id':'vistra.owner.registered:%d:%d'%(uid,mid),'database':'temporary SQLite adapter','email_delivery':'verify in n8n and recipient inbox'}))
                log.flush();log.seek(0)
                if 'register_webhook=failed' in log.read():raise RuntimeError('Registration succeeded but gateway did not accept event')
            finally:
                process.terminate();process.wait(timeout=5)


if __name__ == '__main__':
    main()
