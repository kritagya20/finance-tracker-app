-- ---------------------------------------------------------------------
-- 000003_add_splits_refunds_calibration.down.sql
-- Rollback for splits, refunds, calibration, and bug reports
-- ---------------------------------------------------------------------

DROP TABLE IF EXISTS bug_reports CASCADE;
DROP TABLE IF EXISTS peer_split_allocations CASCADE;

DROP INDEX IF EXISTS idx_transactions_dest_account;
DROP INDEX IF EXISTS idx_transactions_settlement;
DROP INDEX IF EXISTS idx_transactions_linked_tx;

DELETE FROM transactions WHERE amount = 0 AND is_settlement = TRUE;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_amount_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_amount_check CHECK (amount > 0);

ALTER TABLE transactions
    DROP COLUMN IF EXISTS refunded_amount,
    DROP COLUMN IF EXISTS linked_transaction_id,
    DROP COLUMN IF EXISTS is_refund,
    DROP COLUMN IF EXISTS settlement_contact_id,
    DROP COLUMN IF EXISTS is_settlement,
    DROP COLUMN IF EXISTS paid_by_contact_id,
    DROP COLUMN IF EXISTS personal_share_amount;

DROP TABLE IF EXISTS split_contacts CASCADE;

ALTER TABLE accounts
    DROP COLUMN IF EXISTS reconciliation_notes,
    DROP COLUMN IF EXISTS last_reconciled_at,
    DROP COLUMN IF EXISTS is_balance_calibrated,
    DROP COLUMN IF EXISTS initial_balance,
    DROP COLUMN IF EXISTS available_credit_limit,
    DROP COLUMN IF EXISTS credit_limit;
