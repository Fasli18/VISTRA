<?php
declare(strict_types=1);

function monthlyEvaluationEnabled(PDO $pdo): bool {
    static $enabled;
    return $enabled ??= (bool) $pdo->query("SHOW INDEX FROM evaluation_periods WHERE Key_name='uq_period_umkm_month' AND Non_unique=0")->fetch();
}

function evaluationNow(): DateTimeImmutable {
    return new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta'));
}

function evaluationMonthStart(DateTimeImmutable $now): DateTimeImmutable {
    return $now->setTimezone(new DateTimeZone('Asia/Jakarta'))->modify('first day of this month')->setTime(0, 0);
}

function ensureMonthlyEvaluationPeriod(PDO $pdo, int $umkmId, ?DateTimeImmutable $now = null): ?array {
    $ownTransaction = !$pdo->inTransaction();
    if ($ownTransaction) {
        $pdo->beginTransaction();
    }
    try {
        // Serialize rollover and registration for this UMKM.
        $lock = $pdo->prepare('SELECT owner_user_id, is_active FROM umkms WHERE id=? FOR UPDATE');
        $lock->execute([$umkmId]);
        $umkm = $lock->fetch(PDO::FETCH_ASSOC);
        $period = null;
        if ($umkm && (int) $umkm['is_active'] === 1) {
            $month = evaluationMonthStart($now ?? evaluationNow());
            $key = $month->format('Y-m-d');
            $close = $pdo->prepare("UPDATE evaluation_periods SET status='closed'
                WHERE umkm_id=? AND status <> 'closed' AND (month_start < ? OR month_start IS NULL)");
            $close->execute([$umkmId, $key]);
            $select = $pdo->prepare('SELECT * FROM evaluation_periods WHERE umkm_id=? AND month_start=? FOR UPDATE');
            $select->execute([$umkmId, $key]);
            $period = $select->fetch(PDO::FETCH_ASSOC);
            if (!$period) {
                $previous = $pdo->prepare('SELECT min_employee_responses FROM evaluation_periods
                    WHERE umkm_id=? AND (month_start < ? OR month_start IS NULL)
                    ORDER BY COALESCE(month_start, DATE(created_at)) DESC, id DESC LIMIT 1');
                $previous->execute([$umkmId, $key]);
                $minimum = max(1, (int) $previous->fetchColumn());
                $names = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
                $name = 'Evaluasi ' . $names[(int) $month->format('n') - 1] . ' ' . $month->format('Y');
                // An old manually named period may already use this label.
                $exists = $pdo->prepare('SELECT id FROM evaluation_periods WHERE umkm_id=? AND period_name=?');
                $label = $name;
                for ($suffix = 1; ; $suffix++) {
                    $exists->execute([$umkmId, $label]);
                    if (!$exists->fetchColumn()) break;
                    $label = $name . ' (Bulanan ' . $suffix . ')';
                }
                $insert = $pdo->prepare("INSERT INTO evaluation_periods
                    (umkm_id, period_name, month_start, status, min_employee_responses, started_at, created_by)
                    VALUES (?, ?, ?, 'open', ?, ?, ?)");
                $insert->execute([$umkmId, $label, $key, $minimum, $month->format('Y-m-d H:i:s'), $umkm['owner_user_id']]);
            } elseif ($period['status'] === 'closed') {
                $reopen = $pdo->prepare("UPDATE evaluation_periods SET status='open' WHERE id=?");
                $reopen->execute([$period['id']]);
            }
            $select->execute([$umkmId, $key]);
            $period = $select->fetch(PDO::FETCH_ASSOC);
            $period['next_period_at'] = $month->modify('+1 month')->format(DATE_ATOM);
        }
        if ($ownTransaction) {
            $pdo->commit();
        }
        return $period;
    } catch (Throwable $error) {
        if ($ownTransaction && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}
