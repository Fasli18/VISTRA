CREATE TABLE IF NOT EXISTS evaluation_email_recipients (
    result_id BIGINT NOT NULL,
    recipient_id BIGINT UNSIGNED NOT NULL,
    payload JSON NOT NULL,
    state ENUM('pending','accepted','needs_review','ineligible') NOT NULL DEFAULT 'pending',
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    accepted_at DATETIME NULL,
    PRIMARY KEY (result_id, recipient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
