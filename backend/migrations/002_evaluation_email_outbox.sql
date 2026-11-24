-- Apply only after approval, before enabling evaluation_webhook.local.php.
CREATE TABLE IF NOT EXISTS evaluation_email_outbox (
 event_id VARCHAR(120) PRIMARY KEY,
 result_id BIGINT NOT NULL UNIQUE,
 payload JSON NOT NULL,
 state ENUM('pending','accepted','needs_review') NOT NULL DEFAULT 'pending',
 attempts INT UNSIGNED NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 accepted_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
