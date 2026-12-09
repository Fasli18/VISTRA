<?php
declare(strict_types=1);

// Independent of the prediction webhook. Only call after the owner transaction commits.
function vistraRegisterEvent(int $userId, int $umkmId, string $email, string $name, string $sector): array {
    if ($userId < 1 || $umkmId < 1 || !filter_var($email, FILTER_VALIDATE_EMAIL)
        || strlen($email) > 180 || mb_strlen($name) < 2 || mb_strlen($name) > 150
        || mb_strlen($sector) > 80 || preg_match('/[\x00-\x1f\x7f]/u', $email . $name . $sector)) {
        throw new InvalidArgumentException('Invalid registration event');
    }
    // Explicit allowlist: never include passwords, login tokens, revenue, or location.
    return ['event'=>'owner.registered', 'event_id'=>"vistra.owner.registered:$userId:$umkmId",
        'user_id'=>$userId, 'umkm_id'=>$umkmId, 'email'=>strtolower($email),
        'umkm_name'=>$name, 'sektor'=>$sector];
}

function vistraRegisterWebhookUrlAllowed(string $url, bool $allowLocal, string $path = '/webhook/vistra-register'): bool {
    $p = parse_url($url);
    if (!$p || !isset($p['scheme'], $p['host']) || isset($p['user']) || isset($p['pass'])
        || isset($p['query']) || isset($p['fragment']) || ($p['path'] ?? '') !== $path
        || preg_match('/[\s\x00-\x1f\x7f]/', $url)) return false;
    $host = strtolower($p['host']);
    if (in_array($host, ['localhost','127.0.0.1','[::1]'], true)) return $allowLocal && $p['scheme'] === 'http';
    if ($p['scheme'] !== 'https' || ($p['port'] ?? 443) !== 443 || !str_contains($host, '.')) return false;
    return !filter_var($host, FILTER_VALIDATE_IP) || (bool)filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
}

function vistraEmailSiteUrl(): string {
    $local = defined('APP_ENV') && in_array(APP_ENV, ['local', 'development', 'test'], true);
    return $local ? 'http://localhost/VISTRA/' : 'https://vistra-bi.freehosting.dev/';
}

function vistraNotifyOwnerRegistered(int $uid, int $mid, string $email, string $name, string $sector): array {
    try {
        // Optional private settings keep DB/JWT configuration untouched on existing hosting.
        // Load after commit, inside the failure boundary: malformed settings cannot undo the account.
        $settingsFile = __DIR__ . '/register_webhook.local.php';
        $settings = is_file($settingsFile) ? require $settingsFile : [];
        if (!is_array($settings)) throw new RuntimeException('Invalid private webhook settings');
        $enabled = defined('VISTRA_REGISTER_WEBHOOK_ENABLED') ? VISTRA_REGISTER_WEBHOOK_ENABLED : ($settings['enabled'] ?? false);
        if ($enabled !== true) return ['status'=>'disabled'];
        $url = defined('VISTRA_REGISTER_WEBHOOK_URL') ? (string)VISTRA_REGISTER_WEBHOOK_URL : (string)($settings['url'] ?? '');
        $secret = defined('VISTRA_REGISTER_WEBHOOK_SECRET') ? (string)VISTRA_REGISTER_WEBHOOK_SECRET : (string)($settings['secret'] ?? '');
        $local = defined('APP_ENV') && in_array(APP_ENV, ['local','development','test'], true);
        if (!vistraRegisterWebhookUrlAllowed($url, $local) || strlen($secret) < 32 || !function_exists('curl_init')) {
            throw new RuntimeException('Webhook configuration invalid');
        }
        $body = json_encode(vistraRegisterEvent($uid, $mid, $email, $name, $sector) + ['site_url'=>vistraEmailSiteUrl()], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $timestamp = (string)time();
        $signature = hash_hmac('sha256', $timestamp . '.' . $body, $secret);
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST=>true, CURLOPT_POSTFIELDS=>$body,
            CURLOPT_HTTPHEADER=>['Content-Type: application/json', 'X-VISTRA-Key: '.$secret,
                'X-VISTRA-Timestamp: '.$timestamp, 'X-VISTRA-Signature: '.$signature],
            CURLOPT_CONNECTTIMEOUT_MS=>1000, CURLOPT_TIMEOUT_MS=>3000,
            CURLOPT_FOLLOWLOCATION=>false, CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
            CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS | ($local ? CURLPROTO_HTTP : 0),
            // Discard response data; do not log payloads or secrets.
            CURLOPT_WRITEFUNCTION=>static fn($handle, string $data): int => strlen($data)]);
        $ok = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        if ($ok === false || $status !== 202) {
            error_log('[VISTRA] register_webhook=failed user_id=' . $uid . ' http=' . $status . ' curl=' . curl_errno($ch));
            return ['status'=>'failed'];
        }
        return ['status'=>'accepted'];
    } catch (Throwable $e) {
        // Account is already committed. An unavailable automation must never undo registration.
        error_log('[VISTRA] register_webhook=failed user_id=' . $uid . ' type=' . get_class($e));
        return ['status'=>'failed'];
    }
}
