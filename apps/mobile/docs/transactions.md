# Transactions & Ledger Master Backend Architecture Specification (`transactions.md`)

> **Module**: Core Ledger Engine, Transactions, Accounts, Categories, Budgets, Splits & Financial Analytics  
> **Status**: Approved Production Architectural Specification  
> **Target Framework**: Golang 1.22+ (Clean Architecture) • PostgreSQL 16 / SQLite WASM  
> **Authoritative Frontend References**: `src/domain/models/types.ts`, `src/services/contracts/IFinanceRepository.ts`, `src/screens/activity/`, `src/screens/dashboard/`, `src/screens/logger/`, `src/screens/analytics/`, `src/screens/profile/`, `src/domain/parsers/smsParser.ts`  
> **Complementary Documentation**: `agent/auth.md`, `agent/backend.md`, `agent/DESIGN_SYSTEM.md`, `agent/PRD.md`

---

## Table of Contents
1. [Executive Summary & Architectural Invariants](#1-executive-summary--architectural-invariants)
2. [Frontend Component Audit & Database Schema Derivation](#2-frontend-component-audit--database-schema-derivation)
3. [Relational Database Schema (PostgreSQL 16)](#3-relational-database-schema-postgresql-16)
4. [Mermaid Entity-Relationship (ER) Architecture](#4-mermaid-entity-relationship-er-architecture)
5. [Golang Clean Architecture File & Package Structure](#5-golang-clean-architecture-file--package-structure)
6. [Domain Entities, Repository Contracts & Error Definitions](#6-domain-entities-repository-contracts--error-definitions)
7. [Comprehensive REST API Specification](#7-comprehensive-rest-api-specification)
8. [Core Business Logic & Financial Engines](#8-core-business-logic--financial-engines)
9. [Step-by-Step Implementation Roadmap](#9-step-by-step-implementation-roadmap)

---

## 1. Executive Summary & Architectural Invariants

The transactions and financial ledger module is the foundational engine of the personal finance system. In lockstep with the bank-grade authentication system defined in [`agent/auth.md`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/agent/auth.md), the transaction engine is engineered around six immutable architectural invariants:

1. **Integer Minor-Unit Currency Standard (`IntegerMoney`)**:
   - All monetary figures (`amount`, `current_balance`, `limit_amount`, `split_amount`) are strictly transmitted, calculated, and stored as signed 64-bit integers (`BIGINT` / `int64`) in the lowest denomination (e.g. Paise for `INR`, Cents for `USD`).
   - Floating-point arithmetic (`FLOAT`, `DOUBLE`, `REAL`) is strictly prohibited to eliminate precision drift and IEEE-754 rounding artifacts. ₹100.50 is always stored as `10050`.

2. **Atomic Balance Reconciliation**:
   - Every transaction write (`CREATE`, `UPDATE`, `DELETE`) is executed inside an atomic database transaction (`BEGIN ... COMMIT`).
   - Mutating an expense or income atomically adjusts the associated account balance.
   - `TRANSFER` transactions operate as atomic double-entry records between a source account and a destination account.

3. **Multi-Stage Revision History & Audit Trails**:
   - Modifications to existing transactions generate append-only revision records capturing timestamps, field-level diffs (`previousValue` vs `newValue`), and human-readable summaries.

4. **Multi-Category Split Allocation**:
   - Supports bill splitting where a parent transaction is divided into child allocations ($\sum \text{splits} == \text{totalAmount}$).

5. **Strict Temporal Standards**:
   - Dates are accepted and emitted in ISO-8601 UTC format (`YYYY-MM-DDTHH:mm:ssZ`).
   - Frontend presentation formats (e.g. `DD-MM-YYYY`) are managed by presentation adapters.

6. **Automated Bank SMS Ingestion & Deduplication**:
   - Raw transaction SMS alerts are ingested with cryptographic reference hash deduplication to prevent double-counting.

---

## 2. Frontend Component Audit & Database Schema Derivation

To guarantee that the backend database tables support 100% of client features without impedance mismatch, this section audits every single frontend screen and component in `src/screens/` and derives its database requirements:

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             FRONTEND COMPONENT MAP                               │
│                                                                                  │
│  [DashboardScreen]          [ActivityScreen]            [AnalyticsScreen]        │
│   ├── BalanceCard            ├── TransactionItem         ├── CashFlowBarChart    │
│   ├── BudgetProgressBar      ├── TransactionDetailDrawer ├── CategoryDonutDial   │
│   ├── QuickActions           ├── EditTransactionDrawer   ├── NeedsWantsCapsule   │
│   └── RecentActivity         └── Filter Bar              ├── SpendingVelocity    │
│                                                          └── SpendingCalendar    │
│  [AddTransactionDrawer]     [PaymentAccountsScreen]     [NotificationScreen]     │
│   ├── AmountKeypad           ├── AccountList             ├── SmsTemplatePicker   │
│   ├── CategorySplitEditor    └── AddAccountDrawer        └── ParsedSmsSimulation │
│   └── FormFields                                                                 │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Dashboard & Home Screen (`src/screens/dashboard/`)

| Frontend Component | UI Elements & Dynamic Computations | User Actions | Derived Database Tables & Columns Needed |
|---|---|---|---|
| **`BalanceCard.tsx`** | Total net worth balance, monthly income total, monthly spend total, income vs expense progress capsule. | Hide/Show balances, tap to inspect accounts. | • `accounts.current_balance`, `accounts.is_active`<br>• `transactions.amount`, `transactions.type`, `transactions.date` |
| **`BudgetProgressBar.tsx`** | Total monthly budget limit, cumulative monthly spent, budget percentage used, remaining allowance, burn pace indicator. | Tap to navigate to Budget Envelope breakdown in Analytics. | • `budgets.limit_amount`, `budgets.period`<br>• `categories.id`<br>• `transactions.amount`, `transactions.type`, `transactions.date` |
| **`QuickActions.tsx`** | 4 primary actions: "Add Expense", "Add Income", "Transfer", "Scan / Ingest SMS". | Opens `AddTransactionDrawer` with preselected type or SMS modal. | • `transactions.type` (`EXPENSE`, `INCOME`, `TRANSFER`)<br>• `transactions.source` (`MANUAL`, `AUTO_SMS`) |
| **`RecentActivity.tsx`** | Top 5 recent transactions with Category icon, Merchant name, Account mask (`4102`), Amount in JetBrains Mono, relative date. | Tap item to open `TransactionDetailDrawer`; tap "View All" to switch to Activity tab. | • `transactions.id`, `transactions.merchant_name`<br>• `transactions.amount`, `transactions.date`<br>• `accounts.mask_number`, `categories.icon_name` |

### 2.2 Activity & Ledger Screen (`src/screens/activity/`)

| Frontend Component | UI Elements & Dynamic Computations | User Actions | Derived Database Tables & Columns Needed |
|---|---|---|---|
| **`ActivityScreen.tsx`** | Paginated transaction feed grouped by date headers (Today, Yesterday, Specific Date); multi-filter toolbar: Type (`ALL`, `EXPENSE`, `INCOME`, `TRANSFER`), Date Preset (`LAST_7_DAYS`, `THIS_MONTH`, `CUSTOM`), Category Picker, Source (`ALL`, `AUTO_SMS`, `MANUAL`), Search Input (merchants, notes). | Filter, Search, Tap to inspect, Swipe-to-delete, Export filtered rows to CSV. | • `transactions` with composite indexes on `(user_id, date DESC)`, `(user_id, category_id)`, `(user_id, type)`<br>• Full-text search or `ILIKE` on `merchant_name` and `notes` |
| **`TransactionDetailDrawer.tsx`** | Hero amount display, category chip, account mask, merchant name, full date & time, user notes, category split allocations table, multi-step revision history timeline (Revision #, summary, previous/new values, timestamp), raw bank SMS payload excerpt. | Edit (opens `EditTransactionDrawer`), Delete (opens `ConfirmDeleteModal`). | • `transactions.raw_sms_text`<br>• `transactions.is_split`<br>• `transaction_splits` (child rows with `category_id`, `amount`, `note`)<br>• `transaction_edit_logs` (audit history) |
| **`EditTransactionDrawer.tsx`** | Form fields for amount keypad, merchant name, category picker, payment account picker, date picker, notes, and category split editor. | Save edits, which automatically appends an audit log entry. | • `transaction_edit_logs.field_changed`<br>• `transaction_edit_logs.previous_value`<br>• `transaction_edit_logs.new_value` |

### 2.3 Transaction Logger & Ingestion (`src/screens/logger/`)

| Frontend Component | UI Elements & Dynamic Computations | User Actions | Derived Database Tables & Columns Needed |
|---|---|---|---|
| **`AddTransactionDrawer.tsx`** | Two-step wizard: Step 1 = Amount Keypad with mathematical operations; Step 2 = Details & Categorization. | Select type (`EXPENSE`, `INCOME`, `TRANSFER`), pick category, pick account, enter merchant, set date, toggle split. | • `transactions` (insert)<br>• `accounts.current_balance` (atomic adjustment) |
| **`CategorySplitEditor.tsx`** | Bill splitting table allocating a single total amount across multiple categories. Real-time balance tracker ($Remaining = Total - \sum Splits$). | Add split row, select category per row, input amount per row, add note per row. | • `transaction_splits.transaction_id`<br>• `transaction_splits.category_id`<br>• `transaction_splits.amount`<br>• `transaction_splits.note` |
| **`AccountPickerModal.tsx`** | List of active user payment accounts with balance and mask. | Select debit account or transfer destination account. | • `accounts.id`, `accounts.name`, `accounts.mask_number`, `accounts.current_balance` |
| **`CategoryPickerModal.tsx`** | Grid of expense/income categories with Lucide icons and colors. | Select category or open `AddCategoryDrawer`. | • `categories.id`, `categories.name`, `categories.icon_name`, `categories.color_hex` |

### 2.4 Analytics & Intelligence (`src/screens/analytics/`)

| Frontend Component | UI Elements & Dynamic Computations | User Actions | Derived Database Tables & Columns Needed |
|---|---|---|---|
| **`CashFlowBarChart.tsx`** | Monthly/Weekly comparative bar chart of Total Income vs Total Expenses with delta indicator. | Timeframe switcher (`WEEK`, `MONTH`, `YEAR`). | • Aggregated query: `SUM(amount)` grouped by `type`, `date_trunc('month', date)` |
| **`CategoryDonutDial.tsx`** | Radial SVG donut chart showing category spending proportions, top category highlights, and drill-down drawer. | Tap arc to inspect transactions in that category. | • Aggregated query: `SUM(amount)` grouped by `category_id` where `type = 'EXPENSE'` |
| **`NeedsWantsCapsule.tsx`** | 50/30/20 financial rule breakdown: Needs (50%), Wants (30%), Savings/Investments (20%). | Visual ratio comparison against standard financial health targets. | • `categories.classification` (`NEEDS`, `WANTS`, `SAVINGS_INVESTMENT`, `UNCATEGORIZED`) |
| **`SpendingVelocityCard.tsx`** | Daily burn rate, projected month-end total, spending pace vs previous period comparison. | Visual pacing indicator (Under Budget / Over Budget). | • Aggregated query: `SUM(amount)` by day; comparison against `user_financial_profiles.monthly_income` |
| **`TopMerchantsCard.tsx`** | Top 5 merchants ranked by expenditure volume and transaction count. | Tap to open drawer listing all transactions for that merchant. | • Aggregated query: `SUM(amount)`, `COUNT(*)` grouped by `merchant_name` |
| **`SpendingCalendar.tsx`** | Monthly heatmap calendar with daily spending intensity dots. | Tap calendar cell to open `DateSpendDrawer` for that exact date. | • Aggregated query: `SUM(amount)` grouped by `DATE(date)` |
| **`BudgetEnvelopesSection.tsx`**| Category-by-category envelope list showing limit, spent, remaining, and alert threshold warnings. | Add/edit category budget limit. | • `budgets.limit_amount`, `budgets.alert_threshold_percent`<br>• Real-time spent calculation against `transactions` |

### 2.5 Profile, Accounts & Notification Ingestion

| Frontend Component | UI Elements & Dynamic Computations | User Actions | Derived Database Tables & Columns Needed |
|---|---|---|---|
| **`PaymentAccountsScreen.tsx`** | List of payment accounts (Savings, Credit Cards, Cash, Investments). Balance, mask, institution name, active toggle. | Add account, edit account, delete account. | • `accounts` CRUD operations |
| **`CategoryListScreen.tsx`** | List of default and custom categories with color previews and icons. | Create custom category, edit color/icon, delete category. | • `categories` CRUD operations |
| **`NotificationScreen.tsx`** | Automated notification feed: SMS captured, Salary credited, Budget exceeded alert, Insights. | Mark as read, dismiss, simulate incoming bank SMS. | • `notifications.id`, `notifications.type`, `notifications.message`<br>• `notifications.transaction_id`, `notifications.is_read` |
| **`smsParser.ts`** | Regular expressions parsing bank SMS for amount, debit/credit, account mask, merchant, and reference ID. | Real-time SMS ingestion. | • `transactions.sms_reference_id` (unique index for idempotency) |

---

## 3. Relational Database Schema (PostgreSQL 16)

```sql
-- =====================================================================
-- MASTER RELATIONAL DATABASE SCHEMA: LEDGER & TRANSACTIONS
-- Compliant with: 3NF, Foreign Key Cascades, Integer Money, UUID v4
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------
-- 3.1 ACCOUNTS TABLE
-- Manages cash wallets, bank savings, checking, credit cards, and investments.
-- ---------------------------------------------------------------------
CREATE TABLE accounts (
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

CREATE INDEX idx_accounts_user_id ON accounts(user_id);
CREATE INDEX idx_accounts_user_active ON accounts(user_id, is_active);

-- ---------------------------------------------------------------------
-- 3.2 CATEGORIES TABLE
-- Default system categories & custom user-defined categories.
-- ---------------------------------------------------------------------
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES users(id) ON DELETE CASCADE, -- NULL indicates global system default category
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    icon_name VARCHAR(50) NOT NULL,          -- Lucide icon name, e.g. "UtensilsCrossed", "ShoppingCart"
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

CREATE INDEX idx_categories_user_id ON categories(user_id);
CREATE INDEX idx_categories_user_income ON categories(user_id, is_income);

-- ---------------------------------------------------------------------
-- 3.3 BUDGETS TABLE
-- Category-level expenditure envelope limits & alert thresholds.
-- ---------------------------------------------------------------------
CREATE TABLE budgets (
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

CREATE INDEX idx_budgets_user_id ON budgets(user_id);

-- ---------------------------------------------------------------------
-- 3.4 TRANSACTIONS TABLE
-- Core ledger recording expenses, income, transfers, and SMS metadata.
-- ---------------------------------------------------------------------
CREATE TABLE transactions (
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

-- Fast query indices for activity feeds, analytics, and deduplication
CREATE INDEX idx_transactions_user_date ON transactions(user_id, date DESC);
CREATE INDEX idx_transactions_user_category ON transactions(user_id, category_id);
CREATE INDEX idx_transactions_user_account ON transactions(user_id, account_id);
CREATE INDEX idx_transactions_user_type ON transactions(user_id, type);
CREATE UNIQUE INDEX uq_transactions_sms_ref ON transactions(user_id, sms_reference_id) 
    WHERE sms_reference_id IS NOT NULL;

-- ---------------------------------------------------------------------
-- 3.5 TRANSACTION SPLITS TABLE
-- Child allocations for multi-category split bills.
-- ---------------------------------------------------------------------
CREATE TABLE transaction_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    amount BIGINT NOT NULL CHECK (amount > 0), -- Minor units in paise
    note VARCHAR(255) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_splits_transaction_id ON transaction_splits(transaction_id);

-- ---------------------------------------------------------------------
-- 3.6 TRANSACTION EDIT LOGS TABLE
-- Append-only audit history tracking revisions and field-level diffs.
-- ---------------------------------------------------------------------
CREATE TABLE transaction_edit_logs (
    id BIGSERIAL PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    revision_number INT NOT NULL DEFAULT 1,
    field_changed VARCHAR(50) NULL, -- e.g. "amount", "categoryId", "merchantName"
    previous_value TEXT NULL,
    new_value TEXT NULL,
    summary TEXT NOT NULL,          -- e.g. "Updated amount from ₹280 to ₹350"
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_edit_logs_tx ON transaction_edit_logs(transaction_id, revision_number);

-- ---------------------------------------------------------------------
-- 3.7 USER FINANCIAL PROFILES TABLE
-- Financial baseline: monthly income, goals, employment, budget start day.
-- ---------------------------------------------------------------------
CREATE TABLE user_financial_profiles (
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

-- ---------------------------------------------------------------------
-- 3.8 IN-APP NOTIFICATIONS TABLE
-- Telemetry alerts, budget thresholds, SMS captures, and salary credits.
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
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

CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
```

---

## 4. Mermaid Entity-Relationship (ER) Architecture

```mermaid
erDiagram
    USERS ||--o{ ACCOUNTS : "owns"
    USERS ||--o{ CATEGORIES : "defines"
    USERS ||--o{ BUDGETS : "configures"
    USERS ||--o{ TRANSACTIONS : "records"
    USERS ||--|| USER_FINANCIAL_PROFILES : "maintains"
    USERS ||--o{ NOTIFICATIONS : "receives"

    ACCOUNTS ||--o{ TRANSACTIONS : "debited/credited"
    CATEGORIES ||--o{ TRANSACTIONS : "categorizes"
    CATEGORIES ||--o{ BUDGETS : "scoped_to"

    TRANSACTIONS ||--o{ TRANSACTION_SPLITS : "subdivided_into"
    TRANSACTIONS ||--o{ TRANSACTION_EDIT_LOGS : "audited_by"
    TRANSACTIONS ||--o{ NOTIFICATIONS : "triggers"

    USERS {
        uuid id PK
        string email UK
        string mobile UK
        string name
    }

    ACCOUNTS {
        uuid id PK
        uuid user_id FK
        string name
        string type
        bigint current_balance
        string mask_number
        string currency
    }

    CATEGORIES {
        uuid id PK
        uuid user_id FK
        string name
        string icon_name
        string classification
        boolean is_income
    }

    BUDGETS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        bigint limit_amount
        string period
        int alert_threshold_percent
    }

    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        uuid account_id FK
        uuid destination_account_id FK
        uuid category_id FK
        string type
        bigint amount
        timestamptz date
        string source
        string merchant_name
        boolean is_split
        string sms_reference_id
    }

    TRANSACTION_SPLITS {
        uuid id PK
        uuid transaction_id FK
        uuid category_id FK
        bigint amount
        string note
    }

    TRANSACTION_EDIT_LOGS {
        bigint id PK
        uuid transaction_id FK
        uuid user_id FK
        int revision_number
        string field_changed
        text previous_value
        text new_value
        text summary
    }

    USER_FINANCIAL_PROFILES {
        uuid user_id PK, FK
        bigint monthly_income
        string primary_goal
        int savings_target_percent
        int budget_start_day
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        string type
        string title
        text message
        uuid transaction_id FK
        boolean is_read
    }
```

---

## 5. Golang Clean Architecture File & Package Structure

The backend transactions module directly follows the architecture established by `backend/internal/auth/`, adhering to Uncle Bob's Clean Architecture:

```
backend/
├── cmd/
│   └── api/
│       └── main.go                         # Initializes DB pools, DI wiring, Chi routing
├── internal/
│   ├── auth/                               # Auth & Session Module (COMPLETED)
│   │   ├── delivery/http/
│   │   ├── domain/
│   │   ├── repository/
│   │   └── usecase/
│   └── transaction/                        # Transaction, Ledger & Analytics Module (THIS SPEC)
│       ├── delivery/
│       │   └── http/
│       │       ├── handler.go              # HTTP request parsing, JSON envelope, status codes
│       │       ├── routes.go               # Chi router setup with JWT AuthMiddleware
│       │       ├── dto.go                  # Request / Response JSON DTO definitions
│       │       └── handler_test.go         # HTTP handler unit & table tests
│       ├── domain/
│       │   ├── models.go                   # Transaction, Account, Category, Budget, Split entities
│       │   ├── contracts.go                # Repository & Service interfaces (Dependency Inversion)
│       │   └── errors.go                   # Sentinel errors (ErrAccountNotFound, ErrInvalidSplit)
│       ├── usecase/
│       │   ├── transaction_usecase.go      # Atomic transaction creation, update, delete & reconciliation
│       │   ├── account_usecase.go          # Account balance queries, transfers, CRUD
│       │   ├── category_usecase.go         # Category management & default initialization
│       │   ├── budget_usecase.go           # Budget calculations, limit tracking, envelopes
│       │   ├── analytics_usecase.go        # Cash flow, velocity, needs vs wants, top merchants
│       │   ├── sms_ingest_usecase.go       # Bank SMS parsing, deduplication, auto-classification
│       │   └── usecase_test.go             # Business logic unit tests
│       └── repository/
│           ├── memory_repo.go              # Thread-safe in-memory repository for unit testing & mock mode
│           └── postgres_repo.go            # Production pgx/sqlx repository with atomic transactions
└── pkg/
    ├── response/                           # Unified JSON response envelope
    ├── validator/                          # Input validation helpers
    └── database/                           # Connection pool & migration runner
```

---

## 6. Domain Entities, Repository Contracts & Error Definitions

### 6.1 Domain Entities (`internal/transaction/domain/models.go`)

```go
package domain

import (
	"time"

	"github.com/google/uuid"
)

type IntegerMoney int64

type TransactionType string
const (
	TypeExpense  TransactionType = "EXPENSE"
	TypeIncome   TransactionType = "INCOME"
	TypeTransfer TransactionType = "TRANSFER"
)

type TransactionSource string
const (
	SourceManual    TransactionSource = "MANUAL"
	SourceAutoSMS   TransactionSource = "AUTO_SMS"
	SourceCSVImport TransactionSource = "CSV_IMPORT"
)

type AccountType string
const (
	AccountCash       AccountType = "CASH"
	AccountSavings    AccountType = "SAVINGS"
	AccountChecking   AccountType = "CHECKING"
	AccountCreditCard AccountType = "CREDIT_CARD"
	AccountInvestment AccountType = "INVESTMENT"
)

type CategoryClassification string
const (
	ClassNeeds       CategoryClassification = "NEEDS"
	ClassWants       CategoryClassification = "WANTS"
	ClassSavings     CategoryClassification = "SAVINGS_INVESTMENT"
	ClassIncome      CategoryClassification = "INCOME"
	ClassUncategorized CategoryClassification = "UNCATEGORIZED"
)

type SplitItem struct {
	ID            uuid.UUID    `json:"id"`
	TransactionID uuid.UUID    `json:"transaction_id"`
	CategoryID    uuid.UUID    `json:"category_id"`
	Amount        IntegerMoney `json:"amount"` // in paise
	Note          *string      `json:"note,omitempty"`
	CreatedAt     time.Time    `json:"created_at"`
}

type TransactionEditLog struct {
	ID             int64     `json:"id"`
	TransactionID  uuid.UUID `json:"transaction_id"`
	UserID         uuid.UUID `json:"user_id"`
	RevisionNumber int       `json:"revision_number"`
	FieldChanged   *string   `json:"field_changed,omitempty"`
	PreviousValue  *string   `json:"previous_value,omitempty"`
	NewValue       *string   `json:"new_value,omitempty"`
	Summary        string    `json:"summary"`
	CreatedAt      time.Time `json:"created_at"`
}

type Transaction struct {
	ID                   uuid.UUID            `json:"id"`
	UserID               uuid.UUID            `json:"user_id"`
	AccountID            uuid.UUID            `json:"account_id"`
	DestinationAccountID *uuid.UUID           `json:"destination_account_id,omitempty"`
	CategoryID           uuid.UUID            `json:"category_id"`
	Type                 TransactionType      `json:"type"`
	Amount               IntegerMoney         `json:"amount"` // in paise
	Currency             string               `json:"currency"`
	MerchantName         string               `json:"merchant_name"`
	Date                 time.Time            `json:"date"`
	Source               TransactionSource    `json:"source"`
	Notes                *string              `json:"notes,omitempty"`
	IsSplit              bool                 `json:"is_split"`
	Splits               []SplitItem          `json:"splits,omitempty"`
	RawSmsText           *string              `json:"raw_sms_text,omitempty"`
	SmsReferenceID       *string              `json:"sms_reference_id,omitempty"`
	CreatedAt            time.Time            `json:"created_at"`
	UpdatedAt            time.Time            `json:"updated_at"`
	EditHistory          []TransactionEditLog `json:"edit_history,omitempty"`
}

type Account struct {
	ID              uuid.UUID    `json:"id"`
	UserID          uuid.UUID    `json:"user_id"`
	Name            string       `json:"name"`
	Type            AccountType  `json:"type"`
	Currency        string       `json:"currency"`
	CurrentBalance  IntegerMoney `json:"current_balance"`
	MaskNumber      *string      `json:"mask_number,omitempty"`
	InstitutionName *string      `json:"institution_name,omitempty"`
	Color           *string      `json:"color,omitempty"`
	IsActive        bool         `json:"is_active"`
	CreatedAt       time.Time    `json:"created_at"`
	UpdatedAt       time.Time    `json:"updated_at"`
}

type Category struct {
	ID             uuid.UUID              `json:"id"`
	UserID         *uuid.UUID             `json:"user_id,omitempty"`
	Name           string                 `json:"name"`
	IconName       string                 `json:"icon_name"`
	ColorHex       string                 `json:"color_hex"`
	BgClass        string                 `json:"bg_class"`
	TextClass      string                 `json:"text_class"`
	Classification CategoryClassification `json:"classification"`
	IsIncome       bool                   `json:"is_income"`
	IsDefault      bool                   `json:"is_default"`
	CreatedAt      time.Time              `json:"created_at"`
	UpdatedAt      time.Time              `json:"updated_at"`
}

type Budget struct {
	ID                    uuid.UUID    `json:"id"`
	UserID                uuid.UUID    `json:"user_id"`
	CategoryID            uuid.UUID    `json:"category_id"`
	LimitAmount           IntegerMoney `json:"limit_amount"`
	Period                string       `json:"period"`
	AlertThresholdPercent int          `json:"alert_threshold_percent"`
	CreatedAt             time.Time    `json:"created_at"`
	UpdatedAt             time.Time    `json:"updated_at"`
}

type FinanceSummary struct {
	TotalBalance       IntegerMoney `json:"total_balance"`
	MonthlyIncome      IntegerMoney `json:"monthly_income"`
	MonthlySpent       IntegerMoney `json:"monthly_spent"`
	MonthlyBudgetLimit IntegerMoney `json:"monthly_budget_limit"`
	MonthlyBudgetSpent IntegerMoney `json:"monthly_budget_spent"`
	BudgetUsedPercent  float64      `json:"budget_used_percent"`
	BudgetRemaining    IntegerMoney `json:"budget_remaining"`
}
```

### 6.2 Repository Contracts (`internal/transaction/domain/contracts.go`)

```go
package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
)

type TransactionFilter struct {
	Type        *TransactionType
	CategoryID  *uuid.UUID
	AccountID   *uuid.UUID
	Source      *TransactionSource
	StartDate   *time.Time
	EndDate     *time.Time
	SearchQuery *string
	Limit       int
	Offset      int
}

type TransactionRepository interface {
	Create(ctx context.Context, tx *Transaction) error
	GetByID(ctx context.Context, userID, id uuid.UUID) (*Transaction, error)
	List(ctx context.Context, userID uuid.UUID, filter TransactionFilter) ([]Transaction, int64, error)
	Update(ctx context.Context, tx *Transaction, editLog *TransactionEditLog) error
	Delete(ctx context.Context, userID, id uuid.UUID) error
	ExistsBySmsRef(ctx context.Context, userID uuid.UUID, smsRef string) (bool, error)
}

type AccountRepository interface {
	Create(ctx context.Context, account *Account) error
	GetByID(ctx context.Context, userID, id uuid.UUID) (*Account, error)
	GetByMask(ctx context.Context, userID uuid.UUID, mask string) (*Account, error)
	List(ctx context.Context, userID uuid.UUID) ([]Account, error)
	Update(ctx context.Context, account *Account) error
	UpdateBalance(ctx context.Context, accountID uuid.UUID, delta IntegerMoney) error
	Delete(ctx context.Context, userID, id uuid.UUID) error
}

type CategoryRepository interface {
	Create(ctx context.Context, category *Category) error
	GetByID(ctx context.Context, id uuid.UUID) (*Category, error)
	List(ctx context.Context, userID uuid.UUID) ([]Category, error)
	Update(ctx context.Context, category *Category) error
	Delete(ctx context.Context, userID, id uuid.UUID) error
}

type BudgetRepository interface {
	Upsert(ctx context.Context, budget *Budget) error
	GetByCategory(ctx context.Context, userID, categoryID uuid.UUID) (*Budget, error)
	List(ctx context.Context, userID uuid.UUID) ([]Budget, error)
	Delete(ctx context.Context, userID, id uuid.UUID) error
}

type AnalyticsRepository interface {
	GetCashFlow(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]CashFlowPoint, error)
	GetCategorySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]CategorySpendPoint, error)
	GetTopMerchants(ctx context.Context, userID uuid.UUID, start, end time.Time, limit int) ([]MerchantSpendPoint, error)
	GetDailySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]DailySpendPoint, error)
}
```

### 6.3 Domain Sentinel Errors (`internal/transaction/domain/errors.go`)

```go
package domain

import "errors"

var (
	ErrTransactionNotFound   = errors.New("transaction not found")
	ErrAccountNotFound       = errors.New("account not found")
	ErrCategoryNotFound      = errors.New("category not found")
	ErrBudgetNotFound        = errors.New("budget not found")
	ErrInvalidAmount         = errors.New("transaction amount must be greater than zero")
	ErrInvalidSplitTotal     = errors.New("sum of split amounts must equal total transaction amount")
	ErrDuplicateSms          = errors.New("transaction already ingested from this SMS reference")
	ErrInsufficientBalance   = errors.New("insufficient account balance for this operation")
	ErrInvalidTransferTarget = errors.New("destination account cannot be identical to source account")
	ErrCategoryInUse         = errors.New("cannot delete category with linked active transactions")
	ErrAccountInUse          = errors.New("cannot delete account with linked active transactions")
)
```

---

## 7. Comprehensive REST API Specification

All endpoints are mounted under `/api/v1` and require standard JWT `Bearer <token>` authentication with client context injection via `AuthMiddleware`.

### 7.1 Transactions Endpoints (`/api/v1/transactions`)

| Method | Path | Summary | Query / Payload | Responses |
|---|---|---|---|---|
| `GET` | `/api/v1/transactions` | List & filter transactions | `type`, `category_id`, `account_id`, `source`, `start_date`, `end_date`, `query`, `limit`, `offset` | `200 OK`: `[]Transaction`, `meta: { total, limit, offset }` |
| `POST` | `/api/v1/transactions` | Create new transaction | `{ account_id, category_id, type, amount, merchant_name, date, notes?, is_split?, splits? }` | `201 Created`: `Transaction` |
| `GET` | `/api/v1/transactions/{id}` | Inspect single transaction | Path param `id` (UUID) | `200 OK`: `Transaction` with `splits` & `edit_history` |
| `PUT` | `/api/v1/transactions/{id}` | Update existing transaction | `{ account_id?, category_id?, amount?, merchant_name?, date?, notes?, splits? }` | `200 OK`: `Transaction` |
| `DELETE`| `/api/v1/transactions/{id}` | Delete transaction | Path param `id` (UUID) | `200 OK`: `message: "Transaction deleted successfully"` |
| `POST` | `/api/v1/transactions/ingest-sms` | Ingest bank SMS alert | `{ raw_sms_text, account_mask?, reference_id? }` | `201 Created`: `Transaction` |

### 7.2 Accounts Endpoints (`/api/v1/accounts`)

| Method | Path | Summary | Query / Payload | Responses |
|---|---|---|---|---|
| `GET` | `/api/v1/accounts` | List user accounts | None | `200 OK`: `[]Account` |
| `POST` | `/api/v1/accounts` | Create payment account | `{ name, type, currency?, initial_balance?, mask_number?, institution_name?, color? }` | `201 Created`: `Account` |
| `GET` | `/api/v1/accounts/{id}` | Get account details | Path param `id` | `200 OK`: `Account` |
| `PUT` | `/api/v1/accounts/{id}` | Update account details | `{ name?, mask_number?, institution_name?, color?, is_active? }` | `200 OK`: `Account` |
| `DELETE`| `/api/v1/accounts/{id}` | Delete account | Path param `id` | `200 OK`: `message: "Account deleted"` |

### 7.3 Categories & Budgets Endpoints (`/api/v1/categories`, `/api/v1/budgets`)

| Method | Path | Summary | Query / Payload | Responses |
|---|---|---|---|---|
| `GET` | `/api/v1/categories` | List user & default categories | None | `200 OK`: `[]Category` |
| `POST` | `/api/v1/categories` | Create custom category | `{ name, icon_name, color_hex, bg_class, text_class, classification?, is_income? }` | `201 Created`: `Category` |
| `PUT` | `/api/v1/categories/{id}` | Update category | `{ name?, icon_name?, color_hex?, bg_class?, text_class?, classification? }` | `200 OK`: `Category` |
| `DELETE`| `/api/v1/categories/{id}` | Delete category | Path param `id` | `200 OK`: `message: "Category deleted"` |
| `GET` | `/api/v1/budgets` | List active budgets | None | `200 OK`: `[]Budget` |
| `PUT` | `/api/v1/budgets` | Set category budget | `{ category_id, limit_amount, period?, alert_threshold_percent? }` | `200 OK`: `Budget` |

### 7.4 Analytics & Ledger Summary Endpoints (`/api/v1/analytics`, `/api/v1/summary`)

| Method | Path | Summary | Query / Payload | Responses |
|---|---|---|---|---|
| `GET` | `/api/v1/summary` | Dashboard summary | None | `200 OK`: `FinanceSummary` |
| `GET` | `/api/v1/analytics/cashflow` | Cash flow bar points | `timeframe` (`WEEK`, `MONTH`, `YEAR`), `start_date`, `end_date` | `200 OK`: `[]CashFlowPoint` |
| `GET` | `/api/v1/analytics/categories` | Donut category breakdown | `start_date`, `end_date` | `200 OK`: `[]CategorySpendPoint` |
| `GET` | `/api/v1/analytics/needs-wants` | 50/30/20 budget breakdown | `start_date`, `end_date` | `200 OK`: `NeedsWantsReport` |
| `GET` | `/api/v1/analytics/merchants` | Top merchant spending | `limit` (default 5), `start_date`, `end_date` | `200 OK`: `[]MerchantSpendPoint` |
| `GET` | `/api/v1/analytics/velocity` | Daily burn rate & pacing | `start_date`, `end_date` | `200 OK`: `VelocityReport` |
| `GET` | `/api/v1/analytics/calendar` | Daily spending heatmap | `month` (e.g. `2026-09`) | `200 OK`: `[]DailySpendPoint` |

---

## 8. Core Business Logic & Financial Engines

### 8.1 Atomic Balance Adjustment Engine
When a transaction occurs, the account balance is modified inside a database transaction:
- **`EXPENSE`**: `Account.CurrentBalance -= Transaction.Amount`
- **`INCOME`**: `Account.CurrentBalance += Transaction.Amount`
- **`TRANSFER`**: 
  - `SourceAccount.CurrentBalance -= Transaction.Amount`
  - `DestinationAccount.CurrentBalance += Transaction.Amount`
- **`DELETE`**: Inverse of creation logic.
- **`UPDATE`**: Computes difference ($\Delta$) between previous amount and new amount and applies net adjustment.

### 8.2 Category Split Validation Engine
Before writing a split transaction:
$$\sum_{i=1}^{n} \text{Splits}[i].\text{Amount} == \text{Transaction}.\text{Amount}$$
If the sum does not match, the transaction is rejected with HTTP 400 `INVALID_SPLIT_TOTAL`.

### 8.3 Revision Audit Trail Generator
When `PUT /api/v1/transactions/{id}` is executed:
1. Fetch existing transaction record.
2. Compare each mutable field (`Amount`, `CategoryID`, `AccountID`, `MerchantName`, `Date`, `Notes`, `Splits`).
3. If changes exist:
   - Compute incremented `RevisionNumber = len(ExistingLogs) + 1`.
   - Generate summary: `"Updated amount from ₹X to ₹Y"` or `"Changed category to Groceries"`.
   - Store revision log in `transaction_edit_logs`.

### 8.4 Automated Bank SMS Parser & Ingestion Engine
1. Matches regex against Indian banking SMS templates (HDFC, ICICI, SBI, Axis, UPI).
2. Extracts: `Amount` (converts to paise), `Type` (`debited` $\rightarrow$ `EXPENSE`, `credited` $\rightarrow$ `INCOME`), `AccountMask` (e.g. `**4102`), `MerchantName`, and `ReferenceID`.
3. Resolves `AccountID` by matching `AccountMask` against `accounts.mask_number`.
4. Checks `transactions` table for existing `sms_reference_id` to prevent duplicate ingestion.
5. Emits `SMS_CAPTURED` notification to `notifications` table.

---

## 9. Step-by-Step Implementation Roadmap

| Phase | Milestone | Deliverables | Verification Criteria |
|---|---|---|---|
| **Phase 1** | **Database Schema & Migrations** | PostgreSQL DDL migrations for `accounts`, `categories`, `budgets`, `transactions`, `transaction_splits`, `transaction_edit_logs`. | Schema applied, foreign keys validated, indices verified. |
| **Phase 2** | **Domain Entities & Repository Interfaces** | `models.go`, `contracts.go`, `errors.go` in `internal/transaction/domain/`. | Go types compile, 0 lint warnings. |
| **Phase 3** | **Memory & Postgres Repositories** | `memory_repo.go` for tests, `postgres_repo.go` with atomic transactions. | 100% repository unit tests passing. |
| **Phase 4** | **Core Use Cases** | `transaction_usecase.go`, `account_usecase.go`, `category_usecase.go`, `budget_usecase.go`. | Unit tests for balance reconciliation, splits, and edit trails pass. |
| **Phase 5** | **HTTP Delivery Layer & Chi Routes** | `handler.go`, `routes.go`, `dto.go` in `internal/transaction/delivery/http/`. | Endpoints wired to `cmd/api/main.go`, protected by `AuthMiddleware`. |
| **Phase 6** | **Analytics & SMS Ingestion Engine** | `analytics_usecase.go`, `sms_ingest_usecase.go`, cash flow, 50/30/20, velocity. | E2E tests for analytics calculations and SMS deduplication pass. |
| **Phase 7** | **Frontend Client API Integration** | `src/services/api/transactionApiClient.ts`, wire `MockFinanceRepository` to backend. | Full React app operates seamlessly with Go backend. |
