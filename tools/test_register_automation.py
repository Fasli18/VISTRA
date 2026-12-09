#!/usr/bin/env python3
"""Offline integration tests. Only ephemeral loopback servers and temporary SQLite.

No real database, Hermes, n8n, Gmail or recipient is contacted.
Run: python3 tools/test_register_automation.py -v
"""
import hashlib
import hmac
from http.server import HTTPServer
import json
from pathlib import Path
import secrets
import shutil
import socket
import sqlite3
import subprocess
import tempfile
import threading
import time
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from register_gateway import Store, handler_class, validate

ROOT = Path(__file__).resolve().parents[1]


def event(uid=1, email='fixture@example.invalid'):
    return {'event':'owner.registered','event_id':'vistra.owner.registered:%d:%d' % (uid, uid),
            'user_id':uid,'umkm_id':uid,'email':email,'umkm_name':'SUBURB Fixture','sektor':'Kuliner'}


class AutomationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.key = secrets.token_hex(32)
        self.store = Store(self.root/'events.sqlite3', self.key)
        self.config = {'inbound_key':self.key,'allowed_recipients':['fixture@example.invalid'], 'allow_all_recipients':False}
        self.server = HTTPServer(('127.0.0.1', 0), handler_class(self.config, self.store))
        self.port = self.server.server_port
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.tmp.cleanup()

    def send(self, data=None, key=None, timestamp=None, signature=None, route='/webhook/vistra-register'):
        body = json.dumps(event() if data is None else data, ensure_ascii=False).encode()
        stamp = str(int(time.time()) if timestamp is None else timestamp)
        signed = hmac.new(self.key.encode(), stamp.encode()+b'.'+body, hashlib.sha256).hexdigest()
        req = Request('http://127.0.0.1:%d%s' % (self.port, route),data=body,headers={
            'Content-Type':'application/json','X-VISTRA-Key':self.key if key is None else key,
            'X-VISTRA-Timestamp':stamp,'X-VISTRA-Signature':signed if signature is None else signature})
        try:
            with urlopen(req, timeout=4) as response:
                return response.status, json.load(response)
        except HTTPError as e:
            return e.code, json.load(e)

    def test_auth_signature_expiry_and_hidden_routes(self):
        self.assertEqual(self.send(key='wrong')[0],401)
        self.assertEqual(self.send(signature='wrong')[0],401)
        self.assertEqual(self.send(timestamp=int(time.time())-301)[0],401)
        for path in ['/','/rest/credentials','/ask','/webhook-test/vistra-register','/webhook/vistra-register?x=1']:
            self.assertEqual(self.send(route=path)[0],404)

    def test_strict_schema_and_recipient(self):
        for bad in [dict(event(),password='DO_NOT_FORWARD'),dict(event(),email='a@x.com,b@y.com'),
                    dict(event(),umkm_name='SUBURB\r\nBcc: other@example.invalid'),dict(event(),user_id=True),
                    dict(event(),event='employee.registered'),dict(event(),sektor='x'*81)]:
            self.assertEqual(self.send(bad)[0],422)
        self.assertEqual(self.send(dict(event(),email='other@example.invalid'))[0],403)

    def test_dedup_conflict_and_owner_email_reuse(self):
        self.assertEqual(self.send(),(202,{'status':'queued'}))
        self.assertEqual(self.send(),(202,{'status':'duplicate'}))
        self.assertEqual(self.send(dict(event(),sektor='Ritel'))[0],409)
        for uid in (2, 3, 4):
            self.assertEqual(self.send(event(uid)), (202, {'status': 'queued'}))
        # Restart Store against same DB: dedup persists.
        self.assertEqual(Store(self.store.path,self.key).enqueue(event())[1],'duplicate')

    def test_same_registration_ids_are_independent_across_sites(self):
        local = dict(event(email='new@example.invalid'), site_url='http://localhost/VISTRA/')
        online = dict(local, site_url='https://vistra-bi.freehosting.dev/')
        self.config.update(allow_all_recipients=True, invitation_registration_url=local['site_url']+'#daftar-karyawan')
        self.assertEqual(self.send(online), (422, {'status': 'invalid_event_origin'}))
        self.assertEqual(self.send(local), (202, {'status': 'queued'}))
        self.assertEqual(self.send(local), (202, {'status': 'duplicate'}))
        online_store = Store(self.root/'online.sqlite3', self.key)
        self.assertEqual(online_store.enqueue(online), (202, 'queued'))
        self.assertEqual(online_store.enqueue(online), (202, 'duplicate'))

    def test_global_rate_limit_and_pii_purge(self):
        store = Store(self.root/'limited.sqlite3',self.key,1)
        self.assertEqual(store.enqueue(event())[0],202)
        self.assertEqual(store.enqueue(event(2,'second@example.invalid'))[0],429)
        row = store.claim()
        self.assertIsNotNone(row)
        self.assertIsNone(store.claim())
        store.finish(row[0],'needs_review')
        with store.connect() as db:
            saved = db.execute('SELECT payload,state FROM events').fetchone()
        self.assertEqual(saved,(None,'needs_review'))

    def test_php_payload_and_url_policy(self):
        code = r'''
require $argv[1];
$event=vistraRegisterEvent(1,1,'fixture@example.invalid','SUBURB Fixture','Kuliner');
if (count($event)!==7 || isset($event['password'])) exit(1);
foreach ([['https://hooks.example.org/webhook/vistra-register',false,true],
['http://hooks.example.org/webhook/vistra-register',false,false],
['http://127.0.0.1:8790/webhook/vistra-register',false,false],
['http://127.0.0.1:8790/webhook/vistra-register',true,true],
['https://u:p@hooks.example.org/webhook/vistra-register',false,false],
['https://hooks.example.org/webhook/vistra-register?key=secret',false,false]] as [$url,$local,$want]) {
 if (vistraRegisterWebhookUrlAllowed($url,$local)!==$want) exit(2);
}
if (vistraNotifyOwnerRegistered(1,1,'fixture@example.invalid','SUBURB Fixture','Kuliner')['status']!=='disabled') exit(3);
'''
        helper = self.root/'register_webhook.php'
        shutil.copyfile(ROOT/'backend/php/register_webhook.php', helper)
        result = subprocess.run(['php','-r',code,str(helper)],capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)

    def test_workflow_expressions_and_ai_privacy(self):
        code = r'''
const fs=require('fs');
const w=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));
const body={event:'owner.registered',event_id:'vistra.owner.registered:1:1',user_id:1,umkm_id:1,email:'fixture@example.invalid',umkm_name:'SUBURB Fixture',sektor:'Kuliner'};
const expr=(text,json)=>new Function('$json','return ('+text.slice(3,-2)+');')(json);
if(w.nodes.length!==4 || w.active || w.nodes[0].parameters.options.responseCode.values.responseCode!==202)throw Error('Webhook configuration');
const prompt=expr(w.nodes[1].parameters.jsonBody,{body});
if(prompt.includes(body.email)||prompt.includes('fixture-password'))throw Error('AI privacy violation');
if(!prompt.includes(body.umkm_name)||!prompt.includes(body.sektor))throw Error('Personalization missing');
try{expr(w.nodes[1].parameters.jsonBody,{body:{...body,password:'fixture-password'}});throw Error('accepted secret');}catch(e){if(e.message==='accepted secret')throw e;}
const formatReply = new Function('$json', '$', w.nodes[2].parameters.jsCode);
const lookup = () => ({first: () => ({json: {body}})});
const m=w.nodes[3].parameters;
if(m.emailType!=='html'||m.options.senderName)throw Error('Send-only scope configuration');
const [formatted] = formatReply({reply:'Satu.\n\nDua.\n\nTiga.\n\nTim VISTRA'}, lookup);
if(!['Satu.','Dua.','Tiga.','Tim VISTRA','<table'].every(text=>expr(m.message,formatted.json).includes(text))||expr(m.sendTo,formatted.json)!==body.email)throw Error('Reply mismatch');
for(const reply of ['',null,'kata '.repeat(221)]){let rejected=false;try{formatReply({reply},lookup);}catch(e){rejected=true;}if(!rejected)throw Error('invalid reply accepted');}
'''
        result = subprocess.run(['node','-e',code,str(ROOT/'deployment/n8n/vistra-register.json')],capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)

    def test_private_settings_and_constant_precedence(self):
        helper=self.root/'register_webhook.php'
        shutil.copyfile(ROOT/'backend/php/register_webhook.php',helper)
        settings=self.root/'register_webhook.local.php'
        settings.write_text("<?php return ['enabled'=>true,'url'=>'http://127.0.0.1:%d/webhook/vistra-register','secret'=>'%s'];"%(self.port,self.key))
        def invoke(prefix=''):
            code="define('APP_ENV','test');"+prefix+"require $argv[1];echo json_encode(vistraNotifyOwnerRegistered(5,5,'fixture@example.invalid','SUBURB Private','Kuliner'));"
            result=subprocess.run(['php','-r',code,str(helper)],capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            return json.loads(result.stdout)['status']
        self.assertEqual(invoke(),'accepted')
        self.assertEqual(invoke("define('VISTRA_REGISTER_WEBHOOK_ENABLED',false);"),'disabled')
        settings.write_text('<?php return [ broken syntax;')
        self.assertEqual(invoke(),'failed')

    def test_real_php_registration_commit_rollback_and_webhook_failure(self):
        # SQLite DB adapter isolates API control flow. This does not certify MySQL compatibility.
        for path in ['backend/api.php','backend/php/security.php','backend/php/validator.php','backend/php/register_webhook.php','backend/php/evaluation_webhook.php','backend/php/invitation_webhook.php','backend/php/evaluation_calendar.php','backend/php/pending_reminders.php']:
            target = self.root/path
            target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(ROOT/path,target)
        db_path = self.root/'registration.sqlite3'
        with sqlite3.connect(str(db_path)) as db:
            db.executescript('''
CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, umkm_id INTEGER, umkm_name TEXT, email TEXT UNIQUE, password_hash TEXT, role TEXT, lokasi TEXT, sektor TEXT, omzet INTEGER, is_active INTEGER);
CREATE TABLE umkms(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_user_id INTEGER,name TEXT,lokasi TEXT,sektor TEXT,omzet INTEGER);
CREATE TABLE evaluation_periods(id INTEGER PRIMARY KEY AUTOINCREMENT,umkm_id INTEGER,period_name TEXT,status TEXT,min_employee_responses INTEGER,started_at TEXT,created_by INTEGER);
CREATE TRIGGER fail_period BEFORE INSERT ON evaluation_periods WHEN NEW.umkm_id IN (SELECT id FROM umkms WHERE name='FAIL ROLLBACK') BEGIN SELECT RAISE(ABORT,'fixture rollback'); END;
''')
        shutil.copyfile(ROOT/'tools/fixtures/register_db.php', self.root/'backend/php/db.php')
        config = "<?php\ndefine('APP_ENV','test');define('APP_DEBUG',true);define('JWT_SECRET','fixture-only-not-production');define('JWT_EXPIRE',3600);define('VISTRA_REGISTER_WEBHOOK_ENABLED',true);define('VISTRA_REGISTER_WEBHOOK_URL','http://127.0.0.1:%d/webhook/vistra-register');define('VISTRA_REGISTER_WEBHOOK_SECRET','%s');" % (self.port,self.key)
        (self.root/'backend/php/config.php').write_text(config)
        # Observe committed data from an independent connection at ingress time.
        original = self.store.enqueue
        committed = []
        def observe(data):
            with sqlite3.connect(str(db_path)) as db:
                committed.append(db.execute('SELECT COUNT(*) FROM users WHERE id=?',(data['user_id'],)).fetchone()[0])
            return original(data)
        self.store.enqueue = observe
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0)); port = sock.getsockname()[1]
        log = (self.root/'php.log').open('w+')
        proc = subprocess.Popen(['php','-S','127.0.0.1:%d'%port,'-t',str(self.root)],stdout=log,stderr=log)
        try:
            for _ in range(50):
                if proc.poll() is not None: self.fail('PHP fixture server exited')
                try:
                    with socket.create_connection(('127.0.0.1',port),timeout=.1):break
                except OSError:time.sleep(.05)
            def register(email,name):
                body={'role':'owner','email':email,'password':'FixtureOnly-284!','umkm_name':name,'sektor':'Kuliner'}
                req=Request('http://127.0.0.1:%d/backend/api.php?action=register'%port,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})
                try:
                    with urlopen(req,timeout=6) as r:return r.status,json.load(r)
                except HTTPError as e:return e.code,json.load(e)
            status,body=register('fixture@example.invalid','SUBURB Fixture')
            self.assertEqual(status,200,body)
            self.assertTrue(body['success'])
            self.assertEqual(committed,[1], 'Webhook must see a committed account')
            self.assertEqual(register('fixture@example.invalid','SUBURB Fixture')[0],409)
            self.assertEqual(register('rollback@example.invalid','FAIL ROLLBACK')[0],500)
            with sqlite3.connect(str(db_path)) as db:
                self.assertEqual(db.execute("SELECT COUNT(*) FROM users WHERE email='rollback@example.invalid'").fetchone()[0],0)
            # Gateway denies unapproved recipient; the committed registration still succeeds.
            self.assertEqual(register('unapproved@example.invalid','SECOND UMKM')[0],200)
            self.assertEqual(committed,[1])
            log.flush();log.seek(0)
            self.assertNotIn('FixtureOnly-284!',log.read())
        finally:
            proc.terminate();proc.wait(timeout=5);log.close()


if __name__ == '__main__':
    unittest.main()
