-- Rollback 000004_static_reference_tables_and_preferences

ALTER TABLE user_financial_profiles
    DROP COLUMN IF EXISTS last_backup_size_bytes,
    DROP COLUMN IF EXISTS last_backup_checksum,
    DROP COLUMN IF EXISTS last_backup_at,
    DROP COLUMN IF EXISTS auto_backup_enabled,
    DROP COLUMN IF EXISTS auto_detect_sms,
    DROP COLUMN IF EXISTS target_wants_percent,
    DROP COLUMN IF EXISTS target_needs_percent,
    DROP COLUMN IF EXISTS decimal_mode,
    DROP COLUMN IF EXISTS numbering_system,
    DROP COLUMN IF EXISTS privacy_hide_balances,
    DROP COLUMN IF EXISTS theme_preference;

DELETE FROM categories WHERE id IN (
    '00000000-0000-0000-0001-000000000010',
    '00000000-0000-0000-0001-000000000011',
    '00000000-0000-0000-0001-000000000012'
);

DROP TABLE IF EXISTS ref_support_content;
DROP TABLE IF EXISTS ref_bank_parsers;
DROP TABLE IF EXISTS ref_dropdown_options;
DROP TABLE IF EXISTS ref_currencies;
