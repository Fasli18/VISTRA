import copy
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from evaluation_event import validate_evaluation
from register_gateway import Store, validate, dispatch
from build_evaluation_workflow import VALIDATE, RENDER, workflow
from unittest.mock import patch

EVENT={'event':'evaluation.published','event_id':'vistra.evaluation.published:7','result_id':7,'umkm_id':3,'period_id':2,'email':'owner@example.invalid','umkm_name':'UMKM <script>','period_name':'November 2026','score_on_5':3.5,'health_category':'BAIK','factors':dict.fromkeys(['INS','OPS','ECT','OV','LDI','WEQ'],0.7)}

class EvaluationTests(unittest.TestCase):
    def test_boundary_validation(self):
        self.assertEqual(validate(EVENT),EVENT)
        for key,value in [('result_id',True),('event_id','wrong'),('score_on_5',float('nan')),('health_category','SEHAT'),('email','a@example.invalid\nBcc:x'),('factors',{'INS':0.7})]:
            b=copy.deepcopy(EVENT);b[key]=value
            with self.assertRaises(ValueError):validate_evaluation(b)

    def test_duplicate_conflict_and_independent_period(self):
        with tempfile.TemporaryDirectory() as t:
            s=Store(Path(t)/'queue.sqlite3','x'*32)
            self.assertEqual(s.enqueue(EVENT),(202,'queued'))
            self.assertEqual(s.enqueue(EVENT),(202,'duplicate'))
            b=dict(EVENT,score_on_5=4)
            self.assertEqual(s.enqueue(b)[0],409)
            b=dict(EVENT,result_id=8,event_id='vistra.evaluation.published:8')
            self.assertEqual(s.enqueue(b)[0],202)
            with s.connect() as d:self.assertEqual(d.execute('select count(*) from events').fetchone()[0],2)

    def test_individual_recipient_deduplication(self):
        base = dict(EVENT, site_url='https://vistra-bi.freehosting.dev/', recipient_role='employee')
        reactions = [
            dict(base, recipient_id=21, event_id=EVENT['event_id'] + ':online:21'),
            dict(base, recipient_id=22, event_id=EVENT['event_id'] + ':online:22', email='other@example.invalid'),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp) / 'queue.sqlite3', 'x' * 32, hourly_limit=1)
            for event in reactions:
                validated = validate_evaluation(event)
                self.assertEqual(store.enqueue(validated), (202, 'queued'))
                self.assertEqual(store.enqueue(validated), (202, 'duplicate'))
            with self.assertRaises(ValueError):
                validate_evaluation(dict(reactions[0], event_id=reactions[1]['event_id']))

    def test_dispatch_uses_separate_workflow_and_never_retries_ambiguous_send(self):
        with tempfile.TemporaryDirectory() as t:
            store=Store(Path(t)/'queue.sqlite3','x'*32);store.enqueue(EVENT)
            import threading
            stop=threading.Event()
            def fail(req,timeout):
                self.assertTrue(req.full_url.endswith('/webhook/vistra-evaluation'))
                stop.set();raise TimeoutError()
            with patch('register_gateway.build_opener') as opener:
                opener.return_value.open.side_effect=fail
                dispatch(store,{'n8n_key':'k'*32},stop)
            self.assertIsNone(store.claim())
            with store.connect() as d:self.assertEqual(d.execute('select state,payload from events').fetchone(),('needs_review',None))

    def test_signed_http_ingress_is_opt_in(self):
        import threading,time,hmac,hashlib
        from http.server import HTTPServer
        from urllib.request import Request,urlopen
        from urllib.error import HTTPError
        from register_gateway import handler_class
        with tempfile.TemporaryDirectory() as t:
            key='x'*32;store=Store(Path(t)/'queue.sqlite3',key)
            config={'inbound_key':key,'allow_all_recipients':True}
            server=HTTPServer(('127.0.0.1',0),handler_class(config,store))
            worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
            try:
                raw=json.dumps(EVENT).encode();ts=str(int(time.time()))
                headers={'Content-Type':'application/json','X-VISTRA-Key':key,'X-VISTRA-Timestamp':ts,'X-VISTRA-Signature':hmac.new(key.encode(),ts.encode()+b'.'+raw,hashlib.sha256).hexdigest()}
                def send():
                    try:
                        with urlopen(Request('http://127.0.0.1:%d/webhook/vistra-register'%server.server_port,data=raw,headers=headers),timeout=3) as r:return r.status
                    except HTTPError as e:return e.code
                self.assertEqual(send(),503)
                config['evaluation_enabled']=True
                self.assertEqual(send(),202);self.assertEqual(send(),202)
                headers['X-VISTRA-Signature']='bad';self.assertEqual(send(),401)
            finally:server.shutdown();worker.join();server.server_close()

    def test_mysql_transactional_snapshot(self):
        import time, shutil
        base=Path('/Applications/XAMPP/xamppfiles');root=Path(__file__).resolve().parents[1]
        received = []
        class Ingress(BaseHTTPRequestHandler):
            def do_POST(self):
                received.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
                self.send_response(202)
                self.end_headers()
            def log_message(self, *args):
                pass

        with tempfile.TemporaryDirectory(prefix='vistra-evaluation-',dir='/private/tmp') as tmp:
            t=Path(tmp);sock=t/'mysql.sock'
            setup=subprocess.run([str(base/'bin/mysql_install_db'),'--no-defaults','--basedir='+str(base),'--datadir='+str(t/'data'),'--auth-root-authentication-method=normal','--skip-test-db'],capture_output=True)
            self.assertEqual(setup.returncode,0,'Isolated MySQL bootstrap failed')
            with (t/'mysql.log').open('w') as log:
                server=subprocess.Popen([str(base/'sbin/mysqld'),'--no-defaults','--basedir='+str(base),'--datadir='+str(t/'data'),'--socket='+str(sock),'--pid-file='+str(t/'pid'),'--skip-networking','--innodb-buffer-pool-size=32M'],stdout=log,stderr=log)
                client=[str(base/'bin/mysql'),'--no-defaults','--socket='+str(sock),'-u','root']
                try:
                    for _ in range(100):
                        if sock.exists() and subprocess.run(client+['-e','SELECT 1'],capture_output=True).returncode==0:break
                        time.sleep(.1)
                    else:self.fail('Isolated MySQL not ready')
                    schema="CREATE DATABASE fixture; USE fixture; CREATE TABLE users(id INT,umkm_id INT,email VARCHAR(180),is_active INT,role VARCHAR(20)); CREATE TABLE umkms(id INT,name VARCHAR(150),owner_user_id INT); CREATE TABLE evaluation_periods(id INT,period_name VARCHAR(180)); CREATE TABLE evaluation_results(id INT,umkm_id INT,status VARCHAR(20)); INSERT INTO users VALUES(1,3,'owner@example.invalid',1,'owner'),(2,3,'staff@example.invalid',1,'employee'),(3,3,'inactive@example.invalid',0,'employee'),(4,4,'foreign@example.invalid',1,'employee'); INSERT INTO umkms VALUES(3,'Fixture',1); INSERT INTO evaluation_periods VALUES(2,'November'); INSERT INTO evaluation_results VALUES(7,3,'published');"+(root/'backend/migrations/005_evaluation_email_recipients.sql').read_text()
                    self.assertEqual(subprocess.run(client,input=schema,text=True,capture_output=True).returncode,0)
                    for name in ['evaluation_webhook.php','register_webhook.php']:shutil.copyfile(root/'backend/php'/name,t/name)
                    (t/'evaluation_webhook.local.php').write_text('<?php return true;')
                    code="""<?php
class DB {
 static $db;
 static function fetchOne($sql,$p=[]) { $s=self::$db->prepare($sql);$s->execute($p);return $s->fetch(PDO::FETCH_ASSOC)?:null; }
 static function fetchAll($sql,$p=[]) { $s=self::$db->prepare($sql);$s->execute($p);return $s->fetchAll(PDO::FETCH_ASSOC); }
 static function execute($sql,$p=[]) { $s=self::$db->prepare($sql);$s->execute($p); }
}
DB::$db=new PDO('mysql:unix_socket='+SOCKET+';dbname=fixture','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
define('APP_ENV','test');
require __DIR__.'/evaluation_webhook.php';
$s=array_fill_keys(['INS','OPS','ECT','OV','LDI','WEQ'],0.7);
DB::$db->beginTransaction();vistraQueueEvaluation(7,3,2,$s,3.5,'BAIK');DB::$db->commit();
DB::$db->beginTransaction();vistraQueueEvaluation(7,3,2,$s,4.0,'BAIK');DB::$db->commit();
$r=DB::fetchOne('SELECT COUNT(*) AS n,MIN(payload) AS payload FROM evaluation_email_recipients');
if($r['n']!=2||json_decode($r['payload'],true)['score_on_5']!=3.5) exit(2);
DB::$db->beginTransaction();vistraQueueEvaluation(8,3,2,$s,3.5,'BAIK');DB::$db->rollBack();
if(DB::fetchOne('SELECT COUNT(*) AS n FROM evaluation_email_recipients')['n']!=2) exit(3);
if(vistraDispatchEvaluation(7)['recipients']!==['accepted'=>2]) exit(4);
if(vistraDispatchEvaluation(7)['recipients']!==['accepted'=>2]) exit(5);
if(DB::fetchOne('SELECT SUM(attempts) AS n FROM evaluation_email_recipients')['n']!=2) exit(6);
echo 'OK';
""".replace("'mysql:unix_socket='+SOCKET+';dbname=fixture'",repr('mysql:unix_socket='+str(sock)+';dbname=fixture'))
                    (t/'test.php').write_text(code)
                    with HTTPServer(('127.0.0.1',0),Ingress) as ingress:
                        url=f'http://127.0.0.1:{ingress.server_port}/webhook/vistra-register'
                        (t/'register_webhook.local.php').write_text(
                            f"<?php return ['url'=>'{url}','secret'=>'{'x'*32}'];")
                        worker=threading.Thread(target=ingress.serve_forever,daemon=True)
                        worker.start()
                        try:
                            r=subprocess.run([str(base/'bin/php'),'-d','disable_functions=curl_multi_exec',
                                              str(t/'test.php')],capture_output=True,text=True)
                        finally:
                            ingress.shutdown()
                            worker.join()
                    self.assertEqual((r.returncode,r.stdout),(0,'OK'),r.stderr)
                    self.assertCountEqual([event['event_id'] for event in received],[
                        'vistra.evaluation.published:7:local:1','vistra.evaluation.published:7:local:2',
                    ])
                finally:
                    subprocess.run([str(base/'bin/mysqladmin'),'--no-defaults','--socket='+str(sock),'-u','root','shutdown'],capture_output=True,timeout=10)
                    try:server.wait(timeout=10)
                    except subprocess.TimeoutExpired:server.terminate();server.wait(timeout=10)

    def test_n8n_validation_and_html_escape(self):
        script='''const input=JSON.parse(process.argv[1]); const validate=new Function('$json',input.validate); const b=validate({body:input.event})[0].json; const render=new Function('$json','$',input.render); const ai={analysis:'Analisis <script>',recommendations:['Satu','Dua','Tiga']}; const r=render({reply:JSON.stringify(ai)},()=>({first:()=>({json:b})}))[0].json; if(r.html.includes('<script>')||!r.html.includes('&lt;script&gt;')) throw Error('XSS'); for(const reply of ['invalid',JSON.stringify({...ai,recommendations:['satu']})]) {const fallback=render({reply},()=>({first:()=>({json:b})}))[0].json.html;if(!fallback.includes('sepakati satu prioritas perbaikan')||fallback.includes('Analisis dan rekomendasi dari asisten'))throw Error('Missing or mislabeled fallback')} console.log('OK');'''
        r=subprocess.run(['node','-e',script,json.dumps({'validate':VALIDATE,'render':RENDER,'event':EVENT})],capture_output=True,text=True)
        self.assertEqual(r.returncode,0,r.stderr)
        w=workflow();self.assertFalse(w['active']);self.assertFalse(any(n['retryOnFail'] for n in w['nodes']))

if __name__=='__main__':unittest.main()
