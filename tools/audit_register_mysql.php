<?php
/** Read-only schema audit. Does not issue DDL, INSERT, UPDATE, DELETE or expose rows/secrets. */
declare(strict_types=1);
require_once __DIR__ . '/../backend/php/config.php';

try {
    $pdo = new PDO('mysql:host='.DB_HOST.';port='.DB_PORT.';dbname='.DB_NAME.';charset='.DB_CHARSET,
        DB_USER, DB_PASS, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $pdo->exec('SET TRANSACTION READ ONLY');
    $pdo->beginTransaction();
    $tables = ['users','umkms','evaluation_periods','invitation_codes','invitation_uses'];
    $marks = implode(',', array_fill(0, count($tables), '?'));
    $query = static function (string $sql, array $args=[]) use ($pdo): array {
        $s=$pdo->prepare($sql);$s->execute($args);return $s->fetchAll();
    };
    $result = [
        'mode'=>'read-only transaction; metadata only',
        'engine'=>$pdo->query('SELECT VERSION()')->fetchColumn(),
        'configured_database'=>DB_NAME,
        'tables'=>$query("SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ($marks) ORDER BY TABLE_NAME", [DB_NAME,...$tables]),
        'columns'=>$query("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ($marks) ORDER BY TABLE_NAME,ORDINAL_POSITION", [DB_NAME,...$tables]),
        'indexes'=>$query("SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ($marks) ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX", [DB_NAME,...$tables]),
        'foreign_keys'=>$query("SELECT TABLE_NAME,CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ($marks) AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION", [DB_NAME,...$tables]),
    ];
    $pdo->rollBack();
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), "\n";
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, 'Read-only database audit unavailable ('.get_class($e).'). No data was changed.'.PHP_EOL);
    exit(1);
}
