-- ---------------------------------------------------------------------
-- 000002_create_ledger_tables.up.sql
-- Master Relational Schema for Ledger, Accounts, Categories, Budgets,
-- Transactions, Splits, Edit Logs, Financial Profiles, and Notifications.
-- ---------------------------------------------------------------------

-- 1. ACCOUNTS TABLE
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    type VARCHAR(30) NOT NULL CHECK (type IN ('CASH', 'SAVINGS', 'CHECKING', 'CREDIT_CARD', 'INVESTMENT')),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    current_balance BIGINT NOT NULL DEFAULT 0, -- Stored in minor units (paise/cents)
    mask_number VARCHAR(10) NULL,             -- e.g. "4102", "8819", "CASH"
    institution_name VARCHAR(100) NULL,        -- e.g. "HDFC Bank", "ICICI Bank"
    color VARCHAR(30) NULL,                    -- Hex or theme token e.g. "#3b82f6"
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_accounts_user_active ON accounts(user_id, is_active);

-- 2. CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES users(id) ON DELETE CASCADE, -- NULL for global system default categories
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    icon_name VARCHAR(50) NOT NULL,          -- Lucide icon identifier
    color_hex VARCHAR(10) NOT NULL,          -- Hex color, e.g. "#f59e0b"
    bg_class VARCHAR(50) NOT NULL,           -- Tailwind background class, e.g. "bg-amber-500/15"
    text_class VARCHAR(50) NOT NULL,         -- Tailwind text class, e.g. "text-amber-400"
    classification VARCHAR(30) NOT NULL DEFAULT 'NEEDS' 
        CHECK (classification IN ('NEEDS', 'WANTS', 'SAVINGS_INVESTMENT', 'INCOME', 'UNCATEGORIZED')),
    is_income BOOLEAN NOT NULL DEFAULT FALSE,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_user_income ON categories(user_id, is_income);

-- 3. BUDGETS TABLE
CREATE TABLE IF NOT EXISTS budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    limit_amount BIGINT NOT NULL CHECK (limit_amount > 0), -- Stored in minor units (paise)
    period VARCHAR(20) NOT NULL DEFAULT 'MONTHLY' CHECK (period IN ('MONTHLY', 'WEEKLY')),
    alert_threshold_percent INT NOT NULL DEFAULT 80 CHECK (alert_threshold_percent BETWEEN 1 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_category_budget_period UNIQUE (user_id, category_id, period)
);

CREATE INDEX IF NOT EXISTS idx_budgets_user_id ON budgets(user_id);

-- 4. TRANSACTIONS TABLE
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    destination_account_id UUID NULL REFERENCES accounts(id) ON DELETE RESTRICT, -- Used when type = 'TRANSFER'
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    type VARCHAR(20) NOT NULL CHECK (type IN ('EXPENSE', 'INCOME', 'TRANSFER')),
    amount BIGINT NOT NULL CHECK (amount > 0), -- Minor units in paise
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    merchant_name VARCHAR(150) NOT NULL CHECK (char_length(trim(merchant_name)) >= 1),
    date TIMESTAMPTZ NOT NULL,                 -- Transaction timestamp in ISO-8601 UTC
    source VARCHAR(30) NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'AUTO_SMS', 'CSV_IMPORT')),
    notes TEXT NULL,
    is_split BOOLEAN NOT NULL DEFAULT FALSE,
    raw_sms_text TEXT NULL,
    sms_reference_id VARCHAR(100) NULL,        -- Unique bank/UPI reference number for idempotency
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_category ON transactions(user_id, category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_account ON transactions(user_id, account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_type ON transactions(user_id, type);
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_sms_ref ON transactions(user_id, sms_reference_id) 
    WHERE sms_reference_id IS NOT NULL;

-- 5. TRANSACTION SPLITS TABLE
CREATE TABLE IF NOT EXISTS transaction_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    amount BIGINT NOT NULL CHECK (amount > 0), -- Minor units in paise
    note VARCHAR(255) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_splits_transaction_id ON transaction_splits(transaction_id);

-- 6. TRANSACTION EDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS transaction_edit_logs (
    id BIGSERIAL PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    revision_number INT NOT NULL DEFAULT 1,
    field_changed VARCHAR(50) NULL,
    previous_value TEXT NULL,
    new_value TEXT NULL,
    summary TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_edit_logs_tx ON transaction_edit_logs(transaction_id, revision_number);

-- 7. USER FINANCIAL PROFILES TABLE
CREATE TABLE IF NOT EXISTS user_financial_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    currency_symbol VARCHAR(5) NOT NULL DEFAULT '₹',
    monthly_income BIGINT NOT NULL DEFAULT 0, -- Minor units in paise
    primary_goal VARCHAR(30) NOT NULL DEFAULT 'SAVINGS_INVESTING' 
        CHECK (primary_goal IN ('EMERGENCY_FUND', 'SAVINGS_INVESTING', 'EXPENSE_CONTROL', 'DEBT_FREE')),
    employment_type VARCHAR(30) NOT NULL DEFAULT 'SALARIED' 
        CHECK (employment_type IN ('SALARIED', 'FREELANCE', 'BUSINESS', 'STUDENT', 'OTHER', 'FREELANCE_BUSINESS', 'STUDENT_OTHER')),
    savings_target_percent INT NOT NULL DEFAULT 20 CHECK (savings_target_percent BETWEEN 0 AND 100),
    budget_start_day INT NOT NULL DEFAULT 1 CHECK (budget_start_day BETWEEN 1 AND 28),
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. IN-APP NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL CHECK (type IN ('SMS_CAPTURED', 'SALARY_CREDITED', 'BUDGET_ALERT', 'INSIGHT', 'SYSTEM')),
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    transaction_id UUID NULL REFERENCES transactions(id) ON DELETE SET NULL,
    metadata JSONB NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
