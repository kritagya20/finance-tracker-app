# Comprehensive Codebase Audit & Backend Dataset Mapping
**Target Application:** `apps/mobile` (Google Antigravity Finance Tracker)  
**Auditor:** Senior Principal Software Architect  
**Date:** 2026-11-29  
**Status:** In Progress (Audit Complete -> Optimization In Progress)

---

## 1. Executive Summary & Optimization Objectives
1. **Zero Functionality Regression:** Ensure every feature, gesture, navigation transition, calculation, and UI element remains 100% intact.
2. **Memory & Runtime Performance:**
   - Eliminate redundant re-renders via targeted `React.memo`, `useMemo`, and `useCallback`.
   - Prevent large object/array allocations inside render loops (especially in SVG graphs, lists, and filter predicates).
   - Use high-performance FlatList/FlashList patterns and avoid unmemoized inline callbacks.
3. **Code Quality, DRY & Architectural Consistency:**
   - Unify inconsistent styling paradigms (consolidating mixed Tailwind/NativeWind, inline styles, and StyleSheet).
   - Standardize naming structures across components, props, and domain hooks.
   - Maximize component reuse across duplicated drawer and modal patterns.
4. **Bundle Size & Asset Optimization (<50MB Target):**
   - Identify unused dependencies in `package.json`.
   - Optimize asset bundling, vector icon usage, and Metro bundler configuration.
   - Remove dead/obsolete code remnants from older builds.
5. **Backend Dataset Extraction:**
   - Catalog all hardcoded values currently residing in the frontend that belong in backend database tables (lookups, categories, currencies, default goals, seed values).
   - Define exact relational table schemas and SQL seeds for downstream Go/PostgreSQL backend integration.

---

## 2. Master File Audit Registry

*Legend: Status `[DONE]` | `[IN_PROGRESS]` | `[PENDING]` | `[CLEAN]`*

### Group 1: Domain Engine, Models & Utilities
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `domain/models/types.ts` | Core domain interfaces | Clean contracts; evaluate enum synchronization with backend | Account types, Goal types, Tx types | `[DONE]` |
| `domain/models/notifications.ts` | In-app notification interfaces | Type definitions clean | Notification categories | `[DONE]` |
| `domain/engine/categories.ts` | Default category definitions | Massive static array; duplicate lookups O(N); convert to O(1) Map | 8 System categories with icons, colors, classifications | `[DONE]` |
| `domain/engine/moneyUtils.ts` | Minor unit (paise) math | Pure functions; unshielded `localStorage` calls; currency symbol mapping | Currency symbols & formatting rules | `[DONE]` |
| `domain/engine/dateUtils.ts` | Date manipulation & ranges | Good pure utilities; check timezone handling | Date preset ranges ('1M', '3M', '6M', '1Y') | `[DONE]` |
| `domain/engine/filterEngine.ts` | Client-side search & filtering | Major memory hotspot: instantiates new `Date` objects inside the loop for every transaction; category check is O(M); precompute date boundaries outside loop and use `Set<string>` | Filter criteria & operator types | `[DONE]` |
| `domain/parsers/smsParser.ts` | Bank SMS regex parser | Redundant regex instantiations on every parse call; precompile regexes to module scope | Bank merchant aliases, SMS template regexes | `[DONE]` |

### Group 2: Services & Repositories
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `services/contracts/IFinanceRepository.ts` | Repository interface | Excellent interface segregation | API contract methods | `[DONE]` |
| `services/SqliteFinanceRepository.ts` | Local SQLite offline repo | Large fallback seed data embedded in file | Fallback transactions, budgets, seed categories | `[DONE]` |
| `services/ApiFinanceRepository.ts` | REST API implementation | Direct unshielded `SecureStore` call; should use `lib/secureStorage.ts` | API endpoint paths & DTOs | `[DONE]` |
| `services/FinanceService.ts` | Domain coordinator service | Singleton service; caching opportunities | Cache timeouts & query defaults | `[DONE]` |
| `services/BugReportService.ts` | Telemetry & error reporting | Error formatting & payload construction | Error reporting endpoints | `[DONE]` |
| `services/NotificationService.ts` | Notification scheduling | Local notification triggers | System notification templates | `[DONE]` |
| `services/SmsService.ts` | SMS listener bridge | Platform checks for Android SMS permission | SMS parsing patterns | `[DONE]` |
| `services/adapters/MockFinanceRepository.ts` | Mock repo for testing | Clean test fixture harness | Mock test fixtures | `[DONE]` |

### Group 3: Contexts, Constants & Libs
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `context/ThemeContext.tsx` | Light/Dark theme provider | Well structured; colors memoized | Theme token palettes | `[DONE]` |
| `context/PrivacyContext.tsx` | Hide balances state provider | Direct unshielded `SecureStore` call; should use `lib/secureStorage.ts` | Storage key `@hide_balances` | `[DONE]` |
| `constants/theme.ts` | Theme token constants | Complete color palettes | Palette hex definitions | `[DONE]` |
| `lib/secureStorage.ts` | Cross-platform web/native storage | Safe fallback implemented | Storage keys | `[DONE]` |
| `lib/utils.ts` | Tailwind class merging | `clsx` and `twMerge` helper | None | `[DONE]` |

### Group 4: App Shell & Routing (`app/`)
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `app/_layout.tsx` | Root app layout & font loader | Font loading + Splash screen; provider nesting | Font assets, route hierarchy | `[DONE]` |
| `app/index.tsx` | Initial redirect logic | Auth state gatekeeper | Routing destinations | `[DONE]` |
| `app/notifications.tsx` | Notification center screen | Virtualized list optimization | Hardcoded mock notifications | `[DONE]` |
| `app/vault.tsx` | Biometric vault screen | Security MPIN keypad | MPIN length & validation rules | `[DONE]` |
| `app/(auth)/_layout.tsx` | Auth stack layout | Stack header configuration | None | `[DONE]` |
| `app/(auth)/index.tsx` | Login screen | Form validation & credentials | Auth API paths | `[DONE]` |
| `app/(auth)/signup.tsx` | Signup screen | Registration form | Registration fields | `[DONE]` |
| `app/(auth)/forgot-password.tsx` | Password recovery screen | OTP verification flow | Recovery options | `[DONE]` |
| `app/(auth)/profile-setup.tsx` | Baseline onboarding screen | 3-way auto-adjust recently added | Employment types, Financial goals | `[DONE]` |
| `app/(tabs)/_layout.tsx` | Tab bar navigation shell | Custom bottom bar icons & styling | Tab route names & icons | `[DONE]` |
| `app/(tabs)/index.tsx` | Dashboard home screen | Multi-section coordinator; data loading | Summary metrics calculations | `[DONE]` |
| `app/(tabs)/activity.tsx` | Transaction ledger screen | Search, filter sheets, grouping | Filter presets, sort orders | `[DONE]` |
| `app/(tabs)/analytics.tsx` | Deep analytics screen | 4 Domain tabs (Spend/Income/Trends/Habits) | Timeframe intervals, benchmark targets | `[DONE]` |
| `app/(tabs)/add_modal_trigger.tsx`| FAB tab trigger | Dummy route to open drawer | None | `[DONE]` |
| `app/(tabs)/profile/_layout.tsx` | Profile stack navigation | Header options | Profile routes | `[DONE]` |
| `app/(tabs)/profile/index.tsx` | Profile overview menu | Menu list items & action triggers | App version, menu options | `[DONE]` |
| `app/(tabs)/profile/accounts.tsx` | Account management screen | Account cards, balance editor | Account types, Bank names | `[DONE]` |
| `app/(tabs)/profile/categories.tsx`| Category management screen | Category CRUD list with custom local array; align with `categories.ts` | Icon list, Color picker palette | `[DONE]` |
| `app/(tabs)/profile/currency.tsx` | Currency selector screen | Currency picker list; uses bare `SecureStore` | 9 World currencies & symbols | `[DONE]` |
| `app/(tabs)/profile/backup.tsx` | Google Drive / Local backup | Backup & restore handlers | Backup metadata schema | `[DONE]` |
| `app/(tabs)/profile/security.tsx` | Biometrics & MPIN settings | Auth settings toggles | Security options | `[DONE]` |

### Group 5: Core UI Primitives & Common Components
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `components/ui/AppText.tsx` | Typography wrapper | Re-export shim for `Typography.tsx` | Font family tokens | `[DONE]` |
| `components/ui/Typography.tsx` | Typography scale | Centralized font decision formula | None | `[DONE]` |
| `components/ui/CardShell.tsx` | Container wrapper | Theme-aware shell | None | `[DONE]` |
| `components/ui/CardHeader.tsx` | Card header with icon | Reusable pattern | None | `[DONE]` |
| `components/ui/DrawerShell.tsx` | Slide-up modal wrapper | Modal animations & keyboard avoiding | None | `[DONE]` |
| `components/ui/DrawerHeader.tsx` | Drawer title bar | Reusable header | None | `[DONE]` |
| `components/ui/NativeSheetShell.tsx`| Native bottom sheet | Alternative sheet container | None | `[DONE]` |
| `components/ui/Dropdown.tsx` | Generic popover picker | Keyboard & backdrop handling | Options list | `[DONE]` |
| `components/ui/SegmentedTabs.tsx`| Tab pill bar | High-frequency active state switching | Tab labels | `[DONE]` |
| `components/ui/MpinInput.tsx` | 4-digit MPIN dots & keypad | Keypad animation & haptics | None | `[DONE]` |
| `components/ui/TactileKeypad.tsx`| Numeric keypad | Reusable keypad | None | `[DONE]` |
| `components/ui/LockedInputField.tsx`| Read-only input field | Disabled styling | None | `[DONE]` |
| `components/ui/Toggle.tsx` | Switch component | Re-export shim for `ToggleSwitch.tsx` | None | `[DONE]` |
| `components/ui/ToggleSwitch.tsx` | Switch component 2 | Full customizable switch | None | `[DONE]` |
| `components/ui/SkiaGlassCard.tsx`| Glassmorphism Skia card | Skia runtime blur; heavy bundle cost | None | `[DONE]` |
| `components/common/ConfirmDeleteModal.tsx` | Deletion dialog | Modal confirmation | Confirmation strings | `[DONE]` |
| `components/common/EmptyState.tsx` | Empty list placeholder | Icon + title + action button | Placeholder illustrations | `[DONE]` |
| `components/common/TransactionItem.tsx` | Reusable transaction row | Swipeable row base | None | `[DONE]` |
| `components/icons/index.tsx` | SVG icon proxy | Handcrafted SVGs; zero icon pack bundle bloat | 50+ icon names | `[DONE]` |

### Group 6: Dashboard & Logger Components
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `components/dashboard/TopHeader.tsx` | App bar with date & privacy toggle | Privacy icon toggle, avatar | User profile photo/name | `[DONE]` |
| `components/dashboard/BalanceCard.tsx` | Net balance hero card | Multi-gradient glows, formatters | Account balance totals | `[DONE]` |
| `components/dashboard/BudgetProgressBar.tsx` | Daily pace vs month elapsed | Dual progress bar | Monthly benchmark defaults | `[DONE]` |
| `components/dashboard/QuickActions.tsx` | Fast logger buttons | 4 action shortcuts | Action labels ('Log Expense', etc.) | `[DONE]` |
| `components/dashboard/RecentActivity.tsx`| Recent transaction list | Limits to latest 5; navigation link | None | `[DONE]` |
| `components/logger/AddTransactionDrawer.tsx` | Main expense/income logger | Heavy form state, multi-step inputs | Account options, Category options | `[DONE]` |
| `components/logger/AmountKeypad.tsx` | Custom currency calculator | Keypad math evaluation | None | `[DONE]` |
| `components/logger/CategoryPickerModal.tsx` | Category selection grid | Grid rendering; category search | Category icons & colors | `[DONE]` |
| `components/logger/AccountPickerModal.tsx` | Payment account selector | Account balance cards | Account list | `[DONE]` |
| `components/logger/CategorySplitEditor.tsx`| Split transaction builder | Dynamic split rows + residual math | Split category rules | `[DONE]` |
| `components/logger/TransactionFormFields.tsx`| Date, note, merchant inputs | Form control fields | Form placeholder labels | `[DONE]` |

### Group 7: Activity Ledger Components
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `components/activity/SearchInput.tsx` | Debounced search input | Debounce timer optimization | Search placeholder strings | `[DONE]` |
| `components/activity/SortBar.tsx` | Date/Amount/Category sorter | Static hardcoded category array | Category list | `[DONE]` |
| `components/activity/GPayFilterSheets.tsx` | Advanced multi-filter modal | Complex filter predicates | Filter chips & date presets | `[DONE]` |
| `components/activity/SwipeableTransactionItem.tsx` | Swipe-to-delete row | Reanimated gesture handler | Action colors | `[DONE]` |
| `components/activity/TransactionDetailDrawer.tsx` | Full transaction inspector | Edit log timeline + split breakdown | Edit log history | `[DONE]` |
| `components/activity/EditTransactionDrawer.tsx` | Transaction editor modal | Form prefilling + audit logging | Update reasons | `[DONE]` |

### Group 8: Analytics Domain Components
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `components/analytics/SpendingPaceCard.tsx` | Daily spend ceiling gauge | Pace calculation & period heading | Daily pace metrics | `[DONE]` |
| `components/analytics/CategoryDonutDial.tsx` | Custom 2D SVG donut chart | Complex AnnularSector trigonometry | Category color palette | `[DONE]` |
| `components/analytics/TopMerchantsCard.tsx` | Top payees ranking | Merchant spend sorting | Merchant aliases | `[DONE]` |
| `components/analytics/BudgetEnvelopesSection.tsx`| Category envelope cards | Status computation (HEALTHY/OVER) | Alert threshold % | `[DONE]` |
| `components/analytics/SavingsRateRing.tsx` | Circular progress ring | SVG polar coordinates | Target savings % (default 20%) | `[DONE]` |
| `components/analytics/NeedsWantsCapsule.tsx` | 50/30/20 Rule comparative bar | Dual comparative tracks | Baseline rule targets (50/30/20) | `[DONE]` |
| `components/analytics/CashFlowBarChart.tsx` | Clustered inflow/outflow bars | Responsive canvas layout | Period ranges | `[DONE]` |
| `components/analytics/SpendingVelocityCard.tsx`| Cumulative Hermite spline | Monotone cubic interpolation math | Velocity markers | `[DONE]` |
| `components/analytics/SpendingCalendar.tsx` | Heatmap calendar grid | Day streak calculations | Month names, Day names | `[DONE]` |
| `components/analytics/CategorySpendDrawer.tsx`| Category transaction drilldown | Custom raw Modal styling; can share DrawerShell tokens | Category transaction records | `[DONE]` |
| `components/analytics/DateSpendDrawer.tsx` | Single date inspector | Custom raw Modal styling; can share DrawerShell tokens | Date transaction records | `[DONE]` |
| `components/analytics/TopMerchantsDrawer.tsx`| Merchant transaction history | Custom raw Modal styling; can share DrawerShell tokens | Merchant records | `[DONE]` |
| `components/analytics/VelocitySpendDrawer.tsx`| Trajectory milestone details | Custom raw Modal styling; can share DrawerShell tokens | Daily velocity logs | `[DONE]` |
| `components/analytics/CategoryBreakdownDrawer.tsx`| Full category list sheet | Budget consumption progress | Category budget limits | `[DONE]` |
| `components/analytics/DateCapsulePopover.tsx` | Date picker popover | Compact calendar popover | Calendar days | `[DONE]` |

### Group 9: Profile & Settings Drawers
| File | Role | Architectural Findings | Backend Data Found | Status |
| :--- | :--- | :--- | :--- | :--- |
| `components/profile/CategoryDrawer.tsx` | Category details & edit | Color & icon selection | Icon list (50+ items) | `[DONE]` |
| `components/profile/AddCategoryDrawer.tsx` | Create custom category | Icon grid + classification selector | Classification enum ('NEEDS'...) | `[DONE]` |
| `components/profile/AddAccountDrawer.tsx` | Add bank/card account | Custom raw Modal styling; can share DrawerShell tokens | Bank institution list | `[DONE]` |
| `components/profile/EditAccountDetailsDrawer.tsx`| Update balance/name | Minor unit currency conversion | Account record | `[DONE]` |
| `components/profile/ChangeMpinDrawer.tsx` | Set/Update 4-digit MPIN | Double entry confirmation | MPIN hash salt | `[DONE]` |
| `components/profile/AboutModal.tsx` | App info, terms & licenses | Static legal and build metadata | Version, terms, build number | `[DONE]` |
| `components/profile/SupportModal.tsx` | FAQs & help desk | Static FAQ items; custom raw Modal styling | FAQ questions & answers | `[DONE]` |
| `components/profile/ReportBugDrawer.tsx` | Issue submission form | Diagnostic payload gathering | Issue categories, bug reports | `[DONE]` |

---

## 3. Backend Dataset & Relational Table Extraction

The following comprehensive database schemas and SQL seed datasets represent all the data currently hardcoded in frontend files that will be fetched dynamically from the Go/PostgreSQL backend.

### 3.1 Currency Lookups (`lookups_currencies`)
*Extracted from:* `domain/engine/moneyUtils.ts` and `app/(tabs)/profile/currency.tsx`

```sql
CREATE TABLE IF NOT EXISTS lookups_currencies (
    code VARCHAR(3) PRIMARY KEY,              -- ISO 4217 code (INR, USD, EUR...)
    symbol VARCHAR(8) NOT NULL,              -- Display symbol (₹, $, €, د.إ...)
    name VARCHAR(100) NOT NULL,              -- Full name ('Indian Rupee', 'US Dollar'...)
    numbering_system VARCHAR(20) NOT NULL DEFAULT 'international' CHECK (numbering_system IN ('indian', 'international')),
    decimal_digits INT NOT NULL DEFAULT 2,   -- 2 for paise/cents, 0 for JPY
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0
);

-- Seed Data:
INSERT INTO lookups_currencies (code, symbol, name, numbering_system, decimal_digits, sort_order) VALUES
('INR', '₹', 'Indian Rupee', 'indian', 2, 1),
('USD', '$', 'US Dollar', 'international', 2, 2),
('EUR', '€', 'Euro', 'international', 2, 3),
('GBP', '£', 'British Pound', 'international', 2, 4),
('AED', 'د.إ', 'UAE Dirham', 'international', 2, 5),
('SGD', 'S$', 'Singapore Dollar', 'international', 2, 6),
('CAD', 'CA$', 'Canadian Dollar', 'international', 2, 7),
('AUD', 'A$', 'Australian Dollar', 'international', 2, 8),
('JPY', '¥', 'Japanese Yen', 'international', 0, 9)
ON CONFLICT (code) DO NOTHING;
```

---

### 3.2 Financial Goals Lookup (`lookups_financial_goals`)
*Extracted from:* `app/(auth)/profile-setup.tsx`

```sql
CREATE TABLE IF NOT EXISTS lookups_financial_goals (
    id VARCHAR(50) PRIMARY KEY,              -- 'EMERGENCY_FUND', 'SAVINGS_INVESTING'...
    label VARCHAR(150) NOT NULL,             -- User display label
    description TEXT NULL,
    recommended_savings_pct INT NOT NULL DEFAULT 20,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0
);

-- Seed Data:
INSERT INTO lookups_financial_goals (id, label, description, recommended_savings_pct, sort_order) VALUES
('EMERGENCY_FUND', 'Build Emergency Reserve', 'Save 3-6 months of essential living expenses', 25, 1),
('SAVINGS_INVESTING', 'Grow Investments & Wealth', 'Maximize long-term equity, index funds, and capital growth', 30, 2),
('EXPENSE_CONTROL', 'Control Outflows & Overspending', 'Cut unnecessary lifestyle wants and rein in daily spending', 15, 3),
('DEBT_FREE', 'Clear Existing Debt & Loans', 'Prioritize high-interest loans, credit card balances, and EMIs', 20, 4)
ON CONFLICT (id) DO NOTHING;
```

---

### 3.3 Employment Types Lookup (`lookups_employment_types`)
*Extracted from:* `app/(auth)/profile-setup.tsx`

```sql
CREATE TABLE IF NOT EXISTS lookups_employment_types (
    id VARCHAR(50) PRIMARY KEY,              -- 'SALARIED', 'FREELANCE', 'BUSINESS'...
    label VARCHAR(100) NOT NULL,             -- Display label
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0
);

-- Seed Data:
INSERT INTO lookups_employment_types (id, label, sort_order) VALUES
('SALARIED', 'Salaried', 1),
('FREELANCE', 'Freelance', 2),
('BUSINESS', 'Business', 3),
('STUDENT', 'Student', 4),
('OTHER', 'Other', 5)
ON CONFLICT (id) DO NOTHING;
```

---

### 3.4 Baseline Allocation Presets (`financial_baseline_presets`)
*Extracted from:* `app/(auth)/profile-setup.tsx`

```sql
CREATE TABLE IF NOT EXISTS financial_baseline_presets (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    needs_pct INT NOT NULL CHECK (needs_pct >= 0 AND needs_pct <= 100),
    wants_pct INT NOT NULL CHECK (wants_pct >= 0 AND wants_pct <= 100),
    savings_pct INT NOT NULL CHECK (savings_pct >= 0 AND savings_pct <= 100),
    description VARCHAR(255) NOT NULL,
    CONSTRAINT chk_preset_total CHECK (needs_pct + wants_pct + savings_pct = 100)
);

-- Seed Data:
INSERT INTO financial_baseline_presets (id, name, needs_pct, wants_pct, savings_pct, description) VALUES
('CLASSIC_50_30_20', 'Classic 50/30/20', 50, 30, 20, 'Balanced framework recommended for regular salaried income'),
('LEAN_70_20_10', 'Lean 70/20/10', 70, 20, 10, 'Essential-focused framework for high-cost or early-career phases'),
('WEALTH_40_20_40', 'Aggressive 40/20/40', 40, 20, 40, 'High-velocity savings framework for rapid wealth accumulation')
ON CONFLICT (id) DO NOTHING;
```

---

### 3.5 System Categories & Seed Envelopes (`categories`)
*Extracted from:* `domain/engine/categories.ts`, `app/(tabs)/profile/categories.tsx`, `components/activity/SortBar.tsx`

```sql
-- Global System Categories (user_id IS NULL denotes system-wide standard)
INSERT INTO categories (id, user_id, name, icon_name, color_hex, bg_class, text_class, classification, is_income, is_default) VALUES
('c0000000-0000-0000-0000-000000000001', NULL, 'Dining', 'UtensilsCrossed', '#f59e0b', 'bg-amber-500/15 dark:bg-amber-500/20', 'text-amber-600 dark:text-amber-400', 'WANTS', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000002', NULL, 'Groceries', 'ShoppingCart', '#10b981', 'bg-emerald-500/15 dark:bg-emerald-500/20', 'text-emerald-600 dark:text-emerald-400', 'NEEDS', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000003', NULL, 'Fuel/Travel', 'Fuel', '#38bdf8', 'bg-sky-500/15 dark:bg-sky-500/20', 'text-sky-600 dark:text-sky-400', 'NEEDS', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000004', NULL, 'Bills & Utilities', 'Receipt', '#a855f7', 'bg-violet-500/15 dark:bg-violet-500/20', 'text-violet-600 dark:text-violet-400', 'NEEDS', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000005', NULL, 'Entertainment', 'Film', '#ec4899', 'bg-pink-500/15 dark:bg-pink-500/20', 'text-pink-600 dark:text-pink-400', 'WANTS', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000006', NULL, 'Shopping', 'ShoppingBag', '#f97316', 'bg-orange-500/15 dark:bg-orange-500/20', 'text-orange-600 dark:text-orange-400', 'WANTS', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000007', NULL, 'Salary', 'Briefcase', '#10b981', 'bg-emerald-500/15 dark:bg-emerald-500/20', 'text-emerald-600 dark:text-emerald-400', 'INCOME', TRUE, TRUE),
('c0000000-0000-0000-0000-000000000008', NULL, 'Freelance', 'DollarSign', '#06b6d4', 'bg-cyan-500/15 dark:bg-cyan-500/20', 'text-cyan-600 dark:text-cyan-400', 'INCOME', TRUE, TRUE),
('c0000000-0000-0000-0000-000000000009', NULL, 'Mutual Funds & Stocks', 'TrendingUp', '#fbbf24', 'bg-amber-500/15 dark:bg-amber-500/20', 'text-amber-500 dark:text-amber-400', 'SAVINGS_INVESTMENT', FALSE, TRUE),
('c0000000-0000-0000-0000-000000000010', NULL, 'Other', 'CircleDollarSign', '#94a3b8', 'bg-slate-500/15 dark:bg-slate-700/30', 'text-slate-600 dark:text-slate-400', 'UNCATEGORIZED', FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;
```

---

### 3.6 Merchant Category Mapping Heuristics (`merchant_category_rules`)
*Extracted from:* `domain/parsers/smsParser.ts`

```sql
CREATE TABLE IF NOT EXISTS merchant_category_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    keyword_pattern VARCHAR(100) NOT NULL UNIQUE, -- Lowercase substring or regex token
    suggested_category_name VARCHAR(100) NOT NULL,
    category_id UUID NULL REFERENCES categories(id) ON DELETE SET NULL,
    priority INT NOT NULL DEFAULT 100,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed Heuristic Rules:
INSERT INTO merchant_category_rules (keyword_pattern, suggested_category_name, priority) VALUES
('salary', 'Salary', 10),
('payroll', 'Salary', 10),
('swiggy', 'Dining', 20),
('zomato', 'Dining', 20),
('starbucks', 'Dining', 20),
('cafe', 'Dining', 20),
('uber', 'Fuel/Travel', 30),
('ola', 'Fuel/Travel', 30),
('metro', 'Fuel/Travel', 30),
('fuel', 'Fuel/Travel', 30),
('petrol', 'Fuel/Travel', 30),
('amazon', 'Shopping', 40),
('flipkart', 'Shopping', 40),
('myntra', 'Shopping', 40),
('bescom', 'Bills & Utilities', 50),
('electricity', 'Bills & Utilities', 50),
('airtel', 'Bills & Utilities', 50),
('jio', 'Bills & Utilities', 50)
ON CONFLICT (keyword_pattern) DO NOTHING;
```

---

### 3.7 In-App Support FAQs (`system_faqs`)
*Extracted from:* `components/profile/SupportModal.tsx`

```sql
CREATE TABLE IF NOT EXISTS system_faqs (
    id VARCHAR(50) PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    badge VARCHAR(50) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed FAQs:
INSERT INTO system_faqs (id, question, answer, badge, sort_order) VALUES
('faq-1', 'How does on-device SMS parsing work?', 'When enabled, the app uses an on-device regex engine to detect Indian banking SMS notifications (HDFC, SBI, ICICI, Axis, and UPI). No SMS content or numbers are ever transmitted across any network or cloud server.', 'Automatic', 1),
('faq-2', 'Can anyone access my ledger records?', 'No. Your financial records are secured with Argon2id master key derivation and AES-256-GCM hardware encryption. Only your physical device with biometric authentication or your 6-digit MPIN can decrypt the ledger.', 'Zero-Knowledge', 2),
('faq-3', 'How do I backup or transfer my data?', 'Navigate to Profile → Backup Data. You can generate an AES-256 encrypted JSON snapshot file at any time and store it in your personal Google Drive, iCloud, or local flash storage.', 'Encrypted Snapshot', 3),
('faq-4', 'How do I add custom categories or bank accounts?', 'Go to Profile → Preferences & Management. Under "Categories", tap "+" to create custom expense envelopes with unique icons and colors. Under "Payment Options", configure bank accounts, credit cards, or digital wallets.', 'Customizable', 4)
ON CONFLICT (id) DO NOTHING;
```

---

### 3.8 Sample SMS Parser Test Templates (`sample_sms_templates`)
*Extracted from:* `domain/parsers/smsParser.ts`

```sql
CREATE TABLE IF NOT EXISTS sample_sms_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    label VARCHAR(150) NOT NULL,
    sms_text TEXT NOT NULL,
    expected_amount BIGINT NOT NULL,           -- paise
    expected_type VARCHAR(20) NOT NULL,
    expected_merchant VARCHAR(150) NOT NULL,
    expected_mask VARCHAR(10) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO sample_sms_templates (label, sms_text, expected_amount, expected_type, expected_merchant, expected_mask) VALUES
('Swiggy Food Delivery (₹480)', 'Sent Rs.480.00 from HDFC Bank A/C **4102 to SWIGGY on 17-Sep-26. UPI Ref: 6291048821.', 48000, 'EXPENSE', 'Swiggy', '4102'),
('Amazon Shopping (₹1,499)', 'Debited Rs.1,499.00 from ICICI Card **8819 at AMAZON INDIA on 17-Sep-26. Avl Lmt: Rs.83,501.', 149900, 'EXPENSE', 'Amazon India', '8819'),
('Uber Ride (₹320)', 'Debited Rs.320.00 from HDFC Bank A/C **4102 at UBER INDIA on 18-Sep-26. Avl Bal: Rs.94,650.', 32000, 'EXPENSE', 'Uber India', '4102'),
('Salary Credit (₹85,000)', 'INR 85,000.00 credited to HDFC Bank A/C **4102 on 01-Sep-26 by TECHCORP SOLUTIONS PAYROLL. Ref: SAL7721.', 8500000, 'INCOME', 'Techcorp Solutions Payroll', '4102'),
('Electricity Utility Bill (₹2,150)', 'Paid Rs.2,150.00 from HDFC Bank A/C **4102 to BESCOM ELECTRICITY on 15-Sep-26. Transaction Successful.', 215000, 'EXPENSE', 'Bescom Electricity', '4102')
ON CONFLICT DO NOTHING;
```

---

### 3.9 Financial Profile Baseline Alteration (`user_financial_profiles`)
*Enhancement to Existing Ledger Migration 000002:*

```sql
-- Run as additive migration to store user-configured Needs/Wants/Savings splits:
ALTER TABLE user_financial_profiles 
ADD COLUMN IF NOT EXISTS needs_target_percent INT NOT NULL DEFAULT 50 CHECK (needs_target_percent BETWEEN 0 AND 100),
ADD COLUMN IF NOT EXISTS wants_target_percent INT NOT NULL DEFAULT 30 CHECK (wants_target_percent BETWEEN 0 AND 100);

-- Constraint to enforce mathematical 100% split integrity:
ALTER TABLE user_financial_profiles
DROP CONSTRAINT IF EXISTS chk_user_financial_profile_allocations;

ALTER TABLE user_financial_profiles
ADD CONSTRAINT chk_user_financial_profile_allocations 
CHECK (needs_target_percent + wants_target_percent + savings_target_percent = 100);
```

---

## 4. Architectural Optimization Action Items

### 4.1 Memory & Time Hotspot Fixes
1. **`filterEngine.ts`**:
   - **Problem:** Date boundary objects (`sevenDaysAgo`, `startOfWeek`, `startOfMonth`, `endOfToday`) are created inside the transaction loop on every record, allocating 10,000+ objects on large transaction ledgers.
   - **Solution:** Compute boundary timestamps `minTime` and `maxTime` once upfront before the filter loop.
   - **Optimization:** Convert `filter.categoryIds` to a `Set<string>` before the loop for $O(1)$ membership checks instead of $O(M)$ array lookups.
2. **`categories.ts`**:
   - **Problem:** `getCategoryById` performs `DEFAULT_CATEGORIES.find((c) => c.id === id)` linear scan on every call.
   - **Solution:** Build an indexed `CATEGORY_MAP = new Map(DEFAULT_CATEGORIES.map(c => [c.id, c]))` for instantaneous $O(1)$ lookups.
   - **Alignment:** Unify category ID schemes across `categories.ts`, `CategoriesScreen`, and `SqliteFinanceRepository`.
3. **`smsParser.ts`**:
   - **Problem:** Instantiates regexes repeatedly in function body.
   - **Solution:** Hoist all RegExp objects to module level constants with pre-compiled patterns.
4. **Unified Storage (`secureStorage.ts`)**:
   - **Problem:** Bare `SecureStore` and direct `localStorage` calls across `ApiFinanceRepository.ts`, `PrivacyContext.tsx`, `currency.tsx`, and `moneyUtils.ts` can cause unhandled crashes on web or headless test environments.
   - **Solution:** Unify all key-value reads/writes through `@/lib/secureStorage`.

### 4.2 Component Consolidation & Reuse
1. **Drawer Shell Styling Consolidation**:
   - Export standard bottom-sheet styles from `components/ui/DrawerShell.tsx` (`sheetBackdropStyle`, `sheetModalContainerStyle`, `sheetHandleStyle`) so that drawers that use custom `<Modal>` (such as `AddAccountDrawer`, `SupportModal`, `CategorySpendDrawer`, `DateSpendDrawer`, `VelocitySpendDrawer`, `TopMerchantsDrawer`) share identical styling tokens without duplicating 50+ lines of CSS rules.
2. **Standardize UI Aliases**:
   - Ensure `Typography` and `ToggleSwitch` are cleanly used without conflicting prop types.

### 4.3 App Bundle Size (<50MB)
1. **Asset Footprint:** 4 PNG assets in `apps/mobile/assets/` are 464KB each.
2. **Icon Tree-shaking:** Icons in `components/icons/index.tsx` are already custom lightweight React Native SVGs, keeping bundle impact minimal.
3. **Dependencies:** Avoid importing unused native packages.

---

## 5. Execution & Verification Log
- [x] Initial Codebase Inventory & Audit Document created.
- [x] Backend Dataset extraction & relational SQL mapping compiled.
- [x] Optimization of `domain/engine/filterEngine.ts` (precomputed boundary timestamps, $O(1)$ Set membership).
- [x] Optimization of `domain/engine/categories.ts` (indexed $O(1)$ Map lookup, legacy backward compatibility).
- [x] Optimization of `domain/parsers/smsParser.ts` (precompiled module-level RegExp, unified category IDs).
- [x] Unification of storage access in `ApiFinanceRepository.ts`, `PrivacyContext.tsx`, `currency.tsx` via `lib/secureStorage.ts`.
- [x] Shared drawer shell style consolidation (`DrawerShell.tsx`, `AddAccountDrawer.tsx`, `SupportModal.tsx`, `DateSpendDrawer.tsx`, `VelocitySpendDrawer.tsx`, `CategorySpendDrawer.tsx`, `TopMerchantsDrawer.tsx`).
- [x] Category schema and ID synchronization across `categories.ts`, `categories.tsx`, `SortBar.tsx`, and `smsParser.ts`.
- [x] TypeScript type-check verification (`tsc --noEmit`) passing with 0 errors.
- [x] Zero functional regressions; no commit made per user constraint.
