-- ---------------------------------------------------------------------
-- 000008_create_recurring_series.down.sql
-- Rollback for Recurring Series tables and preferences.
-- ---------------------------------------------------------------------

DELETE FROM ref_dropdown_options
WHERE group_key IN ('recurring_series_kind', 'recurring_frequency');

ALTER TABLE user_financial_profiles
    DROP COLUMN IF EXISTS activity_group_recurring;

DROP TABLE IF EXISTS recurring_bill_occurrences CASCADE;

DROP INDEX IF EXISTS idx_transactions_user_series_date;
ALTER TABLE transactions
    DROP COLUMN IF EXISTS recurring_series_id;

DROP TABLE IF EXISTS recurring_series CASCADE;
