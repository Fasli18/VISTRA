<?php
declare(strict_types=1);
require_once __DIR__.'/register_webhook.php';

function vistraEvaluationEnabled(): bool {
    $path=__DIR__.'/evaluation_webhook.local.php';
    return is_file($path) && (require $path) === true;
}

// Called inside the official result transaction: one immutable snapshot per result.
function vistraQueueEvaluation(int $rid, int $mid, int $pid, array $scores, float $score, string $category): void {
    if (!vistraEvaluationEnabled()) return;
    $owner=DB::fetchOne("SELECT u.email,m.name FROM umkms m JOIN users u ON u.id=m.owner_user_id WHERE m.id=? AND u.is_active=1 AND u.role='owner'",[$mid]);
    if (!$owner || !filter_var($owner['email'],FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Owner email unavailable');
    $period=DB::fetchOne('SELECT period_name FROM evaluation_periods WHERE id=?',[$pid]);
    $id="vistra.evaluation.published:$rid";
    $body=json_encode(['event'=>'evaluation.published','event_id'=>$id,'result_id'=>$rid,'umkm_id'=>$mid,'period_id'=>$pid,
        'email'=>strtolower($owner['email']),'umkm_name'=>$owner['name'],'period_name'=>$period['period_name'],
        'score_on_5'=>$score,'health_category'=>$category,'factors'=>$scores],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
    DB::execute('INSERT INTO evaluation_email_outbox(event_id,result_id,payload) VALUES(?,?,?) ON DUPLICATE KEY UPDATE event_id=event_id',[$id,$rid,$body]);
}

function vistraDispatchEvaluation(int $rid): array {
    if (!vistraEvaluationEnabled()) return ['status'=>'disabled'];
    try {
        $row=DB::fetchOne('SELECT * FROM evaluation_email_outbox WHERE result_id=?',[$rid]);
        if (!$row || $row['state']!=='pending') return ['status'=>$row['state']??'not_queued'];
        $settings=require __DIR__.'/register_webhook.local.php';
        $url=(string)($settings['url']??''); $secret=(string)($settings['secret']??'');
        $local=defined('APP_ENV') && in_array(APP_ENV,['local','development','test'],true);
        if (!vistraRegisterWebhookUrlAllowed($url,$local) || strlen($secret)<32 || !function_exists('curl_init')) throw new RuntimeException('Invalid ingress');
        $body=$row['payload']; $ts=(string)time();
        $ch=curl_init($url);
        curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>$body,CURLOPT_HTTPHEADER=>[
            'Content-Type: application/json','X-VISTRA-Key: '.$secret,'X-VISTRA-Timestamp: '.$ts,
            'X-VISTRA-Signature: '.hash_hmac('sha256',$ts.'.'.$body,$secret)],
            CURLOPT_CONNECTTIMEOUT_MS=>1000,CURLOPT_TIMEOUT_MS=>3000,CURLOPT_FOLLOWLOCATION=>false,
            CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,
            CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS|($local?CURLPROTO_HTTP:0),CURLOPT_RETURNTRANSFER=>true]);
        $response=curl_exec($ch);$code=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
        $state=$response!==false && $code===202?'accepted':($code===409?'needs_review':'pending');
        DB::execute("UPDATE evaluation_email_outbox SET state=?,attempts=attempts+1,accepted_at=IF(?='accepted',NOW(),accepted_at) WHERE result_id=? AND state='pending'",[$state,$state,$rid]);
        return ['status'=>$state];
    } catch(Throwable $e) { error_log('[VISTRA] evaluation_webhook=unavailable');return ['status'=>'pending']; }
}
