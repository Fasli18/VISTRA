#!/usr/bin/env python3
"""Lifecycle simulations: no real Docker/process signals, tunnel creation, Gmail or hosting writes."""
from contextlib import redirect_stdout
from io import StringIO
import json
import sqlite3
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch, MagicMock

import vistra_services as services
import vistra_host_url as urls
import manage_register_host as host
from test_manage_register_host import FakeFTP


class FakeSystem:
    def __init__(self,root,cfg,active=True):
        self.root=root;self.cfg=cfg;self.ready=active;self.clock=0;self.procs={};self.actions=[];self.nextpid=100
        self.other_containers=[];self.origin=services.ORIGIN;self.hostname='example-start.trycloudflare.com'
        self.main={'State':{'Running':active},'HostConfig':{'PortBindings':{'5678/tcp':[{'HostIp':'127.0.0.1','HostPort':'5678'}]},'RestartPolicy':{'Name':'unless-stopped'}},'Mounts':[{'Source':cfg['n8n_data'],'Destination':'/home/node/.n8n'}]}
        self.backup={'State':{'Running':False},'HostConfig':{'RestartPolicy':{'Name':'unless-stopped'}},'Mounts':[{'Source':cfg['n8n_data'],'Destination':'/home/node/.n8n'}]}
        if active:
            self.add('bridge');self.add('gateway');self.add('tunnel')
    def add(self,name):
        args={'bridge':['python3',self.cfg['bridge_script']], 'gateway':['python3',str(self.root/'tools/register_gateway.py'),'--config',str(self.root/self.cfg['gateway_config'])], 'tunnel':['cloudflared','tunnel','--url',services.ORIGIN]}[name]
        return self.spawn(args,self.root,self.root/'log',record=False)
    def process(self,pid):return self.procs.get(pid)
    def cwd(self,pid):return self.root
    def candidates(self,name):return [pid for pid,p in self.procs.items() if p['name']==name]
    def listeners(self,port):
        name={8787:'bridge',8790:'gateway',20241:'tunnel'}.get(port)
        return [(pid,'127.0.0.1:'+str(port)) for pid,p in self.procs.items() if p['name']==name]
    def spawn(self,args,cwd,log,record=True):
        self.nextpid+=1;pid=self.nextpid
        cmd=' '.join(args);name='tunnel' if args[0]=='cloudflared' else 'bridge' if 'hermes_bridge.py' in cmd else 'gateway'
        self.procs[pid]={'pid':pid,'fingerprint':'start-'+str(pid),'command':cmd,'comm':'cloudflared' if name=='tunnel' else 'Python','name':name}
        if record:self.actions.append(('spawn',name))
        return pid
    def docker_ready(self):return self.ready
    def inspect(self,name):return self.main if name=='n8n' else self.backup if name=='n8n-backup' else None
    def command(self,args,timeout=20):
        self.actions.append(tuple(args))
        if args[:3]==['docker','desktop','start']:self.ready=True
        elif args[:3]==['docker','desktop','stop']:self.ready=False
        elif args[:2]==['docker','start']:self.main['State']['Running']=True
        elif args[:2]==['docker','stop']:self.main['State']['Running']=False
        elif args[:2]==['docker','update']:self.backup['HostConfig']['RestartPolicy']['Name']='no'
        elif args[:2]==['docker','ps']:return '\n'.join(self.other_containers)
        return ''
    def run(self,args,timeout=20):return SimpleNamespace(stdout='',returncode=1)
    def http(self,url,data=None):
        if url=='http://127.0.0.1:5678/healthz':return (200 if self.main['State']['Running'] else 0),b''
        if ':8787/' in url:return (400 if self.candidates('bridge') else 0),b''
        if ':8790/' in url:return (401 if self.candidates('gateway') else 0),b''
        if ':20241/' in url:
            if not self.candidates('tunnel'):return 0,b''
            if url.endswith('/config'):return 200,json.dumps({'config':{'ingress':[{'service':self.origin}]}}).encode()
            if url.endswith('/ready'):return 200,b''
            if url.endswith('/quicktunnel'):return 200,json.dumps({'hostname':self.hostname}).encode()
        return (401 if url.endswith('/webhook/vistra-register') and data is not None else 404),b''
    def terminate(self,record):self.actions.append(('terminate',self.procs[record['pid']]['name']));self.procs.pop(record['pid'])
    def sleep(self,seconds):self.clock+=seconds
    def now(self):return self.clock


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.runtime=self.root/'secrets/lifecycle'
        p=self.root/'bridge with spaces/hermes_bridge.py';p.parent.mkdir();p.write_text('# fixture')
        hermes=self.root/'hermes-config.yaml';hermes.write_text('platform_toolsets:\n  cli: []\n')
        self.cfg={'bridge_script':str(p),'gateway_config':'secrets/register-production/register-gateway.json','container':'n8n','backup_containers':['n8n-backup'],'n8n_data':str(self.root/'n8n-data'),'hermes_config':str(hermes),'tunnel':{'mode':'quick','metrics':'127.0.0.1:20241'}}
        private=self.root/'secrets/register-production';private.mkdir(parents=True)
        (private/'register-gateway.json').write_text('{}')
        (private/'connection.local.json').write_text(json.dumps({'webhook_url':'https://example-start.trycloudflare.com/webhook/vistra-register','base_url':'https://stale.trycloudflare.com'}))
    def tearDown(self):self.temp.cleanup()
    def manager(self,active=True):
        s=FakeSystem(self.root,self.cfg,active);return services.Supervisor(self.cfg,s,self.runtime,self.root),s
    def test_running_stack_adopted_idempotently_without_restarts(self):
        m,s=self.manager();before=set(s.procs)
        m.start();m.start()
        self.assertEqual(before,set(s.procs));self.assertFalse(any(a[0]=='spawn' for a in s.actions))
        self.assertFalse(any(a[:2]==('docker','start') for a in s.actions));self.assertEqual(s.backup['HostConfig']['RestartPolicy']['Name'],'no')
        p=json.loads((self.runtime/'hosting-update.json').read_text());self.assertFalse(p['hosting_update_required']);self.assertTrue(p['legacy_base_url_inconsistent'])
    def test_cold_start_launches_one_process_each_and_second_start_reuses(self):
        m,s=self.manager(False);m.start();m.start()
        self.assertEqual([a for a in s.actions if a[0]=='spawn'],[('spawn','bridge'),('spawn','gateway'),('spawn','tunnel')])
        self.assertTrue(s.ready);self.assertTrue(s.main['State']['Running'])
    def test_cold_bridge_retries_transient_ssd_visibility(self):
        m,s=self.manager(False);original=Path.is_file;checks=[]
        def visible(path):
            if str(path)==self.cfg['bridge_script']:
                checks.append(True)
                if len(checks)<3:return False
            return original(path)
        with patch.object(Path,'is_file',visible):m.ensure_python_service('bridge')
        self.assertEqual(len(checks),3);self.assertEqual(s.actions,[('spawn','bridge')])
    def test_manual_relative_bridge_uses_cwd_and_is_adopted_without_spawn(self):
        m,s=self.manager();pid=s.candidates('bridge')[0]
        s.procs[pid]['command']='python3 -u hermes_bridge.py'
        s.cwd=lambda queried:Path(self.cfg['bridge_script']).parent
        self.assertTrue(m.status()['services']['bridge']['healthy'])
        m.ensure_python_service('bridge');m.ensure_python_service('bridge')
        self.assertEqual(m.state['services']['bridge']['pid'],pid)
        self.assertFalse(m.state['services']['bridge']['managed'])
        self.assertFalse(any(a[0]=='spawn' for a in s.actions))
    def test_manual_cwd_hidden_requires_exact_saved_identity(self):
        m,s=self.manager();pid=s.candidates('bridge')[0];p=s.procs[pid]
        p['command']='python3 hermes_bridge.py';s.cwd=lambda queried:None
        m.state['services']['bridge']={'pid':pid,'fingerprint':p['fingerprint'],'managed':False}
        self.assertEqual(m.discover('bridge')['pid'],pid)
        m.ensure_python_service('bridge');self.assertEqual(s.actions,[])
        m.state['services']['bridge']['fingerprint']='stale'
        with self.assertRaises(services.SafeError):m.ensure_python_service('bridge')
        with self.assertRaises(services.SafeError):m.stop_service('bridge')
        self.assertEqual(s.actions,[])
        status=m.status()['services']['bridge']
        self.assertIsNone(status['running']);self.assertTrue(status['listener_present'])
        output=StringIO()
        with redirect_stdout(output):services.display({'services':{'bridge':status}})
        self.assertIn('port aktif',output.getvalue());self.assertNotIn('bridge: mati',output.getvalue())
    def test_wrong_directory_and_script_substring_never_adopted_or_signalled(self):
        m,s=self.manager();pid=s.candidates('bridge')[0];p=s.procs[pid]
        for command in ('python3 hermes_bridge.py','python3 attacker.py '+self.cfg['bridge_script'],
                        'python3 -c "print(\''+self.cfg['bridge_script']+'\')"'):
            p['command']=command
            with self.assertRaises(services.SafeError):m.ensure_python_service('bridge')
            with self.assertRaises(services.SafeError):m.stop_service('bridge')
        self.assertEqual(s.actions,[])
    def test_python_process_metadata_always_uses_unlimited_ps_width(self):
        system=services.System();calls=[]
        def run(args,timeout=20):
            calls.append(args)
            output=(str(services.os.getuid())+' Wed Nov 25 18:07:58 2026 /usr/bin/python3 hermes_bridge.py\n'
                    if args[-1]=='uid=,lstart=,command=' else '/usr/bin/python3\n')
            return SimpleNamespace(returncode=0,stdout=output)
        with patch.object(system,'run',side_effect=run):
            first=system.process(3516);second=system.process(3516)
        self.assertEqual(first['fingerprint'],second['fingerprint'])
        self.assertTrue(all(args[:2]==['ps','-ww'] for args in calls))
    def test_ps_identity_environment_is_fixed_without_changing_service_environment(self):
        system=services.System()
        with patch.dict(services.os.environ,{'TZ':'UTC','LC_ALL':'id_ID.UTF-8'}):
            with patch.object(services.subprocess,'run',return_value=SimpleNamespace(returncode=0,stdout='')) as run:
                system.run(['ps','-ww','-p','3516','-o','lstart='])
                self.assertEqual(run.call_args.kwargs['env']['TZ'],'Asia/Jakarta')
                self.assertEqual(run.call_args.kwargs['env']['LC_ALL'],'C')
                system.run(['docker','info'])
                self.assertEqual(run.call_args.kwargs['env']['TZ'],'UTC')
    def test_transient_cloudflare_error_uses_verified_probe(self):
        system=services.System();url='https://new-example.trycloudflare.com/ask'
        error=services.urllib.error.HTTPError(url,530,'Transient',{},StringIO('edge error'))
        with patch.object(services.urllib.request,'urlopen',side_effect=error),patch.object(system,'quick_tunnel_dns_probe',return_value=(404,b'{}')) as direct:
            self.assertEqual(system.http(url),(404,b'{}'));direct.assert_called_once_with(url,None)
        error=services.urllib.error.HTTPError(url,403,'Denied',{},StringIO('denied'))
        with patch.object(services.urllib.request,'urlopen',side_effect=error),patch.object(system,'quick_tunnel_dns_probe') as direct:
            self.assertEqual(system.http(url)[0],403);direct.assert_not_called()

    def test_isolation_retries_transient_but_never_accepts_exposure(self):
        m,s=self.manager();original=s.http;attempts=[]
        def transient(url,data=None):
            if url.endswith('/rest/credentials'):
                attempts.append(url)
                if len(attempts)==1:return 530,b''
            return original(url,data)
        s.http=transient
        m.validate_public_isolation('https://example.trycloudflare.com')
        self.assertGreaterEqual(len(attempts),2)
        for code in [200,401,403]:
            s.http=lambda url,data=None:(code,b'')
            with self.assertRaises(services.SafeError):m.validate_public_isolation('https://example.trycloudflare.com')
        s.http=lambda url,data=None:(530,b'')
        with self.assertRaises(services.SafeError):m.validate_public_isolation('https://example.trycloudflare.com')

    def test_dns_fallback_uses_verified_hostname_and_only_public_probe_addresses(self):
        system=services.System();host='new-example.trycloudflare.com'
        response=MagicMock();response.read.return_value=json.dumps({'Status':0,'Answer':[{'type':1,'data':'104.16.123.96'}]}).encode()
        opener=MagicMock();opener.__enter__.return_value=response
        connection=MagicMock();connection.getresponse.return_value.status=401;connection.getresponse.return_value.read.return_value=b'{}'
        with patch.object(services.urllib.request,'urlopen',return_value=opener),patch.object(services.socket,'create_connection') as connect,patch.object(services.http.client,'HTTPSConnection',return_value=connection) as https:
            self.assertEqual(system.quick_tunnel_dns_probe('https://'+host+'/webhook/vistra-register',b'{}')[0],401)
            https.assert_called_once_with(host,timeout=4)
            self.assertEqual(connection._context.wrap_socket.call_args.kwargs['server_hostname'],host)
            connect.assert_called_once_with(('104.16.123.96',443),timeout=4)
        for url,data in [('https://example.com/ask',None),('http://'+host+'/ask',None),('https://'+host+'/other',None),('https://'+host+'/ask',b'{"secret":"fixture"}')]:
            with patch.object(services.urllib.request,'urlopen') as opener:
                self.assertEqual(system.quick_tunnel_dns_probe(url,data),(0,b''));opener.assert_not_called()
        response.read.return_value=json.dumps({'Status':0,'Answer':[{'type':1,'data':'127.0.0.1'}]}).encode()
        opener=MagicMock();opener.__enter__.return_value=response
        with patch.object(services.urllib.request,'urlopen',return_value=opener),patch.object(services.socket,'create_connection') as connect:
            self.assertEqual(system.quick_tunnel_dns_probe('https://'+host+'/ask'),(0,b''));connect.assert_not_called()
    def test_signed_probe_uses_same_tls_fallback_on_cold_dns(self):
        system=services.System()
        hostname='new-example.trycloudflare.com'
        url='https://'+hostname+urls.REGISTER_ROUTE
        response=MagicMock()
        response.__enter__.return_value.read.return_value=json.dumps({'Status':0,'Answer':[{'type':1,'data':'104.16.123.96'}]}).encode()
        normal=MagicMock()
        normal.request.side_effect=services.socket.gaierror
        direct=MagicMock()
        direct.getresponse.return_value.status=422
        direct.getresponse.return_value.read.return_value=b'{"status":"invalid_event"}'
        headers={'X-VISTRA-Signature':'synthetic'}
        with patch.object(services.urllib.request,'urlopen',return_value=response),patch.object(services.socket,'create_connection'),patch.object(services.http.client,'HTTPSConnection',side_effect=[normal,direct]):
            self.assertEqual(system.signed_webhook_probe(url,b'{}',headers),(422,b'{"status":"invalid_event"}'))
        direct._context.wrap_socket.assert_called_once()
        self.assertEqual(direct._context.wrap_socket.call_args.kwargs['server_hostname'],hostname)
        direct.request.assert_called_once_with('POST',urls.REGISTER_ROUTE,body=b'{}',headers=headers)
    def test_unverifiable_bridge_blocks_stop_before_tunnel_is_stopped(self):
        m,s=self.manager();pid=s.candidates('bridge')[0]
        s.procs[pid]['command']='python3 foreign.py'
        with self.assertRaises(services.SafeError):m.stop()
        self.assertEqual(s.actions,[]);self.assertTrue(s.candidates('tunnel'))
    def test_stop_adopted_terminal_bridge_signals_only_verified_pid(self):
        system=services.System();record={'pid':3516,'fingerprint':'trusted','managed':False}
        with patch.object(system,'process',return_value={'fingerprint':'trusted'}),patch('os.kill') as kill,patch('os.killpg') as group:
            system.terminate(record)
            kill.assert_called_once_with(3516,services.signal.SIGTERM);group.assert_not_called()
    def test_busy_bridge_still_reported_running_with_unconfirmed_http(self):
        m,s=self.manager();original=s.http
        s.http=lambda url,data=None:(0,b'') if ':8787/' in url else original(url,data)
        result=m.status()['services']['bridge']
        self.assertTrue(result['running']);self.assertFalse(result['healthy'])
        output=StringIO()
        with redirect_stdout(output):services.display({'services':{'bridge':result}})
        self.assertIn('bridge: aktif',output.getvalue());self.assertIn('HTTP belum terkonfirmasi',output.getvalue())
    def test_duplicate_and_foreign_ports_refused(self):
        m,s=self.manager();s.add('bridge')
        with self.assertRaises(services.SafeError):m.start()
        m,s=self.manager();pid=s.candidates('bridge')[0];s.procs[pid]['command']='python3 unrelated.py'
        with self.assertRaises(services.SafeError):m.discover('bridge')
        m,s=self.manager();pid=s.candidates('gateway')[0]
        s.procs[pid]['command']='python3 tools/register_gateway.py --config secrets/register-production/register-gateway.json'
        s.cwd=lambda pid:self.root/'other-project'
        with self.assertRaises(services.SafeError):m.discover('gateway')
    def test_public_n8n_binding_and_wrong_tunnel_origin_refused(self):
        m,s=self.manager();s.main['HostConfig']['PortBindings']['5678/tcp'][0]['HostIp']='0.0.0.0'
        with self.assertRaises(services.SafeError):m.start()
        m,s=self.manager();s.origin='http://127.0.0.1:5678'
        with self.assertRaises(services.SafeError):m.tunnel_info()
    def test_dry_run_does_not_write_state_or_change_processes(self):
        m,s=self.manager();before=set(s.procs);m.start(True);m.stop(True)
        self.assertEqual(before,set(s.procs));self.assertEqual(s.actions,[]);self.assertFalse((self.runtime/'state.json').exists())
    def test_shutdown_order_and_keep_other_docker_workloads(self):
        m,s=self.manager();s.other_containers=['unrelated-container']
        with redirect_stdout(StringIO()):m.stop()
        self.assertEqual([a for a in s.actions if a[0]=='terminate'],[('terminate','tunnel'),('terminate','gateway'),('terminate','bridge')])
        self.assertTrue(s.ready);self.assertFalse(s.main['State']['Running'])
    def test_pending_work_blocks_lower_service_shutdown(self):
        m,s=self.manager();m.activity=lambda:{'queued':1}
        with self.assertRaises(services.SafeError):m.stop(drain_seconds=1)
        self.assertTrue(s.candidates('gateway'));self.assertTrue(s.candidates('bridge'));self.assertTrue(s.main['State']['Running'])
    def test_changed_url_prepares_only_local_candidate(self):
        m,s=self.manager();old=(self.root/'secrets/register-production/connection.local.json').read_bytes();s.hostname='new-url.trycloudflare.com'
        result=m.start();self.assertTrue(result['hosting_update_pending'])
        self.assertEqual(old,(self.root/'secrets/register-production/connection.local.json').read_bytes())
    def test_restart_syncs_hosting_once_for_new_url_when_configured(self):
        m,s=self.manager()
        m.config['auto_update_hosting']=True
        m.stop()
        s.hostname='new-url.trycloudflare.com'

        def apply(root,runtime,manager):
            services.private_json(runtime/'hosting-applied.json',{'webhook_url':manager.tunnel_info()+urls.REGISTER_ROUTE})
            return {'updated':True}

        with patch.object(urls,'apply_update',side_effect=apply) as update:
            self.assertTrue(m.start(sync_hosting=False)['hosting_update_pending'])
            update.assert_not_called()
            self.assertTrue(m.start()['hosting_changed'])
            self.assertFalse(m.start()['hosting_update_pending'])
            update.assert_called_once()
    def test_operation_lock_and_pid_reuse_guard(self):
        with services.lifecycle_lock(self.runtime):
            with self.assertRaises(services.SafeError):
                with services.lifecycle_lock(self.runtime):pass
        real=services.System()
        with patch.object(real,'process',return_value={'fingerprint':'different'}),patch('os.kill') as kill:
            with self.assertRaises(services.SafeError):real.terminate({'pid':123,'fingerprint':'original'})
            kill.assert_not_called()
    def test_hermes_tools_and_running_backup_block_start(self):
        m,s=self.manager(False);Path(self.cfg['hermes_config']).write_text('platform_toolsets:\n  cli: [terminal]\n')
        with self.assertRaises(services.SafeError):m.start()
    def test_named_config_cannot_publish_dashboard(self):
        m,s=self.manager(False);cfg=self.root/'named.yml'
        m.config['tunnel']={'mode':'named','metrics':'127.0.0.1:20241','config_file':str(cfg),'public_base_url':'https://hooks.example.invalid'}
        text='tunnel: fixture\ncredentials-file: /private/fixture.json\ningress:\n  - hostname: hooks.example.invalid\n    path: ^/webhook/vistra-register$\n    service: http://127.0.0.1:8790\n  - service: http_status:404\n'
        cfg.write_text(text);m.validate_named_config(cfg)
        cfg.write_text(text.replace('127.0.0.1:8790','127.0.0.1:5678'))
        with self.assertRaises(services.SafeError):m.start()
        self.assertFalse(s.candidates('tunnel'))
    def test_execution_review_never_returns_stored_payload(self):
        m,s=self.manager();directory=Path(self.cfg['n8n_data']);directory.mkdir()
        with sqlite3.connect(directory/'database.sqlite') as db:
            db.executescript('''
                CREATE TABLE workflow_entity(id TEXT,name TEXT,active INTEGER,settings TEXT,activeVersionId TEXT);
                CREATE TABLE workflow_history(workflowId TEXT,versionId TEXT);
                CREATE TABLE workflow_published_version(workflowId TEXT,publishedVersionId TEXT);
                CREATE TABLE execution_entity(id INTEGER,workflowId TEXT,mode TEXT,deletedAt TEXT);
                CREATE TABLE execution_data(payload TEXT);
            ''')
            for stage, workflow_id in enumerate(services.VISTRA_WORKFLOWS, 1):
                version = f'published-{stage}'
                db.execute('INSERT INTO workflow_entity VALUES(?,?,?,?,?)',(workflow_id,f'Tahap {stage}',1,'{}',version))
                db.execute('INSERT INTO workflow_history VALUES(?,?)',(workflow_id,version))
                db.execute('INSERT INTO workflow_published_version VALUES(?,?)',(workflow_id,version))
            workflow_id = services.VISTRA_WORKFLOWS[0]
            db.executemany('INSERT INTO execution_entity VALUES(?,?,?,?)',[
                (197,workflow_id,'webhook',None), (198,workflow_id,'manual',None),
                (199,workflow_id,'webhook','deleted'),
            ])
            db.execute('INSERT INTO execution_data VALUES(?)',('SYNTHETIC_SECRET_SENTINEL',))
        container={'Config':{'Env':['EXECUTIONS_DATA_SAVE_ON_ERROR=all','EXECUTIONS_DATA_PRUNE=false']}}
        result=m.execution_audit(container)
        self.assertTrue(result['production_history_enabled'])
        self.assertEqual(result['stored_payload_count'],1)
        self.assertEqual(result['global_prune'],'false')
        self.assertEqual(result['workflows'][workflow_id]['last_production_execution_id'],197)
        self.assertNotIn('SYNTHETIC_SECRET_SENTINEL',json.dumps(result))
        with sqlite3.connect(directory/'database.sqlite') as db:
            db.execute('UPDATE workflow_entity SET settings=? WHERE id=?',
                       (json.dumps({'saveDataSuccessExecution':'none'}),workflow_id))
        self.assertFalse(m.execution_audit(container)['production_history_enabled'])
        with sqlite3.connect(directory/'database.sqlite') as db:
            db.execute("UPDATE workflow_entity SET settings='{}' WHERE id=?",(workflow_id,))
            db.execute('DELETE FROM workflow_published_version WHERE workflowId=?',(workflow_id,))
        self.assertFalse(m.execution_audit(container)['production_history_enabled'])
    def test_complete_shutdown_stops_desktop_when_unshared(self):
        m,s=self.manager();result=m.stop()
        self.assertTrue(result['stopped']);self.assertFalse(s.ready)
        self.assertFalse(s.candidates('bridge'))
        m,s=self.manager();s.backup['State']['Running']=True
        with self.assertRaises(services.SafeError):m.start()


class URLUpdateTests(unittest.TestCase):
    protected = ('backend/api.php','backend/php/register_webhook.php','backend/php/config.php')

    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.root=Path(self.t.name);self.runtime=self.root/'secrets/lifecycle';self.runtime.mkdir(parents=True)
        (self.root/'backend/php').mkdir(parents=True)
        for name in self.protected:(self.root/name).write_bytes(('local fixture '+name).encode())
        self.secret='synthetic-key-used-only-in-tests'
        self.old=("<?php return ['enabled'=>true,'url'=>'https://old.trycloudflare.com/webhook/vistra-register','secret'=>'%s'];"%self.secret).encode()
        self.files={n:('hosting fixture '+n).encode() for n in self.protected};self.files[urls.TARGET]=self.old
        self.ftp=FakeFTP(self.files)
        p=self.root/'secrets/register-production';p.mkdir()
        self.cfg=p/'register-gateway.json';self.cfg.write_text(json.dumps({'inbound_key':self.secret}))
        (p/'connection.local.json').write_text(json.dumps({'webhook_url':'https://old.trycloudflare.com/webhook/vistra-register'}))
        self.m=SimpleNamespace(tunnel_info=lambda:'https://new.trycloudflare.com',sys=SimpleNamespace(http=lambda url,data=None:(401 if data else 404,b'')),path=lambda value:self.cfg,config={'gateway_config':'unused'})
        verification = patch.object(urls, 'verify_webhook', return_value=True)
        self.verify = verification.start()
        self.addCleanup(verification.stop)
        urls.prepare_update(self.root,self.runtime,'https://new.trycloudflare.com')
    def tearDown(self):self.t.cleanup()
    def apply(self):
        with patch.object(host,'connect',return_value=self.ftp),redirect_stdout(StringIO()):return urls.apply_update(self.root,self.runtime,self.m)
    def test_url_only_update_backs_up_target_despite_different_hosting_files(self):
        with patch.object(host, 'read', wraps=host.read) as read:
            result = self.apply()
        self.assertTrue(result['updated'])
        self.assertTrue(all(call.args[1] == urls.TARGET or '/.vistra-stage-' in call.args[1] for call in read.call_args_list))
        self.assertEqual((Path(result['backup_directory'])/urls.TARGET).read_bytes(), self.old)
        for name in self.protected:self.assertEqual(self.files[name],self.ftp.files[name])
        self.assertIn(self.secret.encode(),self.ftp.files[urls.TARGET]);self.assertIn(b'new.trycloudflare.com',self.ftp.files[urls.TARGET])
        self.assertEqual(len(list((self.runtime/'hosting-backups').glob('*/manifest.json'))),1)
        self.assertFalse(self.apply()['updated'])
        self.assertEqual(len(self.ftp.writes), 1)
    def test_stale_live_url_and_mismatched_key_rejected(self):
        self.m.tunnel_info=lambda:'https://different.trycloudflare.com'
        with self.assertRaises(services.SafeError):self.apply()
        self.assertEqual(self.ftp.writes,[])
        with self.assertRaises(ValueError):urls.replacement(self.old,'https://new.trycloudflare.com/webhook/vistra-register','wrong-key')
    def test_production_invitation_url_rolls_forward_with_registration(self):
        registration_url=host.DOMAIN+'/#daftar-karyawan'
        invite_key='synthetic-invitation-key-for-tests'
        self.cfg.write_text(json.dumps({'inbound_key':self.secret,'invitation_enabled':True,
            'invitation_registration_url':registration_url,'invitation_inbound_key':invite_key}))
        previous=("<?php return ['enabled'=>true,'gateway_url'=>'https://old.trycloudflare.com"
            +urls.INVITATION_ROUTE+"','secret'=>'"+invite_key+"','registration_url'=>'"+registration_url+"'];").encode()
        self.ftp.files[urls.INVITATION_TARGET]=previous
        self.assertTrue(self.apply()['updated'])
        self.assertEqual(self.ftp.files[urls.INVITATION_TARGET],previous.replace(b'old.trycloudflare.com',b'new.trycloudflare.com'))
        self.verify.assert_called_with(self.m,'https://new.trycloudflare.com'+urls.INVITATION_ROUTE, invite_key)
        self.assertFalse(urls.prepare_update(self.root,self.runtime,'https://new.trycloudflare.com',urls.hosting_targets(self.m))['hosting_update_required'])
    def test_failed_verification_rolls_back_only_url_settings(self):
        self.verify.side_effect = [None,services.SafeError('verifikasi gagal')]
        with self.assertRaises(services.SafeError):self.apply()
        self.assertEqual(self.ftp.files[urls.TARGET],self.old)
        for name in self.protected:self.assertEqual(self.files[name],self.ftp.files[name])
    def test_failed_signed_preflight_leaves_hosting_untouched(self):
        self.verify.side_effect=services.SafeError('verifikasi gagal')
        with self.assertRaises(services.SafeError):self.apply()
        self.assertEqual(self.ftp.writes,[])


if __name__=='__main__':unittest.main()
