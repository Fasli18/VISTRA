ALTER TABLE evaluation_periods ADD COLUMN IF NOT EXISTS month_start DATE NULL;

-- Keep every historical row. For months with multiple periods, prefer the most
-- recent period with a published result, then the most recent period by ID.
UPDATE evaluation_periods p
JOIN (
    SELECT ep.umkm_id, CAST(DATE_FORMAT(ep.created_at, '%Y-%m-01') AS DATE) AS month_start,
           COALESCE(MAX(CASE WHEN r.status = 'published' THEN ep.id END), MAX(ep.id)) AS canonical_id
    FROM evaluation_periods ep
    LEFT JOIN evaluation_results r ON r.period_id = ep.id AND r.umkm_id = ep.umkm_id
    GROUP BY ep.umkm_id, CAST(DATE_FORMAT(ep.created_at, '%Y-%m-01') AS DATE)
) history ON history.canonical_id = p.id
LEFT JOIN evaluation_periods mapped ON mapped.umkm_id = p.umkm_id AND mapped.month_start = history.month_start
SET p.month_start = history.month_start
WHERE p.month_start IS NULL AND mapped.id IS NULL;

ALTER TABLE evaluation_periods
    ADD UNIQUE INDEX IF NOT EXISTS uq_period_umkm_month (umkm_id, month_start);
