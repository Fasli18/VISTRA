#!/usr/bin/env python3
"""Validate the HTTPS ingress design offline. Never starts a tunnel or contacts DNS."""
import json
from pathlib import Path
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]


def main():
    source=(ROOT/'deployment/cloudflared-register.example.yml').read_text()
    host='vistra-hooks.example.invalid'
    source=source.replace('REPLACE_WITH_TUNNEL_UUID','11111111-1111-4111-8111-111111111111').replace('REPLACE_WITH_APPROVED_WEBHOOK_HOSTNAME',host)
    tests=[('https://'+host+'/webhook/vistra-register',0),
           ('https://'+host+'/',1),('https://'+host+'/rest/credentials',1),
           ('https://'+host+'/rest/oauth2-credential/callback',1),('https://'+host+'/ask',1),
           ('https://'+host+'/webhook-test/vistra-register',1),
           ('https://'+host+'/webhook/vistra-register/extra',1),
           ('https://unapproved.example.invalid/webhook/vistra-register',1)]
    results=[]
    with tempfile.TemporaryDirectory(prefix='vistra-ingress-check-',dir='/private/tmp') as temp:
        config=Path(temp)/'config.yml';config.write_text(source)
        base=['cloudflared','tunnel','--config',str(config),'ingress']
        result=subprocess.run(base+['validate'],capture_output=True,text=True)
        if result.returncode:raise RuntimeError('Ingress configuration invalid')
        for url,rule in tests:
            result=subprocess.run(base+['rule',url],capture_output=True,text=True)
            if result.returncode or 'Matched rule #%d'%rule not in result.stdout:
                raise AssertionError('Unexpected routing: '+url)
            results.append({'url':url,'rule':rule,'service':'http://127.0.0.1:8790' if rule==0 else 'http_status:404','result':'PASS'})
    report={'mode':'offline configuration validation only','tunnel_started':False,'public_hostname_provisioned':False,
            'cloudflared':subprocess.check_output(['cloudflared','version'],text=True).strip(),'tests':results}
    path=ROOT/'docs/evidence/register-ingress-stage1.json';path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(report,indent=2)+'\n')
    print('PASS: configuration valid; %d ingress routing checks; no tunnel started.'%len(results))


if __name__=='__main__':
    main()
