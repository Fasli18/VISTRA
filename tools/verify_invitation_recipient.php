<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../backend/php/db.php';

if (!in_array(APP_ENV, ['local', 'development', 'test'], true)
    || !in_array(DB_HOST, ['localhost', '127.0.0.1', '::1'], true)
    || DB_NAME !== 'vistra_db') {
    exit(1);
}

$event = json_decode(stream_get_contents(STDIN, 4097), true, 512, JSON_THROW_ON_ERROR);
$invitation = DB::fetchOne(
    "SELECT i.invited_email, i.code_hash, i.expires_at, m.name, u.email AS owner_email
     FROM invitation_codes i
     JOIN umkms m ON m.id = i.umkm_id AND m.is_active = 1
     JOIN users u ON u.id = i.owner_id AND u.umkm_id = m.id
     WHERE i.id = ? AND i.is_active = 1 AND i.used_count < i.max_uses
       AND i.expires_at > NOW() AND u.role = 'owner' AND u.is_active = 1",
    [$event['invitation_id']]
);

$authorized = $invitation
    && $invitation['invited_email'] === $event['email']
    && $invitation['owner_email'] === $event['email_pengundang']
    && $invitation['name'] === $event['nama_umkm']
    && str_replace(' ', 'T', $invitation['expires_at']) . '+07:00' === $event['expires_at']
    && hash_equals($invitation['code_hash'], hash('sha256', $event['kode_undangan']));

echo $authorized ? 'authorized' : 'denied';
