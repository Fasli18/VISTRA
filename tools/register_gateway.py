#!/usr/bin/env python3
"""Loopback-only registration ingress. Python 3.9+, standard library only.

Run: python3 tools/register_gateway.py --config secrets/register-gateway.json
The HTTPS tunnel must target 127.0.0.1:8790, never n8n or Hermes directly.
"""
import argparse
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler

from evaluation_event import SITE_URLS, validate_evaluation
from invitation_event import dispatch_invitation, validate_invitation

ROUTE = '/webhook/vistra-register'
INVITATION_ROUTE = '/webhook/vistra-invite-pegawai'
FIELDS = {'event', 'event_id', 'user_id', 'umkm_id', 'email', 'umkm_name', 'sektor'}


def validate(data):
    if isinstance(data, dict) and data.get('event') == 'evaluation.published':
        return validate_evaluation(data)
    if not isinstance(data, dict) or set(data) not in (FIELDS, FIELDS | {'site_url'}) or data['event'] != 'owner.registered':
        raise ValueError('Invalid event schema')
    if 'site_url' in data and data['site_url'] not in SITE_URLS:
        raise ValueError('Invalid registration website')
    for field in ('user_id', 'umkm_id'):
        if type(data[field]) is not int or not 1 <= data[field] <= 4294967295:
            raise ValueError('Invalid ID')
    if data['event_id'] != 'vistra.owner.registered:%d:%d' % (data['user_id'], data['umkm_id']):
        raise ValueError('Invalid event ID')
    for field, minimum, maximum in [('email', 3, 180), ('umkm_name', 2, 150), ('sektor', 0, 80)]:
        value = data[field]
        if not isinstance(value, str) or not minimum <= len(value) <= maximum or value != value.strip() \
                or any(ord(c) < 32 or 127 <= ord(c) <= 159 for c in value):
            raise ValueError('Invalid text')
    # Conservative single-mailbox subset: no display names, lists, quoted local parts or header injection.
    if not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}", data['email']):
        raise ValueError('Invalid email')
    data = dict(data)
    data['email'] = data['email'].lower()
    return data


class Store:
    def __init__(self, path, secret, hourly_limit=20):
        self.path, self.secret, self.hourly_limit = str(path), secret, hourly_limit
        with self.connect() as db:
            db.execute('CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, recipient TEXT NOT NULL, digest TEXT NOT NULL, payload TEXT, created REAL NOT NULL, state TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS invitation_deliveries (id TEXT PRIMARY KEY, digest TEXT NOT NULL, created REAL NOT NULL, state TEXT NOT NULL)')

    def connect(self):
        return sqlite3.connect(self.path, timeout=5)

    def enqueue(self, data):
        body = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        digest = hashlib.sha256(body.encode()).hexdigest()
        is_registration = data['event'] == 'owner.registered'
        individualized = 'recipient_id' in data
        recipient = ''
        if not is_registration:
            recipient_scope = data['email']+':'+data['event_id']
            recipient = hmac.new(self.secret.encode(), recipient_scope.encode(), hashlib.sha256).hexdigest()
        now = time.time()
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            old = db.execute('SELECT digest FROM events WHERE id=?', (data['event_id'],)).fetchone()
            if old:
                return (202, 'duplicate') if old[0] == digest else (409, 'event_conflict')
            if recipient and db.execute('SELECT 1 FROM events WHERE recipient=? AND created>?',
                (recipient, now-86400)).fetchone():
                return 429, 'recipient_limit'
            if not individualized and db.execute("SELECT COUNT(*) FROM events WHERE created>? AND id NOT LIKE 'vistra.evaluation.published:%:%:%'", (now-3600,)).fetchone()[0] >= self.hourly_limit:
                return 429, 'hourly_limit'
            if not individualized and db.execute("SELECT COUNT(*) FROM events WHERE state='queued' AND id NOT LIKE 'vistra.evaluation.published:%:%:%'").fetchone()[0] >= 100:
                return 503, 'queue_full'
            db.execute('INSERT INTO events VALUES(?,?,?,?,?,?)', (data['event_id'], recipient, digest, body, now, 'queued'))
        return 202, 'queued'

    def claim(self):
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute("SELECT id,payload FROM events WHERE state='queued' ORDER BY created LIMIT 1").fetchone()
            if row:
                db.execute("UPDATE events SET state='dispatching' WHERE id=?", (row[0],))
            return row

    def finish(self, event_id, state):
        with self.connect() as db:
            # Keep only hashes and status after dispatch; email/name do not remain in the queue.
            db.execute('UPDATE events SET state=?,payload=NULL WHERE id=?', (state, event_id))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def dispatch(store, config, stop):
    opener = build_opener(NoRedirect())
    while not stop.is_set():
        row = store.claim()
        if not row:
            stop.wait(1)
            continue
        event_id, body = row
        try:
            event = json.loads(body)
            route = 'vistra-evaluation' if event['event']=='evaluation.published' else 'vistra-register'
            upstream_route = ('/webhook-test/' if config.get('n8n_test_mode', False) else '/webhook/')+route
            req = Request('http://127.0.0.1:5678' + upstream_route, data=body.encode(), method='POST', headers={
                'Content-Type': 'application/json', 'X-VISTRA-Key': config['n8n_key']})
            with opener.open(req, timeout=5) as response:
                state = 'dispatched' if response.status == 202 else 'needs_review'
        except Exception:
            # Ambiguous network failure: never retry automatically (could send duplicate email).
            state = 'needs_review'
        store.finish(event_id, state)
        print('register_gateway event=%s state=%s' % (event_id, state), flush=True)


def handler_class(config, store):
    invitation_opener = build_opener(ProxyHandler({}), NoRedirect())

    class Handler(BaseHTTPRequestHandler):
        server_version = 'VISTRA'

        def setup(self):
            super().setup()
            self.connection.settimeout(5)

        def log_message(self, *args):
            pass

        def reply(self, status, message):
            body = json.dumps({'status': message}).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            self.reply(404, 'not_found')

        def do_POST(self):
            invitation = self.path == INVITATION_ROUTE
            if self.path != ROUTE and not invitation:
                return self.reply(404, 'not_found')
            secret = config.get('invitation_inbound_key', '') if invitation else config['inbound_key']
            key = self.headers.get('X-VISTRA-Key', '')
            if len(secret) < 32 or not hmac.compare_digest(key.encode(), secret.encode()):
                return self.reply(401, 'unauthorized')
            try:
                timestamp = self.headers.get('X-VISTRA-Timestamp', '')
                if not timestamp.isascii() or not timestamp.isdigit() or abs(time.time()-int(timestamp)) > 300:
                    return self.reply(401, 'expired_signature')
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 4096 or self.headers.get('Transfer-Encoding'):
                    return self.reply(413, 'invalid_body_size')
                if self.headers.get_content_type() != 'application/json':
                    return self.reply(415, 'json_required')
                raw = self.rfile.read(length)
                expected = hmac.new(secret.encode(), timestamp.encode()+b'.'+raw, hashlib.sha256).hexdigest()
                if not hmac.compare_digest(expected.encode(), self.headers.get('X-VISTRA-Signature', '').encode()):
                    return self.reply(401, 'invalid_signature')
                data = json.loads(raw)
                if invitation:
                    if config.get('invitation_enabled') is not True:
                        return self.reply(503, 'invitation_disabled')
                    if not isinstance(data, dict):
                        return self.reply(422, 'invalid_event')
                    validate_invitation(data, config.get('invitation_registration_url'))
                    if config.get('invitation_local_php'):
                        verified = subprocess.run(
                            [config['invitation_local_php'], str(Path(__file__).with_name('verify_invitation_recipient.php'))],
                            input=json.dumps(data, ensure_ascii=False).encode(), capture_output=True, timeout=3,
                        )
                        if verified.returncode != 0 or verified.stdout != b'authorized':
                            if verified.returncode == 0 and verified.stdout == b'denied':
                                return self.reply(403, 'recipient_not_allowed')
                            return self.reply(503, 'recipient_verification_unavailable')
                    elif not config.get('invitation_allow_all_recipients', False) \
                            and data['email'] not in config.get('invitation_allowed_recipients', []):
                        return self.reply(403, 'recipient_not_allowed')
                    return self.reply(*dispatch_invitation(store, config, data, invitation_opener))
                data = validate(data)
                if data['event']=='evaluation.published' and config.get('evaluation_enabled') is not True:
                    return self.reply(503, 'evaluation_disabled')
                registration = config.get('invitation_registration_url', '')
                if 'site_url' in data and ('recipient_id' in data or registration) \
                        and data['site_url'] + '#daftar-karyawan' != registration:
                    return self.reply(422, 'invalid_event_origin')
                if 'recipient_id' not in data and not config.get('allow_all_recipients', False) \
                        and data['email'] not in config.get('allowed_recipients', []):
                    if data['event'] == 'owner.registered':
                        print('register_gateway ingress event=%s http=403 status=recipient_not_allowed' % data['event_id'], flush=True)
                    return self.reply(403, 'recipient_not_allowed')
                status, message = store.enqueue(data)
                if data['event'] == 'owner.registered':
                    print('register_gateway ingress event=%s http=%d status=%s' %
                          (data['event_id'], status, message), flush=True)
                return self.reply(status, message)
            except (ValueError, TypeError, UnicodeError):
                return self.reply(422, 'invalid_event')
            except Exception:
                return self.reply(503, 'unavailable')
    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', required=True, type=Path)
    parser.add_argument('--port', type=int, choices=(8790, 8791), default=8790)
    args = parser.parse_args()
    os.umask(0o077)
    config = json.loads(args.config.read_text())
    for key in ('inbound_key', 'n8n_key'):
        if len(config.get(key, '')) < 32:
            parser.error('Configure two independent keys with at least 32 characters')
    if config['inbound_key'] == config['n8n_key']:
        parser.error('Use independent ingress and n8n keys')
    if config.get('invitation_enabled') is True:
        invitation_keys = [config.get('invitation_inbound_key', ''), config.get('invitation_n8n_key', '')]
        if any(len(key) < 32 for key in invitation_keys) or len(set(invitation_keys + [config['inbound_key'], config['n8n_key']])) != 4:
            parser.error('Configure independent invitation ingress and JWT keys with at least 32 characters')
    path = args.config.parent / 'register-events.sqlite3'
    store = Store(path, config['inbound_key'], int(config.get('hourly_limit', 20)))
    stop = threading.Event()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), handler_class(config, store))
    worker = threading.Thread(target=dispatch, args=(store, config, stop), daemon=True)
    worker.start()
    print(f'VISTRA registration gateway ready on 127.0.0.1:{args.port}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        server.server_close()


if __name__ == '__main__':
    main()
