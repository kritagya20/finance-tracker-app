-- Rollback 000005_transactions_keyset_pagination_indexes
DROP INDEX IF EXISTS idx_transactions_notes_trgm;
DROP INDEX IF EXISTS idx_transactions_merchant_trgm;
DROP INDEX IF EXISTS idx_transactions_user_keyset;
