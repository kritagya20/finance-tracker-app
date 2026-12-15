-- 000005_transactions_keyset_pagination_indexes.up.sql
-- Adds deterministic composite keyset pagination index and optional trigram text search indexes.

-- Composite B-tree index matching Activity feed total order:
-- WHERE user_id = $1 AND (date, created_at, id) < ($2, $3, $4)
-- ORDER BY date DESC, created_at DESC, id DESC
CREATE INDEX IF NOT EXISTS idx_transactions_user_keyset
    ON transactions (user_id, date DESC, created_at DESC, id DESC);

-- Enable pg_trgm + GIN indexes for fast ILIKE '%merchant%' search when privileges permit.
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
    CREATE INDEX IF NOT EXISTS idx_transactions_merchant_trgm
        ON transactions USING gin (merchant_name gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_transactions_notes_trgm
        ON transactions USING gin (notes gin_trgm_ops);
EXCEPTION
    WHEN insufficient_privilege OR undefined_file THEN
        -- Managed DB environments without extension install privilege continue safely using idx_transactions_user_keyset.
        NULL;
END $$;
