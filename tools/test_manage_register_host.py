#!/usr/bin/env python3
"""Offline tests for guarded FTPS deployment and rollback; no remote connections."""
from contextlib import redirect_stdout,redirect_stderr
import ftplib
from io import StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import manage_register_host as host


class FakeFTP:
    def __init__(self,files):self.files=dict(files);self.fail_new_api=False;self.writes=[]
    def __enter__(self):return self
    def __exit__(self,*args):return False
    def retrbinary(self,command,callback):
        name=command.removeprefix('RETR /htdocs/')
        if name not in self.files:raise ftplib.error_perm('550 missing fixture')
        callback(self.files[name])
    def storbinary(self,command,source):
        name=command.removeprefix('STOR /htdocs/');self.files[name]=source.read();self.writes.append(name)
    def rename(self,source,target):
        source=source.removeprefix('/htdocs/');target=target.removeprefix('/htdocs/')
        if self.fail_new_api and target=='backend/api.php' and self.files[source]==b'new API fixture':
            self.fail_new_api=False;raise RuntimeError('Synthetic rename failure')
        self.files[target]=self.files.pop(source)
    def delete(self,path):del self.files[path.removeprefix('/htdocs/')]


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.private=self.root/'secrets/register-production';self.private.mkdir(parents=True)
        self.patch=patch.multiple(host,ROOT=self.root,PRIVATE=self.private);self.patch.start()
        self.backup=self.root/'secrets/backup';(self.backup/'backend').mkdir(parents=True)
        (self.backup/'backend/api.php').write_bytes(b'old API fixture')
        self.old_config=b'private config fixture'
        self.api=b'new API fixture';self.helper=b'new helper fixture'
        for name,data in [('backend/api.php',self.api),('backend/php/register_webhook.php',self.helper)]:
            p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
        manifest={'files':{'backend/php/register_webhook.php':{'exists':False},'backend/php/register_webhook.local.php':{'exists':False}}}
        (self.backup/'manifest.json').write_text(json.dumps(manifest))
        self.plan={'backup_directory':str(self.backup),'expected_api_before':host.sha(b'old API fixture'),'expected_config_before':host.sha(self.old_config),
            'source_sha256':{'backend/api.php':host.sha(self.api),'backend/php/register_webhook.php':host.sha(self.helper)},'probe_id':'fixture-probe','probe_path':'backend/vistra_probe_fixture.php'}
        (self.private/'deployment-plan.local.json').write_text(json.dumps(self.plan))
        (self.private/'hosting-probe-result.local.json').write_text(json.dumps({'ready':True,'probe_id':'fixture-probe'}))
        (self.private/'settings-disabled.local.php').write_bytes(b'email disabled fixture')
        (self.private/'settings-enabled.local.php').write_bytes(b'email enabled fixture')
        (self.private/'hosting-probe.local.php').write_bytes(b'read-only probe fixture')
        self.ftp=FakeFTP({'backend/api.php':b'old API fixture','backend/php/config.php':self.old_config})

    def tearDown(self):self.patch.stop();self.temp.cleanup()
    def invoke(self,action,approved=True):
        argv=['manage_register_host.py',action]+(['--approved'] if approved else [])
        with patch('sys.argv',argv),patch.object(host,'connect',return_value=self.ftp),redirect_stdout(StringIO()),redirect_stderr(StringIO()):host.main()

    def test_mutation_requires_approval_flag(self):
        with self.assertRaises(SystemExit):self.invoke('deploy-disabled',False)
        self.assertEqual(self.ftp.writes,[])

    def test_changed_baseline_prevents_writes(self):
        self.ftp.files['backend/api.php']=b'changed elsewhere'
        with self.assertRaises(ValueError):self.invoke('deploy-disabled')
        self.assertEqual(self.ftp.writes,[])

    def test_disabled_deploy_then_activation_preserves_config(self):
        self.invoke('deploy-disabled')
        self.assertEqual(self.ftp.files['backend/api.php'],self.api)
        self.assertEqual(self.ftp.files['backend/php/register_webhook.local.php'],b'email disabled fixture')
        self.invoke('activate')
        self.assertEqual(self.ftp.files['backend/php/register_webhook.local.php'],b'email enabled fixture')
        self.assertEqual(self.ftp.files['backend/php/config.php'],self.old_config)

    def test_partial_failure_restores_original_api(self):
        self.ftp.fail_new_api=True
        with self.assertRaises(RuntimeError):self.invoke('deploy-disabled')
        self.assertEqual(self.ftp.files['backend/api.php'],b'old API fixture')
        self.assertIn(b"'enabled'=>false",self.ftp.files['backend/php/register_webhook.local.php'])
        self.assertEqual(self.ftp.files['backend/php/config.php'],self.old_config)

    def test_rollback_preserves_new_account_data_by_avoiding_sql(self):
        self.invoke('deploy-disabled');self.invoke('activate');self.invoke('rollback')
        self.assertEqual(self.ftp.files['backend/api.php'],b'old API fixture')
        result=json.loads((self.private/'rollback-result.local.json').read_text())
        self.assertFalse(result['database_restore_performed'])

    def test_unsafe_target_and_changed_probe_are_rejected(self):
        with self.assertRaises(ValueError):host.atomic_put(self.ftp,'backend/php/config.php',b'refused')
        self.ftp.files[self.plan['probe_path']]=b'modified probe'
        with self.assertRaises(ValueError):self.invoke('remove-probe')
        self.assertIn(self.plan['probe_path'],self.ftp.files)


if __name__=='__main__':unittest.main()
