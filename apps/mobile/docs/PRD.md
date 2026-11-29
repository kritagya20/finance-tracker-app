# Product Requirements Document (PRD): Personal Finance Tracker
**Document Version:** 1.0.0-PROD  
**Status:** Approved for Engineering & Backend Delivery  
**Target Release:** 2026 / 2027  
**Core Stack:** React 19 / TypeScript (Web Frontend) • Local-First Storage (IndexedDB / SQLite) • Serverless Zero-Knowledge Google Drive Cloud Vault (`appDataFolder`) • Google Identity (OAuth 2.0 PKCE)  
**Security Model:** Zero-Knowledge Client-Side Encryption (AES-256-GCM + Argon2id) • Dual Mandatory Credentials (Email + Mobile) • Bank-Grade MPIN Isolation • Strict Integer Minor-Unit Currency (`paise`)  

---

## Table of Contents

- [01. Product Vision and Principles](#01-product-vision-and-principles)
  - [1.1 Problem Statement](#11-problem-statement)
  - [1.2 Target Users](#12-target-users)
  - [1.3 Product Goals](#13-product-goals)
  - [1.4 Non-Goals](#14-non-goals)
  - [1.5 Product Differentiators](#15-product-differentiators)
  - [1.6 Guiding Principles](#16-guiding-principles)
- [02. Personas and User Journeys](#02-personas-and-user-journeys)
  - [2.1 Detailed User Personas](#21-detailed-user-personas)
  - [2.2 Persona Journeys (End-to-End Walkthroughs)](#22-persona-journeys-end-to-end-walkthroughs)
- [03. Functional Requirements](#03-functional-requirements)
  - [3.1 Transactions & Ingestion](#31-transactions--ingestion)
  - [3.2 Payment Accounts & Instruments](#32-payment-accounts--instruments)
  - [3.3 Categories & Classification Engine](#33-categories--classification-engine)
  - [3.4 Budgeting & Envelope Tracking](#34-budgeting--envelope-tracking)
  - [3.5 Recurring Entries & Commitments](#35-recurring-entries--commitments)
  - [3.6 Financial Analytics & Intelligence](#36-financial-analytics--intelligence)
  - [3.7 Expense Splitting & Multi-Category Allocations](#37-expense-splitting--multi-category-allocations)
  - [3.8 Import & Export Capabilities](#38-import--export-capabilities)
  - [3.9 Backup, Cloud Vault & Data Portability](#39-backup-cloud-vault--data-portability)
  - [3.10 Notification Center & SMS Simulator](#310-notification-center--sms-simulator)
  - [3.11 User Settings, Support & Bug Reporting](#311-user-settings-support--bug-reporting)
- [04. Privacy and Security Requirements](#04-privacy-and-security-requirements)
  - [4.1 Local-First Guarantees](#41-local-first-guarantees)
  - [4.2 Threat Model](#42-threat-model)
  - [4.3 Encryption Boundaries & Cryptographic Ciphers](#43-encryption-boundaries--cryptographic-ciphers)
  - [4.4 Key Management Hierarchy](#44-key-management-hierarchy)
  - [4.5 System & Runtime Permissions](#45-system--runtime-permissions)
  - [4.6 Data Retention, Shredding & Account Deletion](#46-data-retention-shredding--account-deletion)
- [05. Data Model and Financial Rules](#05-data-model-and-financial-rules)
  - [5.1 Domain Entities & Relationship Diagram](#51-domain-entities--relationship-diagram)
  - [5.2 Monetary Precision Standard (`IntegerMoney`)](#52-monetary-precision-standard-integermoney)
  - [5.3 Multi-Currency Architecture & Numbering Systems](#53-multi-currency-architecture--numbering-systems)
  - [5.4 Transaction Lifecycle & State Transitions](#54-transaction-lifecycle--state-transitions)
  - [5.5 Account Balance Computation & Transfer Mechanics](#55-account-balance-computation--transfer-mechanics)
  - [5.6 Reporting Rules, Time Horizons & Date Boundaries](#56-reporting-rules-time-horizons--date-boundaries)
- [06. Architecture and API Contracts](#06-architecture-and-api-contracts)
  - [06.1 Client Architecture (React 19 + TypeScript)](#061-client-architecture-react-19--typescript)
  - [06.2 Local Persistence Layer (Encrypted SQLite / IndexedDB)](#062-local-persistence-layer-encrypted-sqlite--indexeddb)
  - [06.3 Go Backend Architecture (Golang + Clean Architecture)](#063-go-backend-architecture-golang--clean-architecture)
  - [06.4 PostgreSQL Persistence & Schema Migrations](#064-postgresql-persistence--schema-migrations)
  - [06.5 Unified API Response Envelope](#065-unified-api-response-envelope)
  - [06.6 Comprehensive REST API Specification (42 Endpoints)](#066-comprehensive-rest-api-specification-42-endpoints)
- [07. Backup, Synchronization and Recovery](#07-backup-synchronization-and-recovery)
  - [7.1 Opt-in Philosophy & Explicit Consent](#71-opt-in-philosophy--explicit-consent)
  - [7.2 Conflict Resolution Model](#72-conflict-resolution-model)
  - [7.3 Offline Change Queuing & Resilient Retries](#73-offline-change-queuing--resilient-retries)
  - [7.4 Idempotency & Deduplication Engine](#74-idempotency--deduplication-engine)
  - [7.5 Key Recovery & Device Loss Contingency](#75-key-recovery--device-loss-contingency)
- [08. Observability and Operations](#08-observability-and-operations)
  - [8.1 Zero-PII Structured Logging](#81-zero-pii-structured-logging)
  - [8.2 Metrics & Telemetry (Prometheus / Grafana)](#82-metrics--telemetry-prometheus--grafana)
  - [8.3 Distributed Tracing (OpenTelemetry)](#83-distributed-tracing-opentelemetry)
  - [8.4 Alerting Rules & Operational Runbooks](#84-alerting-rules--operational-runbooks)
  - [8.5 Deployment Pipeline, Backups & Disaster Recovery](#85-deployment-pipeline-backups--disaster-recovery)
- [09. Testing and Acceptance Criteria](#09-testing-and-acceptance-criteria)
  - [9.1 Test Pyramid Strategy](#91-test-pyramid-strategy)
  - [9.2 Acceptance Test Suites & Pass Conditions](#92-acceptance-test-suites--pass-conditions)
- [10. Delivery Roadmap and Open Decisions](#10-delivery-roadmap-and-open-decisions)
  - [10.1 Phased Delivery Roadmap](#101-phased-delivery-roadmap)
  - [10.2 Technical Risks & Mitigations](#102-technical-risks--mitigations)
  - [10.3 Unresolved Architectural Decisions](#103-unresolved-architectural-decisions)
  - [10.4 Explicit Approval Gates](#104-explicit-approval-gates)

---

# 01. Product Vision and Principles

### 1.1 Problem Statement
Mainstream personal finance applications operate almost universally on a centralized, server-dominated paradigm. Users are forced to transmit unencrypted bank statements, salary details, account balances, real-time geolocation data, and intimate transaction trails to corporate servers. This legacy architecture presents catastrophic risks:
1. **Pervasive Surveillance & Monetization:** User financial histories are frequently profiled, aggregated, and monetized for third-party loan targeting, credit card ads, and insurance underwriting.
2. **Centralized Data Breach Vulnerability:** A single breach of a centralized database exposes the net worth, account numbers, and living habits of millions of individuals.
3. **Fragile Network Dependency:** Applications cease functioning, exhibit blocking latency, or fail to log expenses whenever internet connectivity is degraded, during flight travel, or in remote geographies.
4. **Data Hostage & Vendor Lock-In:** Exporting complete, clean ledger data is deliberately constrained to retain users within closed ecosystems.

### 1.2 Target Users
- **Privacy-First Professionals & Engineers:** Individuals who refuse to link their primary bank credentials to third-party screen-scraping or aggregator aggregators.
- **Salaried Knowledge Workers & Freelancers:** Budget-conscious earners in high-velocity economic hubs (India, SE Asia, Global) managing multiple payment instruments (UPI, Credit Cards, Savings Accounts, Cash Wallets) seeking daily spending pace clarity.
- **Cash & Multi-Instrument Spenders:** Users who split transactions between cash, debit, and credit cards and need precise envelope budgeting without IEEE-754 decimal rounding inaccuracies.
- **Digital Nomads & Global Citizens:** Users transacting across foreign currencies who require local multi-currency tracking without forced online conversion overwrite.

### 1.3 Product Goals
- **100% Offline Autonomy:** Every financial operation—adding transactions, editing, viewing analytics, computing net balances, envelope progress, and searching—must execute locally on-device without a network connection.
- **Mathematical Infallibility:** Represent and store 100% of currency values as 64-bit integer minor units (`IntegerMoney` in paise/cents), eliminating IEEE-754 floating-point drift across all engines and databases.
- **Zero-Knowledge Cloud Sync:** Cloud synchronization and remote backup are strictly opt-in. When enabled, payloads are encrypted on the client device using AES-256-GCM with keys derived via Argon2id. The backend server never possesses decryption keys.
- **Glanceable Financial Intelligence:** Provide real-time velocity metrics (Daily Pace, Burn Rate, Needs/Wants/Savings 50/30/20 breakdown, and Cash Flow) without sending ledger entries to external AI APIs.
- **Bank-Grade User Ergonomics:** Follow a refined, cohesive mobile-first design system (`DESIGN_SYSTEM.md`) with 48px touch targets, zero third-party icon packages, strict `DD-MM-YYYY` date formats, and clean credential isolation.

### 1.4 Non-Goals
- **No Direct Plaid/Yodlee Bank Scraping:** The application will not store bank online banking passwords or scrape banking portals via third-party aggregators.
- **No Financial Product Marketplace:** The app will never display loan advertisements, sponsored credit card offers, or affiliate lead-generation banners.
- **No In-App Securities Brokerage:** The application is an analytical tracker and financial cockpit; it will not execute stock trades, crypto swaps, or banking payments directly.
- **No Third-Party Cloud AI Integration:** Raw financial records will never be piped to OpenAI, Anthropic, or external LLM endpoints for cloud summarization. All analytics are computed deterministically on-device.

### 1.5 Product Differentiators
| Dimension | Traditional FinTech (Mint, Walnut, CRED) | Personal Finance Tracker (This Product) |
| :--- | :--- | :--- |
| **Data Residence** | Central Cloud DB (Plaintext) | Local-First (Device Storage / Encrypted SQLite) |
| **Offline Usability** | Read-only cache or disabled | Fully functional Read & Write offline |
| **Cloud Backup** | Mandatory, server-readable | Strictly opt-in, Zero-Knowledge Encrypted |
| **Monetary Math** | Floating-point decimals (`float64`) | 64-bit Integer Minor Units (`paise` / `int64`) |
| **Telemetry & Privacy**| User transaction tracking & ad profiling | Zero-PII, zero financial tracking in logs |
| **Icon & UI Dependencies** | Bloated third-party icon libraries | Zero 3rd-party icon packages; native SVG module |
| **Date Standard** | Localized arbitrary formats | Strict project-wide standard: `DD-MM-YYYY` |

### 1.6 Guiding Principles
1. **Local-First, Always:** The device is the primary source of truth. The backend is an optional, zero-knowledge storage auxiliary.
2. **Privacy by Default:** Data minimization guides all architecture. If data can stay on device, it never leaves the device.
3. **Clean Decoupling (Hexagonal Architecture):** The core deterministic financial engine is completely isolated from UI rendering and network protocols.
4. **Auditability & Determinism:** Financial states are reproducible. Any balance is the exact arithmetic sum of transactions and opening states.
5. **Human-Centric Security:** Bank-grade MPIN challenge workflows prevent accidental shoulder-surfing while preserving seamless local biometric access.

---

# 02. Personas and User Journeys

### 2.1 Detailed User Personas

#### Persona 1: Rohan Sharma — The Local-Only Privacy Purist
- **Demographics:** 29, Senior Systems Engineer, Bengaluru, India.
- **Context:** Highly security-conscious. Refuses to give cloud services access to his banking records. Operates a de-googled mobile device.
- **Needs:** Fast manual transaction entry, offline receipt tracking, complete data sovereignty, and zero network calls to remote hosts.

#### Persona 2: Priya Patel — The High-Paced Salaried Spender
- **Demographics:** 26, Product Designer, Mumbai, India.
- **Context:** Transacts 5–10 times daily using UPI (Swiggy, Uber, Quick Commerce, Coffee). Receives monthly salary on the 1st.
- **Needs:** Ambient awareness of daily spending pace ("Am I burning through my salary too fast?"), SMS-driven transaction logging, and visual category envelope budgets.

#### Persona 3: Vikram Mehta — The Prudent Cloud Backup User
- **Demographics:** 35, Financial Consultant, New Delhi, India.
- **Context:** Wants the convenience of encrypted cloud backup in case his phone is damaged or replaced, but demands zero-knowledge encryption guarantees.
- **Needs:** Effortless cloud snapshot backups, clear sync status indicators (Green/Amber), cryptographic checksum integrity verification, and instant recovery.

#### Persona 4: Ananya Sen — The Multi-Device Power User
- **Demographics:** 32, Tech Founder, Singapore / Bengaluru.
- **Context:** Logs daily cash and card expenses on her phone while traveling, but conducts in-depth monthly budget reviews and CSV audits on her laptop.
- **Needs:** Seamless cross-device synchronization, conflict-free reconciliation between offline mobile logging and desktop edits, and unified balances.

#### Persona 5: Arjun & Kabir — The Shared Expense & Split Duo
- **Demographics:** 24, Roommates & Startup Colleagues, Pune, India.
- **Context:** Frequently makes joint supermarket and utility payments where a single invoice contains items for multiple categories and shared obligations.
- **Needs:** Multi-category split transactions, granular line-item categorization, and net expense calculations.

---

### 2.2 Persona Journeys (End-to-End Walkthroughs)

```mermaid
flowchart TD
    subgraph Onboarding ["1. Onboarding & Security"]
        A[Launch Web App] --> B[Signup: Name + Phone/Email]
        B --> C[Verify SMS OTP - 30s Countdown]
        C --> D[Create 6-Digit MPIN]
        D --> E[Profile Setup: Goals + Income + Cycle Day]
    end

    subgraph DailyUse ["2. Daily Financial Cycle"]
        E --> F[Dashboard: Balance Card & Pacing Bar]
        F --> G{Transaction Ingestion}
        G -->|Manual FAB| H[Amount Keypad -> Category/Account -> Save]
        G -->|Auto SMS| I[SMS Parser -> Notification -> Auto-Logged]
    end

    subgraph Analysis ["3. Analytics & Review"]
        H --> J[Analytics: Spending Pace & S-Curve]
        I --> J
        J --> K[Category Breakdown & Top Merchants]
        J --> L[Habits: Spending Calendar & 50/30/20]
    end

    subgraph BackupSync ["4. Backup & Recovery"]
        L --> M[Profile: Backup Data Screen]
        M --> N[Client-Side AES-256 Encryption]
        N --> O[Transmit Ciphertext Snapshot to Go Backend]
        O --> P[Encrypted Cloud Vault Stored with SHA-256]
    end
```

#### Journey 1: Rohan's Offline Local-Only Journey
1. **First Run:** Rohan opens the web app in an offline browser environment or PWA container.
2. **Registration:** He enters his display name and sets an Argon2id-hashed 6-digit MPIN. No remote account creation occurs; all credentials persist in local secure storage.
3. **Onboarding Setup:** He configures his primary financial goal (`GROW_WEALTH`), monthly salary benchmark, and salary reset day (`1st`).
4. **Daily Logging:** After paying ₹180 at a local café in cash, Rohan taps the center `+` FAB. The full-screen `AmountKeypad` opens. He types `180`, taps *Continue*, picks the *Dining* category and *Cash Wallet*, and taps *Save Transaction*.
5. **Real-Time Update:** The local finance engine calculates the new cash balance in under 5ms. The dashboard reflects the updated outflow. Rohan inspects network logs: **0 network packets dispatched**.

#### Journey 2: Priya's SMS Detection & Pace Tracking Journey
1. **SMS Notification:** Priya receives a bank SMS from HDFC Bank: `"Sent Rs.480.00 from HDFC Bank A/C **4102 to SWIGGY on 17-Sep-26. UPI Ref: 6291048821."`
2. **Simulation / Ingestion:** The on-device `smsParser` captures the text, identifies the ₹480 outflow, extracts merchant `"Swiggy"`, maps it to `"Dining"`, and binds it to account `**4102`.
3. **Push Notification:** A high-priority in-app notification appears: `"Transaction Logged: ₹480 at Swiggy"`.
4. **Pacing Feedback:** Opening the app, the hero *Spending Pace* card compares her cumulative spend against the cycle day. Because her burn rate is within bounds, the badge displays `✓ On Track`. Tapping into *Analytics*, she views her category breakdown and top merchant rankings.

#### Journey 3: Vikram's Zero-Knowledge Backup & Restore Journey
1. **Security Hub:** Vikram navigates to *Profile* → *Security & Identity* → *Backup Data*.
2. **Status Inspection:** He observes the single status dot is Amber (`Cloud Snapshot: Pending`).
3. **Encrypted Snapshot Creation:** He taps *Sync Now*. The client packages the local SQLite ledger, derives an encryption key from his 6-digit MPIN via Argon2id, encrypts the database payload with AES-256-GCM, and produces a SHA-256 checksum.
4. **Cloud Transmission (Google Drive `appDataFolder`):** The client transmits the ciphertext blob (`ledger_vault.enc`) directly to Vikram's personal Google Drive Application Data folder via the Google Drive API v3. No corporate server ever receives the payload.
5. **Visual Confirmation:** The status dot transitions to Emerald Green (`Cloud Snapshot: Synced`), and the verified checksum is shown. Vikram's plaintext records never crossed the wire, and the file is hidden from regular Drive views.

#### Journey 4: Ananya's Multi-Device Synchronization Journey
1. **Device Pairing:** Ananya signs into the web app on her laptop using the same Google Account (`OAuth 2.0 PKCE`) and enters her 6-digit MPIN.
2. **Encrypted Cloud Restore:** The web client fetches `ledger_vault.enc` from her Google Drive `appDataFolder`, decrypts the payload locally with her MPIN, and hydrates IndexedDB.
3. **Local Mutex & Automatic Cloud Sync:** When she updates a budget limit on her laptop, the local database updates instantly. On reconnecting to the internet, an updated encrypted snapshot is saved to Google Drive. Her mobile app detects the newer `modifiedTime` on resume and merges the update deterministically.


#### Journey 5: Arjun & Kabir's Split Transaction Journey
1. **Large Expense Incurred:** Arjun pays ₹3,200 at a hypermarket for groceries, household cleaning supplies, and personal personal care items.
2. **Keypad Entry:** Arjun launches the transaction drawer, inputs ₹3,200, and toggles *Split Transaction*.
3. **Multi-Category Allocation:**
   - Groceries: ₹1,800
   - Bills & Utilities (Cleaning): ₹900
   - Shopping (Personal): ₹500
4. **Validation:** The split editor displays a running remaining balance of ₹0. The submit button activates.
5. **Auditing:** In the *Activity* tab, the transaction is marked with a split capsule (`Split (3)`). Expanding the drawer reveals the exact itemized sub-breakdown.

---

# 03. Functional Requirements

### 3.1 Transactions & Ingestion
- **FR-TX-001 (Manual Keypad Ingestion):**
  - Two-step drawer workflow (`AddTransactionDrawer`):
    - **Step 1:** Full-screen calculator keypad (`AmountKeypad`) supporting rapid input, backspace, clear, and decimal entry. Displays live currency formatting (`₹`).
    - **Step 2:** Form metadata (`TransactionFormFields`): Category picker modal, Account picker modal, Date picker, Merchant counterparty, Notes, and optional Multi-Category Split editor.
- **FR-TX-002 (Transaction Types):** Support `EXPENSE` (outflow/debit), `INCOME` (inflow/credit), and `TRANSFER` (inter-account liquidity movement).
- **FR-TX-003 (SMS Parser & Auto-Ingestion):**
  - Pure on-device deterministic regex parser (`smsParser.ts`) capable of extracting:
    - Amount in integer paise
    - Transaction direction (Debit vs Credit)
    - Counterparty / Merchant name (Swiggy, Amazon, Uber, Zomato, Bescom, etc.)
    - Account last-4 mask (e.g., `4102`)
    - Intelligent category heuristic assignment.
  - Interactive SMS Parser Playground inside `NotificationScreen` allowing users to test raw bank SMS strings and ingest test records directly.
- **FR-TX-004 (Transaction Inspection & Audit Trail):**
  - Dedicated `TransactionDetailDrawer` displaying:
    - Clean header title (`Transaction Details`) with single `ArrowLeft` navigation.
    - Category icon, category name, type badge, amount in `font-mono`, merchant name, and source capsule (`AUTO_SMS`, `MANUAL`, `CSV_IMPORT`).
    - Bank/instrument mask and execution timestamp formatted strictly as `DD-MM-YYYY, hh:mm A`.
    - Verbatim raw SMS quotation box for auditability when source is `AUTO_SMS`.
    - Stepper timeline audit rail with uniform dots (`size-2.5 rounded-full bg-violet-500`) showing `Current State`, creation timestamp, and complete history of edits (previous vs new values).
- **FR-TX-005 (Transaction Modification):**
  - Dedicated `EditTransactionDrawer` allowing inline updates of amount, category, account, date, merchant, and notes.
  - Generates immutable `TransactionEditLog` records capturing exact timestamps and delta summaries.
- **FR-TX-006 (Transaction Deletion):**
  - Swipe-left gesture on transaction rows triggers visual deletion cues (`SwipeableTransactionItem`).
  - Destructive confirmation modal (`ConfirmDeleteModal`) prevents accidental data loss.

### 3.2 Payment Accounts & Instruments
- **FR-ACC-001 (Supported Instrument Types):**
  - `CASH`: Physical currency wallet.
  - `SAVINGS`: Standard consumer savings bank accounts (e.g., HDFC, ICICI, SBI).
  - `CHECKING` / `CURRENT`: Business or checking accounts.
  - `CREDIT_CARD`: Revolving credit lines with credit limit tracking.
  - `INVESTMENT`: Demat accounts, mutual fund portfolios, and deposits.
- **FR-ACC-002 (Account Protection Invariant):**
  - The default system Cash account (`acc_cash`) is strictly immutable from deletion. The UI disables the delete CTA, and backend APIs reject deletion attempts with HTTP `400 Bad Request`.
- **FR-ACC-003 (Account Management Screen):**
  - Dedicated `PaymentAccountsScreen` with search filtering and instrument tab filtering (`ALL`, `BANK`, `CARD`, `WALLET`).
  - Drawer-based creation (`AddAccountDrawer`) capturing: Name, Type, Initial/Current Balance in paise, 4-digit Account Mask, Institution Name, and Theme Color.
  - Account modification drawer (`EditAccountDetailsDrawer`).

### 3.3 Categories & Classification Engine
- **FR-CAT-001 (System Default Categories):**
  - Pre-seeded system categories: *Dining*, *Groceries*, *Fuel/Travel*, *Bills*, *Entertainment*, *Shopping*, *Salary*, *Freelance*.
  - **Immutability Invariant:** Categories flagged with `isDefault: true` cannot be renamed or deleted. Their monthly budget limits, however, remain fully configurable.
- **FR-CAT-002 (Custom User Categories):**
  - Users can create unlimited custom categories via `AddCategoryDrawer`.
  - Configurable attributes: Name, SVG icon selection from the native icon registry, theme color hex, Tailwind styling classes, and category direction (`Expense` vs `Income`).
- **FR-CAT-003 (Category Management Hub):**
  - `CategoryListScreen` with live search and segment filtering (`ALL`, `EXPENSES`, `INCOME`).
  - Income categories display emerald green badges (`bg-emerald-500/10 text-emerald-400`); expense categories display rose badges (`bg-rose-500/10 text-rose-400`).

### 3.4 Budgeting & Envelope Tracking
- **FR-BDG-001 (Envelope Budget Allocation):**
  - Users can assign monthly budget limits (`limitAmount` in integer paise) to any expense category.
  - Overall monthly spending ceiling can be set globally or computed as the sum of category envelopes.
- **FR-BDG-002 (Pacing & Burn Rate Tracking):**
  - `SpendingPaceCard` / `BudgetProgressBar` on the Dashboard and Analytics screens calculates:
    - Elapsed days in active cycle vs total days in month.
    - Consumed budget percentage vs time elapsed percentage.
    - Daily Burn Rate (`Math.ceil` to whole rupees in `font-mono`).
    - Dynamic status badge: `✓ On Track` (if spend pace ≤ day pace) or `Pacing High` (if spend pace > day pace).
- **FR-BDG-003 (Budget Envelopes Section):**
  - Visual progress bars for every category with limit amounts.
  - Status capsules: `Healthy`, `Near Limit` (≥ 80%), or `+₹X Over` (with rose styling when spend exceeds limit).

### 3.5 Recurring Entries & Commitments
- **FR-REC-001 (Recurring Commitments Engine):**
  - Track fixed and variable recurring obligations: Salaries, Apartment Rent, EMIs, Utility Bills, and Software/Streaming Subscriptions.
  - Configurable cadence: `WEEKLY`, `MONTHLY`, `QUARTERLY`, `ANNUALLY`.
  - Next due date projection and remaining days countdown.
- **FR-REC-002 (Upcoming Commitments Ambient Awareness):**
  - Dashboard ambient warnings for recurring debits due within the subsequent 7 calendar days to prevent account balance deficits.

### 3.6 Financial Analytics & Intelligence
- **FR-ANA-001 (Architecture & Domain Tabs):**
  - Analytics screen body is strictly organized into four non-overlapping domain tabs:
    1. **Spending:** Hero Spending Pace card, Category Donut Dial / Segmented Bar, Top Spending Destinations, and Budget Envelopes.
    2. **Income:** Total Inflow summary, Income source distribution, and Savings Rate Ring.
    3. **Trends:** Spending Velocity interactive S-curve area chart and 12-Month Cash Flow bar chart.
    4. **Habits:** Spending Calendar density heatmap, cycling average metrics, and Needs/Wants/Savings 50/30/20 allocation.
- **FR-ANA-002 (Header Date Capsule Popover):**
  - Timeframe filter is housed in the top-right header capsule (`[ Sep 2026 ▾ ]`).
  - Presets: `This Week`, `This Month`, `Last Month`, `This Year`, `Last 90 Days`, and `Custom Range` via `CalendarPicker`.
  - **Explicit Confirmation Invariant:** Selecting presets highlights options without auto-dismissal; users must tap **"Done"** to commit the filter.
  - Touch swipe gestures: Swipe left advances to the next month; swipe right returns to the previous month.
- **FR-ANA-003 (Top Spending Destinations):**
  - Single numeric rank pill (`1`, `2`, `3`, `4`, `5`) avoiding avatar noise.
  - Uncut merchant names with proportional subtle progress fills (`bg-violet-500/[0.05]`).
  - Tap opens `TopMerchantsDrawer` displaying complete transaction histories for that merchant.
- **FR-ANA-004 (Spending Calendar & Cycling Averages):**
  - Calendar grid displaying daily spending density.
  - Cycling footer carousel transitioning every 4 seconds between:
    - `Daily Avg`
    - `Weekday Avg`
    - `Weekend Avg`
  - Values are ceiled (`Math.ceil`) to whole rupees without decimals in `font-mono`.
  - Tapping any date opens `DateSpendDrawer` listing all expenses executed on that date.
- **FR-ANA-005 (Needs, Wants & Savings Breakdown):**
  - Analyzes outflow distribution according to the 50/30/20 framework.
  - Displays dynamic contextual alert backgrounds (`bg-rose-500/[0.08]`, `bg-amber-500/[0.08]`, `bg-emerald-500/[0.08]`).
  - Mandatory dedicated guidance line 2 with prefix **`Recommended benchmark:`** in `font-mono text-[11px] text-theme-muted`.

### 3.7 Expense Splitting & Multi-Category Allocations
- **FR-SPL-001 (Line-Item Category Splitting):**
  - Transactions can be split across multiple categories within `AddTransactionDrawer` and `EditTransactionDrawer`.
  - Real-time arithmetic validation ensures the sum of `splits[].amount` equals the parent transaction `amount` exactly.
  - Running balance indicators prevent submission if residual unallocated paise exist.
- **FR-SPL-002 (Shared Expense Obligations):**
  - Mark transactions as split with external peers, recording counterparty notes and pending receivable shares.

### 3.8 Import & Export Capabilities
- **FR-IMP-001 (RFC-4180 Compliant CSV Export):**
  - Available from the `ActivityScreen` header.
  - Generates downloadable CSV with columns: `Date (DD-MM-YYYY)`, `Merchant / Payee`, `Type`, `Amount (INR)`, `Category`, `Account`, `Source`, `Notes`.
  - Proper quote escaping and newline handling.
- **FR-IMP-002 (Encrypted JSON Backup Export):**
  - Available from `VaultScreen` / `BackupScreen`.
  - Exports complete user payload (profile, accounts, categories, budgets, transactions, edit logs) formatted as a structured JSON file (`finance-export.json`).
- **FR-IMP-003 (CSV & Bank Statement Ingestion):**
  - Local browser parser normalizing bank statements without sending files to any backend server.
  - Duplicate detection engine matching `(date, amount, merchantName)`.

### 3.9 Backup, Cloud Vault & Data Portability (Google Drive `appDataFolder`)
- **FR-BKP-001 (Zero-Knowledge Cloud Vault via Google Drive):**
  - Accessible via `ProfileScreen` → `Backup Data` → `BackupScreen`.
  - **Visual Indicator Dot Invariant:** Profile row displays strictly a single indicator dot (Green = synced, Amber = pending/local-only) with no text badges.
  - Client performs Argon2id key derivation from the user's 6-digit MPIN and AES-256-GCM authenticated encryption before transmitting `ledger_vault.enc` directly to the user's personal Google Drive Application Data folder (`spaces=appDataFolder`).
  - Displays cryptographic SHA-256 checksum and unbacked state title: `'Cloud Snapshot: Pending'`.
  - Zero corporate servers: The application host never stores or inspects user financial records.
- **FR-BKP-002 (Automatic Internet Reconnect Sync):**
  - Configurable toggle (`autoBackupEnabled`, defaults to true) that automatically detects network connectivity (`navigator.onLine`, app focus) and dispatches a debounced (5s) updated snapshot to Google Drive whenever ledger records are added or edited.
  - Conflict detection: Reads Google Drive `modifiedTime` on app launch and seamlessly reconciles differences using monotonic transaction UUID logs and Last-Write-Wins (LWW).


### 3.10 Notification Center & SMS Simulator
- **FR-NOT-001 (Push & In-App Notification Hub):**
  - Dedicated `NotificationScreen` displaying system alerts, salary credit events, budget threshold warnings, and captured SMS receipts.
  - Filter tabs: `ALL`, `SMS_CAPTURED`, `ALERTS`, `SYSTEM`.
  - Swipeable item dismissal and tap-through routing to inspect related transactions.
- **FR-NOT-002 (Interactive SMS Simulator):**
  - In-screen developer & user tool with pre-loaded Indian bank SMS templates (Swiggy, Amazon, Uber, TechCorp Salary, BESCOM Utility) and custom text input.
  - Parses and injects transactions into the live ledger with instant push notification generation.

### 3.11 User Settings, Support & Bug Reporting
- **FR-SET-001 (Credential Isolation & MPIN Management):**
  - Personal profile data is strictly decoupled from MPIN changes.
  - `ChangeMpinDrawer` 4-stage workflow:
    1. Identity challenge (Biometric challenge or SMS OTP with 30s countdown).
    2. Enter New 6-digit MPIN (`font-mono`, anti-weak pattern validation).
    3. Confirm New MPIN.
    4. Explicit success confirmation.
- **FR-SET-002 (Currency & Numbering Preferences):**
  - `CurrencySettingsScreen` supporting 10 global currencies (INR, USD, EUR, GBP, AED, JPY, CAD, AUD, SGD, CHF).
  - Numbering system toggle: Indian System (Lakhs & Crores) vs International System (Millions & Billions).
- **FR-SET-003 (Support & Bug Reporting):**
  - `ReportBugDrawer` with feature name, remarks, and optional 5MB image attachment.
  - Submits via `BugReportService` with fallback to local persistent audit queue (`app_bug_reports`).

---

# 04. Privacy and Security Requirements

### 4.1 Local-First Guarantees
1. **Zero Cold-Start Network Dependency:** The app launches instantly from local cache/PWA service worker. All CRUD actions execute against IndexedDB / SQLite.
2. **Zero Plaintext Transmission:** The backend server never receives unencrypted transaction amounts, merchant names, or bank account identifiers.
3. **Local Ledger Dominance:** The local SQLite database is the primary authority. Remote servers act solely as encrypted blob vaults.

### 4.2 Threat Model
| Threat Vector | Attack Scenario | Architecture Mitigation |
| :--- | :--- | :--- |
| **Cloud Database Breach** | Attacker dumps entire PostgreSQL database. | All financial payloads are stored as zero-knowledge AES-256-GCM ciphertext. Attacker obtains zero plaintext records. |
| **Stolen Physical Device** | Unauthorized person gains access to user's phone. | Local database encrypted via platform keystore. App requires biometric unlock or 6-digit MPIN. Balances obfuscated by default. |
| **Account Takeover (ATO)** | Attacker steals web session cookie or JWT. | Server cannot decrypt vault data without user MPIN/passphrase. Access tokens expire in 15 mins. Refresh token rotation enforced. |
| **BOLA / IDOR Attacks** | Attacker modifies URL parameter `/api/v1/transactions/:id`. | Strict server-side ownership checks (`WHERE id = $1 AND user_id = $2`). Vault blobs keyed to authenticated claims. |
| **Replay & Tampering** | Attacker intercepts and replays encrypted sync payload. | AES-256-GCM authenticated encryption (GMAC tag). Payloads include monotonic event IDs, nonces, and timestamps. |
| **Credential Brute Force**| Bot tries all 1,000,000 6-digit MPIN permutations. | Argon2id key derivation makes brute force computationally prohibitive. Redis rate-limiting locks attempts after 5 failures. |
| **Log Leakage** | Engineer inspects production logs to view customer balances. | Zero-PII logging standard. Amounts, merchant strings, and account numbers are strictly scrubbed by logging filters. |

### 4.3 Encryption Boundaries & Cryptographic Ciphers
```
+---------------------------------------------------------------------------------+
| CLIENT ENVIRONMENT (Browser / Native Container)                                 |
|                                                                                 |
|  [Plaintext Financial Ledger]                                                   |
|          |                                                                      |
|          v                                                                      |
|  Argon2id (MPIN + Salt) --------> Master Key Encryption Key (KEK)               |
|                                         |                                       |
|                                         v                                       |
|                             AES-256-GCM Encryption                              |
|                                         |                                       |
|                                         v                                       |
|                             [Ciphertext Snapshot Blob]                          |
+-----------------------------------------|---------------------------------------+
                                          | TLS 1.3 Transport
                                          v
+---------------------------------------------------------------------------------+
| SERVER ENVIRONMENT (Go Backend + PostgreSQL Cloud Vault)                         |
|                                                                                 |
|  Stores solely:                                                                 |
|  - User UUID & Authentication Credentials                                        |
|  - Encrypted Ciphertext Blob (`bytea`)                                          |
|  - SHA-256 Integrity Checksum                                                   |
|  - Timestamp & Payload Byte Count                                               |
|  *ZERO DECRYPTION KEYS RESIDE ON SERVER*                                        |
+---------------------------------------------------------------------------------+
```
- **Symmetric Cipher:** AES-256-GCM (Galois/Counter Mode) with unique 96-bit random IVs for every snapshot, providing authenticated confidentiality and integrity.
- **Key Derivation Function:** Argon2id (`time_cost=3`, `memory_cost=64MB`, `parallelism=4`).
- **Transport Security:** Strict TLS 1.3 with HSTS (`max-age=31536000; includeSubDomains; preload`).

### 4.4 Key Management Hierarchy
1. **User Root Entropy:** Derived from the user's 6-digit MPIN combined with a high-entropy client salt generated at registration.
2. **Key Encryption Key (KEK):** Output of Argon2id derivation, held solely in volatile client memory while authenticated.
3. **Data Encryption Key (DEK):** Cryptographically random 256-bit key used to encrypt the local SQLite database and sync snapshots.
4. **Platform Secure Enclave:** On mobile (React Native/iOS/Android), the DEK is sealed inside iOS Keychain / Android Keystore backed by Secure Enclave / TEE hardware.

### 4.5 System & Runtime Permissions
- **Web App (Current):**
  - `Storage`: Persistent IndexedDB allocation (`navigator.storage.persist()`).
  - `Clipboard`: Optional read for pasting bank SMS text into the simulator.
- **Mobile Container (React Native Roadmap):**
  - `READ_SMS` (Android): Optional, explicitly requested on first launch to power real-time SMS capture.
  - `USE_BIOMETRIC`: Face ID / Touch ID / Fingerprint challenge authentication.

### 4.6 Data Retention, Shredding & Account Deletion
- **Instant Client Purge:** Tapping *Reset Local Ledger Database* in `ProfileScreen` overwrites IndexedDB tables, removes encryption keys from volatile memory and `localStorage`, and triggers a hard reload.
- **Right to be Forgotten (GDPR / DPDP Compliance):** Calling `DELETE /api/v1/auth/account` executes a cascaded deletion of the user row, encrypted backup snapshots, session tokens in Redis, and support tickets in PostgreSQL. Backups are rotated out within 14 days.

---

# 05. Data Model and Financial Rules

### 5.1 Domain Entities & Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : owns
    USER ||--o{ CATEGORY : defines
    USER ||--o{ TRANSACTION : executes
    USER ||--o{ BUDGET : sets
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ BUG_REPORT : submits
    
    ACCOUNT ||--o{ TRANSACTION : funds
    CATEGORY ||--o{ TRANSACTION : classifies
    CATEGORY ||--o{ BUDGET : limits
    
    TRANSACTION ||--o{ SPLIT_ITEM : contains
    TRANSACTION ||--o{ TRANSACTION_EDIT_LOG : tracks
    TRANSACTION ||--o| NOTIFICATION : triggers
```

### 5.2 Monetary Precision Standard (`IntegerMoney`)
- **Strict Invariant:** All financial amounts across the application—transaction amounts, account balances, budget caps, goals, and split items—MUST be represented and stored as **64-bit signed integers in minor units** (`IntegerMoney`).
  - Indian Rupee (INR): `100 paise = ₹1.00`. An amount of ₹1,499.50 is stored as `149950`.
  - US Dollar (USD): `100 cents = $1.00`. An amount of $50.25 is stored as `5025`.
  - Japanese Yen (JPY): `1 yen = ¥1`. Stored directly as integer units (`5000`).
- **IEEE-754 Floating-Point Prohibition:** Using JavaScript `number` floats (e.g. `100.5`) or SQL `FLOAT` / `DOUBLE` / `NUMERIC` with floating precision for money storage or calculation is **strictly prohibited**.
- **Display Conversion:** Only during the final string formatting pass in `moneyUtils.ts` is the integer divided by 100 for display, formatted through `Intl.NumberFormat`.

### 5.3 Multi-Currency Architecture & Numbering Systems
- **Currency Isolation:** Every transaction records its original currency ISO 4217 code (e.g. `INR`, `USD`, `EUR`). The system never mutates historical amounts with converted exchange rates.
- **Numbering System Formats:**
  - **Indian System (`en-IN`):** Numbers formatted with Lakh and Crore boundaries (e.g. `₹1,00,000.00` or `₹1.50 Cr`).
  - **International System (`en-US`):** Numbers formatted with Million and Billion boundaries (e.g. `$100,000.00` or `$1.50 M`).

### 5.4 Transaction Lifecycle & State Transitions
1. **Creation:** Ingested via Manual Keypad (`MANUAL`), SMS Parser (`AUTO_SMS`), or File Import (`CSV_IMPORT`). Emits `TransactionCreated` event, decrements source account balance, increments category spend, checks budget envelope threshold.
2. **Inspection:** Displayed in Activity feed and Analytics. Can be filtered, searched, and grouped by date.
3. **Modification:** User edits fields in `EditTransactionDrawer`. Calculates delta adjustment on associated account balance. Appends audit log entry (`TransactionEditLog`).
4. **Deletion:** User confirms deletion in `ConfirmDeleteModal`. Reverses balance impact on associated account. Removes from active ledger.

### 5.5 Account Balance Computation & Transfer Mechanics
- **Account Balance Formula:**
  $$\text{Current Balance} = \text{Opening Balance} + \sum \text{Income} - \sum \text{Expense} + \sum \text{Transfers In} - \sum \text{Transfers Out}$$
- **Transfers:** A `TRANSFER` transaction atomically debits the source account and credits the destination account by the exact same `IntegerMoney` quantity.

### 5.6 Reporting Rules, Time Horizons & Date Boundaries
- **Strict Date Format Invariant:** All dates across the entire application MUST be displayed strictly in **`DD-MM-YYYY`** format (e.g. `23-09-2026`). Timestamps with time must be displayed in **`DD-MM-YYYY, hh:mm A`** in `font-mono`.
- **System Start Date:** Invariant system floor is **`01-01-2026`** (`APP_MIN_DATE_STR`). Transactions prior to this date are rejected.
- **Rounding Rule:** Averages displayed in analytics (Daily Pace, Weekday Avg, Weekend Avg) are ceiled (`Math.ceil`) to whole currency units without decimal points.

---

# 06. Architecture and API Contracts

### 06.1 Client Architecture (React 19 + TypeScript)
The frontend follows clean separation of concerns and the repository adapter pattern:

```
[UI Components & Drawers]
          |
          v
  [useFinance() Hook]
          |
          v
  [FinanceService Singleton]
          |
          v
[IFinanceRepository Contract]
     /                   \
    v                     v
[MockFinanceRepository]  [ApiFinanceRepository]
(Current Local Engine)   (Go Backend REST Client)
```

- **Zero 3rd-Party Icon Packages Invariant:** No imports from `lucide-react`, `@heroicons`, or `react-icons`. All SVG components are defined centrally in `src/components/icons/index.tsx` using the native `createIcon` builder.
- **Typography Standards:** `font-sans` (Inter) for copy, headings, and labels; `font-mono` (JetBrains Mono) mandatory for all currency amounts, dates, percentages, MPIN dots, and account masks.

### 06.2 Local Persistence Layer (Encrypted SQLite / IndexedDB)
- **IndexedDB (Web):** Local stores for `transactions`, `accounts`, `categories`, `budgets`, `profile`, `notifications`, and `bug_reports`.
- **SQLite (Mobile):** Prepared for SQLCipher integration in the React Native / Expo container.

### 06.3 Go Backend Architecture (Golang + Clean Architecture)
- Standard Go project layout:
  ```
  backend/
  ├── cmd/server/main.go
  ├── internal/
  │   ├── auth/          # JWT, Argon2id, OTP verification
  │   ├── profile/       # User profiles & onboarding
  │   ├── transactions/  # Ledger CRUD & filters
  │   ├── accounts/      # Payment accounts
  │   ├── categories/    # System & custom categories
  │   ├── budgets/       # Monthly envelopes
  │   ├── analytics/     # Aggregations & insights
  │   ├── vault/          # Zero-knowledge encrypted backup blobs
  │   ├── notifications/  # Push alerts & SMS feed
  │   └── support/        # Bug reports & diagnostics
  ├── pkg/
  │   ├── database/      # pgx connection pool
  │   ├── response/      # Unified JSON envelope builder
  │   └── middleware/    # Auth, rate limiting, logging
  └── migrations/        # SQL migration scripts
  ```

### 06.4 PostgreSQL Persistence & Schema Migrations
- Executed via `golang-migrate` or Goose.
- Key tables:
  ```sql
  CREATE TABLE users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) UNIQUE,
      phone VARCHAR(20) UNIQUE,
      mpin_hash VARCHAR(255) NOT NULL,
      currency VARCHAR(3) DEFAULT 'INR',
      currency_symbol VARCHAR(10) DEFAULT '₹',
      monthly_income BIGINT DEFAULT 0,
      primary_goal VARCHAR(50) DEFAULT 'SAVINGS_INVESTING',
      employment_type VARCHAR(50) DEFAULT 'SALARIED',
      savings_target_percent INT DEFAULT 20,
      budget_start_day INT DEFAULT 1,
      onboarding_completed BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(100) NOT NULL,
      type VARCHAR(30) NOT NULL,
      currency VARCHAR(3) NOT NULL,
      current_balance BIGINT NOT NULL DEFAULT 0,
      mask_number VARCHAR(10),
      institution_name VARCHAR(100),
      color VARCHAR(30),
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE transactions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      category_id VARCHAR(50) NOT NULL,
      type VARCHAR(20) NOT NULL,
      amount BIGINT NOT NULL,
      currency VARCHAR(3) NOT NULL,
      merchant_name VARCHAR(256) NOT NULL,
      date TIMESTAMPTZ NOT NULL,
      source VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
      notes VARCHAR(256),
      is_split BOOLEAN DEFAULT FALSE,
      splits JSONB,
      raw_sms_text TEXT,
      edit_history JSONB,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
  );

  CREATE TABLE backup_vault (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      encrypted_payload BYTEA NOT NULL,
      checksum VARCHAR(64) NOT NULL,
      size_bytes BIGINT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
  );
  ```

### 06.5 Unified API Response Envelope
All Go REST API endpoints return the exact unified envelope structure:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Operation completed successfully",
  "data": { ... },
  "error": null,
  "meta": {
    "page": 1,
    "limit": 50,
    "totalCount": 128
  }
}
```

### 06.6 Comprehensive REST API Specification (42 Endpoints)

| # | Method | Endpoint | Description | Auth Required |
|---|---|---|---|---|
| **Domain 1: Authentication & Identity** | | | | |
| 1 | `POST` | `/api/v1/auth/signup` | Register new user with phone/email and MPIN | No |
| 2 | `POST` | `/api/v1/auth/login` | Authenticate via identifier + 6-digit MPIN | No |
| 3 | `POST` | `/api/v1/auth/forgot-mpin` | Initiate MPIN reset via SMS OTP | No |
| 4 | `POST` | `/api/v1/auth/verify-otp` | Verify 4-digit SMS OTP | No |
| 5 | `POST` | `/api/v1/auth/reset-mpin` | Set new MPIN after verified OTP challenge | No |
| 6 | `POST` | `/api/v1/auth/change-mpin` | Authenticated 4-stage MPIN modification | Yes |
| 7 | `POST` | `/api/v1/auth/verify-biometric` | Verify biometric challenge token | Yes |
| 8 | `POST` | `/api/v1/auth/logout` | Revoke session and JWT refresh cookie | Yes |
| **Domain 2: User Profile & Setup** | | | | |
| 9 | `GET` | `/api/v1/profile` | Retrieve active user profile and financial preferences | Yes |
| 10 | `PATCH` | `/api/v1/profile` | Update profile fields (name, income, goals, currency) | Yes |
| 11 | `POST` | `/api/v1/profile/onboarding` | Complete initial onboarding questionnaire | Yes |
| **Domain 3: Transactions (Core Ledger)** | | | | |
| 12 | `GET` | `/api/v1/transactions` | Query transactions (filters: type, category, source, date range, search) | Yes |
| 13 | `GET` | `/api/v1/transactions/:id` | Fetch single transaction with split items and audit trail | Yes |
| 14 | `POST` | `/api/v1/transactions` | Ingest new transaction (updates account balance) | Yes |
| 15 | `PATCH` | `/api/v1/transactions/:id` | Update transaction (generates edit history log) | Yes |
| 16 | `DELETE` | `/api/v1/transactions/:id` | Delete transaction (reverses balance impact) | Yes |
| **Domain 4: Payment Accounts** | | | | |
| 17 | `GET` | `/api/v1/accounts` | List user payment accounts and instruments | Yes |
| 18 | `POST` | `/api/v1/accounts` | Create new payment account / card / wallet | Yes |
| 19 | `PATCH` | `/api/v1/accounts/:id` | Update account details (name, mask, color) | Yes |
| 20 | `DELETE` | `/api/v1/accounts/:id` | Delete account (blocked for default Cash wallet) | Yes |
| **Domain 5: Categories** | | | | |
| 21 | `GET` | `/api/v1/categories` | List categories (system defaults + user-created) | Yes |
| 22 | `POST` | `/api/v1/categories` | Create custom user category | Yes |
| 23 | `PATCH` | `/api/v1/categories/:id` | Update category (name/icon locked if `isDefault=true`) | Yes |
| 24 | `DELETE` | `/api/v1/categories/:id` | Delete category (rejected if `isDefault=true`) | Yes |
| **Domain 6: Budgets & Envelopes** | | | | |
| 25 | `GET` | `/api/v1/budgets` | Fetch monthly category envelope limits | Yes |
| 26 | `PUT` | `/api/v1/budgets/:categoryId` | Set or update monthly budget for category | Yes |
| 27 | `DELETE` | `/api/v1/budgets/:categoryId` | Remove monthly budget limit for category | Yes |
| **Domain 7: Summary & Analytics** | | | | |
| 28 | `GET` | `/api/v1/summary` | Fetch dashboard high-level financial summary | Yes |
| 29 | `GET` | `/api/v1/analytics/insights` | Fetch computed financial health and burn rate scores | Yes |
| 30 | `GET` | `/api/v1/analytics/spending-velocity` | Daily velocity time series and cumulative curve | Yes |
| 31 | `GET` | `/api/v1/analytics/category-breakdown` | Category spend aggregation for active timeframe | Yes |
| **Domain 8: Notifications** | | | | |
| 32 | `GET` | `/api/v1/notifications` | Query in-app notification feed | Yes |
| 33 | `PATCH` | `/api/v1/notifications/:id/read` | Mark individual notification as read | Yes |
| 34 | `POST` | `/api/v1/notifications/mark-all-read` | Mark all notifications as read | Yes |
| 35 | `DELETE` | `/api/v1/notifications/:id` | Dismiss individual notification | Yes |
| 36 | `DELETE` | `/api/v1/notifications` | Clear all notification history | Yes |
| **Domain 9: Cloud Vault & Data Export** | | | | |
| 37 | `POST` | `/api/v1/backup/create` | Store zero-knowledge encrypted cloud snapshot | Yes |
| 38 | `GET` | `/api/v1/backup/status` | Fetch last backup timestamp, size, and SHA-256 checksum | Yes |
| 39 | `POST` | `/api/v1/backup/restore` | Download latest encrypted ciphertext blob | Yes |
| 40 | `GET` | `/api/v1/export/csv` | Stream filtered transaction ledger as CSV | Yes |
| 41 | `GET` | `/api/v1/export/json` | Stream complete user data archive as JSON | Yes |
| **Domain 10: Support & Bug Diagnostics** | | | | |
| 42 | `POST` | `/api/v1/support/bug-report` | Submit bug report with diagnostic info & screenshot | Yes |

---

# 07. Backup, Synchronization and Recovery

### 7.1 Opt-in Philosophy & Explicit Consent
Cloud synchronization is disabled by default. The application is 100% operational in standalone mode. Enabling cloud backup requires explicit user opt-in in `BackupScreen`.

### 7.2 Conflict Resolution Model
- **Last-Write-Wins (LWW) with Lamport Timestamps:** Every entity mutation generates a monotonic integer timestamp and a client UUID. In concurrent edits across devices, the higher Lamport timestamp prevails deterministically.
- **Tombstoning for Deletions:** Entity deletions record a tombstone record `{ id, deletedAt, isDeleted: true }` ensuring deletions propagate correctly across offline devices.

### 7.3 Offline Change Queuing & Resilient Retries
- When network connectivity is absent, mutations are appended to an IndexedDB / SQLite `sync_mutation_queue`.
- On network restoration, a background worker dispatches batched mutations using exponential backoff with jitter (1s, 2s, 4s, 8s, up to 60s).

### 7.4 Idempotency & Deduplication Engine
- All mutating API calls (`POST /transactions`, `PATCH /transactions/:id`) include an `Idempotency-Key` header generated on the client.
- The Go backend utilizes Redis key expiration (`SET key value NX EX 86400`) to guarantee that repeated network retries never produce duplicate financial entries.

### 7.5 Key Recovery & Device Loss Contingency
- Because cloud backups are zero-knowledge encrypted, the backend cannot decrypt user data.
- **Recovery Workflow:**
  1. User authenticates on new device using verified phone number and SMS OTP.
  2. User enters their 6-digit MPIN.
  3. Client derives KEK via Argon2id, downloads encrypted blob from `/api/v1/backup/restore`, decrypts the payload, verifies the SHA-256 checksum, and hydrates the local SQLite database.

---

# 08. Observability and Operations

### 8.1 Zero-PII Structured Logging
- The Go backend produces structured JSON logs via `uber-go/zap` or Go 1.21 `log/slog`.
- **Strict Financial Redaction Invariant:**
  - `amount`, `merchantName`, `notes`, `maskNumber`, and `rawSmsText` fields MUST NEVER be printed in log lines.
  - Allowed log attributes: `trace_id`, `user_id`, `transaction_id`, `route`, `status_code`, `latency_ms`.

### 8.2 Metrics & Telemetry (Prometheus / Grafana)
- Metrics exposed on internal `/metrics` port:
  - `http_requests_total{route, status}`
  - `http_request_duration_seconds{route}` (p50, p95, p99)
  - `vault_backups_created_total`
  - `active_db_connections`
  - `redis_cache_hits_total`

### 8.3 Distributed Tracing (OpenTelemetry)
- Context propagation using W3C TraceContext headers (`traceparent`). Tracing spans cover HTTP handler entry, auth validation, pgx SQL query execution, and Redis lookups.

### 8.4 Alerting Rules & Operational Runbooks
- **P0 Alert:** API error rate > 1% for 5 consecutive minutes (PagerDuty trigger).
- **P0 Alert:** Database connection pool exhaustion (> 90% utilization).
- **P1 Alert:** Redis memory saturation (> 80%).

### 8.5 Deployment Pipeline, Backups & Disaster Recovery
- **Containerization:** Multi-stage scratch/alpine Docker builds for the Go binary (< 25MB footprint).
- **Database Snapshots:** Daily automated PostgreSQL WAL archiving to S3-compatible object storage with 30-day retention and point-in-time recovery (PITR).

---

# 09. Testing and Acceptance Criteria

### 9.1 Test Pyramid Strategy
```
          /\
         /  \    E2E & Security Tests (10%)
        /----\
       /      \   Integration & Adapter Tests (25%)
      /--------\
     /          \  Unit Tests: Engine & Math (65%)
    --------------
```

### 9.2 Acceptance Test Suites & Pass Conditions

| Test Suite | Target Module | Pass Condition |
| :--- | :--- | :--- |
| **Integer Money Math** | `moneyUtils.ts`, Go Ledger | Zero floating-point rounding errors across 100,000 addition/subtraction cycles. Exact paise precision maintained. |
| **Date Invariants** | `dateUtils.ts` | 100% of date strings output strictly in `DD-MM-YYYY` format. Floor date `01-01-2026` strictly enforced. |
| **SMS Parser Accuracy** | `smsParser.ts` | 99%+ extraction accuracy on sample Indian bank SMS corpus (HDFC, ICICI, SBI, Axis, UPI). |
| **Category Immutability**| `CategoryListScreen`, API | Deletion/renaming of default categories (`isDefault: true`) blocked client and server-side with HTTP 400. |
| **Default Cash Account**| `PaymentAccountsScreen`, API | Deletion of default Cash wallet blocked with HTTP 400. |
| **Split Arithmetic** | `CategorySplitEditor` | Submission disabled until $\sum \text{splits} == \text{total}$ down to the last paise. |
| **Zero-Knowledge Roundtrip**| `BackupScreen`, Go Vault | Encrypted blob stored in DB is indecipherable without client MPIN; restores to exact replica upon decryption. |
| **MPIN Anti-Pattern** | `authValidation.ts` | Rejects weak MPINs with strictly 2 checks (`111111`, `123456`, `654321`); accepts all other combinations (e.g. `515151`, `121212`) for optimal UX. |
| **Accessibility & Touch**| Full Client | 100% interactive elements satisfy minimum 48×48px touch targets; WCAG 2.1 AA color contrast compliance. |
| **Performance Benchmark**| Web Client | Lighthouse Performance > 95, First Contentful Paint < 0.8s, local transaction query execution < 15ms. |

---

# 10. Delivery Roadmap and Open Decisions

### 10.1 Phased Delivery Roadmap

```mermaid
gantt
    title Delivery Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1 (Completed)
    React 19 Frontend Web Client       :done, p1, 2026-08-01, 2026-09-28
    Design System & Local Mock Engine  :done, p2, 2026-08-15, 2026-09-28
    section Phase 2 (Current)
    Go Backend Scaffold & DB Schema   :active, p3, 2026-10-01, 2026-11-15
    Core REST APIs (Auth, TX, Accounts): p4, 2026-10-15, 2026-12-01
    section Phase 3
    Zero-Knowledge Cloud Vault Storage : p5, 2026-12-01, 2027-01-15
    ApiFinanceRepository Client Swap   : p6, 2027-01-01, 2027-01-31
    section Phase 4
    Mobile Native Client (React Native): p7, 2027-02-01, 2027-04-01
    Background SMS Receiver (Android)  : p8, 2027-03-01, 2027-04-15
```

- **Phase 1 (Completed):** React 19 Frontend Web Client, Full UI Componentry, Design System tokens, and deterministic local mock engine.
- **Phase 2 (In Progress):** Go Backend API implementation, PostgreSQL schema setup, and JWT / Argon2id authentication pipeline.
- **Phase 3:** Zero-knowledge encrypted backup vault endpoints, CSV/JSON export relays, and seamless client adapter swap (`ApiFinanceRepository`).
- **Phase 4:** React Native / Expo mobile application bundling, background Android SMS receiver, and biometric hardware authentication.

### 10.2 Technical Risks & Mitigations
- **Risk 1: Client Memory Limits on Large JSON Exports.**
  - *Mitigation:* Implement streaming cursor pagination in IndexedDB and chunked compression (`gzip`) for export downloads.
- **Risk 2: User Forgets 6-Digit MPIN.**
  - *Mitigation:* Because cloud data is zero-knowledge encrypted, lost MPINs cannot be recovered server-side. Provide optional 24-word BIP-39 recovery seed phrases during onboarding as an offline recovery safeguard.
- **Risk 3: Browser Cache Cleared by User.**
  - *Mitigation:* Prompt users to enable persistent storage (`navigator.storage.persist()`) and show non-intrusive reminder indicators when local changes are pending cloud backup.

### 10.3 Unresolved Architectural Decisions
1. **Multi-Device CRDTs vs Snapshot Sync:** Evaluate whether to transition from LWW snapshot sync to Automerge/Yjs CRDT event streams for real-time simultaneous multi-device editing.
2. **On-Device LLM Integration:** Assess WebLLM / small local quantized models (e.g., SmolLM 135M) for natural language expense queries without compromising local-first privacy.

### 10.4 Explicit Approval Gates
- [x] **Frontend Architecture & UX Design System Gate:** Approved (`DESIGN_SYSTEM.md`, React 19 Client).
- [ ] **Backend Schema & Integer Precision Standard Gate:** Pending Go/PostgreSQL engineering sign-off.
- [ ] **Zero-Knowledge Cryptographic Review Gate:** Mandatory third-party security audit of AES-256-GCM + Argon2id client derivation before production vault launch.
- [ ] **Production Readiness & Penetration Testing Gate:** Final security and disaster recovery drill sign-off.
