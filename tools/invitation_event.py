"""Validate and synchronously dispatch employee invitations without storing their contents."""
from datetime import datetime, timezone
from base64 import urlsafe_b64encode
import hashlib
import hmac
import json
import re
import secrets
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request

from invitation_history import DEFAULT_DB, history_is_protected

MAIL_FIELDS = ('email', 'nama_umkm', 'kode_undangan', 'email_pengundang', 'expires_at', 'registration_url')
FIELDS = {'event', 'event_id', 'invitation_id', *MAIL_FIELDS}
MAILBOX = r"[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}"
RESULTS = {'sent': (200, 'sent'), 'failed': (502, 'failed'),
           'unconfirmed': (503, 'unconfirmed'), 'dispatching': (503, 'unconfirmed')}


def invitation_jwt(secret):
    def encode(data):
        raw = json.dumps(data, separators=(',', ':')).encode()
        return urlsafe_b64encode(raw).rstrip(b'=')

    raw = encode({'alg': 'HS256', 'typ': 'JWT'}) + b'.' + encode({
        'jti': secrets.token_urlsafe(32), 'exp': int(time.time()) + 14})
    signature = urlsafe_b64encode(hmac.digest(secret.encode(), raw, 'sha256')).rstrip(b'=')
    return (raw + b'.' + signature).decode()


def validate_invitation(data, registration_url):
    if set(data) != FIELDS or data['event'] != 'employee.invited':
        raise ValueError('Invalid invitation schema')
    invitation_id = data['invitation_id']
    if type(invitation_id) is not int or not 1 <= invitation_id <= 4294967295 \
            or data['event_id'] != f'vistra.employee.invited:{invitation_id}':
        raise ValueError('Invalid invitation ID')
    for field in ('email', 'email_pengundang'):
        if not isinstance(data[field], str) or len(data[field]) > 180 or not re.fullmatch(MAILBOX, data[field]):
            raise ValueError('Invalid mailbox')
    name = data['nama_umkm']
    if not isinstance(name, str) or not 1 <= len(name) <= 150 or name != name.strip() \
            or re.search(r'[\x00-\x1f\x7f-\x9f]', name):
        raise ValueError('Invalid UMKM')
    if not isinstance(data['kode_undangan'], str) or not re.fullmatch(r'(?:VSTRA|KOYO)-[0-9A-F]{8}', data['kode_undangan']):
        raise ValueError('Invalid invitation code')
    expires = data['expires_at']
    if not isinstance(expires, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00', expires) \
            or datetime.fromisoformat(expires) <= datetime.now(timezone.utc):
        raise ValueError('Invalid invitation expiry')
    if not isinstance(registration_url, str) or not registration_url or data['registration_url'] != registration_url:
        raise ValueError('Invalid registration URL')
    if re.search(r'[\s\x00-\x1f\x7f\\]', registration_url):
        raise ValueError('Invalid registration URL')
    url = urlsplit(registration_url)
    local_http = url.scheme == 'http' and url.hostname in ('localhost', '127.0.0.1', '::1')
    if not url.hostname or not (url.scheme == 'https' or local_http) or url.username is not None \
            or url.query or url.fragment != 'daftar-karyawan':
        raise ValueError('Invalid registration URL')


def dispatch_invitation(store, config, data, opener):
    if not history_is_protected(config.get('invitation_n8n_sqlite', DEFAULT_DB)):
        return 503, 'history_protection_unavailable'

    body = json.dumps(data, sort_keys=True, ensure_ascii=False).encode()
    digest = hmac.new(config['invitation_inbound_key'].encode(), body, hashlib.sha256).hexdigest()
    event_id = data['event_id']
    now = time.time()
    with store.connect() as db:
        db.execute('BEGIN IMMEDIATE')
        old = db.execute('SELECT digest,state FROM invitation_deliveries WHERE id=?', (event_id,)).fetchone()
        if old:
            return RESULTS[old[1]] if hmac.compare_digest(old[0], digest) else (409, 'event_conflict')
        count = db.execute('SELECT COUNT(*) FROM invitation_deliveries WHERE created>?', (now-3600,)).fetchone()[0]
        if count >= store.hourly_limit:
            return 429, 'hourly_limit'
        db.execute("INSERT INTO invitation_deliveries VALUES(?,?,?,'dispatching')", (event_id, digest, now))

    state = 'unconfirmed'
    try:
        payload = json.dumps({field: data[field] for field in MAIL_FIELDS}, ensure_ascii=False).encode()
        req = Request('http://127.0.0.1:5678/webhook/vistra-invite-pegawai', data=payload, method='POST', headers={
            'Content-Type': 'application/json',
            'Authorization': 'Bearer '+invitation_jwt(config['invitation_n8n_key'])})
        with opener.open(req, timeout=14) as response:
            if response.status == 200 and json.loads(response.read(512)) == {'status': 'sent'}:
                state = 'sent'
    except HTTPError as error:
        with error:
            # Unknown upstream failure can occur after Gmail has accepted the message.
            if error.code in (401, 403, 404, 422):
                state = 'failed'
            elif error.code == 502:
                try:
                    if json.loads(error.read(512)) == {'status': 'failed'}:
                        state = 'failed'
                except (ValueError, OSError):
                    pass
    except (OSError, ValueError):
        pass

    # Even if the process stops here, the dispatching claim is never sent again.
    with store.connect() as db:
        db.execute('UPDATE invitation_deliveries SET state=? WHERE id=?', (state, event_id))
    return RESULTS[state]
