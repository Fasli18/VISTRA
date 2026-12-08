#!/usr/bin/env python3
"""Mac lifecycle controller for VISTRA's existing services."""
import argparse
from contextlib import contextmanager
import fcntl
import hashlib
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT/'secrets/lifecycle'
GATEWAY_CONFIGS = {'gateway':'gateway_config', 'local_gateway':'local_gateway_config'}
PORTS = {'bridge':8787, 'gateway':8790, 'local_gateway':8791}
ORIGIN = 'http://127.0.0.1:8790'
PUBLIC_ISOLATION_PATHS = ('/', '/ask', '/rest/credentials', '/rest/workflows', '/healthz', '/metrics', '/webhook/vistra-evaluation')
TRANSIENT_HTTP = (0, 502, 503, 504, 530)
EXECUTION_SETTINGS = {
    'saveDataSuccessExecution': 'EXECUTIONS_DATA_SAVE_ON_SUCCESS',
    'saveDataErrorExecution': 'EXECUTIONS_DATA_SAVE_ON_ERROR',
}
VISTRA_WORKFLOWS = (
    '2cac41cd-0f7d-40d8-9c6a-82ff7e43129e',
    'b46e03a9-781f-4bc6-ae99-0be03741c802',
    'd627932e-05f6-4cf3-a5b5-4a440e90e3e0',
    'vistra-reminders-v4',
)


class SafeError(Exception):
    """Only fixed, non-sensitive messages are shown to users."""


def read_json(path, default=None):
    if not path.exists(): return {} if default is None else default
    return json.loads(path.read_text())


def private_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if path.is_symlink(): raise SafeError('File runtime berupa symlink; operasi ditolak.')
    temp=path.with_name(path.name+'.tmp')
    if temp.is_symlink(): raise SafeError('File sementara tidak aman.')
    fd=os.open(str(temp),os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
    with os.fdopen(fd,'w') as file: json.dump(value,file,indent=2);file.write('\n')
    os.chmod(temp,0o600);os.replace(temp,path)


@contextmanager
def lifecycle_lock(directory):
    directory.mkdir(parents=True,exist_ok=True,mode=0o700)
    path=directory/'operation.lock'
    if path.is_symlink(): raise SafeError('Lock runtime tidak aman.')
    with path.open('a') as lock:
        os.chmod(path,0o600)
        try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError: raise SafeError('Perintah start/stop lain sedang berjalan.') from None
        try: yield
        finally: fcntl.flock(lock,fcntl.LOCK_UN)


class System:
    def run(self,args,timeout=20):
        environment=os.environ.copy()
        if Path(args[0]).name=='ps':
            # lstart is formatted in the caller's timezone. Keep the original
            # Jakarta identity format so existing trusted records remain valid.
            # Do not propagate this override to Hermes, Docker, or cloudflared.
            environment.update(LC_ALL='C',TZ='Asia/Jakarta')
        return subprocess.run(args,capture_output=True,text=True,timeout=timeout,env=environment)
    def command(self,args,timeout=20):
        result=self.run(args,timeout)
        if result.returncode: raise SafeError('Perintah layanan gagal; nilai rahasia tidak ditampilkan.')
        return result.stdout
    def docker_ready(self): return self.run(['docker','info','--format','{{.ServerVersion}}']).returncode==0
    def inspect(self,name):
        r=self.run(['docker','inspect',name])
        return json.loads(r.stdout)[0] if r.returncode==0 else None
    def process(self,pid):
        # Terminal width must never change identity or hide the script argument.
        r=self.run(['ps','-ww','-p',str(pid),'-o','uid=,lstart=,command='])
        parts=r.stdout.strip().split(None,6)
        if r.returncode or len(parts)!=7 or int(parts[0])!=os.getuid(): return None
        comm=self.run(['ps','-ww','-p',str(pid),'-o','comm=']).stdout.strip()
        return {'pid':int(pid),'fingerprint':hashlib.sha256(r.stdout.strip().encode()).hexdigest(),'command':parts[6], 'comm':Path(comm).name}
    def candidates(self,name):
        pattern={'bridge':'hermes_bridge.py','gateway':'register_gateway.py','local_gateway':'register_gateway.py','tunnel':'cloudflared'}[name]
        r=self.run(['pgrep','-f' if name!='tunnel' else '-x',pattern])
        return [int(x) for x in r.stdout.split() if x.isdigit() and int(x)!=os.getpid()]
    def cwd(self,pid):
        r=self.run(['lsof','-a','-p',str(pid),'-d','cwd','-Fn'])
        paths=[line[1:] for line in r.stdout.splitlines() if line.startswith('n/')]
        return Path(paths[0]) if len(paths)==1 else None
    def listeners(self,port):
        r=self.run(['lsof','-nP','-a','-iTCP:'+str(port),'-sTCP:LISTEN','-Fpn'])
        rows=[];pid=None
        for line in r.stdout.splitlines():
            if line.startswith('p'): pid=int(line[1:])
            elif line.startswith('n') and pid: rows.append((pid,line[1:]))
        return rows
    def http(self,url,data=None):
        req=urllib.request.Request(url,data=data,headers={'Content-Type':'application/json'} if data is not None else {})
        try:
            with urllib.request.urlopen(req,timeout=4) as r:return r.status,r.read(262144)
        except urllib.error.HTTPError as e:
            code,body=e.code,e.read(4096)
            if code in TRANSIENT_HTTP:
                # Fresh Quick URLs can have inconsistent DNS/edge responses.
                # The fallback allows only fixed probes and still verifies TLS.
                direct=self.quick_tunnel_dns_probe(url,data)
                if direct[0]:return direct
            return code,body
        except urllib.error.URLError as e:
            if isinstance(e.reason,socket.gaierror):return self.quick_tunnel_dns_probe(url,data)
            return 0,b''
        except Exception:return 0,b''
    def signed_webhook_probe(self,url,data,headers):
        target=urlsplit(url)
        connection=http.client.HTTPSConnection(target.hostname,port=target.port or 443,timeout=4)
        try:
            connection.request('POST',target.path,body=data,headers=headers)
            response=connection.getresponse()
            result=response.status,response.read(4096)
        except (OSError,http.client.HTTPException):
            result=0,b''
        finally:
            connection.close()
        if result[0] in TRANSIENT_HTTP:
            direct=self.quick_tunnel_dns_probe(url,data,headers)
            if direct[0]:return direct
        return result
    def quick_tunnel_dns_probe(self,url,data=None,headers=None):
        """Read-only public probes when local DNS caches a new Quick URL's NXDOMAIN.

        Resolve only Quick hostnames, use public addresses, and keep normal TLS
        certificate/hostname verification. No hosts-file or system DNS changes.
        """
        target=urlsplit(url);host=target.hostname or ''
        if target.scheme!='https' or target.port not in (None,443) or target.username or target.password or not re.fullmatch(r'[a-z0-9-]+\.trycloudflare\.com',host):return 0,b''
        webhook_paths=('/webhook/vistra-register','/webhook/vistra-invite-pegawai')
        if target.path not in webhook_paths+PUBLIC_ISOLATION_PATHS or target.query or target.fragment or data not in (None,b'{}'):return 0,b''
        if headers and (target.path not in webhook_paths or data!=b'{}'):return 0,b''
        connection=None
        try:
            req=urllib.request.Request('https://cloudflare-dns.com/dns-query?name='+host+'&type=A',headers={'Accept':'application/dns-json'})
            with urllib.request.urlopen(req,timeout=4) as response:answer=json.loads(response.read(16384))
            if answer.get('Status')!=0:return 0,b''
            addresses=[row['data'] for row in answer.get('Answer',[]) if row.get('type')==1 and ipaddress.IPv4Address(row['data']).is_global]
            if not addresses:return 0,b''
            # HTTPSConnection supplies a certificate-verifying SSL context. Only
            # the TCP destination changes; SNI and certificate checks use host.
            connection=http.client.HTTPSConnection(host,timeout=4)
            raw=socket.create_connection((addresses[0],443),timeout=4)
            try:connection.sock=connection._context.wrap_socket(raw,server_hostname=host)
            except Exception:raw.close();raise
            connection.request('POST' if data is not None else 'GET',target.path,body=data,
                headers=headers or ({'Content-Type':'application/json'} if data is not None else {}))
            response=connection.getresponse();return response.status,response.read(262144)
        except Exception:return 0,b''
        finally:
            if connection:connection.close()
    def spawn(self,args,cwd,log):
        log.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        if log.is_symlink():raise SafeError('Log berupa symlink; operasi ditolak.')
        fd=os.open(str(log),os.O_WRONLY|os.O_CREAT|os.O_APPEND,0o600);os.chmod(log,0o600)
        environment=os.environ.copy()
        if Path(args[0]).name=='cloudflared':
            # A global token must not switch a reviewed local tunnel to remote-managed routing.
            environment={k:v for k,v in environment.items() if not k.startswith('TUNNEL_')}
        with os.fdopen(fd,'ab') as output:
            p=subprocess.Popen(args,cwd=str(cwd),stdout=output,stderr=output,stdin=subprocess.DEVNULL,start_new_session=True,env=environment)
        return p.pid
    def terminate(self,record):
        now=self.process(record['pid'])
        if not now:return
        if now['fingerprint']!=record['fingerprint']:raise SafeError('PID telah berubah; proses tidak dihentikan.')
        # Never signal a terminal's process group when adopting legacy services.
        if record.get('managed') and os.getpgid(record['pid'])==record['pid']:
            os.killpg(record['pid'],signal.SIGTERM)
        else:os.kill(record['pid'],signal.SIGTERM)
    def sleep(self,seconds):time.sleep(seconds)
    def now(self):return time.monotonic()


class Supervisor:
    def __init__(self,config,system=None,runtime=RUNTIME,root=ROOT):
        self.config=config;self.sys=system or System();self.runtime=runtime;self.root=root
        self.state=read_json(runtime/'state.json',{'services':{}})
        self.state.setdefault('services',{})
    def path(self,value):
        p=Path(value).expanduser();return p if p.is_absolute() else self.root/p
    def save(self):private_json(self.runtime/'state.json',self.state)
    def gateway_names(self):
        return [name for name,key in GATEWAY_CONFIGS.items() if self.config.get(key)]
    def matches(self,name,p):
        if not p:return False
        cmd=p['command'];comm=p['comm'].lower()
        if name=='tunnel':
            if 'cloudflared' not in comm:return False
            if self.config['tunnel'].get('mode','quick')=='named':return str(self.path(self.config['tunnel']['config_file'])) in cmd
            return bool(re.search(r'--url(?:=|\s+)http://127\.0\.0\.1:8790(?:\s|$)',cmd))
        if 'python' not in comm:return False
        if name in GATEWAY_CONFIGS:
            script=str(self.root/'tools/register_gateway.py')
            cfg=self.path(self.config[GATEWAY_CONFIGS[name]])
            relative=str(cfg.relative_to(self.root)) if self.root in cfg.parents else str(cfg)
            same_cwd=self.sys.cwd(p['pid'])==self.root if script not in cmd or str(cfg) not in cmd else True
            script_ok=script in cmd or ('tools/register_gateway.py' in cmd and same_cwd)
            config_ok=str(cfg) in cmd or (relative in cmd and same_cwd)
            port=re.search(r'--port(?:=|\s+)(\d+)(?:\s|$)',cmd)
            return script_ok and config_ok and (int(port[1]) if port else 8790)==PORTS[name]
        # Match the actual Python script argument, not a substring in -c or another script.
        invocation=re.fullmatch(r'\S*python(?:\d+(?:\.\d+)*)?(?:\s+-(?:u|B|I|E|s))*\s+(.+)',cmd,re.I)
        if not invocation:return False
        argument=invocation[1]
        script=self.path(self.config['bridge_script']).resolve()
        candidate=Path(argument)
        if candidate.is_absolute():return candidate.resolve()==script
        if candidate.name!='hermes_bridge.py':return False
        cwd=self.sys.cwd(p['pid'])
        if cwd is not None:return (cwd/argument).resolve()==script
        # macOS privacy can hide cwd for a Terminal-owned process. Only a previously
        # trusted exact PID + start/command fingerprint can replace that evidence.
        for record in (self.state['services'].get('bridge',{}),self.config.get('legacy_bridge_identity',{})):
            if p['pid']==record.get('pid') and p['fingerprint']==record.get('fingerprint'):return True
        return False
    def discover(self,name):
        ids=set(self.sys.candidates(name));port=PORTS.get(name)
        listeners=self.sys.listeners(port) if port else []
        if listeners:
            if any(not (address.startswith('127.0.0.1:') or address.startswith('[::1]:')) for _,address in listeners):
                raise SafeError('Port layanan tidak dibatasi ke localhost.')
            ids.update(pid for pid,_ in listeners)
        found=[p for pid in ids if (p:=self.sys.process(pid)) and self.matches(name,p)]
        if len(found)>1:raise SafeError('Proses VISTRA duplikat terdeteksi; periksa status sebelum melanjutkan.')
        if listeners and (not found or any(pid!=found[0]['pid'] for pid,_ in listeners)):
            raise SafeError('Port dipakai proses yang identitasnya tidak cocok; tidak ditimpa.')
        return found[0] if found else None
    def bridge_tools_disabled(self):
        path=self.path(self.config['hermes_config'])
        if not path.is_file():return False
        text=path.read_text();blocks=re.findall(r'^platform_toolsets:\s*\n((?:[ \t]+[^\n]*\n|\s*\n)*)',text,re.M)
        return bool(blocks and re.search(r'^\s+cli:\s*\[\s*\]\s*(?:#.*)?$',blocks[-1],re.M))
    def probe(self,name):
        if name=='bridge':return self.sys.http('http://127.0.0.1:8787/ask',b'{}')[0]==400
        if name in GATEWAY_CONFIGS:return self.sys.http(f'http://127.0.0.1:{PORTS[name]}/webhook/vistra-register',b'{}')[0]==401
        return False
    def wait(self,condition,message,seconds=45):
        deadline=self.sys.now()+seconds
        while self.sys.now()<deadline:
            if condition():return
            self.sys.sleep(.5)
        raise SafeError(message)
    def check_main(self,container):
        if not container:raise SafeError('Container n8n utama tidak ditemukan; tidak dibuat ulang otomatis.')
        ports=container['HostConfig'].get('PortBindings') or {}
        if ports!={'5678/tcp':[{'HostIp':'127.0.0.1','HostPort':'5678'}]}:raise SafeError('Binding container utama tidak sesuai localhost 5678.')
        data=str(self.path(self.config['n8n_data']))
        if not any(m['Source']==data and m['Destination']=='/home/node/.n8n' for m in container.get('Mounts',[])):
            raise SafeError('Direktori data n8n tidak cocok; startup ditolak.')
    def protect_backups(self,dry=False):
        for name in self.config.get('backup_containers',[]):
            c=self.sys.inspect(name)
            if not c:continue
            if c['State']['Running']:raise SafeError('Container cadangan berjalan; jangan jalankan dua n8n pada data yang sama.')
            if not any(m['Source']==str(self.path(self.config['n8n_data'])) for m in c.get('Mounts',[])):
                raise SafeError('Mount container cadangan tidak cocok; tidak diubah.')
            policy=c['HostConfig']['RestartPolicy']['Name']
            if policy!='no' and not dry:
                old=self.state.setdefault('backup_restart_before',{});old.setdefault(name,policy);self.save()
                self.sys.command(['docker','update','--restart=no',name])
    def ensure_python_service(self,name):
        if name=='local_gateway':
            local=self.path(self.config['local_gateway_config']).resolve().parent
            production=self.path(self.config['gateway_config']).resolve().parent
            if local==production:raise SafeError('Gateway localhost dan tunnel memerlukan penyimpanan antrean terpisah.')
        p=self.discover(name)
        if p:
            old=self.state['services'].get(name,{})
            self.state['services'][name]={'pid':p['pid'],'fingerprint':p['fingerprint'],'managed':old.get('fingerprint')==p['fingerprint'] and old.get('managed',False)}
        else:
            if name=='bridge':
                script=self.path(self.config['bridge_script']);cwd=script.parent
                # Removable storage can take a moment to become accessible after
                # Desktop startup. Retry briefly instead of leaving a cold start
                # half-finished on a transient failed stat().
                self.wait(script.is_file,'Hermes Bridge belum dapat diakses; pastikan SSD terpasang dan izin file tersedia.',15)
                if not self.bridge_tools_disabled():raise SafeError('CLI tools Hermes belum terverifikasi nonaktif; bridge tidak dijalankan.')
                args=[sys.executable,str(script)]
            else:
                cfg=self.path(self.config[GATEWAY_CONFIGS[name]])
                if not cfg.is_file():raise SafeError('Konfigurasi gateway privat tidak ditemukan.')
                args=[sys.executable,str(self.root/'tools/register_gateway.py'),'--config',str(cfg)];cwd=self.root
                if name=='local_gateway':args+=['--port',str(PORTS[name])]
            pid=self.sys.spawn(args,cwd,self.runtime/'logs'/(name+'.log'))
            self.wait(lambda:self.sys.process(pid) is not None,'Proses layanan tidak terbentuk.',5)
            p=self.sys.process(pid)
            if not self.matches(name,p):raise SafeError('Identitas proses baru tidak sesuai.')
            self.state['services'][name]={'pid':pid,'fingerprint':p['fingerprint'],'managed':True}
        self.save();self.wait(lambda:self.probe(name),'Layanan belum siap; periksa log privat.')
    def tunnel_info(self):
        metrics=self.config['tunnel'].get('metrics','127.0.0.1:20241')
        if not re.fullmatch(r'127\.0\.0\.1:2024[1-5]',metrics):raise SafeError('Metrics harus localhost pada port 20241–20245.')
        base='http://'+metrics
        code,raw=self.sys.http(base+'/config')
        if code!=200:return None
        try:services=[r['service'] for r in json.loads(raw).get('config',{}).get('ingress',[])]
        except Exception:return None
        if ORIGIN not in services or any(s not in [ORIGIN,'http_status:404'] for s in services):
            raise SafeError('Tunnel menunjuk ke origin di luar gateway; tidak diadopsi.')
        if self.sys.http(base+'/ready')[0]!=200:return None
        if self.config['tunnel'].get('mode','quick')=='named':url=self.config['tunnel'].get('public_base_url','')
        else:
            code,raw=self.sys.http(base+'/quicktunnel')
            if code!=200:return None
            try:url='https://'+json.loads(raw)['hostname']
            except Exception:return None
        p=urlsplit(url)
        if p.scheme!='https' or not p.hostname or p.username or p.password or p.query or p.fragment or p.path not in ('','/') or p.port not in (None,443):raise SafeError('URL tunnel tidak valid.')
        if self.config['tunnel'].get('mode','quick')=='quick' and not re.fullmatch(r'[a-z0-9-]+\.trycloudflare\.com',p.hostname):raise SafeError('Hostname Quick Tunnel tidak valid.')
        return url.rstrip('/')
    def ensure_tunnel(self):
        p=self.discover('tunnel');t=self.config['tunnel'];port=int(t.get('metrics','127.0.0.1:20241').split(':')[-1])
        if not p:
            if self.sys.listeners(port):raise SafeError('Port metrics dipakai proses lain; tunnel kedua tidak dibuat.')
            args=['cloudflared','tunnel','--no-autoupdate','--metrics',t.get('metrics','127.0.0.1:20241')]
            if t.get('mode','quick')=='named':
                cfg=self.path(t['config_file'])
                if not cfg.is_file():raise SafeError('Konfigurasi named tunnel belum tersedia.')
                self.validate_named_config(cfg)
                self.sys.command(['cloudflared','tunnel','--config',str(cfg),'ingress','validate'])
                args=['cloudflared','tunnel','--config',str(cfg),'--no-autoupdate','--metrics',t.get('metrics','127.0.0.1:20241'),'run']
            else:args+=['--url',ORIGIN]
            pid=self.sys.spawn(args,self.root,self.runtime/'logs/tunnel.log')
            self.wait(lambda:self.sys.process(pid) is not None,'Tunnel tidak terbentuk.',5)
            p=self.sys.process(pid);managed=True
        else:
            old=self.state['services'].get('tunnel',{});managed=old.get('fingerprint')==p['fingerprint'] and old.get('managed',False)
        self.state['services']['tunnel']={'pid':p['pid'],'fingerprint':p['fingerprint'],'managed':managed};self.save()
        self.wait(lambda:self.tunnel_info() is not None,'Tunnel belum siap; lihat log privat.',60)
        url=self.tunnel_info()
        self.wait(lambda:self.sys.http(url+'/webhook/vistra-register',b'{}')[0]==401,'Gateway publik belum dapat divalidasi.',25)
        self.validate_public_isolation(url)
        self.state['live_base_url']=url;self.save();return url
    def validate_public_isolation(self,url):
        last={}
        def isolated():
            for path in PUBLIC_ISOLATION_PATHS:
                code=self.sys.http(url+path)[0];last[path]=code
                if code==404:continue
                if code not in TRANSIENT_HTTP:
                    raise SafeError('Validasi isolasi jalur publik gagal: '+path+' HTTP '+str(code)+'.')
                return False
            return True
        try:self.wait(isolated,'Validasi isolasi jalur publik belum dapat dikonfirmasi.',25)
        except SafeError as error:
            if str(error)=='Validasi isolasi jalur publik belum dapat dikonfirmasi.':
                detail=', '.join(path+' HTTP '+str(code) for path,code in last.items() if code!=404)
                raise SafeError(str(error)+' '+detail) from None
            raise

    def validate_named_config(self,path):
        # Deliberately support the simple locally-managed template only, not aliases,
        # YAML merges, remote token routing, or additional origins hidden in the config.
        text='\n'.join(line for line in path.read_text().splitlines() if not line.lstrip().startswith('#'))
        if re.search(r'(^|\s)[&*!][\w]|<<:|^\s*(?:token|token-file)\s*:',text,re.M):
            raise SafeError('Named tunnel harus memakai template lokal tanpa token/alias YAML.')
        origins=[x.strip().strip('"\'') for x in re.findall(r'^\s*(?:-\s*)?service:\s*(.*?)\s*$',text,re.M)]
        if origins!=[ORIGIN,'http_status:404']:raise SafeError('Named tunnel hanya boleh mengekspos gateway dan catch-all 404.')
        public=urlsplit(self.config['tunnel'].get('public_base_url',''))
        hosts=re.findall(r'^\s*-?\s*hostname:\s*([\w.-]+)\s*$',text,re.M)
        paths=re.findall(r'^\s*path:\s*(.*?)\s*$',text,re.M)
        allowed_paths = ('^/webhook/vistra-register$', '^/webhook/(vistra-register|vistra-invite-pegawai)$')
        if hosts!=[public.hostname] or len(paths)!=1 or paths[0] not in allowed_paths:
            raise SafeError('Hostname/path named tunnel tidak sesuai konfigurasi yang dibatasi.')
    def prepare_hosting(self,url):
        from vistra_host_url import prepare_update,hosting_targets
        return prepare_update(self.root,self.runtime,url,hosting_targets(self))
    def start(self,dry=False,*,sync_hosting=True):
        if dry:
            return {'dry_run':True,'actions':['Docker Desktop jika belum aktif','hanya container n8n utama','adopsi bridge/gateway/tunnel yang cocok atau mulai satu proses','validasi dan sinkronkan URL webhook sesuai konfigurasi'], 'status':self.status()}
        if not self.sys.docker_ready():
            self.sys.command(['docker','desktop','start'],60)
            self.wait(self.sys.docker_ready,'Docker Desktop belum siap.',90)
        self.protect_backups()
        main=self.sys.inspect(self.config['container']);self.check_main(main)
        if not main['State']['Running']:self.sys.command(['docker','start',self.config['container']])
        self.wait(lambda:self.sys.http('http://127.0.0.1:5678/healthz')[0]==200,'n8n belum sehat.',60)
        self.ensure_python_service('bridge')
        for name in self.gateway_names(): self.ensure_python_service(name)
        url=self.ensure_tunnel()
        proposal=self.prepare_hosting(url)
        update=None
        if proposal['hosting_update_required'] and sync_hosting and self.config.get('auto_update_hosting') is True:
            from vistra_host_url import apply_update
            update=apply_update(self.root,self.runtime,self)
        result=self.status()
        result['hosting_update_pending']=proposal['hosting_update_required'] and update is None
        if update is not None:
            result['hosting_sync']=update
            result['hosting_changed']=update['updated']
        return result
    def activity(self):
        counts={'queued':0,'dispatching':0,'n8n_running':0}
        for name in self.gateway_names():
            queue=self.path(self.config[GATEWAY_CONFIGS[name]]).parent/'register-events.sqlite3'
            if queue.exists():
                with sqlite3.connect('file:'+str(queue)+'?mode=ro',uri=True,timeout=2) as db:
                    for state,n in db.execute("SELECT state,COUNT(*) FROM events WHERE state IN ('queued','dispatching') GROUP BY state"):counts[state]+=n
        path=self.path(self.config['n8n_data'])/'database.sqlite'
        if path.exists():
            with sqlite3.connect('file:'+str(path)+'?mode=ro',uri=True,timeout=2) as db:counts['n8n_running']=db.execute("SELECT COUNT(*) FROM execution_entity WHERE status IN ('new','running')").fetchone()[0]
        for name in ['bridge']+self.gateway_names():
            p=self.discover(name)
            if p:
                r=self.sys.run(['pgrep','-P',str(p['pid'])])
                counts[name+'_children']=len(r.stdout.split())
        return counts
    def stop_service(self,name,force=False):
        p=self.discover(name)
        if not p:return
        old=self.state['services'].get(name,{})
        record={'pid':p['pid'],'fingerprint':p['fingerprint'],'managed':old.get('fingerprint')==p['fingerprint'] and old.get('managed',False)}
        self.sys.terminate(record)
        try:self.wait(lambda:self.sys.process(p['pid']) is None,'Layanan belum berhenti; proses tidak dipaksa.',25)
        except SafeError:
            if not force:raise
            # Even --force never kills an unrelated/reused PID.
            now=self.sys.process(p['pid'])
            if now and now['fingerprint']==record['fingerprint']:self.sys.command(['kill','-KILL',str(p['pid'])])
        self.state['services'].pop(name,None);self.save()
    def stop(self,dry=False,force=False,keep_docker=False,drain_seconds=150):
        if dry:return {'dry_run':True,'order':['tunnel','tunggu antrean/execution/Hermes selesai','gateway','bridge','n8n utama','Docker Desktop bila tidak ada container lain'],'status':self.status()}
        # Refuse unknown identities before taking down public ingress. A failed
        # preflight must not leave an otherwise working stack partially stopped.
        for name in ['bridge']+self.gateway_names()+['tunnel']:self.discover(name)
        self.stop_service('tunnel',force)
        try:self.wait(lambda:not any(self.activity().values()),'Masih ada pekerjaan aktif/antrean. Layanan bawah tetap hidup; periksa status atau pilih --force secara sadar.',drain_seconds)
        except (SafeError,sqlite3.Error):
            if not force:raise SafeError('Shutdown ditahan karena aktivitas belum selesai/terverifikasi. Data tidak dihapus.') from None
        for name in reversed(self.gateway_names()): self.stop_service(name,force)
        self.stop_service('bridge',force)
        docker_kept=False
        if self.sys.docker_ready():
            self.protect_backups();main=self.sys.inspect(self.config['container']);self.check_main(main)
            if main['State']['Running']:self.sys.command(['docker','stop','--time','130',self.config['container']],145)
            others=self.sys.command(['docker','ps','--format','{{.Names}}']).strip()
            if not keep_docker and not others:self.sys.command(['docker','desktop','stop'],60)
            else:docker_kept=True
        return {'stopped':True,'hosting_changed':False,'database_deleted':False,'docker_kept_running':docker_kept}
    def execution_audit(self, container=None):
        path=self.path(self.config['n8n_data'])/'database.sqlite'
        if not path.exists():return {'available':False}
        environment = dict(value.split('=', 1) for value in (container or {}).get('Config', {}).get('Env', []) if '=' in value)
        def global_setting(key, default):
            if container is None or environment.get(key + '_FILE'):
                return None
            return environment.get(key, default)

        defaults = {key:global_setting(env, 'all') for key,env in EXECUTION_SETTINGS.items()}
        prune = global_setting('EXECUTIONS_DATA_PRUNE', 'true')
        try:
            with sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=2) as db:
                placeholders=','.join('?' for _ in VISTRA_WORKFLOWS)
                rows=db.execute(f'''
                    SELECT w.id,w.name,w.settings,
                           CASE WHEN w.active=1 AND h.versionId IS NOT NULL
                                     AND p.publishedVersionId=w.activeVersionId THEN 1 ELSE 0 END,
                           (SELECT MAX(e.id) FROM execution_entity e WHERE e.workflowId=w.id
                            AND e.deletedAt IS NULL AND e.mode NOT IN ('manual','cli'))
                    FROM workflow_entity w
                    LEFT JOIN workflow_history h ON h.versionId=w.activeVersionId AND h.workflowId=w.id
                    LEFT JOIN workflow_published_version p ON p.workflowId=w.id
                    WHERE w.id IN ({placeholders})
                ''',VISTRA_WORKFLOWS)
                workflows={}
                for workflow_id,name,value,published,last_execution in rows:
                    stored=json.loads(value or '{}')
                    policy={key:stored[key] if stored.get(key) in ('all','none') else defaults[key]
                            for key in EXECUTION_SETTINGS}
                    workflows[workflow_id]={'name':name,'published':bool(published),'timezone':stored.get('timezone'),
                                            'production':policy,'last_production_execution_id':last_execution}
                saving = len(workflows)==len(VISTRA_WORKFLOWS) and all(
                    item['published'] and all(value=='all' for value in item['production'].values())
                    for item in workflows.values()
                )
                return {'available':True,'global_production':defaults,'global_prune':prune,
                        'workflows':workflows,'production_history_enabled':saving,
                        'stored_payload_count':db.execute('SELECT COUNT(*) FROM execution_data').fetchone()[0]}
        except (sqlite3.Error, ValueError, TypeError):return {'available':False}
    def status(self):
        out={'docker_ready':self.sys.docker_ready(),'services':{},'hosting_changed':False}
        c=None
        if out['docker_ready']:
            c=self.sys.inspect(self.config['container']);out['n8n_running']=bool(c and c['State']['Running'])
            try:self.check_main(c);out['n8n_loopback']=True
            except SafeError:out['n8n_loopback']=False
            out['backup_containers']={}
            for name in self.config.get('backup_containers',[]):
                b=self.sys.inspect(name)
                out['backup_containers'][name]={'running':b['State']['Running'],'restart':b['HostConfig']['RestartPolicy']['Name']} if b else {'missing':True}
        for name in ['bridge']+self.gateway_names()+['tunnel']:
            try:
                p=self.discover(name);out['services'][name]={'running':bool(p),'pid':p['pid'] if p else None}
                if p and name!='tunnel':out['services'][name]['healthy']=self.probe(name)
            except SafeError as error:
                # A listening foreign/unverifiable process is not a dead service.
                # Reporting this never authorizes start/adopt/stop.
                listeners=self.sys.listeners(PORTS[name]) if name in PORTS else []
                out['services'][name]={'running':None,'listener_present':bool(listeners),'identity_or_binding_warning':True,'detail':str(error)}
        try:out['live_base_url']=self.tunnel_info() if out['services']['tunnel']['running'] else None
        except SafeError:out['tunnel_origin_warning']=True
        if out.get('live_base_url'):
            from vistra_host_url import hosting_url_matches,hosting_targets
            out['hosting_recorded_url_matches']=hosting_url_matches(self.root,self.runtime,out['live_base_url'],hosting_targets(self))
        out['hermes_cli_tools_disabled']=self.bridge_tools_disabled()
        out['execution_history']=self.execution_audit(c)
        return out


def display(result):
    if result.get('hosting_verified'):
        print('URL webhook hosting '+('diperbarui dan tervalidasi.' if result['updated'] else 'sudah cocok dan tervalidasi.'))
        return
    if result.get('dry_run'):print('SIMULASI: tidak menjalankan/menghentikan proses atau mengubah hosting.')
    if result.get('stopped'):
        print('Layanan lokal VISTRA dihentikan. Website dan data hosting tetap tersedia.')
        if result.get('docker_kept_running'):print('Docker Desktop dipertahankan untuk container lain atau opsi --keep-docker.')
        return
    r=result.get('status',result)
    print('Docker: '+('aktif' if r.get('docker_ready') else 'mati'))
    print('n8n utama: '+('aktif' if r.get('n8n_running') else 'mati/tidak terjangkau'))
    for name,info in r.get('services',{}).items():
        if info.get('identity_or_binding_warning'):
            label='port aktif; identitas/binding perlu diperiksa' if info.get('listener_present') else 'identitas proses perlu diperiksa'
        elif info.get('running'):
            label='aktif (PID '+str(info['pid'])+')'
            if info.get('healthy') is False:label+='; HTTP belum terkonfirmasi (sibuk/tidak merespons)'
        else:label='mati'
        print(name+': '+label)
    if r.get('live_base_url'):print('URL tunnel aktif: '+r['live_base_url'])
    if 'hosting_recorded_url_matches' in r:print('URL hosting tercatat: '+('cocok' if r['hosting_recorded_url_matches'] else 'perlu diperbarui'))
    if any(b.get('restart')!='no' for b in r.get('backup_containers',{}).values()):print('PERHATIAN: restart policy container cadangan belum no; start akan melindunginya.')
    history=r.get('execution_history',{})
    if not history.get('available'):
        print('Riwayat execution n8n belum dapat diperiksa.')
    elif history['production_history_enabled']:
        print('Riwayat execution produksi aktif untuk Tahap 1–4.')
    else:
        print('PERHATIAN: periksa publikasi workflow dan penyimpanan execution sukses/gagal n8n.')
    if result.get('hosting_sync'):display(result['hosting_sync'])
    if result.get('hosting_update_pending'):print('URL baru disiapkan. Perubahan hosting memerlukan persetujuan SETUJU.')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['start','stop','status','update-hosting'])
    parser.add_argument('--config',type=Path,default=RUNTIME/'config.json')
    parser.add_argument('--dry-run',action='store_true');parser.add_argument('--json',action='store_true')
    parser.add_argument('--no-hosting-prompt',action='store_true');parser.add_argument('--force',action='store_true')
    parser.add_argument('--keep-docker',action='store_true');parser.add_argument('--drain-seconds',type=int,default=150)
    args=parser.parse_args();os.umask(0o077)
    if not args.config.is_file():raise SafeError('Konfigurasi lokal belum ada: secrets/lifecycle/config.json. Lihat docs/VISTRA_START_STOP.md.')
    manager=Supervisor(read_json(args.config))
    if args.action=='status':result=manager.status()
    else:
        with lifecycle_lock(RUNTIME):
            if args.action=='start':result=manager.start(args.dry_run,sync_hosting=not args.no_hosting_prompt)
            elif args.action=='stop':result=manager.stop(args.dry_run,args.force,args.keep_docker,args.drain_seconds)
            else:
                if args.dry_run:result={'dry_run':True,'action':'update-hosting; tidak diterapkan'}
                else:
                    from vistra_host_url import apply_update
                    live = manager.tunnel_info()
                    if not live:raise SafeError('Tunnel belum aktif. Jalankan ./start-vistra.sh.')
                    manager.prepare_hosting(live)
                    if not sys.stdin.isatty() or input('Ubah hanya URL webhook hosting? Ketik SETUJU: ').strip()!='SETUJU':raise SafeError('Pembaruan hosting dibatalkan; tidak ada upload.')
                    result=apply_update(ROOT,RUNTIME,manager)
    if args.json:print(json.dumps(result,indent=2))
    else:display(result)
    if args.action=='start' and not args.dry_run and result.get('hosting_update_pending') and not args.no_hosting_prompt and sys.stdin.isatty():
        if input('Perbarui URL webhook hosting? Ketik SETUJU atau Enter untuk tunda: ').strip()=='SETUJU':
            from vistra_host_url import apply_update
            with lifecycle_lock(RUNTIME):update=apply_update(ROOT,RUNTIME,manager)
            if args.json:print(json.dumps(update,indent=2))
            else:display(update)


if __name__=='__main__':
    try:main()
    except SafeError as error:
        print(str(error),file=sys.stderr);sys.exit(1)
    except (ValueError,KeyError,sqlite3.Error,subprocess.SubprocessError,OSError):
        print('Operasi dihentikan dengan aman. Periksa status/konfigurasi dan log privat; secret tidak ditampilkan.',file=sys.stderr);sys.exit(1)
