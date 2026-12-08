"""Exercise the Admin API using only a disposable MariaDB instance and synthetic users."""
import base64
import hashlib
import hmac
import json
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
XAMPP = Path('/Applications/XAMPP/xamppfiles')
SECRET = 'synthetic-admin-fixture-secret'

FIXTURE = """
INSERT INTO users(id,umkm_name,email,password_hash,role) VALUES
  (1,'Platform','admin@example.invalid','fixture','platform_admin'),
  (2,'Contoh A','owner-a@example.invalid','fixture','owner'),
  (3,'Contoh A','employee-one@example.invalid','fixture','employee'),
  (4,'Contoh A','employee-two@example.invalid','fixture','employee'),
  (5,'Contoh B','owner-b@example.invalid','fixture','owner'),
  (6,'Contoh B','employee-three@example.invalid','fixture','employee');
INSERT INTO umkms(id,owner_user_id,name) VALUES(11,2,'Contoh A'),(12,5,'Contoh B');
UPDATE users SET umkm_id=11 WHERE id IN (2,3,4);
UPDATE users SET umkm_id=12 WHERE id IN (5,6);
INSERT INTO evaluation_periods(id,umkm_id,period_name,min_employee_responses,created_by,status) VALUES
  (21,11,'Maret',1,2,'closed'),(22,11,'April',2,2,'published'),(23,12,'April',1,5,'published');
INSERT INTO submissions(id,user_id,period_id,role,status,validation_pass,score_ins,score_ops,score_ect,score_ov,score_ldi,score_weq)
VALUES(31,2,21,'owner','validated',1,0.8,0.8,0.8,NULL,NULL,NULL),
      (32,3,21,'employee','validated',1,NULL,NULL,NULL,0.9,0.9,0.9),
      (33,4,21,'employee','validated',1,NULL,NULL,NULL,0.4,0.4,0.4),
      (34,2,22,'owner','validated',1,0.8,0.8,0.8,NULL,NULL,NULL),
      (35,3,22,'employee','validated',1,NULL,NULL,NULL,0.9,0.9,0.9),
      (36,4,22,'employee','validated',1,NULL,NULL,NULL,0.4,0.4,0.4),
      (37,5,23,'owner','validated',1,0.8,0.8,0.8,NULL,NULL,NULL);
INSERT INTO answers(submission_id,user_id,factor_key,question_id,question_code,answer_value,scale_max)
SELECT 32,3,factor_key,question_id,code,4,scale_max FROM question_definitions WHERE factor_key='OV' LIMIT 1;
INSERT INTO evaluation_results(id,umkm_id,period_id,score_composite,score_on_5,health_category,respondent_count,status)
VALUES(41,11,21,.8,4,'SANGAT BAIK',3,'published'),(42,11,22,.8,4,'SANGAT BAIK',3,'published'),(43,12,23,.8,4,'SANGAT BAIK',2,'published');
INSERT INTO result_factor_scores(result_id,factor_key,factor_score,respondent_count) VALUES (41,'OV',.65,2),(42,'OV',.65,2),(43,'INS',.8,1);
INSERT INTO invitation_codes(id,umkm_id,owner_id,invited_email,code_hash,expires_at,used_count)
VALUES(51,11,2,'employee-one@example.invalid',REPEAT('a',64),'2090-01-01',1),
      (52,12,5,'employee-three@example.invalid',REPEAT('b',64),'2090-01-01',1);
INSERT INTO invitation_uses(invitation_id,user_id) VALUES (51,3),(52,6);
INSERT INTO evaluation_email_recipients(result_id,recipient_id,payload,state)
VALUES (41,3,'{}','accepted'),(41,2,'{}','pending'),(42,2,'{}','accepted'),(43,5,'{}','pending'),(99,10,'{}','pending');
INSERT INTO evaluation_email_outbox(event_id,result_id,payload) VALUES('fixture',43,'{}'),('orphan',99,'{}');
INSERT INTO monthly_reminder_claims(month_start,user_id) VALUES ('2026-04-01',2),('2026-04-01',5);
"""


def token(user_id):
    def encode(raw):
        return base64.urlsafe_b64encode(raw).rstrip(b'=')
    unsigned = encode(b'{"alg":"HS256","typ":"JWT"}') + b'.' + encode(
        json.dumps({'user_id': user_id, 'exp': int(time.time()) + 300}).encode())
    return (unsigned + b'.' + encode(hmac.digest(SECRET.encode(), unsigned, hashlib.sha256))).decode()


@unittest.skipUnless((XAMPP/'sbin/mysqld').exists(), 'Requires local XAMPP binaries')
class PlatformAdminTests(unittest.TestCase):
    def test_management_lifecycle(self):
        with tempfile.TemporaryDirectory(prefix='vistra-admin-test-', dir='/private/tmp') as directory:
            tmp = Path(directory)
            sock = tmp/'mysql.sock'
            subprocess.run([XAMPP/'bin/mysql_install_db','--no-defaults','--basedir='+str(XAMPP),
                            '--datadir='+str(tmp/'data'),'--auth-root-authentication-method=normal','--skip-test-db'],
                           check=True, capture_output=True)
            with (tmp/'mysql.log').open('w') as log:
                server = subprocess.Popen([XAMPP/'sbin/mysqld','--no-defaults','--basedir='+str(XAMPP),
                                           '--datadir='+str(tmp/'data'),'--socket='+str(sock),'--pid-file='+str(tmp/'mysql.pid'),
                                           '--skip-networking','--innodb-buffer-pool-size=32M'], stdout=log, stderr=log)
                try:
                    client = [XAMPP/'bin/mysql','--no-defaults','--socket='+str(sock),'-uroot','-N','-B']
                    for _ in range(120):
                        if sock.exists() and subprocess.run(client + ['-e','SELECT 1'], capture_output=True).returncode == 0:
                            break
                        time.sleep(.1)
                    else:
                        self.fail('Isolated MariaDB did not start')
                    schema = (ROOT/'backend/database.sql').read_text()
                    schema += ''.join((ROOT/f'backend/migrations/{name}').read_text() for name in (
                        '002_evaluation_email_outbox.sql','003_monthly_reminder_claims.sql','004_calendar_evaluation_periods.sql',
                        '005_evaluation_email_recipients.sql'))
                    subprocess.run(client, input='CREATE DATABASE platform_admin_fixture; USE platform_admin_fixture;\n'+schema+FIXTURE,
                                   text=True,check=True,capture_output=True)
                    self.exercise_api(tmp, sock, client)
                finally:
                    subprocess.run([XAMPP/'bin/mysqladmin','--no-defaults','--socket='+str(sock),'-uroot','shutdown'],
                                   capture_output=True, timeout=10)
                    try:
                        server.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        server.terminate()
                        server.wait(timeout=10)

    def exercise_api(self, tmp, sock, client):
        app = tmp/'app'
        (app/'php').mkdir(parents=True)
        shutil.copy(ROOT/'backend/api.php', app/'api.php')
        for source in (ROOT/'backend/php').glob('*.php'):
            if source.name not in {'config.php','config.example.php'} and not source.name.endswith('.local.php'):
                shutil.copy(source, app/'php'/source.name)
        options = dict(DB_HOST='localhost', DB_PORT=3306, DB_NAME='platform_admin_fixture', DB_USER='root',
                       DB_PASS='', DB_CHARSET='utf8mb4', APP_ENV='test', APP_DEBUG=False,
                       CORS_ORIGIN='', JWT_SECRET=SECRET, JWT_EXPIRE=300)
        (app/'php/config.php').write_text('<?php\n'+'\n'.join(f'define({json.dumps(k)}, {json.dumps(v)});' for k,v in options.items()))
        with socket.socket() as listener:
            listener.bind(('127.0.0.1',0))
            port = listener.getsockname()[1]
        with (tmp/'php.log').open('w') as log:
            process = subprocess.Popen([XAMPP/'bin/php','-d','pdo_mysql.default_socket='+str(sock),'-S',f'127.0.0.1:{port}',
                                        '-t',app], stdout=log, stderr=log)
            try:
                for _ in range(80):
                    if process.poll() is not None:
                        self.fail('Isolated PHP server did not start')
                    try:
                        with socket.create_connection(('127.0.0.1',port),timeout=.1):
                            break
                    except OSError:
                        time.sleep(.1)
                def request(action, *, user=1, payload=None, status=200):
                    headers = {'Content-Type':'application/json'}
                    if user:
                        headers['Authorization'] = 'Bearer '+token(user)
                    req = Request(f'http://127.0.0.1:{port}/api.php?action={action}',headers=headers,
                                  data=json.dumps(payload).encode() if payload is not None else None)
                    try:
                        response = urlopen(req,timeout=4)
                    except HTTPError as error:
                        response = error
                    with response:
                        body = json.load(response)
                        self.assertEqual(response.code,status,body)
                        return body['data']

                def sql(query):
                    return subprocess.check_output(client + ['platform_admin_fixture','-e',query], text=True).strip()

                self.assertEqual(request('admin_accounts',user=None,status=401),None)
                self.assertEqual(request('admin_accounts',user=2,status=403),None)
                request('admin_reset',user=3,payload={'confirmation':'RESET VISTRA'},status=403)
                self.assertEqual(request('admin_accounts&role=employee&q=Contoh+A')['total'],2)
                self.assertEqual(request('admin_account&id=3')['email'],'employee-one@example.invalid')
                request('admin_account_status',payload={'id':1,'active':False},status=404)
                request('admin_account_status',payload={'id':2,'active':False})
                request('me',user=2,status=403)
                request('admin_account_status',payload={'id':2,'active':True})
                request('admin_delete_employee',payload={'id':3,'confirmation':'wrong'},status=422)
                self.assertEqual(sql('SELECT COUNT(*) FROM submissions WHERE user_id=3'),'2')
                outcome = request('admin_delete_employee',payload={'id':3,'confirmation':'employee-one@example.invalid'})
                self.assertEqual(outcome,{'recalculated':1,'results_removed':1})
                self.assertEqual(sql('SELECT score_on_5,respondent_count FROM evaluation_results WHERE id=41'),'3.00\t2')
                self.assertEqual(sql("SELECT status FROM evaluation_periods WHERE id=21"),'closed')
                self.assertEqual(sql('SELECT COUNT(*) FROM result_factor_scores WHERE result_id=41'),'6')
                self.assertEqual(sql('SELECT COUNT(*) FROM evaluation_results WHERE id=42'),'0')
                self.assertEqual(sql('SELECT COUNT(*) FROM evaluation_email_recipients WHERE result_id IN (41,42)'),'0')
                self.assertEqual(sql('SELECT COUNT(*) FROM answers WHERE user_id=3'),'0')
                self.assertEqual(sql('SELECT COUNT(*) FROM invitation_codes WHERE id=51'),'0')
                sql('CREATE TABLE fixture_constraint (umkm_id INT UNSIGNED, FOREIGN KEY (umkm_id) REFERENCES umkms(id)) ENGINE=InnoDB; INSERT INTO fixture_constraint VALUES (12)')
                request('admin_delete_umkm',payload={'id':12,'confirmation':'Contoh B'},status=500)
                self.assertEqual(sql('SELECT COUNT(*) FROM evaluation_results WHERE umkm_id=12'),'1')
                self.assertEqual(sql('SELECT COUNT(*) FROM invitation_codes WHERE id=52'),'1')
                sql('DROP TABLE fixture_constraint')
                request('admin_delete_umkm',payload={'id':12,'confirmation':'Contoh B'})
                self.assertEqual(sql('SELECT COUNT(*) FROM users WHERE id IN (5,6)'),'0')
                self.assertEqual(sql('SELECT COUNT(*) FROM evaluation_results WHERE umkm_id=12'),'0')
                self.assertEqual(sql('SELECT COUNT(*) FROM invitation_uses'),'0')
                request('admin_reset',payload={'confirmation':'wrong'},status=422)
                self.assertEqual(sql('SELECT COUNT(*) FROM umkms'),'1')
                request('admin_reset',payload={'confirmation':'RESET VISTRA'})
                self.assertEqual(sql('SELECT id,email,role FROM users'),'1\tadmin@example.invalid\tplatform_admin')
                self.assertEqual(sql('SELECT (SELECT COUNT(*) FROM factor_definitions),(SELECT COUNT(*) FROM question_definitions)'),'6\t35')
                for table in ('umkms','submissions','answers','evaluation_periods','evaluation_results','invitation_codes',
                              'evaluation_email_recipients','evaluation_email_outbox','monthly_reminder_claims'):
                    self.assertEqual(sql(f'SELECT COUNT(*) FROM {table}'),'0',table)
            finally:
                process.terminate()
                process.wait(timeout=10)


if __name__ == '__main__':
    unittest.main()
