# Backend API Implementation Plan & Protocol Architecture Evaluation

> **Source**: Derived from exhaustive analysis of every file in the `finance-tracker-app` frontend repository.
> **Date**: 27-09-2026
> **Frontend Stack**: React 19 + TypeScript + Vite
> **Current Data Layer**: `MockApiClient` in `src/data/data.ts` → `MockFinanceRepository` → `IFinanceRepository` contract

---

## 0.0 Architectural Evolution: Serverless BYOC Zero-Knowledge Google Drive Sync

> **Approved Paradigm**: In accordance with the local-first, zero-knowledge privacy philosophy of `finance-tracker-app`, the system adopts a **Bring-Your-Own-Cloud (BYOC) Serverless Architecture** using the user's personal **Google Drive Application Data folder (`appDataFolder`)**.
> 
> - **$0 Hosting Infrastructure**: Eliminates expensive recurring Go/PostgreSQL/Redis server hosting costs.
> - **Zero Regulatory Liability (DPDP Act 2023 / GDPR)**: Corporate servers never store, process, or see user banking records, account numbers, or transaction trails.
> - **Zero-Knowledge Encryption**: The client derives an AES-256-GCM key from the user's 6-digit MPIN via Argon2id. Encrypted snapshots (`ledger_vault.enc`) sync directly from the client to Google Drive. Neither Google nor third parties can inspect transaction contents without the MPIN.
> - **Dual Mandatory Identity**: Registration requires **both Email AND Mobile Number** as mandatory fields (`*`). Email binds to Google Identity / Google Drive; Mobile Number is used for on-device SMS transaction ingestion (`smsParser.ts`).

---

## 0. API Architecture Analysis: REST vs. GraphQL & Alternative Protocols

Before commencing backend implementation for `finance-tracker-app`, an architectural evaluation was conducted to determine the optimal API communication standard for this personal finance ecosystem.

### Recommendation: Pragmatic RESTful API with OpenAPI 3.1 & JSON Specifications

**REST (REpresentational State Transfer) over HTTP/2+ with JSON** is selected as the **primary standard** for client-to-cloud data exchange and repository adapter contracts.

---

### Detailed Protocol Matrix & Technical Comparison

| Dimension | REST (JSON / OpenAPI) | GraphQL | tRPC | gRPC-Web |
| :--- | :--- | :--- | :--- | :--- |
| **Project Selection** | **SELECTED (WINNER)** | Rejected | Rejected | Rejected |
| **Repository Pattern Fit** | **100% Match** (`IFinanceRepository`) | Low (Requires GraphQL query builders) | High (TS monorepos only) | Medium (Requires code generation) |
| **HTTP Caching / Service Workers** | **Native** (ETag, Cache-Control, Edge) | Poor (POST default, hard to cache) | Native (GET queries) | Poor (Requires specialized proxy) |
| **Payload Overhead** | Minimal (Standard JSON envelope) | High (Query metadata & field specs) | Minimal | Lowest (Binary Protobuf) |
| **Zero-Knowledge Sync Fit** | Excellent (Blob/Payload endpoints) | Complex (Schema rigidness vs Ciphertext) | Good | Complex for web browsers |
| **Backend Language Agnosticism** | **Universal** (Node, Go, Python, Rust) | Universal | Tied strictly to Node.js/TS | Universal |
| **Client DevTools Inspection** | **Native Browser Network Tab** | Complex GraphQL Inspector required | Native | Requires Protobuf decoders |

---

### Why REST is the Best Choice for `finance-tracker-app`

1. **Direct Alignment with Existing Repository Pattern (`IFinanceRepository`)**:
   - The frontend architecture abstracts data fetching behind discrete async methods (`getTransactions`, `addTransaction`, `getCategoryBreakdown`, etc.) in `src/services/contracts/IFinanceRepository.ts`.
   - REST's resource-oriented endpoints mapping to HTTP verbs (`GET /transactions`, `POST /transactions`, `GET /analytics/categories`) provide a clean 1-to-1 mapping with `IFinanceRepository`.

2. **Offline-First & PWA Edge Caching**:
   - `finance-tracker-app` relies on local caching, optimistic updates, and offline resilience.
   - Standard HTTP GET endpoints with standard headers (`ETag`, `Last-Modified`, `Cache-Control`) integrate natively with Service Workers, browser HTTP caches, and standard web storage layers.

3. **Zero-Knowledge Encrypted Payload Storage**:
   - Backup & Cloud Vault endpoints (`/api/v1/vault/backup`) store zero-knowledge encrypted JSON payloads and blob snapshots. REST handles binary and encrypted JSON payloads efficiently without schema parsing overhead.

4. **Predictable Performance & Security**:
   - REST endpoints have predictable execution paths, explicit memory bounds, and straightforward rate-limiting per endpoint route (e.g. strict rate limits on auth and MPIN validation routes).

---

### Why Alternatives Were Rejected

#### 1. Why NOT GraphQL?
* **Over-Fetching / Under-Fetching is Not an Issue Here**: The data models for personal finance (Transactions, Categories, Budgets, Goals) are well-defined, flat, and lightweight. Mobile payloads are naturally small.
* **Cache Complexity**: GraphQL defaults to HTTP `POST` requests, bypassing native browser caching, CDN edge caching, and Service Worker request-matching mechanisms.
* **Server-Side Overhead & N+1 Performance Vulnerabilities**: Requires complex DataLoader logic and query complexity limits to prevent denial-of-service via deeply nested queries.
* **Impedance Mismatch with Existing Repository Abstraction**: A GraphQL setup would force writing custom GraphQL document queries, fragments, and client resolvers, adding unnecessary friction over simple `fetch()` / `axios` REST calls inside `ApiFinanceRepository`.

#### 2. Why NOT tRPC?
* **Backend Monorepo Constraint**: tRPC couples the frontend tightly to a TypeScript/Node.js backend. If the backend is built or migrated to Go, Python (FastAPI), or Rust for microservices performance, tRPC cannot be used natively. REST ensures complete backend language agnosticism.

#### 3. Why NOT gRPC / Protobuf?
* **Web Browser Overhead**: gRPC relies on HTTP/2 framing not directly exposed by browser APIs, requiring an intermediate proxy (like Envoy or gRPC-Web bridge).
* **Debugging Friction**: Binary Protobuf frames cannot be natively inspected in standard browser Network DevTools without custom extensions.

#### 4. Why NOT SOAP / XML-RPC?
* **Legacy Protocol**: Heavy XML parsing overhead, verbosity, and outdated tooling incompatible with modern JavaScript/TypeScript JSON data structures.

---

## Mandatory Standards & Architectural Rules for Backend Implementation

To guarantee seamless compatibility with frontend constraints (`AGENTS.md`, `DESIGN_SYSTEM.md`, `data_architecture_dictionary.md`), the backend MUST strictly comply with the following standards:

1. **Integer Minor-Unit Currency Standard**:
   * All monetary figures (`amount`, `balance`, `budgetLimit`, `targetAmount`, `currentAmount`) MUST be transmitted and stored strictly as **64-bit signed integers in minor units** (`IntegerMoney` in paise, e.g. ₹100.50 = `10050`).
   * Floating-point representations (`100.5`) for currency are **strictly prohibited** in both database tables and JSON payloads.

2. **Strict Date Standard (ISO-8601 UTC in API / `DD-MM-YYYY` in UI)**:
   * Backend APIs MUST emit dates strictly in **ISO-8601 UTC format** (e.g. `2026-09-27T02:21:41Z` or `2026-09-27`).
   * The frontend adapter standardizes all dates into `DD-MM-YYYY` using `src/domain/engine/dateUtils.ts`.

3. **Standard Unified JSON Response Envelope**:
   * Every endpoint response MUST return the standard envelope structure matching `src/data/data.ts`:
     ```json
     {
       "success": true,
       "statusCode": 200,
       "message": "Operation completed successfully",
       "data": { ... },
       "error": null,
       "meta": { "page": 1, "limit": 50, "totalCount": 128 }
     }
     ```

4. **RESTful Naming & HTTP Status Code Discipline**:
   * Resource URLs: Lowercase, plural nouns (`/api/v1/transactions`, `/api/v1/budgets`).
   * Status Codes: `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `500 Internal Server Error`.

5. **Authentication & Zero-Knowledge Security**:
   * Transport Layer Security (TLS 1.3 mandatory).
   * Identity & Access via HTTP-only, Secure `SameSite=Strict` JWT Cookies or `Authorization: Bearer <token>` headers.

---

## 1. Architecture Overview

The frontend is designed with a **clean adapter pattern**:

```
UI Screens → useFinance() hook → FinanceService.getRepo() → IFinanceRepository (contract)
                                                                    ↓
                                                         MockFinanceRepository (current)
                                                                    ↓
                                                         ApiFinanceRepository (to be built)
```

The `IFinanceRepository` interface at `src/services/contracts/IFinanceRepository.ts` already defines the exact contract the backend must fulfill. The backend swap requires **zero UI changes** — only a new `ApiFinanceRepository` adapter that calls real HTTP endpoints instead of localStorage.

**Standard API Envelope** (already defined in `src/data/data.ts`):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Operation completed successfully",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 50,
    "totalCount": 128
  }
}
```

---

## Data Models (Backend Database Schema)

All money values are stored as **64-bit integers in minor units** (paise for INR, cents for USD). The frontend type is `IntegerMoney = number`. The backend MUST store these as `BIGINT` / `INT64` — **never floating-point**.

### 1. User

| Field | Type | Notes |
|---|---|---|
| `id` | `string (UUID)` | Primary key |
| `name` | `string` | Max 100 chars |
| `email` | `string` | Unique, validated |
| `phone` | `string?` | 10-digit Indian mobile (starts with 6-9) |
| `mpinHash` | `string` | Bcrypt/Argon2 hashed 6-digit MPIN |
| `currency` | `string` | ISO 4217 code (e.g. `"INR"`) |
| `currencySymbol` | `string` | e.g. `"₹"` |
| `monthlyIncome` | `int64` | In paise (e.g. `8500000` = ₹85,000) |
| `primaryGoal` | `enum` | `EMERGENCY_FUND \| SAVINGS_INVESTING \| EXPENSE_CONTROL \| DEBT_FREE` |
| `employmentType` | `enum` | `SALARIED \| FREELANCE \| BUSINESS \| STUDENT \| OTHER \| FREELANCE_BUSINESS \| STUDENT_OTHER` |
| `savingsTargetPercent` | `int` | 0-100 |
| `budgetStartDay` | `int` | 1-28 |
| `onboardingCompleted` | `boolean` | |
| `createdAt` | `timestamp` | |
| `updatedAt` | `timestamp` | |

### 2. Transaction

| Field | Type | Notes |
|---|---|---|
| `id` | `string (UUID)` | Primary key |
| `userId` | `string (UUID)` | Foreign key → User |
| `accountId` | `string (UUID)` | Foreign key → Account |
| `categoryId` | `string (UUID)` | Foreign key → Category |
| `type` | `enum` | `EXPENSE \| INCOME \| TRANSFER` |
| `amount` | `int64` | In paise, always positive |
| `currency` | `string` | ISO 4217 code |
| `merchantName` | `string` | Max 256 chars |
| `date` | `string` | ISO 8601 datetime |
| `source` | `enum` | `MANUAL \| AUTO_SMS \| CSV_IMPORT` |
| `notes` | `string?` | Max 256 chars |
| `isSplit` | `boolean?` | |
| `splits` | `json?` | Array of `{ id, categoryId, amount, note? }` |
| `rawSmsText` | `string?` | Original SMS text for audit |
| `createdAt` | `int64` | Unix timestamp ms |
| `updatedAt` | `int64` | Unix timestamp ms |
| `editHistory` | `json?` | Array of `{ timestamp, summary, field?, previousValue?, newValue? }` |

### 3. Account

| Field | Type | Notes |
|---|---|---|
| `id` | `string (UUID)` | Primary key |
| `userId` | `string (UUID)` | Foreign key → User |
| `name` | `string` | e.g. "HDFC Bank" |
| `type` | `enum` | `CASH \| SAVINGS \| CHECKING \| CREDIT_CARD \| INVESTMENT` |
| `currency` | `string` | ISO 4217 code |
| `currentBalance` | `int64` | In paise |
| `maskNumber` | `string?` | Last 4 digits, e.g. "4102" |
| `institutionName` | `string?` | e.g. "HDFC Bank" |
| `color` | `string?` | Hex color |
| `isActive` | `boolean` | |

### 4. Category

| Field | Type | Notes |
|---|---|---|
| `id` | `string (UUID)` | Primary key |
| `userId` | `string (UUID)` | Foreign key → User (null for system defaults) |
| `name` | `string` | |
| `iconName` | `string` | Lucide icon identifier |
| `colorHex` | `string` | Theme color hex |
| `bgClass` | `string` | Tailwind background class |
| `textClass` | `string` | Tailwind text class |
| `isIncome` | `boolean?` | |
| `isDefault` | `boolean` | System categories are immutable |

### 5. Budget

| Field | Type | Notes |
|---|---|---|
| `id` | `string (UUID)` | Primary key |
| `userId` | `string (UUID)` | Foreign key → User |
| `categoryId` | `string (UUID)` | Foreign key → Category |
| `limitAmount` | `int64` | In paise |
| `period` | `enum` | `MONTHLY \| WEEKLY` |
| `alertThresholdPercent` | `int` | e.g. 80 |

### 6. Notification

| Field | Type | Notes |
|---|---|---|
| `id` | `string (UUID)` | Primary key |
| `userId` | `string (UUID)` | Foreign key → User |
| `type` | `enum` | `SMS_CAPTURED \| SALARY_CREDITED \| BUDGET_ALERT \| INSIGHT \| SYSTEM` |
| `title` | `string` | |
| `message` | `string` | |
| `timestamp` | `string` | ISO 8601 |
| `isRead` | `boolean` | |
| `priority` | `enum?` | `HIGH \| NORMAL \| LOW` |
| `transactionId` | `string?` | Reference to related transaction |
| `amount` | `int64?` | In paise |
| `merchantName` | `string?` | |
| `accountMask` | `string?` | |
| `categoryName` | `string?` | |
| `rawSmsText` | `string?` | |

### 7. BugReport

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | Primary key (format: `BUG-XXXXX-XXXX`) |
| `userId` | `string (UUID)` | Foreign key → User |
| `featureName` | `string` | |
| `remarks` | `string` | |
| `screenshotBase64` | `string?` | Base64-encoded image |
| `screenshotName` | `string?` | |
| `screenshotSize` | `int?` | Bytes |
| `deviceInfo` | `json` | `{ userAgent, language, screenSize, appVersion }` |
| `createdAt` | `timestamp` | |

---

## API Endpoints

### Domain 1: Authentication & Identity

> **Frontend Source**: `LoginScreen.tsx`, `SignupScreen.tsx`, `ForgotPasswordScreen.tsx`, `ChangeMpinDrawer.tsx`, `authValidation.ts`  
> **Credential Invariant**: **Both Email AND 10-digit Mobile Number are STRICTLY MANDATORY (`*`)**.  
> **Zero-Knowledge Mechanism**: Master key derived from 6-digit MPIN via Argon2id. Google OAuth 2.0 PKCE provides access token for `drive.appdata` sync.

| # | Method | Endpoint / Contract | Description | Request Body | Response |
|---|---|---|---|---|---|
| 1 | `POST` | `/api/v1/auth/signup` | Register new user (dual mandatory identity) | `{ name, phone, email, mpin }` | `{ user, token }` |
| 2 | `POST` | `/api/v1/auth/login` | Authenticate via Email + Mobile + MPIN | `{ email, phone, mpin }` | `{ user, token }` |
| 3 | `POST` | `/api/v1/auth/google-oauth` | Authorize Google Drive `appDataFolder` | `{ authCode, codeVerifier }` | `{ accessToken, driveLinked }` |
| 4 | `POST` | `/api/v1/auth/forgot-mpin` | Request MPIN reset via OTP | `{ email, phone }` | `{ message, otpSentTo }` |
| 5 | `POST` | `/api/v1/auth/verify-otp` | Verify OTP for MPIN reset | `{ phone, otp }` | `{ resetToken }` |
| 6 | `POST` | `/api/v1/auth/reset-mpin` | Set new MPIN after OTP verification | `{ resetToken, newMpin }` | `{ success }` |
| 7 | `POST` | `/api/v1/auth/change-mpin` | Change MPIN (authenticated challenge) | `{ currentMpin, newMpin }` | `{ success }` |
| 8 | `POST` | `/api/v1/auth/verify-biometric` | Verify WebAuthn / biometric challenge | `{ biometricToken }` | `{ verified }` |


### Domain 2: User Profile

> **Frontend Source**: `useFinance.ts` → `getProfile()`, `updateProfile()`, `ProfileScreen.tsx`, `ProfileSetupScreen.tsx`, `CurrencySettingsScreen.tsx`

| # | Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|---|
| 9 | `GET` | `/api/v1/profile` | Get authenticated user profile | — | `UserProfile` |
| 10 | `PATCH` | `/api/v1/profile` | Update profile fields | `Partial<UserProfile>` | `UserProfile` |
| 11 | `POST` | `/api/v1/profile/onboarding` | Complete initial onboarding setup | `{ name, monthlyIncome, primaryGoal, employmentType, savingsTargetPercent, budgetStartDay }` | `UserProfile` |

### Domain 3: Transactions (Core CRUD)

> **Frontend Source**: `useFinance.ts` → `addTransaction()`, `updateTransaction()`, `deleteTransaction()`, `getTransactions()`, `IFinanceRepository.ts`

| # | Method | Endpoint | Description | Request Body / Query | Response |
|---|---|---|---|---|---|
| 12 | `GET` | `/api/v1/transactions` | List all transactions (filtered, paginated) | Query: `?type=EXPENSE&categoryId=xxx&source=MANUAL&query=starbucks&limit=50&page=1&startDate=...&endDate=...` | `Transaction[]` + pagination meta |
| 13 | `GET` | `/api/v1/transactions/:id` | Get single transaction by ID | — | `Transaction` |
| 14 | `POST` | `/api/v1/transactions` | Create new transaction | `{ accountId, categoryId, type, amount, currency, merchantName, date, source, notes?, isSplit?, splits?, rawSmsText? }` | `Transaction` (201) |
| 15 | `PATCH` | `/api/v1/transactions/:id` | Update transaction fields | `Partial<Transaction>` | `Transaction` |
| 16 | `DELETE` | `/api/v1/transactions/:id` | Delete a transaction | — | `{ id }` |

### Domain 4: Accounts

> **Frontend Source**: `useFinance.ts` → `addAccount()`, `deleteAccount()`, `getAccounts()`, `PaymentAccountsScreen.tsx`, `AddAccountDrawer.tsx`, `EditAccountDetailsDrawer.tsx`

| # | Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|---|
| 17 | `GET` | `/api/v1/accounts` | List all payment accounts | — | `Account[]` |
| 18 | `POST` | `/api/v1/accounts` | Add new payment account | `{ name, type, currency, currentBalance, maskNumber?, institutionName?, color?, isActive }` | `Account` (201) |
| 19 | `PATCH` | `/api/v1/accounts/:id` | Update account details | `Partial<Account>` | `Account` |
| 20 | `DELETE` | `/api/v1/accounts/:id` | Delete account (except default Cash) | — | `{ id }` |

### Domain 5: Categories

> **Frontend Source**: `useFinance.ts` → `addCategory()`, `updateCategory()`, `deleteCategory()`, `getCategories()`, `CategoryListScreen.tsx`, `AddCategoryDrawer.tsx`, `EditCategoryDrawer.tsx`

| # | Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|---|
| 21 | `GET` | `/api/v1/categories` | List all categories (system defaults + user-created) | — | `Category[]` |
| 22 | `POST` | `/api/v1/categories` | Add custom user category | `{ name, iconName, colorHex, bgClass, textClass, isIncome? }` | `Category` (201) |
| 23 | `PATCH` | `/api/v1/categories/:id` | Update category (name/icon restricted for `isDefault=true`) | `Partial<Category>` | `Category` |
| 24 | `DELETE` | `/api/v1/categories/:id` | Delete user-created category (blocked for `isDefault=true`) | — | `{ id }` |

### Domain 6: Budgets

> **Frontend Source**: `useFinance.ts` → `setCategoryBudget()`, `getBudgets()`, `CategoryListScreen.tsx`, `EditCategoryDrawer.tsx`, `BudgetEnvelopesSection.tsx`

| # | Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|---|
| 25 | `GET` | `/api/v1/budgets` | List all budget limits | — | `Budget[]` |
| 26 | `PUT` | `/api/v1/budgets/:categoryId` | Set or update budget limit for category | `{ limitAmount, period?, alertThresholdPercent? }` | `Budget` |
| 27 | `DELETE` | `/api/v1/budgets/:categoryId` | Remove budget limit for category | — | `{ categoryId }` |

### Domain 7: Financial Summary & Analytics

> **Frontend Source**: `useFinance.ts` → `getSummary()`, `AnalyticsScreen.tsx`, `DashboardScreen.tsx`, `BudgetProgressBar.tsx`

| # | Method | Endpoint | Description | Query Params | Response |
|---|---|---|---|---|---|
| 28 | `GET` | `/api/v1/summary` | Get dashboard financial summary | Query: `?month=9&year=2026` | `FinanceSummary` |
| 29 | `GET` | `/api/v1/analytics/insights` | Get computed financial insights | — | `FinancialInsights` |
| 30 | `GET` | `/api/v1/analytics/spending-velocity` | Get daily spending velocity data points | Query: `?startDate=...&endDate=...` | `{ dates[], amounts[], cumulativeAmounts[] }` |
| 31 | `GET` | `/api/v1/analytics/category-breakdown` | Get spending breakdown by category | Query: `?startDate=...&endDate=...&type=EXPENSE` | `{ categories[], amounts[], percentages[] }` |

### Domain 8: Notifications

> **Frontend Source**: `useNotifications.ts`, `NotificationScreen.tsx`

| # | Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|---|
| 32 | `GET` | `/api/v1/notifications` | List all notifications | Query: `?limit=50&page=1` | `AppNotification[]` + meta |
| 33 | `PATCH` | `/api/v1/notifications/:id/read` | Mark single notification as read | — | `{ id, isRead: true }` |
| 34 | `POST` | `/api/v1/notifications/mark-all-read` | Mark all notifications as read | — | `{ count }` |
| 35 | `DELETE` | `/api/v1/notifications/:id` | Delete single notification | — | `{ id }` |
| 36 | `DELETE` | `/api/v1/notifications` | Clear all notifications | — | `{ count }` |

### Domain 9: Backup & Data Export (Google Drive `appDataFolder`)

> **Frontend Source**: `BackupScreen.tsx`, `VaultScreen.tsx`, `GoogleDriveSyncService.ts`  
> **Storage Target**: Google Drive hidden sandboxed folder (`spaces=appDataFolder`, scope `drive.appdata`)  
> **Cipher**: AES-256-GCM + Argon2id (key derived from 6-digit MPIN)

| # | Method | Endpoint / Drive Operation | Description | Request Payload | Response |
|---|---|---|---|---|---|
| 37 | `GET` | `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder` | Query existing `ledger_vault.enc` snapshot | — | `{ files: [{ id, name, modifiedTime, size }] }` |
| 38 | `POST` | `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart` | Create initial encrypted vault file | Multipart: metadata + `ledger_vault.enc` | `{ id, name, modifiedTime }` |
| 39 | `PATCH` | `https://www.googleapis.com/upload/drive/v3/files/{id}?uploadType=media` | Update encrypted snapshot on ledger edit | Binary ciphertext stream | `{ id, modifiedTime }` |
| 40 | `GET` | `https://www.googleapis.com/drive/v3/files/{id}?alt=media` | Download encrypted vault for device restore | — | Raw encrypted JSON envelope |
| 41 | `GET` | Local In-Memory | Export transactions as CSV (RFC 4180) | Filter: `startDate`, `endDate` | CSV string / browser blob download |
| 42 | `GET` | Local In-Memory | Export complete ledger as encrypted JSON | — | Decrypted or encrypted JSON file |

### Domain 10: Support & Bug Reports

> **Frontend Source**: `BugReportService.ts`, `ReportBugDrawer.tsx`, `SupportModal.tsx`

| # | Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|---|
| 42 | `POST` | `/api/v1/support/bug-report` | Submit bug report with optional screenshot | `{ featureName, remarks, screenshotBase64?, screenshotName?, screenshotSize?, deviceInfo }` | `{ reportId, message }` |

---

## Business Logic Rules (Backend Must Enforce)

### Category Immutability
- Categories where `isDefault === true` **cannot** be renamed or deleted via API.
- Default category IDs: `cat_dining`, `cat_groceries`, `cat_fuel`, `cat_bills`, `cat_entertainment`, `cat_shopping`, `cat_salary`, `cat_freelance`.
- Budget limits CAN be updated on all categories (including defaults).

### Account Protection
- The default `CASH` account (`acc_cash` or `type === 'CASH'`) **cannot** be deleted.
- API must return `400` with message `"Default Cash wallet cannot be deleted"`.

### Money Precision
- All monetary values are stored as `BIGINT` (64-bit integers) in the smallest currency unit.
- INR: paise (₹100.50 = `10050`), USD: cents ($100.50 = `10050`).
- **Never use FLOAT/DOUBLE/DECIMAL for money storage.**

### Transaction Field Limits
- `merchantName`: max 256 characters (truncate on write).
- `notes`: max 256 characters (truncate on write).

### MPIN Security
- 6-digit numeric PIN, stored as bcrypt/argon2 hash.
- Weak MPIN patterns must be rejected (strictly 2 checks): all same digits (`111111`, `000000`) and sequential or reverse sequential digits (`123456`, `654321`). All other 6-digit combinations (e.g. `515151`, `121212`) are accepted for optimal UX.
- MPIN change requires identity verification (biometric or OTP) before accepting new MPIN.

---

## Authentication Strategy

| Concern | Recommendation |
|---|---|
| **Token Type** | JWT (access token: 15min, refresh token: 30 days) |
| **Token Storage (Frontend)** | `httpOnly` secure cookie for refresh, in-memory for access |
| **MPIN Hashing** | Argon2id with salt |
| **Rate Limiting** | Login: 5 attempts/min per IP. OTP: 3 requests/10min per phone |
| **OTP Delivery** | SMS gateway (Twilio/MSG91) for Indian mobile numbers |

---

## Implementation Priority Roadmap

### Phase 1: Core (MVP Backend)
| Priority | APIs | Impact |
|---|---|---|
| P0 | Auth (1-8) | Unblocks real user sessions |
| P0 | Profile (9-11) | User identity & onboarding |
| P0 | Transactions CRUD (12-16) | Core financial data |
| P0 | Accounts CRUD (17-20) | Payment source management |
| P0 | Categories CRUD (21-24) | Transaction classification |

### Phase 2: Intelligence
| Priority | APIs | Impact |
|---|---|---|
| P1 | Budgets (25-27) | Spending limit management |
| P1 | Summary (28) | Dashboard aggregation |
| P1 | Analytics (29-31) | Insights & velocity tracking |

### Phase 3: Platform
| Priority | APIs | Impact |
|---|---|---|
| P2 | Notifications (32-36) | Push alerts & SMS capture feed |
| P2 | Backup & Export (37-41) | Data portability & cloud vault |
| P2 | Bug Reports (42) | User support pipeline |

---

## Frontend Integration Steps

When the backend is ready, the **only** change required on the frontend is:

1. Create `src/services/adapters/ApiFinanceRepository.ts` implementing `IFinanceRepository`.
2. Each method calls the real HTTP endpoint instead of `MockApiClient`.
3. Swap the adapter in `FinanceService.ts`:

```typescript
// src/services/FinanceService.ts
import { ApiFinanceRepository } from './adapters/ApiFinanceRepository';

export const FinanceService = new FinanceServiceManager(
  new ApiFinanceRepository('https://api.ledger.app')
);
```

No UI component changes needed. The adapter pattern makes this a clean, zero-risk swap.
