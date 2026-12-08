"""Stage 3 regression tests. They use fixture data and never contact Gmail."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
from urllib.error import HTTPError

from invitation_event import dispatch_invitation, validate_invitation
from invitation_history import EMPTY_DATA, WORKFLOW_ID, history_is_protected, protect_history
from register_gateway import Store


class TestInvitationDelivery(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = Store(Path(self.tmp.name) / 'gateway.sqlite3', 'registration-key')
        self.history = Path(self.tmp.name) / 'n8n.sqlite3'
        with sqlite3.connect(self.history) as db:
            db.executescript('''
                CREATE TABLE workflow_entity (id TEXT PRIMARY KEY);
                CREATE TABLE execution_entity (id INT PRIMARY KEY, workflowId TEXT, storedAt TEXT);
                CREATE TABLE execution_data (executionId INT PRIMARY KEY, workflowData TEXT,
                    data TEXT, workflowVersionId TEXT);
            ''')
            db.execute('INSERT INTO workflow_entity VALUES (?)', (WORKFLOW_ID,))
        protect_history(self.history)
        self.config = {'invitation_inbound_key': 'fixture-ingress', 'invitation_n8n_key': 'fixture-jwt',
                       'invitation_n8n_sqlite': self.history}
        self.url = 'http://localhost/VISTRA/#daftar-karyawan'
        self.event = {
            'event': 'employee.invited', 'event_id': 'vistra.employee.invited:51', 'invitation_id': 51,
            'email': 'worker@example.invalid', 'email_pengundang': 'owner@example.invalid',
            'nama_umkm': 'Usaha <Uji>', 'kode_undangan': 'VSTRA-F0F0F0F0',
            'expires_at': (datetime.now(timezone(timedelta(hours=7))) + timedelta(days=7)).isoformat(timespec='seconds'),
            'registration_url': self.url,
        }

    def send(self, opener, **changes):
        return dispatch_invitation(self.store, self.config, dict(self.event, **changes), opener)

    def test_payload_validation(self):
        validate_invitation(self.event, self.url)
        for change in ({'email': 'a@b.test, c@d.test'}, {'kode_undangan': 'wrong'},
                       {'expires_at': '2020-01-01T00:00:00+07:00'}, {'registration_url': 'https://other.test/'}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate_invitation(dict(self.event, **change), self.url)

    def test_only_stage_three_execution_content_is_suppressed(self):
        self.assertTrue(history_is_protected(self.history))
        with sqlite3.connect(self.history) as db:
            db.executemany('INSERT INTO execution_entity VALUES (?, ?, ?)',
                           [(1, WORKFLOW_ID, 'db'), (2, 'stage-1', 'db')])
            save = 'INSERT INTO execution_data VALUES (?, ?, ?, ?) ON CONFLICT(executionId) DO UPDATE SET data=excluded.data'
            for row_id in (1, 2):
                db.execute(save, (row_id, '{}', self.event['kode_undangan'], 'v1'))
                db.execute(save, (row_id, '{}', self.event['email'], 'v1'))
            self.assertEqual(db.execute('SELECT data FROM execution_data ORDER BY executionId').fetchall(),
                             [(EMPTY_DATA,), (self.event['email'],)])
            db.execute('UPDATE execution_data SET data=? WHERE executionId=1', (self.event['email'],))
            self.assertEqual(db.execute('SELECT data FROM execution_data WHERE executionId=1').fetchone(), (EMPTY_DATA,))
            with self.assertRaises(sqlite3.IntegrityError):
                db.execute('INSERT INTO execution_entity VALUES (?, ?, ?)', (3, WORKFLOW_ID, 'fs'))
            db.execute('DROP TRIGGER vistra_invite_data_insert')
        self.assertEqual(self.send(None), (503, 'history_protection_unavailable'))

    def test_concurrent_duplicate_and_conflicting_payload(self):
        started, finish = threading.Event(), threading.Event()

        class Opener:
            def open(self, request, timeout):
                started.set()
                if not finish.wait(4):
                    raise AssertionError('fixture timed out')
                return Response(b'{"status":"sent"}')

        with ThreadPoolExecutor() as pool:
            first = pool.submit(self.send, Opener())
            try:
                self.assertTrue(started.wait(4))
                self.assertEqual(self.send(None), (503, 'unconfirmed'))
                self.assertEqual(self.send(None, nama_umkm='Usaha lain'), (409, 'event_conflict'))
            finally:
                finish.set()
            self.assertEqual(first.result(), (200, 'sent'))
        self.assertEqual(self.send(None), (200, 'sent'))
        with self.store.connect() as db:
            records = repr(db.execute('SELECT * FROM invitation_deliveries').fetchall())
        for field in ('email', 'email_pengundang', 'kode_undangan', 'nama_umkm'):
            self.assertNotIn(self.event[field], records)

    def test_gmail_failure_and_ambiguous_timeout_never_report_success(self):
        class Failure:
            def open(self, request, timeout):
                self.request = request
                raise HTTPError(request.full_url, 502, 'Fixture', {}, BytesIO(b'{"status":"failed"}'))

        class Timeout:
            def open(self, request, timeout):
                raise TimeoutError()

        failed = Failure()
        self.assertEqual(self.send(failed), (502, 'failed'))
        self.assertEqual(json.loads(failed.request.data), {
            k: v for k, v in self.event.items() if k not in ('event', 'event_id', 'invitation_id')
        })
        self.assertTrue(failed.request.get_header('Authorization').startswith('Bearer '))
        self.assertEqual(self.send(None), (502, 'failed'))
        event = {'invitation_id': 52, 'event_id': 'vistra.employee.invited:52'}
        self.assertEqual(self.send(Timeout(), **event), (503, 'unconfirmed'))
        self.assertEqual(self.send(None, **event), (503, 'unconfirmed'))


class Response:
    status = 200

    def __init__(self, body):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self.close()

    def close(self):
        pass

    def read(self, length):
        return self.body[:length]
