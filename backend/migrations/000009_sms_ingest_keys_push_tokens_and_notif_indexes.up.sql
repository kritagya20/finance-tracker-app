-- ---------------------------------------------------------------------
-- 000009_sms_ingest_keys_push_tokens_and_notif_indexes.up.sql
-- Adds scoped per-user SMS ingest keys (for Android WorkManager & iOS Shortcuts
-- without touching JWT refresh token rotation), device push token storage,
-- notification deduplication key + FK index, and BILL_DUE_REMINDER type.
-- ---------------------------------------------------------------------

-- 1. SCOPED SMS INGEST KEYS TABLE
CREATE TABLE IF NOT EXISTS user_ingest_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key_hash VARCHAR(64) NOT NULL UNIQUE,
    key_prefix VARCHAR(24) NOT NULL,
    platform VARCHAR(20) NOT NULL DEFAULT 'ANDROID_BG'
        CHECK (platform IN ('ANDROID_BG', 'IOS_SHORTCUT')),
    last_used_at TIMESTAMPTZ NULL,
    revoked_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_ingest_keys_active_user
    ON user_ingest_keys(user_id)
    WHERE revoked_at IS NULL;

-- 2. DEVICE PUSH TOKENS TABLE
CREATE TABLE IF NOT EXISTS device_push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expo_push_token TEXT NOT NULL UNIQUE,
    platform VARCHAR(16) NOT NULL CHECK (platform IN ('ios', 'android')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_device_push_tokens_user_active
    ON device_push_tokens(user_id)
    WHERE is_active = TRUE;

-- 3. NOTIFICATIONS: deduplication key, BILL_DUE_REMINDER type, and FK index
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(120) NULL;

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('SMS_CAPTURED', 'SALARY_CREDITED', 'BUDGET_ALERT', 'INSIGHT', 'SYSTEM', 'BILL_DUE_REMINDER'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_dedupe
    ON notifications(user_id, dedupe_key)
    WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_transaction_id
    ON notifications(transaction_id)
    WHERE transaction_id IS NOT NULL;
