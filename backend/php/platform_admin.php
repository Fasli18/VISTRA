<?php
declare(strict_types=1);

function platformAdminAccount(int $id, bool $lock = false): array {
    $account = DB::fetchOne(
        "SELECT u.id,u.email,u.role,u.is_active,u.umkm_id,u.created_at,u.updated_at,m.name AS umkm_name,
                m.lokasi,m.sektor
         FROM users u LEFT JOIN umkms m ON m.id=u.umkm_id
         WHERE u.id=? AND u.role IN ('owner','employee')" . ($lock ? ' FOR UPDATE' : ''),
        [$id]
    );
    if (!$account) throw new DomainException('Akun Owner atau Karyawan tidak ditemukan.', 404);
    return $account;
}

function platformAdminAccounts(array $query): array {
    $search = '%' . trim((string)($query['q'] ?? '')) . '%';
    $where = "WHERE u.role IN ('owner','employee') AND (u.email LIKE ? OR m.name LIKE ?)";
    $params = [$search,$search];
    $role = $query['role'] ?? '';
    if (in_array($role, ['owner','employee'], true)) {
        $where .= ' AND u.role=?';
        $params[] = $role;
    }
    $active = $query['active'] ?? '';
    if (in_array($active, ['0','1'], true)) {
        $where .= ' AND u.is_active=?';
        $params[] = (int)$active;
    }
    $page = max(1, min(100000, (int)($query['page'] ?? 1)));
    $limit = 25;
    $offset = ($page - 1) * $limit;
    $from = ' FROM users u LEFT JOIN umkms m ON m.id=u.umkm_id ' . $where;
    return [
        'rows'=>DB::fetchAll("SELECT u.id,u.email,u.role,u.is_active,m.name AS umkm_name
                             $from ORDER BY u.id DESC LIMIT $limit OFFSET $offset", $params),
        'total'=>(int)DB::fetchOne('SELECT COUNT(*) AS n' . $from,$params)['n'],
        'page'=>$page, 'limit'=>$limit,
    ];
}

function platformAdminUmkm(int $id, bool $lock = false): array {
    $umkm = DB::fetchOne(
        "SELECT m.id,m.name,m.owner_user_id,m.is_active,u.email AS owner_email
         FROM umkms m JOIN users u ON u.id=m.owner_user_id WHERE m.id=?" . ($lock ? ' FOR UPDATE' : ''),
        [$id]
    );
    if (!$umkm) throw new DomainException('UMKM tidak ditemukan.', 404);
    return $umkm;
}

function platformAdminSummary(?int $umkmId = null): array {
    $scoped = $umkmId !== null;
    $scope = $scoped ? ' AND umkm_id=?' : '';
    $args = $scoped ? [$umkmId] : [];
    $summary = [];
    foreach (['owner','employee'] as $role) {
        $summary[$role] = (int)DB::fetchOne("SELECT COUNT(*) AS n FROM users WHERE role=?$scope", [$role,...$args])['n'];
    }
    foreach (['invitation_codes','evaluation_periods','evaluation_results'] as $table) {
        $summary[$table] = (int)DB::fetchOne("SELECT COUNT(*) AS n FROM $table WHERE 1=1$scope", $args)['n'];
    }
    if (!$scoped) $summary['umkms'] = (int)DB::fetchOne('SELECT COUNT(*) AS n FROM umkms')['n'];
    return $summary;
}

function platformAdminTransaction(callable $action): array {
    $pdo = DB::pdo();
    $pdo->beginTransaction();
    try {
        $result = $action();
        $pdo->commit();
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($error instanceof PDOException && in_array((int)($error->errorInfo[1] ?? 0), [1205,1213], true)) {
            throw new DomainException('Data sedang diperbarui. Muat ulang lalu coba lagi.', 409, $error);
        }
        throw $error;
    }
}

function platformAdminRequireConfirmation(array $data, string $expected): void {
    if (($data['confirmation'] ?? null) !== $expected) {
        throw new DomainException('Teks konfirmasi belum sesuai. Buka kembali detail dan periksa target.', 422);
    }
}

function platformAdminRemoveEmployee(int $id, array $data): array {
    $candidate = platformAdminAccount($id);
    if ($candidate['role'] !== 'employee') throw new DomainException('Hapus Owner melalui penghapusan UMKM.', 422);
    $mid = (int)$candidate['umkm_id'];
    if ($mid) {
        DB::fetchOne('SELECT id FROM umkms WHERE id=? FOR UPDATE', [$mid]);
        DB::fetchAll('SELECT id FROM evaluation_periods WHERE umkm_id=? ORDER BY id FOR UPDATE', [$mid]);
    }
    $employee = platformAdminAccount($id, true);
    if ($employee['role'] !== 'employee' || (int)$employee['umkm_id'] !== $mid) {
        throw new DomainException('Akun berubah. Muat ulang lalu coba lagi.', 409);
    }
    platformAdminRequireConfirmation($data, $employee['email']);
    $affected = DB::fetchAll(
        "SELECT DISTINCT r.id,r.period_id FROM submissions s
         JOIN evaluation_results r ON r.period_id=s.period_id AND r.umkm_id=?
         WHERE s.user_id=? AND s.role='employee' AND s.validation_pass=1 AND s.status='validated'",
        [$mid,$id]
    );
    DB::execute('DELETE a FROM answers a LEFT JOIN submissions s ON s.id=a.submission_id WHERE a.user_id=? OR s.user_id=?', [$id,$id]);
    DB::execute('DELETE v FROM validation_log v JOIN submissions s ON s.id=v.submission_id WHERE s.user_id=?', [$id]);
    DB::execute('DELETE FROM submissions WHERE user_id=?', [$id]);
    DB::execute('DELETE iu FROM invitation_uses iu JOIN invitation_codes i ON i.id=iu.invitation_id WHERE i.umkm_id=? AND i.invited_email=?', [$mid,$employee['email']]);
    DB::execute('DELETE FROM invitation_uses WHERE user_id=?', [$id]);
    DB::execute('DELETE FROM invitation_codes WHERE umkm_id=? AND invited_email=?', [$mid,$employee['email']]);
    if (platformAdminHasTable('monthly_reminder_claims')) DB::execute('DELETE FROM monthly_reminder_claims WHERE user_id=?', [$id]);
    if (platformAdminHasTable('evaluation_email_recipients')) DB::execute('DELETE FROM evaluation_email_recipients WHERE recipient_id=?', [$id]);
    DB::execute("DELETE FROM users WHERE id=? AND role='employee'", [$id]);

    $recalculated = $removed = 0;
    foreach ($affected as $result) {
        $rid = (int)$result['id'];
        $periodId = (int)$result['period_id'];
        if (calculatePeriodResult($periodId, $mid, false)) {
            platformAdminRemoveOutbox('SELECT id FROM evaluation_results WHERE id=?', [$rid], true);
            $recalculated++;
        } else {
            platformAdminRemoveOutbox('SELECT id FROM evaluation_results WHERE id=?', [$rid]);
            DB::execute('DELETE FROM result_factor_scores WHERE result_id=?', [$rid]);
            DB::execute('DELETE FROM evaluation_results WHERE id=?', [$rid]);
            DB::execute("UPDATE evaluation_periods SET completed_at=NULL,status=IF(status='published','open',status) WHERE id=?", [$periodId]);
            $removed++;
        }
    }
    return ['recalculated'=>$recalculated,'results_removed'=>$removed];
}

function platformAdminHasTable(string $table): bool {
    static $known = [];
    return $known[$table] ??= (bool)DB::fetchOne(
        'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?', [$table]
    );
}

function platformAdminRemoveOutbox(string $resultQuery, array $params, bool $pendingOnly = false): void {
    foreach (['evaluation_email_recipients','evaluation_email_outbox'] as $table) {
        if (platformAdminHasTable($table)) {
            $pending = $pendingOnly ? " AND state='pending'" : '';
            DB::execute("DELETE FROM $table WHERE result_id IN ($resultQuery)$pending", $params);
        }
    }
}

function platformAdminRemoveOperations(?int $mid): array {
    $args = $mid === null ? [] : [$mid];
    $where = $mid === null ? '' : ' WHERE umkm_id=?';
    $qualified = $mid === null ? '' : ' WHERE p.umkm_id=?';
    $ids = 'SELECT id FROM evaluation_results' . $where;
    $counts = platformAdminSummary($mid);
    if ($mid === null) {
        foreach (['evaluation_email_recipients','evaluation_email_outbox'] as $table) {
            if (platformAdminHasTable($table)) DB::execute("DELETE FROM $table");
        }
    } else {
        platformAdminRemoveOutbox($ids, $args);
    }
    if (platformAdminHasTable('monthly_reminder_claims')) {
        DB::execute('DELETE FROM monthly_reminder_claims' . ($mid === null ? '' : ' WHERE user_id IN (SELECT id FROM users WHERE umkm_id=?)'), $args);
    }
    if ($mid === null) {
        foreach (['validation_log','answers','submissions','result_factor_scores','evaluation_results',
                  'evaluation_periods','invitation_uses','invitation_codes'] as $table) {
            DB::execute("DELETE FROM $table");
        }
        DB::execute('UPDATE users SET umkm_id=NULL WHERE umkm_id IS NOT NULL');
        DB::execute('DELETE FROM umkms');
        DB::execute("DELETE FROM users WHERE role IN ('owner','employee')");
        return $counts;
    }
    DB::execute('DELETE a FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN evaluation_periods p ON p.id=s.period_id' . $qualified, $args);
    DB::execute('DELETE v FROM validation_log v JOIN submissions s ON s.id=v.submission_id JOIN evaluation_periods p ON p.id=s.period_id' . $qualified, $args);
    // Include legacy submissions without a period, still associated with a member of this UMKM.
    DB::execute('DELETE a FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN users u ON u.id=s.user_id WHERE u.umkm_id=?', $args);
    DB::execute('DELETE v FROM validation_log v JOIN submissions s ON s.id=v.submission_id JOIN users u ON u.id=s.user_id WHERE u.umkm_id=?', $args);
    DB::execute('DELETE a FROM answers a JOIN users u ON u.id=a.user_id WHERE u.umkm_id=?', $args);
    DB::execute('DELETE s FROM submissions s LEFT JOIN evaluation_periods p ON p.id=s.period_id LEFT JOIN users u ON u.id=s.user_id WHERE p.umkm_id=? OR u.umkm_id=?', [$mid,$mid]);
    DB::execute("DELETE FROM result_factor_scores WHERE result_id IN ($ids)", $args);
    DB::execute('DELETE FROM evaluation_results WHERE umkm_id=?', $args);
    DB::execute('DELETE FROM evaluation_periods WHERE umkm_id=?', $args);
    DB::execute('DELETE iu FROM invitation_uses iu JOIN invitation_codes i ON i.id=iu.invitation_id WHERE i.umkm_id=?', $args);
    DB::execute('DELETE iu FROM invitation_uses iu JOIN users u ON u.id=iu.user_id WHERE u.umkm_id=?', $args);
    DB::execute('DELETE FROM invitation_codes WHERE umkm_id=?', $args);
    if (platformAdminHasTable('evaluation_email_recipients')) {
        DB::execute('DELETE FROM evaluation_email_recipients WHERE recipient_id IN (SELECT id FROM users WHERE umkm_id=?)', $args);
    }
    $members = array_column(DB::fetchAll(
        "SELECT u.id FROM users u JOIN umkms m ON (u.umkm_id=m.id OR u.id=m.owner_user_id)
         WHERE m.id=? AND u.role IN ('owner','employee') FOR UPDATE", $args
    ), 'id');
    DB::execute('UPDATE users SET umkm_id=NULL WHERE umkm_id=?', $args);
    DB::execute('DELETE FROM umkms WHERE id=?', $args);
    foreach (array_chunk($members, 250) as $group) {
        $placeholders = implode(',', array_fill(0, count($group), '?'));
        DB::execute("DELETE FROM users WHERE role IN ('owner','employee') AND id IN ($placeholders)", $group);
    }
    return $counts;
}

function platformAdminDispatch(string $action, string $method): never {
    $user = currentUser();
    if ($user['role'] !== 'platform_admin') apiOut(false,null,'Akses khusus Platform Admin.',403);
    $read = ['admin_accounts','admin_account','admin_umkm','admin_reset_preview'];
    $write = ['admin_account_status','admin_delete_employee','admin_delete_umkm','admin_reset'];
    $expected = in_array($action,$read,true) ? 'GET' : (in_array($action,$write,true) ? 'POST' : null);
    if (!$expected) apiOut(false,null,'Endpoint tidak ditemukan.',404);
    if ($method !== $expected) {
        header('Allow: ' . $expected);
        apiOut(false,null,'Metode tidak diizinkan.',405);
    }
    header('Cache-Control: no-store');
    try {
        if ($action === 'admin_accounts') apiOut(true,platformAdminAccounts($_GET),'Daftar akun.');
        if ($action === 'admin_reset_preview') apiOut(true,platformAdminSummary(),'Cakupan reset.');
        $data = $method === 'POST' ? apiInput() : $_GET;
        $id = filter_var($data['id'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if ($action !== 'admin_reset' && !$id) throw new DomainException('ID tidak valid.',422);
        if ($action === 'admin_account') {
            $details = platformAdminAccount($id);
            $details['submissions'] = (int)DB::fetchOne('SELECT COUNT(*) AS n FROM submissions WHERE user_id=?',[$id])['n'];
            apiOut(true,$details,'Detail akun.');
        }
        if ($action === 'admin_umkm') apiOut(true,['umkm'=>platformAdminUmkm($id),'counts'=>platformAdminSummary($id)],'Detail UMKM.');
        $result = platformAdminTransaction(static function () use ($action,$data,$id,$user): array {
            if ($action === 'admin_account_status') {
                $account = platformAdminAccount($id);
                if ((int)$account['umkm_id'] > 0) {
                    DB::fetchOne('SELECT id FROM umkms WHERE id=? FOR UPDATE', [(int)$account['umkm_id']]);
                    DB::fetchAll('SELECT id FROM evaluation_periods WHERE umkm_id=? ORDER BY id FOR UPDATE', [(int)$account['umkm_id']]);
                }
                platformAdminAccount($id,true);
                if (!is_bool($data['active'] ?? null)) throw new DomainException('Status akun tidak valid.',422);
                DB::execute("UPDATE users SET is_active=? WHERE id=? AND role IN ('owner','employee')",[(int)$data['active'],$id]);
                return ['id'=>$id,'is_active'=>$data['active']];
            }
            if ($action === 'admin_delete_employee') return platformAdminRemoveEmployee($id,$data);
            if ($action === 'admin_delete_umkm') {
                $umkm = platformAdminUmkm($id,true);
                platformAdminRequireConfirmation($data,$umkm['name']);
                DB::fetchAll('SELECT id FROM evaluation_periods WHERE umkm_id=? ORDER BY id FOR UPDATE', [$id]);
                return platformAdminRemoveOperations($id);
            }
            platformAdminRequireConfirmation($data,'RESET VISTRA');
            DB::fetchAll('SELECT id FROM umkms ORDER BY id FOR UPDATE');
            DB::fetchAll('SELECT id FROM evaluation_periods ORDER BY id FOR UPDATE');
            $admin = DB::fetchOne("SELECT id FROM users WHERE id=? AND role='platform_admin' AND is_active=1 FOR UPDATE",[(int)$user['id']]);
            if (!$admin) throw new DomainException('Akun Platform Admin tidak aktif.',403);
            return platformAdminRemoveOperations(null);
        });
        apiOut(true,$result,'Perubahan berhasil disimpan.');
    } catch (DomainException $error) {
        apiOut(false,null,$error->getMessage(),$error->getCode());
    }
}
