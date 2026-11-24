<?php
declare(strict_types=1);
require_once __DIR__ . '/evaluation_calendar.php';

function vistraPendingReminderUsers(PDO $pdo, DateTimeImmutable $now, bool $claim): array {
    $month = evaluationMonthStart($now)->format('Y-m-d');
    if ($claim) {
        $pdo->beginTransaction();
    }
    try {
        $query = "SELECT u.id AS user_id, m.id AS umkm_id, u.email, m.name AS umkm_name, m.sektor, m.lokasi
                  FROM users u JOIN umkms m ON m.id=u.umkm_id AND m.owner_user_id=u.id
                  WHERE u.role='owner' AND u.is_active=1 AND m.is_active=1 ORDER BY u.id";
        $owners = $pdo->query($query);
        $monthly = monthlyEvaluationEnabled($pdo);
        $legacy = $pdo->prepare('SELECT r.id FROM evaluation_periods p
            JOIN evaluation_results r ON r.period_id=p.id AND r.umkm_id=p.umkm_id
            WHERE p.umkm_id=? AND p.created_at>=? AND p.created_at<? LIMIT 1');
        $result = $pdo->prepare("SELECT id FROM evaluation_results WHERE umkm_id=? AND period_id=? AND status='published' FOR UPDATE");
        $submission = $pdo->prepare("SELECT id FROM submissions WHERE period_id=? AND user_id=? AND status='validated' AND validation_pass=1 FOR UPDATE");
        $reserve = $pdo->prepare('INSERT IGNORE INTO monthly_reminder_claims (month_start, user_id) VALUES (?, ?)');
        $users = [];
        foreach ($owners->fetchAll(PDO::FETCH_ASSOC) as $owner) {
            $owner['waiting_for_employees'] = false;
            $owner['period_name'] = $now->format('m/Y');
            if ($monthly) {
                if ($claim) {
                    $period = ensureMonthlyEvaluationPeriod($pdo, (int) $owner['umkm_id'], $now);
                } else {
                    $periodQuery = $pdo->prepare('SELECT id, period_name FROM evaluation_periods WHERE umkm_id=? AND month_start=?');
                    $periodQuery->execute([$owner['umkm_id'], $month]);
                    $period = $periodQuery->fetch(PDO::FETCH_ASSOC);
                }
                if ($period) {
                    $result->execute([$owner['umkm_id'], $period['id']]);
                    if ($result->fetchColumn()) continue;
                    $submission->execute([$period['id'], $owner['user_id']]);
                    $owner['waiting_for_employees'] = (bool) $submission->fetchColumn();
                    $owner['period_name'] = $period['period_name'];
                } elseif ($claim) {
                    continue;
                }
            } else {
                $legacy->execute([$owner['umkm_id'], $month, evaluationMonthStart($now)->modify('+1 month')->format('Y-m-d')]);
                if ($legacy->fetchColumn()) continue;
            }
            if (!filter_var($owner['email'], FILTER_VALIDATE_EMAIL) || preg_match('/[\s,;<>]/', $owner['email'])) continue;
            if ($claim) {
                $reserve->execute([$month, $owner['user_id']]);
                if ($reserve->rowCount() !== 1) {
                    continue;
                }
            }
            $users[] = $owner;
        }
        if ($claim) {
            $pdo->commit();
        }
        return $users;
    } catch (Throwable $error) {
        if ($claim && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}
