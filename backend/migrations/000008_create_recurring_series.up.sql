-- ---------------------------------------------------------------------
-- 000008_create_recurring_series.up.sql
-- Adds Splits-inspired Recurring Series linking, optional scheduled bill
-- occurrences, transaction foreign key + index, activity grouping pref,
-- and static reference dropdown options.
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS recurring_series (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL CHECK (char_length(trim(title)) >= 1),
    series_kind VARCHAR(20) NOT NULL CHECK (series_kind IN ('TRACKED_GROUP', 'SCHEDULED_BILL')),
    type VARCHAR(20) NOT NULL DEFAULT 'EXPENSE' CHECK (type IN ('EXPENSE', 'INCOME', 'TRANSFER')),

    default_category_id UUID NULL REFERENCES categories(id) ON DELETE SET NULL,
    default_account_id UUID NULL REFERENCES accounts(id) ON DELETE SET NULL,
    reference_amount BIGINT NULL CHECK (reference_amount > 0), -- Paise baseline for diff comparison
    match_keywords TEXT[] NOT NULL DEFAULT '{}',

    group_in_feed BOOLEAN NOT NULL DEFAULT TRUE,

    frequency VARCHAR(20) NULL CHECK (frequency IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY')),
    day_of_month INT NULL CHECK (day_of_month BETWEEN 1 AND 31),
    next_due_date DATE NULL,
    remind_when_due BOOLEAN NOT NULL DEFAULT FALSE,

    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_recurring_series_user_status
    ON recurring_series(user_id, status);

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS recurring_series_id UUID NULL
        REFERENCES recurring_series(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_user_series_date
    ON transactions(user_id, recurring_series_id, date DESC)
    WHERE recurring_series_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS recurring_bill_occurrences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    series_id UUID NOT NULL REFERENCES recurring_series(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    due_date DATE NOT NULL,
    expected_amount BIGINT NOT NULL CHECK (expected_amount > 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'SKIPPED')),
    transaction_id UUID NULL REFERENCES transactions(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_recurring_bill_slot UNIQUE (series_id, due_date)
);

CREATE INDEX IF NOT EXISTS idx_recurring_bill_user_status_date
    ON recurring_bill_occurrences(user_id, status, due_date ASC);

ALTER TABLE user_financial_profiles
    ADD COLUMN IF NOT EXISTS activity_group_recurring BOOLEAN NOT NULL DEFAULT TRUE;

INSERT INTO ref_dropdown_options (group_key, value, label, description, sort_order, metadata, is_active)
VALUES
    ('recurring_series_kind', 'TRACKED_GROUP', 'Frequent Series (Grouped)', 'Group repetitive daily/weekly spends into one monthly summary card', 1, '{}', TRUE),
    ('recurring_series_kind', 'SCHEDULED_BILL', 'Scheduled Bill', 'Fixed-date recurring payment with cumulative tracking & due matching', 2, '{}', TRUE),
    ('recurring_frequency', 'MONTHLY', 'Monthly', 'Repeats once a month', 1, '{}', TRUE),
    ('recurring_frequency', 'QUARTERLY', 'Quarterly', 'Repeats every 3 months', 2, '{}', TRUE),
    ('recurring_frequency', 'YEARLY', 'Yearly', 'Repeats once a year', 3, '{}', TRUE),
    ('recurring_frequency', 'WEEKLY', 'Weekly', 'Repeats once a week', 4, '{}', TRUE)
ON CONFLICT (group_key, value) DO NOTHING;
