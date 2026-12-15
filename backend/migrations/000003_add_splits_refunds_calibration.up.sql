-- ---------------------------------------------------------------------
-- 000003_add_splits_refunds_calibration.up.sql
-- Adds account balance calibration & credit limit metadata, peer splits,
-- FIFO settlement allocations, immutable refund links, bug reports table,
-- and idempotent default system category seeds.
-- ---------------------------------------------------------------------

-- 1. ACCOUNTS: calibration + credit card limits
ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS credit_limit BIGINT NULL CHECK (credit_limit IS NULL OR credit_limit >= 0),
    ADD COLUMN IF NOT EXISTS available_credit_limit BIGINT NULL CHECK (available_credit_limit IS NULL OR available_credit_limit >= 0),
    ADD COLUMN IF NOT EXISTS initial_balance BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_balance_calibrated BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS last_reconciled_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS reconciliation_notes TEXT NULL;

-- 2. SPLIT CONTACTS TABLE
CREATE TABLE IF NOT EXISTS split_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    phone VARCHAR(30) NULL,
    is_default_flatmate BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_split_contacts_user_id ON split_contacts(user_id);

-- 3. TRANSACTIONS: peer split, settlement, and immutable refund links
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS personal_share_amount BIGINT NULL CHECK (personal_share_amount IS NULL OR personal_share_amount >= 0),
    ADD COLUMN IF NOT EXISTS paid_by_contact_id UUID NULL REFERENCES split_contacts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_settlement BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS settlement_contact_id UUID NULL REFERENCES split_contacts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_refund BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS linked_transaction_id UUID NULL REFERENCES transactions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS refunded_amount BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0);

-- Allow zero-amount audit rows strictly when recording cross-offset settlements (amount = 0)
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_amount_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_amount_check
    CHECK ((amount > 0) OR (is_settlement = TRUE AND amount >= 0));

CREATE INDEX IF NOT EXISTS idx_transactions_linked_tx
    ON transactions(linked_transaction_id) WHERE linked_transaction_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_settlement
    ON transactions(user_id, is_settlement) WHERE is_settlement = TRUE;
CREATE INDEX IF NOT EXISTS idx_transactions_dest_account
    ON transactions(user_id, destination_account_id) WHERE destination_account_id IS NOT NULL;

-- 4. PEER SPLIT ALLOCATIONS TABLE (Normalized FIFO settlement ledger)
CREATE TABLE IF NOT EXISTS peer_split_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contact_id UUID NOT NULL REFERENCES split_contacts(id) ON DELETE RESTRICT,
    contact_name VARCHAR(100) NOT NULL,
    direction VARCHAR(20) NOT NULL CHECK (direction IN ('OWED_TO_YOU', 'YOU_OWE')),
    owed_amount BIGINT NOT NULL CHECK (owed_amount >= 0),
    settled_amount BIGINT NOT NULL DEFAULT 0 CHECK (settled_amount >= 0 AND settled_amount <= owed_amount),
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIAL', 'SETTLED')),
    settled_at TIMESTAMPTZ NULL,
    settlement_tx_ids UUID[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_peer_alloc_tx_contact UNIQUE (transaction_id, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_peer_alloc_user_contact_status
    ON peer_split_allocations(user_id, contact_id, status);
CREATE INDEX IF NOT EXISTS idx_peer_alloc_tx
    ON peer_split_allocations(transaction_id);

-- 5. BUG REPORTS TABLE
CREATE TABLE IF NOT EXISTS bug_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL CHECK (char_length(trim(title)) >= 1),
    description TEXT NOT NULL CHECK (char_length(trim(description)) >= 1),
    screen VARCHAR(100) NULL,
    app_version VARCHAR(40) NULL,
    platform VARCHAR(40) NULL,
    metadata JSONB NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bug_reports_user ON bug_reports(user_id, created_at DESC);

-- 6. SEED DEFAULT SYSTEM CATEGORIES (Matches in-memory seed UUIDs)
INSERT INTO categories (
    id, user_id, name, icon_name, color_hex, bg_class, text_class, classification, is_income, is_default
) VALUES
    ('00000000-0000-0000-0001-000000000001', NULL, 'Dining', 'UtensilsCrossed', '#f59e0b', 'bg-amber-500/15', 'text-amber-400', 'WANTS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000002', NULL, 'Groceries', 'ShoppingCart', '#10b981', 'bg-emerald-500/15', 'text-emerald-400', 'NEEDS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000003', NULL, 'Fuel/Travel', 'Fuel', '#38bdf8', 'bg-sky-500/15', 'text-sky-400', 'NEEDS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000004', NULL, 'Bills', 'Receipt', '#a855f7', 'bg-violet-500/15', 'text-violet-400', 'NEEDS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000005', NULL, 'Entertainment', 'Film', '#ec4899', 'bg-pink-500/15', 'text-pink-400', 'WANTS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000006', NULL, 'Shopping', 'ShoppingBag', '#f97316', 'bg-orange-500/15', 'text-orange-400', 'WANTS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000007', NULL, 'Salary', 'Briefcase', '#10b981', 'bg-emerald-500/15', 'text-emerald-400', 'INCOME', TRUE, TRUE),
    ('00000000-0000-0000-0001-000000000008', NULL, 'Freelance', 'DollarSign', '#06b6d4', 'bg-cyan-500/15', 'text-cyan-400', 'INCOME', TRUE, TRUE),
    ('00000000-0000-0000-0001-000000000009', NULL, 'Other', 'CircleDollarSign', '#94a3b8', 'bg-slate-500/15', 'text-slate-400', 'UNCATEGORIZED', FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;
