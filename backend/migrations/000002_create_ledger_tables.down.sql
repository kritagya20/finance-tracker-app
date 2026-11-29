-- ---------------------------------------------------------------------
-- 000002_create_ledger_tables.down.sql
-- Rollback for Ledger & Transaction Tables
-- ---------------------------------------------------------------------

DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS user_financial_profiles CASCADE;
DROP TABLE IF EXISTS transaction_edit_logs CASCADE;
DROP TABLE IF EXISTS transaction_splits CASCADE;
DROP TABLE IF EXISTS transactions CASCADE;
DROP TABLE IF EXISTS budgets CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS accounts CASCADE;
