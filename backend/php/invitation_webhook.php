<?php
declare(strict_types=1);

function vistraNotifyEmployeeInvited(int $id): string {
    try {
        $file = __DIR__.'/invitation_webhook.local.php';
        $settings = is_file($file) ? require $file : [];
        if (($settings['enabled'] ?? false) !== true) return 'disabled';

        $local = defined('APP_ENV') && in_array(APP_ENV, ['local','development','test'], true);
        $url = $settings['gateway_url'];
        $secret = $settings['secret'];
        $registration = $settings['registration_url'];
        $parts = parse_url($registration);
        if (!vistraRegisterWebhookUrlAllowed($url, $local, '/webhook/vistra-invite-pegawai') || strlen($secret) < 32
            || !$parts || !isset($parts['host']) || ($parts['fragment'] ?? '') !== 'daftar-karyawan'
            || isset($parts['user']) || isset($parts['pass']) || isset($parts['query'])
            || preg_match('/[\s\x00-\x1f\x7f\\\\]/', $registration)
            || (($parts['scheme'] ?? '') !== 'https'
                && !($local && ($parts['scheme'] ?? '') === 'http'
                    && in_array($parts['host'], ['localhost','127.0.0.1','[::1]'], true)))) {
            throw new RuntimeException('Invalid invitation settings');
        }

        // Dispatch only after commit. All invitation data comes from the persisted row.
        $invite = DB::fetchOne(
            "SELECT i.*, m.name AS nama_umkm, u.email AS email_pengundang
             FROM invitation_codes i JOIN umkms m ON m.id=i.umkm_id JOIN users u ON u.id=i.owner_id
             WHERE i.id=? AND i.is_active=1 AND i.used_count=0 AND i.expires_at>NOW()",
            [$id]
        );
        if (!$invite) return 'failed';
        $code = invitationDecryptCode($invite['code_encrypted']);
        if ($code === null || !hash_equals($invite['code_hash'], hash('sha256', $code))) return 'failed';

        // DB::pdo() fixes the connection timezone at +07:00.
        $expires = str_replace(' ', 'T', $invite['expires_at']).'+07:00';
        $body = json_encode([
            'event'=>'employee.invited', 'event_id'=>"vistra.employee.invited:$id",
            'invitation_id'=>$id, 'email'=>$invite['invited_email'], 'nama_umkm'=>$invite['nama_umkm'],
            'kode_undangan'=>$code, 'email_pengundang'=>$invite['email_pengundang'],
            'expires_at'=>$expires, 'registration_url'=>$registration,
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $timestamp = (string)time();
        $signature = hash_hmac('sha256', $timestamp.'.'.$body, $secret);
        $response = '';
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST=>true, CURLOPT_POSTFIELDS=>$body,
            CURLOPT_HTTPHEADER=>['Content-Type: application/json', 'X-VISTRA-Key: '.$secret,
                'X-VISTRA-Timestamp: '.$timestamp, 'X-VISTRA-Signature: '.$signature],
            CURLOPT_CONNECTTIMEOUT_MS=>1000, CURLOPT_TIMEOUT_MS=>16000,
            CURLOPT_FOLLOWLOCATION=>false, CURLOPT_PROXY=>'', CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
            CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS | ($local ? CURLPROTO_HTTP : 0),
            CURLOPT_WRITEFUNCTION=>static function ($handle, string $chunk) use (&$response): int {
                if (strlen($response) + strlen($chunk) > 512) return 0;
                $response .= $chunk;
                return strlen($chunk);
            }]);
        if (curl_exec($ch) === false) return 'unconfirmed';
        $http = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $status = json_decode($response, true)['status'] ?? '';
        if ($http === 200 && $status === 'sent') return 'sent';
        if ($status === 'unconfirmed' || $status === 'unavailable') return 'unconfirmed';
        return 'failed';
    } catch (Throwable $e) {
        error_log('[VISTRA] invitation_webhook=unavailable');
        return 'failed';
    }
}
