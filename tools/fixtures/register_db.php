<?php
class_alias(class_exists('Pdo\Sqlite') ? 'Pdo\Sqlite' : 'PDO', 'RegistrationFixturePDOBase');

class RegistrationFixturePDO extends RegistrationFixturePDOBase {
    public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): PDOStatement|false {
        if (str_starts_with($query, 'SHOW INDEX FROM evaluation_periods ')) {
            return parent::query('SELECT 1 WHERE 1 = 0');
        }
        return parent::query($query, $fetchMode, ...$fetchModeArgs);
    }
}

class DB {
private static ?PDO $p=null;
static function pdo():PDO {if(!self::$p){self::$p=new RegistrationFixturePDO('sqlite:'.__DIR__.'/../../registration.sqlite3');self::$p->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);self::$p->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE,PDO::FETCH_ASSOC);$f=fn()=>date('Y-m-d H:i:s');if(method_exists(self::$p,'createFunction'))self::$p->createFunction('NOW',$f);else self::$p->sqliteCreateFunction('NOW',$f);}return self::$p;}
static function fetchOne(string $q,array $v=[]):?array {$s=self::pdo()->prepare($q);$s->execute($v);return $s->fetch()?:null;}
static function execute(string $q,array $v=[]):int {$s=self::pdo()->prepare($q);$s->execute($v);return (int)self::pdo()->lastInsertId();}
}
