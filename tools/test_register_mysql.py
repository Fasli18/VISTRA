#!/usr/bin/env python3
"""Test real VISTRA PHP/PDO against an isolated, socket-only MariaDB instance.

By default initializes a fresh datadir with existing XAMPP binaries, then stops
the disposable server. --state may target an already prepared fresh instance.
Refuses the original XAMPP datadir, TCP connections, and non-temporary sockets.
No Gmail/Hermes calls; authenticated webhook is captured locally for inspection.
"""
import argparse
import hashlib
from http.server import HTTPServer
import json
import os
import re
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from register_gateway import Store, handler_class

ROOT = Path(__file__).resolve().parents[1]
XAMPP = Path('/Applications/XAMPP/xamppfiles')


def run_isolated(schema_source):
    os.umask(0o077)
    directory=Path(tempfile.mkdtemp(prefix='vistra-mysql-stage1-',dir='/private/tmp'))
    db_socket=directory/'mysql.sock'
    bootstrap=[str(XAMPP/'bin/mysql_install_db'),'--no-defaults','--basedir='+str(XAMPP),
               '--datadir='+str(directory/'data'),'--auth-root-authentication-method=normal',
               '--skip-test-db','--skip-name-resolve']
    with (directory/'bootstrap.log').open('w') as log:
        subprocess.run(bootstrap,stdout=log,stderr=subprocess.STDOUT,check=True)
    log=(directory/'process.log').open('w')
    server=subprocess.Popen([str(XAMPP/'sbin/mysqld'),'--no-defaults','--basedir='+str(XAMPP),
        '--datadir='+str(directory/'data'),'--socket='+str(db_socket),
        '--pid-file='+str(directory/'mysql.pid'),'--log-error='+str(directory/'mysql.log'),
        '--skip-networking','--skip-name-resolve','--innodb-buffer-pool-size=32M','--max-connections=10'],
        stdout=log,stderr=log)
    try:
        client=[str(XAMPP/'bin/mysql'),'--no-defaults','--socket='+str(db_socket),'-u','root']
        for _ in range(100):
            if server.poll() is not None:raise RuntimeError('Isolated server exited; inspect '+str(directory/'mysql.log'))
            if db_socket.exists() and subprocess.run(client+['-e','SELECT 1'],capture_output=True).returncode==0:break
            time.sleep(.2)
        else:raise RuntimeError('Isolated server startup timeout')
        subprocess.run(client+['-e','CREATE DATABASE vistra_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'],check=True,capture_output=True)
        with schema_source.open() as source, (directory/'schema-import.log').open('w') as output:
            subprocess.run(client+['vistra_db'],stdin=source,stdout=output,stderr=subprocess.STDOUT,check=True)
        state=directory/'instance.json';state.write_text(json.dumps({'directory':str(directory),'socket':str(db_socket)})+'\n')
        subprocess.run([sys.executable,str(Path(__file__).resolve()),'--state',str(state),'--schema-source',str(schema_source)],check=True)
    finally:
        if server.poll() is None:
            subprocess.run([str(XAMPP/'bin/mysqladmin'),'--no-defaults','--socket='+str(db_socket),'-u','root','shutdown'],capture_output=True,timeout=10)
            try:server.wait(timeout=10)
            except subprocess.TimeoutExpired:server.terminate();server.wait(timeout=10)
        log.close()
    print('Isolated server stopped; temporary test datadir retained at '+str(directory))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--state', type=Path)
    parser.add_argument('--schema-source',type=Path,default=ROOT/'backend/database.sql')
    args = parser.parse_args()
    schema_source=args.schema_source.resolve()
    if schema_source != ROOT/'backend/database.sql' and ROOT/'secrets' not in schema_source.parents:
        parser.error('Additional schema sources must stay in private secrets/')
    text=schema_source.read_text()
    if re.search(r'(?im)^\s*(?:USE\s|(?:CREATE|DROP)\s+DATABASE\b|(?:GRANT|INSTALL\s+PLUGIN)\b)',text):
        parser.error('Schema source contains server/database-level commands; refusing')
    if args.state is None:
        run_isolated(schema_source)
        return
    os.umask(0o077)
    state = json.loads(args.state.read_text())
    directory = Path(state['directory']).resolve()
    db_socket = Path(state['socket']).resolve()
    if directory.parent != Path('/private/tmp') or not directory.name.startswith('vistra-mysql-stage1-') \
            or db_socket != directory/'mysql.sock':
        parser.error('Only an explicitly isolated temporary instance is allowed')
    base = [str(XAMPP/'bin/mysql'), '--no-defaults', '--socket='+str(db_socket), '-u', 'root', '--batch', '--skip-column-names']

    def sql(statement, database='vistra_db'):
        result = subprocess.run(base+[database], input=statement, capture_output=True, text=True)
        if result.returncode:
            # Raw SQL errors can contain fixture data; retained only in private workspace.
            (directory/'query-error.log').write_text(result.stderr)
            raise RuntimeError('Isolated SQL failed; inspect private query-error.log')
        return result.stdout.strip()

    actual_dir = Path(sql('SELECT @@datadir')).resolve()
    if actual_dir != directory/'data' or sql('SELECT @@skip_networking') != '1':
        parser.error('Server identity does not match isolated socket-only datadir')
    if directory/'data' == XAMPP/'var/mysql':
        parser.error('Refusing original database directory')
    version = sql('SELECT VERSION()')
    username = 'stage1_'+secrets.token_hex(4)
    password = secrets.token_hex(32)
    sql("CREATE USER '%s'@'localhost' IDENTIFIED BY '%s'; GRANT SELECT,INSERT,UPDATE,DELETE ON vistra_db.* TO '%s'@'localhost'" % (username,password,username))
    root = directory/'http-root'
    root.mkdir(exist_ok=False)
    files=['backend/api.php','backend/php/db.php','backend/php/security.php','backend/php/validator.php','backend/php/register_webhook.php','backend/php/evaluation_webhook.php','backend/php/invitation_webhook.php','backend/php/evaluation_calendar.php','backend/php/pending_reminders.php']
    for name in files:
        target=root/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/name,target)
    key = secrets.token_hex(32)
    store = Store(directory/'captured-events.sqlite3',key,100)
    observed=[]
    original_enqueue=store.enqueue

    def capture(data):
        # Read the account from an independent DB session during ingress.
        count=sql('SELECT COUNT(*) FROM users WHERE id=%d AND umkm_id=%d' % (data['user_id'],data['umkm_id']))
        if count != '1': raise RuntimeError('Webhook arrived before commit')
        observed.append(data)
        return original_enqueue(data)

    store.enqueue=capture
    gateway=HTTPServer(('127.0.0.1',0),handler_class({'inbound_key':key,'allow_all_recipients':True},store))
    worker=threading.Thread(target=gateway.serve_forever,daemon=True);worker.start()
    config = """<?php
define('DB_HOST','localhost');define('DB_PORT',3306);define('DB_NAME','vistra_db');
define('DB_USER',%s);define('DB_PASS',%s);define('DB_CHARSET','utf8mb4');
define('APP_ENV','test');define('APP_DEBUG',false);define('JWT_SECRET',%s);define('JWT_EXPIRE',3600);
define('VISTRA_REGISTER_WEBHOOK_ENABLED',true);
define('VISTRA_REGISTER_WEBHOOK_URL','http://127.0.0.1:%d/webhook/vistra-register');
define('VISTRA_REGISTER_WEBHOOK_SECRET',%s);
""" % (repr(username),repr(password),repr(secrets.token_hex(32)),gateway.server_port,repr(key))
    (root/'backend/php/config.php').write_text(config)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    php=str(XAMPP/'bin/php')
    log=(directory/'php-server.log').open('w+')
    process=subprocess.Popen([php,'-d','pdo_mysql.default_socket='+str(db_socket),'-S','127.0.0.1:%d'%port,'-t',str(root)],stdout=log,stderr=log)
    checks=[]

    def check(name,condition):
        if not condition:raise AssertionError(name)
        checks.append({'scenario':name,'result':'PASS'})

    def register(email,name,**extra):
        body={'role':'owner','email':email,'password':'Synthetic-Only-Stage1-927!','umkm_name':name,'sektor':'Kuliner'}
        body.update(extra)
        request=Request('http://127.0.0.1:%d/backend/api.php?action=register'%port,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})
        try:
            with urlopen(request,timeout=8) as response:return response.status,json.load(response)
        except HTTPError as error:return error.code,json.load(error)

    def baseline_hash(uid,mid):
        text=sql('SELECT * FROM users WHERE id=%d; SELECT * FROM umkms WHERE id=%d; SELECT * FROM evaluation_periods WHERE umkm_id=%d' % (uid,mid,mid))
        return hashlib.sha256(text.encode()).hexdigest()

    try:
        for _ in range(60):
            if process.poll() is not None:raise RuntimeError('PHP test server exited')
            try:
                with socket.create_connection(('127.0.0.1',port),timeout=.1):break
            except OSError:time.sleep(.05)
        engines=sql("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='vistra_db' AND TABLE_NAME IN ('users','umkms','evaluation_periods') AND ENGINE='InnoDB'")
        check('registration tables use transactional InnoDB',engines=='3')
        status,data=register('baseline@example.invalid','BASELINE UMKM')
        check('seed baseline account via real PHP and PDO',status==200 and data['success'])
        baseline_uid=data['data']['user_id'];baseline_mid=data['data']['umkm_id']
        baseline=baseline_hash(baseline_uid,baseline_mid)
        initial=len(observed)
        status,data=register('owner.mysql@example.invalid','VISTRA MYSQL FIXTURE')
        check('owner registration HTTP 200',status==200 and data['success'])
        uid=data['data']['user_id'];mid=data['data']['umkm_id']
        check('owner UMKM link and evaluation period persisted',sql("SELECT COUNT(*) FROM users u JOIN umkms m ON m.id=u.umkm_id AND m.owner_user_id=u.id JOIN evaluation_periods p ON p.umkm_id=m.id AND p.created_by=u.id WHERE u.id=%d AND p.status='open'"%uid)=='1')
        check('webhook observes account after actual MySQL commit',len(observed)==initial+1)
        check('webhook payload excludes password token location revenue',set(observed[-1])=={'event','event_id','user_id','umkm_id','email','umkm_name','sektor'})
        verification="require $argv[1];$u=DB::fetchOne('SELECT password_hash FROM users WHERE id=?',[(int)$argv[2]]);exit(password_verify('Synthetic-Only-Stage1-927!',$u['password_hash'])?0:1);"
        result=subprocess.run([php,'-d','pdo_mysql.default_socket='+str(db_socket),'-r',verification,str(root/'backend/php/db.php'),str(uid)],capture_output=True)
        check('stored password hash verifies',result.returncode==0)
        n=len(observed)
        check('duplicate email HTTP 409',register('owner.mysql@example.invalid','OTHER NAME')[0]==409)
        check('duplicate business name HTTP 409',register('other.mysql@example.invalid','VISTRA MYSQL FIXTURE')[0]==409)
        check('invalid or oversized data HTTP 422',all([
            register('invalid','VALID NAME')[0]==422,
            register('long@example.invalid','N'*151)[0]==422,
            register('sector@example.invalid','VALID SECTOR',sektor='S'*81)[0]==422]))
        code='STAGE1-MYSQL-INVITE'
        digest=hashlib.sha256(code.encode()).hexdigest()
        sql("INSERT INTO invitation_codes(umkm_id,owner_id,invited_email,code_hash,max_uses,expires_at) VALUES(%d,%d,'employee.mysql@example.invalid','%s',1,DATE_ADD(NOW(),INTERVAL 1 HOUR))"%(mid,uid,digest))
        status,data=register('employee.mysql@example.invalid','',role='employee',invitation_code=code)
        check('employee registration MySQL SELECT FOR UPDATE succeeds',status==200 and data['success'] and data['data']['role']=='employee')
        check('employee invitation consumed once',sql("SELECT used_count FROM invitation_codes WHERE code_hash='%s'"%digest)=='1')
        check('employee invalid invitation HTTP 422',register('bad.employee@example.invalid','',role='employee',invitation_code='WRONG')[0]==422)
        check('duplicates invalid input and employee send no owner event',len(observed)==n)
        # Gate rejects only this synthetic owner after commit; API should still succeed.
        gateway.RequestHandlerClass=handler_class({'inbound_key':key,'allow_all_recipients':False,'allowed_recipients':[]},store)
        status,data=register('rejected.webhook@example.invalid','GATEWAY REJECTION FIXTURE')
        check('webhook rejection does not undo committed owner',status==200 and data['success'] and sql("SELECT COUNT(*) FROM users WHERE email='rejected.webhook@example.invalid'")=='1')
        sql("CREATE TRIGGER stage1_force_failure BEFORE INSERT ON evaluation_periods FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='isolated fixture failure'")
        status,data=register('rollback.mysql@example.invalid','ROLLBACK MYSQL FIXTURE')
        check('forced transaction failure returns HTTP 500',status==500)
        check('forced failure rolls back owner and UMKM',sql("SELECT COUNT(*) FROM users WHERE email='rollback.mysql@example.invalid'; SELECT COUNT(*) FROM umkms WHERE name='ROLLBACK MYSQL FIXTURE'").splitlines()==['0','0'])
        check('rollback sends no webhook',len(observed)==n)
        check('baseline rows byte-equivalent after tests',baseline_hash(baseline_uid,baseline_mid)==baseline)
        # The original server may be running independently and writing its own logs.
        # Verify our connection target rather than asserting unrelated file timestamps.
        check('test target excludes original XAMPP datadir and TCP',actual_dir != (XAMPP/'var/mysql').resolve() and sql('SELECT @@skip_networking')=='1')
        check('copied API and DB source unchanged',all((root/name).read_bytes()==(ROOT/name).read_bytes() for name in files))
        report={'engine':version,'database':'vistra_db on isolated instance','temporary_directory':str(directory),
                'tcp_enabled':False,'php':subprocess.check_output([php,'-r','echo PHP_VERSION;'],text=True),
                'actual_db_php':True,'schema_sha256':hashlib.sha256(schema_source.read_bytes()).hexdigest(),
                'schema_source':'repository' if schema_source==ROOT/'backend/database.sql' else 'private production backup',
                'original_database_received_test_writes':False,'checks':checks,'gmail_messages_sent':0,
                'baseline_hash_before':baseline,'baseline_hash_after':baseline_hash(baseline_uid,baseline_mid)}
        target=ROOT/'docs/evidence/register-mysql-stage1.json';target.parent.mkdir(exist_ok=True)
        target.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        print(json.dumps({'engine':version,'passed':len(checks),'failed':0,'report':str(target),'actual_db_php':True,'gmail_messages_sent':0}))
    finally:
        process.terminate();process.wait(timeout=5);log.close()
        gateway.shutdown();gateway.server_close();worker.join(timeout=3)


if __name__=='__main__':
    main()
