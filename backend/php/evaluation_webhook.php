<?php
declare(strict_types=1);
require_once __DIR__.'/register_webhook.php';

function vistraEvaluationEnabled(): bool {
    $path = __DIR__.'/evaluation_webhook.local.php';
    return is_file($path) && (require $path) === true;
}

// Match the UMKM scope used by period_history and currentUser.
function vistraEvaluationRecipients(int $umkmId): array {
    return DB::fetchAll(
        "SELECT u.id, u.email, u.role, m.name
         FROM umkms m JOIN users u ON u.umkm_id=m.id
         WHERE m.id=? AND u.is_active=1
           AND (u.role='employee' OR (u.role='owner' AND u.id=m.owner_user_id))",
        [$umkmId]
    );
}

// Only queue the first publication, inside the official result transaction.
function vistraQueueEvaluation(int $rid, int $mid, int $pid, array $scores, float $score, string $category): void {
    if (!vistraEvaluationEnabled()) return;
    $period = DB::fetchOne('SELECT period_name FROM evaluation_periods WHERE id=?', [$pid]);
    $site = vistraEmailSiteUrl();
    $environment = str_starts_with($site, 'https:') ? 'online' : 'local';
    $factors = array_map(static fn(float $value): float => round($value, 4), $scores);
    foreach (vistraEvaluationRecipients($mid) as $recipient) {
        $email = strtolower(trim($recipient['email']));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) continue;

        $uid = (int)$recipient['id'];
        $payload = json_encode([
            'event'=>'evaluation.published', 'event_id'=>"vistra.evaluation.published:$rid:$environment:$uid",
            'result_id'=>$rid, 'umkm_id'=>$mid, 'period_id'=>$pid, 'recipient_id'=>$uid,
            'recipient_role'=>$recipient['role'], 'site_url'=>$site, 'email'=>$email,
            'umkm_name'=>$recipient['name'], 'period_name'=>$period['period_name'],
            'score_on_5'=>$score, 'health_category'=>$category, 'factors'=>$factors,
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        DB::execute(
            'INSERT INTO evaluation_email_recipients(result_id,recipient_id,payload) VALUES(?,?,?)
             ON DUPLICATE KEY UPDATE recipient_id=recipient_id',
            [$rid, $uid, $payload]
        );
    }
}

function vistraDispatchEvaluation(int $rid): array {
    if (!vistraEvaluationEnabled()) return ['status'=>'disabled'];
    try {
        $result = DB::fetchOne("SELECT umkm_id FROM evaluation_results WHERE id=? AND status='published'", [$rid]);
        if (!$result) return ['status'=>'not_queued'];
        $rows = DB::fetchAll(
            'SELECT recipient_id,payload FROM evaluation_email_recipients WHERE result_id=? AND state="pending"',
            [$rid]
        );
        $eligible = array_column(vistraEvaluationRecipients((int)$result['umkm_id']), null, 'id');
        $settings = require __DIR__.'/register_webhook.local.php';
        $url = (string)($settings['url'] ?? '');
        $secret = (string)($settings['secret'] ?? '');
        $local = defined('APP_ENV') && in_array(APP_ENV, ['local','development','test'], true);
        if (!vistraRegisterWebhookUrlAllowed($url, $local) || strlen($secret)<32 || !function_exists('curl_multi_init')) {
            throw new RuntimeException('Invalid ingress');
        }

        foreach (array_chunk($rows, 10) as $batch) {
            $multi = curl_multi_init();
            $handles = [];
            try {
                foreach ($batch as $row) {
                    $uid = (int)$row['recipient_id'];
                    $member = $eligible[$uid] ?? null;
                    $body = $row['payload'];
                    $snapshot = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
                    if (!$member || strtolower(trim($member['email'])) !== $snapshot['email']
                        || $member['role'] !== $snapshot['recipient_role']) {
                        DB::execute('UPDATE evaluation_email_recipients SET state="ineligible" WHERE result_id=? AND recipient_id=? AND state="pending"', [$rid,$uid]);
                        continue;
                    }
                    $ts = (string)time();
                    $ch = curl_init($url);
                    curl_setopt_array($ch, [
                        CURLOPT_POST=>true, CURLOPT_POSTFIELDS=>$body, CURLOPT_HTTPHEADER=>[
                            'Content-Type: application/json', 'X-VISTRA-Key: '.$secret, 'X-VISTRA-Timestamp: '.$ts,
                            'X-VISTRA-Signature: '.hash_hmac('sha256', $ts.'.'.$body, $secret)],
                        CURLOPT_CONNECTTIMEOUT_MS=>1000, CURLOPT_TIMEOUT_MS=>3000, CURLOPT_FOLLOWLOCATION=>false,
                        CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
                        CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS|($local?CURLPROTO_HTTP:0),
                        CURLOPT_WRITEFUNCTION=>static fn($handle, string $data): int => strlen($data),
                    ]);
                    $handles[$uid] = $ch;
                    curl_multi_add_handle($multi, $ch);
                }
                do {
                    $status = curl_multi_exec($multi, $running);
                    if ($running && $status === CURLM_OK) curl_multi_select($multi, 0.2);
                } while ($running && $status === CURLM_OK);

                foreach ($handles as $uid => $ch) {
                    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
                    $state = $code === 202 ? 'accepted' : ($code === 409 ? 'needs_review' : 'pending');
                    DB::execute(
                        "UPDATE evaluation_email_recipients SET state=?,attempts=attempts+1,accepted_at=IF(?='accepted',NOW(),accepted_at)
                         WHERE result_id=? AND recipient_id=? AND state='pending'",
                        [$state,$state,$rid,$uid]
                    );
                }
            } finally {
                foreach ($handles as $ch) {
                    curl_multi_remove_handle($multi, $ch);
                    curl_close($ch);
                }
                curl_multi_close($multi);
            }
        }
        $states = DB::fetchAll('SELECT state,COUNT(*) AS total FROM evaluation_email_recipients WHERE result_id=? GROUP BY state', [$rid]);
        $counts = array_map('intval', array_column($states, 'total', 'state'));
        $status = !$counts ? 'not_queued' : (count($counts) === 1 ? array_key_first($counts) : 'partial');
        return ['status'=>$status, 'recipients'=>$counts];
    } catch (Throwable $e) {
        error_log('[VISTRA] evaluation_webhook=unavailable');
        return ['status'=>'pending'];
    }
}
