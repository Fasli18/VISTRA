<?php
// Generated, short-lived diagnostic. No input-driven SQL, credentials, email or AI requests.
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$expires = 0; // REPLACE_EXPIRY
$endpoint = ''; // REPLACE_ENDPOINT
$probeId = ''; // REPLACE_PROBE_ID
if (time() > $expires || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    http_response_code(404); exit;
}
$r=['probe_id'=>$probeId,'php_version'=>PHP_VERSION,'php_ready'=>PHP_VERSION_ID>=80100];
foreach (['curl','pdo_mysql','mbstring'] as $extension) $r['extensions'][$extension]=extension_loaded($extension);
try {
    require __DIR__.'/php/config.php';
    $pdo=new PDO('mysql:host='.DB_HOST.';port='.DB_PORT.';dbname='.DB_NAME.';charset='.DB_CHARSET,DB_USER,DB_PASS,
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('SET TRANSACTION READ ONLY');$pdo->beginTransaction();
    $r['database_engine']=$pdo->query('SELECT VERSION()')->fetchColumn();
    $s=$pdo->prepare("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('users','umkms','evaluation_periods') AND ENGINE='InnoDB'");
    $s->execute([DB_NAME]);$r['registration_tables_ready']=(int)$s->fetchColumn()===3;
    $required=['users'=>['id','umkm_id','umkm_name','email','password_hash','role','sektor'],
               'umkms'=>['id','owner_user_id','name','sektor'],
               'evaluation_periods'=>['id','umkm_id','period_name','status','min_employee_responses','started_at','created_by']];
    $r['registration_columns_ready']=true;
    foreach ($required as $table=>$columns) {
        $s=$pdo->prepare('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=?');
        $s->execute([DB_NAME,$table]);$found=$s->fetchAll(PDO::FETCH_COLUMN);
        if (array_diff($columns,$found)) $r['registration_columns_ready']=false;
    }
    $pdo->rollBack();$r['database_ready']=true;
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    $r['database_ready']=false;
}
try {
    $ch=curl_init($endpoint);
    curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>'{}',CURLOPT_HTTPHEADER=>['Content-Type: application/json'],
        CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>12,CURLOPT_FOLLOWLOCATION=>false,
        CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_RETURNTRANSFER=>true]);
    curl_exec($ch);$r['gateway_without_auth_http']=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
    $r['outbound_https_ready']=curl_errno($ch)===0 && $r['gateway_without_auth_http']===401;
} catch (Throwable $e) { $r['outbound_https_ready']=false; }
$r['ready']=$r['php_ready'] && !in_array(false,$r['extensions'],true)
    && ($r['database_ready']??false) && ($r['registration_tables_ready']??false)
    && ($r['registration_columns_ready']??false) && $r['outbound_https_ready'];
echo json_encode($r,JSON_UNESCAPED_SLASHES);
