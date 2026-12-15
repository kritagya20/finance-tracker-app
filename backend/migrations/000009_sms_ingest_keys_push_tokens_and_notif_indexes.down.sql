-- Rollback 000009_sms_ingest_keys_push_tokens_and_notif_indexes

DROP INDEX IF EXISTS idx_notifications_transaction_id;
DROP INDEX IF EXISTS uq_notifications_user_dedupe;

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('SMS_CAPTURED', 'SALARY_CREDITED', 'BUDGET_ALERT', 'INSIGHT', 'SYSTEM'));

ALTER TABLE notifications DROP COLUMN IF EXISTS dedupe_key;

DROP INDEX IF EXISTS idx_device_push_tokens_user_active;
DROP TABLE IF EXISTS device_push_tokens;

DROP INDEX IF EXISTS idx_user_ingest_keys_active_user;
DROP TABLE IF EXISTS user_ingest_keys;
