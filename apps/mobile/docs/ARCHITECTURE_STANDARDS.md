# Agent Operating Protocol, Architecture Invariants & Quality Standards (`agent.md`)

> **Authoritative Single Source of Truth**: This is the unified operating protocol, design system enforcement specification, and pre-commit review standard for all AI agents and engineers working on the `finance-tracker-app` repository.  
> **Status**: Active & Mandatory  
> **Target Scope**: Web (`src/`), Mobile (`apps/mobile/`), Backend Services (`backend/`), and Workspace Documentation (`agent/`).

---

## 1. Executive Objective & Mandatory Pre-Flight Directive

BEFORE implementing, modifying, or refactoring ANY screen, component, UI element, service, API route, or data model in this codebase:

1. **Read and Follow `DESIGN_SYSTEM.md`**:
   - The document at [`agent/DESIGN_SYSTEM.md`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/agent/DESIGN_SYSTEM.md) is the **absolute, non-negotiable single source of truth** for all UI/UX design tokens, layout metrics, typography scales, color palettes, animations, and component specifications.
   - You MUST align every pixel, class name, transition curve, and interaction state with `DESIGN_SYSTEM.md`.

2. **Read and Follow `PRD.md` and `auth.md`**:
   - All monetary figures MUST be represented and stored strictly as 64-bit integer minor units (`IntegerMoney` in paise, e.g. ₹100.50 = `10050`). Never use floating-point numbers for money storage, arithmetic, or database columns.
   - Privacy-First: All financial data operates local-first (IndexedDB on Web, SQLite on Mobile) with zero-knowledge AES-256-GCM + Argon2id encryption syncing directly to the user's personal Google Drive `appDataFolder`.

3. **Check Active State Before Action**:
   - Inspect existing domain contracts in `src/domain/models/types.ts` and repository interfaces in `src/services/contracts/IFinanceRepository.ts`.
   - Never introduce parallel data structures or bypass existing repository abstractions.

---

## 2. Core Domain & Architectural Invariants

### 2.1 Mathematical Infallibility (`IntegerMoney` in Paise)
- **Zero Floating-Point Invariant**: Money must NEVER be represented as floating-point numbers (`float`, `double`, or standard JS `number` with decimal fractions) in domain models, calculation engines, or API payloads.
- **Conversion Rule**: Convert all inputs to minor units immediately upon entry:
  - Input `100.50` $\rightarrow$ stored as `10050` paise.
  - Calculations (sums, splits, burn rates, balances) operate exclusively on integer paise.
  - Display formatting divides by 100 solely inside centralized visual formatters (`formatCurrency()`).

### 2.2 Clean Decoupling & Engine Isolation
- **Domain Engine Purity (`src/domain/engine/`)**:
  - Keep calculations inside pure domain engines (`balanceCalculator.ts`, `pacingCalculator.ts`, `splitCalculator.ts`, `dateUtils.ts`).
  - **NEVER inline complex financial math or state aggregations inside JSX/React components.**
- **Repository Pattern**:
  - UI components and custom hooks talk strictly to `FinanceService` / `IFinanceRepository`, never directly to raw storage (`localStorage`, IndexedDB, SQLite).

### 2.3 Zero-Knowledge Local-First Architecture
- **Offline Autonomy**: 100% of core actions (create, edit, delete, categorize, split, view analytics) execute locally in under 5ms without requiring network access.
- **Client-Side Encryption**:
  - User's 6-digit MPIN acts as the master key.
  - Derived via Argon2id on-device $\rightarrow$ local database encrypted with AES-256-GCM.
  - Snapshots (`ledger_vault.enc`) sync directly to the user's personal Google Drive `appDataFolder` when internet is available. Corporate servers never host or decrypt user ledgers.

---

## 3. Core Non-Negotiable UX & UI Design Invariants

### 3.1 Zero 3rd-Party Icon Packages Invariant
- **Strict Prohibition**: The application strictly prohibits importing or using 3rd-party icon libraries (such as `lucide-react`, `lucide-react-native`, `@heroicons/react`, `react-icons`, etc.).
- **Central Local Icon Module**: All icons across the entire project MUST be imported exclusively from `src/components/icons/index.tsx`.
- **Appending New Icons**: For any new icons required in future features, append a native React SVG component inside `src/components/icons/index.tsx` using the `createIcon` builder utility instead of installing 3rd-party icon dependencies.

### 3.2 Typography Invariant
- `font-sans` (**Inter**, sans-serif): For all general UI copy, headings, section titles, and descriptive labels.
- `font-mono` (**JetBrains Mono**, monospace): **MANDATORY for all financial figures, currency amounts (`₹`), percentages, dates, MPIN dots, OTP codes, and bank account masks (`••4102`)**. Ensures strict tabular numeric alignment so decimal points and numbers never shift when values update.

### 3.3 Strict Date Display Format Invariant (`DD-MM-YYYY`)
- All dates across the entire application MUST be displayed strictly in **`DD-MM-YYYY`** format (e.g. `23-09-2026`). Never use `YYYY-MM-DD`, `MM/DD/YYYY`, or localized long-month text formats for date representations.
- Timestamps with time MUST be displayed strictly in **`DD-MM-YYYY, hh:mm A`** format (e.g. `23-09-2026, 04:30 PM`) in `font-mono`.
- Contextual dates (Today/Yesterday) MUST append the date in parentheses: `Today (DD-MM-YYYY)` or `Yesterday (DD-MM-YYYY)`.
- Date ranges MUST be formatted as `DD-MM-YYYY – DD-MM-YYYY`.
- Always use the centralized utility functions in `src/domain/engine/dateUtils.ts` (`formatDateDDMMYYYY`, `formatDateTimeDDMMYYYY`, `formatDateRangeDDMMYYYY`, `formatContextualDateDDMMYYYY`). Never write custom ad-hoc date formatting strings.

### 3.4 Navigation & Header Invariants
- **Primary Bottom Navigation Tabs** (`Home`, `Activity`, `Analytics`, `Profile`) MUST NOT have a top back button.
- **Drill-down and Sub-screens** MUST use a single **ArrowLeft (`ArrowLeft`)** back navigation button at the top-left.
- **NEVER use dual conflicting icons** (e.g., placing both `ArrowLeft` AND `X` on the same header is strictly prohibited).
- **Header Cleanliness**: Screen headers, drawer top bars, and section titles must rarely/never have decorative icons (e.g. clean "Transaction Details", "Timeline").
- **Drill-Down Header Cleanliness**: Keep the title bar clean with solely the `ArrowLeft` back button, title, and subtitle. Never place variable-width status pills or action tags alongside long titles in the header bar; status capsules belong inside dedicated top bars of the card enclosure to prevent mobile header wrapping.

### 3.5 Form Validation & Field Indicators
- **Mandatory Fields Indicator**: Mandatory fields MUST be marked with a clean red asterisk: `<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>`.
- **Optional Fields Indicator**: Non-mandatory fields MUST be styled as normal plain labels with NO asterisk.
- **PROJECT-WIDE INVARIANT: The word `(optional)` or `(Optional)` MUST NEVER be used on any screen, form field label, placeholder, or helper text across the entire application.**
- **Validation Trigger**: Validation errors MUST trigger **only on blur (`onBlur`) or form submission**, NEVER while the user is actively typing.
- **Error Messages**: Must be clean, human-readable instructions without character count indicators (e.g. avoid `(1/6)`).

### 3.6 Dual Mandatory Credentials Invariant (Email + Mobile Number)
- Both **Email Address** AND **10-Digit Mobile Number** are **STRICTLY MANDATORY (`*`)** on all Authentication screens (`SignupScreen.tsx`, `LoginScreen.tsx`).
- **Google Email (`*`)**: Required for linking the user's Google Identity and private Google Drive `appDataFolder` zero-knowledge backup vault.
- **10-Digit Mobile Number (`*`)**: Indian format starting with 6, 7, 8, or 9. Required for on-device SMS bank transaction auto-ingestion (`smsParser.ts`), account last-4 mask matching (`**4102`), and device binding.

### 3.7 Security & Credential Isolation
- Sensitive credential modifications (e.g. Change MPIN, Biometric setup) MUST NEVER be mixed into general profile editing forms.
- Changing credentials requires a dedicated multi-stage drawer or screen (`ChangeMpinDrawer`) featuring identity challenge verification (Biometrics or OTP) followed by two-stage MPIN entry and explicit success confirmation.
- **6-Digit MPIN Anti-Pattern Policy**: To balance security and user experience, exactly 2 checks are enforced for MPIN creation and modification:
  1. **All digits cannot be identical**: e.g., `000000`, `111111`, `999999` are strictly rejected.
  2. **Sequential numbers or reverse sequential numbers cannot be accepted**: e.g., `123456`, `654321`, `234567`, `987654` are strictly rejected.
  3. **All other combinations accepted**: Repetitive patterns or memorable combinations (e.g., `515151`, `121212`, `123123`) MUST be accepted.

### 3.8 Button Standards (4 Variants Only)
1. **Primary CTA**: 48px (`h-12`), `rounded-xl`, violet gradient (`from-violet-600 to-violet-500`), white text, `active:scale-[0.97]`.
2. **Secondary / Outline**: 48px (`h-12`), `rounded-xl`, `bg-theme-card-subtle`, border `border-theme-border`, text `text-theme-primary`.
3. **Destructive**: 48px (`h-12`), `rounded-xl`, `bg-rose-500/10 border border-rose-500/30 text-rose-400 font-semibold`.
4. **Ghost / Icon**: 40×40px (`size-10`), `rounded-full` or `rounded-xl`, `text-theme-secondary hover:text-theme-primary active:scale-[0.92]`.
- **Touch Targets**: Minimum **48px × 48px** touch target for all interactive elements.

### 3.9 Motion, Drawers & Transitions
- Bottom sheets: slide up 400ms `ease-emphasized-decel` (`cubic-bezier(0, 0, 0, 1)`), slide down 200ms `ease-emphasized-accel` (`cubic-bezier(0.3, 0, 0.8, 0.15)`).
- Backdrop: `fixed inset-0 bg-black/60 backdrop-blur-sm z-40`.
- Sheet container: `rounded-t-3xl bg-theme-elevated border-t border-theme-border shadow-2xl`.
- Pull handle: 36×4px `rounded-full bg-slate-600/40 mx-auto my-2.5`.
- Disabled States: 38% opacity (`opacity-[0.38] pointer-events-none`).

### 3.10 Directional Arrow Invariants
- Swipe hints: Swipe right MUST use strictly `<ArrowRight />`; Swipe left MUST use strictly `<ArrowLeft />`. Never use `<ArrowLeftRight />`.
- Sorting controls: Ascending MUST use strictly `<ArrowUp />`; Descending MUST use strictly `<ArrowDown />`. Never use `<ArrowUpDown />`.

### 3.11 Category Management & Immutability Invariant
- Default system categories are locked from renaming or deletion via an explicit database-level `isDefault: boolean` property.
- Users can update monthly budget limits on all categories, but can only rename, change icon, or delete user-created categories (`isDefault === false`).
- Keep lock indicators minimal and subtle. Avoid loud warning banners.
- Category type badges: Income is Emerald Green (`bg-emerald-500/10 text-emerald-400`), Expense is Red/Rose (`bg-rose-500/10 text-rose-400`).

### 3.12 Large Financial Figures & Analytics Graph Scaling
- Figures $\ge$ ₹1 Crore or $\ge$ ₹1 Lakh in constrained spaces (donut dials, charts, graphs) must format compactly using `formatAdaptiveCardCurrency` with `trimDecimals` (`Cr`, `L`, `k`).
- Donut dial center must dynamically scale font sizes (`text-lg` to `text-2xl`) so figures never breach the dial ring.
- Category Breakdown legend cards must use a 2-column layout (`[Dot + Category Name]` and `[Percentage %] [ChevronRight]`) without raw currency columns that break mobile widths.
- Spending velocity graphs must dynamically scale Y-axis ticks (`Cr`, `L`, `k`, `0`) and display a single date-specific CTA button below the graph that appears only when a date on the graph is clicked.

### 3.13 Spending Calendar & Streaks Invariants
- Header date range labels (e.g. `01-09-2026 – 30-09-2026`) MUST use `whitespace-nowrap shrink-0` to prevent multi-line date wrapping.
- Card title MUST be clean **`Spending Calendar`** to prevent header wrapping/truncation alongside the date badge.
- Footer metrics cycle every 4s starting with 3 slides: `Daily Avg`, `Weekday Avg`, and `Weekend Avg` with smooth vertical CSS translation (`translateY`), pausing on hover/touch.
- Averages MUST be ceiled (`Math.ceil`) to whole currency units without decimal points (e.g., `₹6,660` instead of `₹6,659.37`), with full word labels (`Daily Avg`, `Weekday Avg`, `Weekend Avg`).

### 3.14 Mobile Monorepo Bundling & Dependencies (`apps/mobile`)
- **Module Package Installation**: NEVER install packages for `apps/mobile` from the root directory. Always navigate to `apps/mobile` and run `npm install <package> --save --no-workspaces` to prevent root hoisting conflicts.
- **`query-string` Version Lock**: `query-string` MUST remain strictly pinned to `^7.1.3` (CommonJS). `query-string` v8+ and v9 are ESM-only, causing runtime crashes in `expo-router`'s CJS wrappers.
- **Metro Resolution Pinning (`extraNodeModules`)**: `apps/mobile/metro.config.js` MUST use an explicit `extraNodeModules` map pointing `react`, `react-native`, `expo`, `expo-router`, and native singletons directly to `path.resolve(__dirname, 'node_modules/<pkg>')`. This prevents Metro from traversing to root `node_modules` and picking up root `react-native@0.86+`.
- **Babel Cleanliness**: `apps/mobile/babel.config.js` must remain standard (`presets: ['babel-preset-expo']`). NEVER inject custom AST transforms or manual `process.env` replacements for `EXPO_ROUTER_APP_ROOT`.
- **TypeScript Type Isolation**: `apps/mobile/tsconfig.json` MUST include `"skipLibCheck": true` to prevent root DOM ambient types from conflicting with React Native 0.76.5.

### 3.15 Backend Domain Error Architecture Invariant
- **Domain Sentinel Errors**: All business rule validations, authorization checks, and failure states MUST be declared as sentinel error variables inside `internal/<module>/domain/errors.go` (e.g. `domain.ErrInvalidName`, `domain.ErrUserNotFound`). Never use ad-hoc inline `errors.New(...)` strings inside usecase or service layers.
- **Package Isolation (`pkg/`)**: Generic utilities under `pkg/` (such as `pkg/crypto`, `pkg/validator`) are pure, reusable libraries. They MUST NEVER import `internal/` or reference domain errors, maintaining loose coupling and preventing Go circular dependency cycles (`import cycle not allowed`).
- **Explicit HTTP Error Mapping**: Delivery handlers MUST use `errors.Is(err, domain.ErrX)` to translate typed domain errors into explicit HTTP status codes (`400`, `401`, `404`, `409`, `422`, `423`) and structured JSON error responses.

---

## 4. Hardcoded Anti-Patterns & Prohibited Mistakes

The following patterns are strictly forbidden across the codebase based on empirical production testing:

1. ❌ **No Bottom Sheet Drawers for Multi-Step Complex Flows**:
   - Bottom sheets jump in height, conflict with mobile keyboard overlays, and cut off vital form fields on smaller screens (iPhone SE).
   - **Always Use**: Full-Screen Screen Canvases (`fixed inset-0 z-50 flex flex-col bg-theme-elevated mx-auto max-w-[430px]`) with clear Back (`ArrowLeft`) and Close (`X`) buttons. Bottom sheets are reserved strictly for single-step micro-interactions (e.g. Filter Popovers, Date Pickers, Confirmations).

2. ❌ **No Tab Switching for Multi-Selection / Category Splitting**:
   - Never create artificial "Single Category" vs "Multi-Category" tabs. It causes cognitive friction and clutter.
   - **Always Use**: Inline progressive disclosure. In the category grid, selecting 1 category acts as standard single categorization; tapping a second category automatically activates multi-category split breakdown inline with balance calculations and `═ Split evenly` buttons.

3. ❌ **No Harsh White Wireframe Outlines**:
   - Avoid bright white borders, harsh stroke frames, or Tailwind opacity classes that fallback to light-gray `#e5e7eb` in dark mode.
   - **Always Use**: Soft tonal elevation (`bg-theme-card-subtle`, `bg-theme-card`) and hairline dividers (`border-theme-divider` at 8% opacity).

4. ❌ **No Redundant Preset Tabs Above Interactive Pickers**:
   - Do not add "Today" / "Yesterday" buttons stacked above the calendar picker in single-date selection mode.
   - **Always Use**: Clean, direct calendar grid selection.

5. ❌ **No Pre-selected Defaults for Transaction Attributes**:
   - Never default new transactions to arbitrary categories, accounts, or dates.
   - **Always Use**: Default to `null`. If user attempts to proceed without selecting, highlight missing fields with soft rose border tokens and display a graceful context message (`Please select: account, date`).

6. ❌ **No Stale State on Modal Re-opening**:
   - Modals and drawers must cleanly reset to blank initial states upon closing/reopening, and clear all error states when navigating between steps.

7. ❌ **Do Not Revert User-Specified UI Copy**:
   - Preserve custom greetings like "Namaste," in `src/components/layout/TopHeader.tsx`.

---

## 5. Engineering Best Practices & Structural Standards

Adapted from enterprise automation and production engineering standards:

### 5.1 Strict Unidirectional Data Flow & Zero Defensive Bug-Masking
- **Strict Flow**: `Input / User Action --> UI Component / Form --> Service Layer --> Domain Engine --> Persistence`.
- **Zero Defensive Guards in Domain Calculation Engines**:
  - Domain calculation functions (`src/domain/engine/`) must NEVER silently swallow invalid inputs, return artificial fallback data, or mask missing state.
  - If a transaction amount is negative for an expense or account ID does not exist, throw or fail loudly with typed domain errors. Silent fallbacks mask critical bugs and cause financial drift.
- **Tri-State Input Semantics**:
  - `Explicit Value`: Known static value provided.
  - `Literal Empty ("")`: Represents an intentional empty omission (testing non-mandatory fields).
  - `Dynamic null`: Unselected / uninitialized state that triggers validation or runtime resolution.

### 5.2 Strict Nomenclature & Data-TestID Standard
All interactive elements across Web and Mobile must carry predictable, formulaic `data-testid` attributes to ensure 100% deterministic testing and automation:

`<sectionOrFeature>__<elementName>_<elementType>`

- **Allowed Suffixes**: `_input`, `_btn`, `_dropdown`, `_table`, `_row`, `_cell`, `_modal`, `_popup`, `_txt`, `_label`, `_checkbox`, `_radio`, `_icon`.
- **Submodule Prefix Standard**: Scoped strictly to the root feature:
  - Route `/analytics/spending` $\rightarrow$ Prefix `analyticsSpending`.
  - Add Button: `data-testid="analyticsSpending__addTransaction_btn"`.
  - Modal Action Buttons: Include `Btn` in the action descriptor: `<submodule>__<modalPrefix>__<action>Btn_btn` (e.g. `auth__signupModal__submitBtn_btn`).

### 5.3 Static Utility Purity & Singleton Conventions
- Centralized utilities (`dateUtils`, `currencyUtils`, `smsParser`, `authValidation`) are pure functions and static modules.
- **DO NOT** instantiate utility classes (`new DateUtils()`). Always call pure functions directly (`formatDateDDMMYYYY()`, `toIntegerMoney()`).
- Keep utility functions pure, side-effect-free, and stateless.

### 5.4 Direct Resolution Over Complicated Workarounds
- When an issue, test failure, or bug occurs:
  - **NEVER Overcomplicate**: Do NOT invent complex fallback algorithms, multi-stage DOM traversing heuristics, nested candidate scanners, or speculative workarounds.
  - **Pinpoint the Root Cause Directly**: Identify the exact file, line, and failing state.
  - Fix the root defect cleanly at the source.

### 5.5 The Abstraction Gate (Mandatory 5-Question Check)
Before creating ANY new class type, wrapper service, hook abstraction, or utility, answer ALL FIVE questions:
1. **Which existing pattern already covers this?** (Check `src/lib/`, `src/domain/engine/`, `src/services/` first). Explain why it is insufficient.
2. **Is this a new *instance* of an existing pattern?** (A new domain model or repository method is always preferred over a new architectural type).
3. **Does it apply across multiple screens or domains?** A mechanism justified by one screen is a local component concern, not an architectural abstraction.
4. **Does it duplicate an existing utility?** Check `dateUtils.ts`, `authValidation.ts`, `cn()`, and local icons first.
5. **Does it add an orthogonal switch or complex mode flag?** If yes, reject. Keep logic direct and predictable.

### 5.6 Remove First-Time Authoring & Scaffolding Before Commit
- Scratch files, temporary test harnesses, one-off exploration scripts, and mock debug endpoints created during authoring are **authoring scaffolding**, not production citizens.
- Once a feature or fix is verified, **DELETE temporary scaffolding before staging**. Never commit authoring debris.

### 5.7 Governing Principle
> **Conform on structure. Exceed precedent on verification.**  
> Structure is where consistency compounds—readability, onboarding, maintainability, and blast radius control. Verification is the opposite: a weak assertion or missing validation is a silent liability. Where an established pattern under-verifies, keep its shape and strengthen its rigor.

---

## 6. Mandatory Pre-Commit Quality Review Checklist

> **MANDATORY AUDIT**: After completing ANY big task or feature implementation, and BEFORE making any git commit, the agent/engineer MUST run through this checklist, verify each item, and immediately fix any deviations.

```markdown
### 📋 Pre-Commit Quality Review Gate

- [ ] **1. Compilation & Typecheck**:
      - Run `npm run build` or `npx tsc --noEmit` on web.
      - Ensure 0 errors, 0 unresolved imports, 0 missing types.

- [ ] **2. Monetary Arithmetic Audit**:
      - Are 100% of money amounts represented as 64-bit integer minor units (`IntegerMoney` in paise)?
      - Are there ANY floating-point decimals (`float`, `.toFixed()`, `0.1 + 0.2`) used for money math? (Strictly 0 allowed).

- [ ] **3. Icon Cleanliness Audit**:
      - Are all icons imported exclusively from `src/components/icons/index.tsx`?
      - Are there ANY 3rd-party icon imports (`lucide-react`, `@heroicons`, `react-icons`)? (Strictly 0 allowed).

- [ ] **4. Typography & Font Scales**:
      - Are ALL financial figures, currency amounts (`₹`), percentages, dates, MPIN dots, and account masks styled with `font-mono` (JetBrains Mono)?
      - Is general UI copy styled with `font-sans` (Inter)?

- [ ] **5. Strict Date Formatting (`DD-MM-YYYY`)**:
      - Are all dates displayed strictly as `DD-MM-YYYY` using `dateUtils.ts`?
      - Are timestamps formatted as `DD-MM-YYYY, hh:mm A` in `font-mono`?
      - Are there ANY unformatted ISO strings (`2026-09-27`) or US dates (`MM/DD/YYYY`) in the UI? (Strictly 0 allowed).

- [ ] **6. Form Fields & Labels Audit**:
      - Do all mandatory fields display a clean red asterisk: `<span className="text-rose-500 ml-0.5">*</span>`?
      - Does the word `(optional)` or `(Optional)` appear ANYWHERE in the code or UI? (Strictly prohibited).
      - Do form validation errors trigger ONLY `onBlur` or on form submission (never while actively typing)?

- [ ] **7. Dual Mandatory Credentials in Auth**:
      - In `SignupScreen` and `LoginScreen`, are BOTH Email and 10-Digit Mobile Number mandatory fields (`*`)?
      - Does mobile validation enforce Indian 10-digit format starting with 6, 7, 8, or 9?

- [ ] **8. Navigation & Header Hygiene**:
      - Do bottom navigation tabs have zero top back buttons?
      - Do drill-down screens have a single `ArrowLeft` back button?
      - Are there ANY dual conflicting icons (`ArrowLeft` + `X` on same header)? (Strictly prohibited).
      - Are screen titles clean and free of decorative icons?

- [ ] **9. Touch Targets & Viewport Responsiveness**:
      - Do all buttons and interactive elements meet the minimum 48px × 48px touch target?
      - Are primary CTAs 48px (`h-12 rounded-xl`, violet gradient)?
      - Does the UI render cleanly without layout breaks on compact viewports (iPhone SE, 375×667)?

- [ ] **10. Scaffolding & Git Cleanliness**:
      - Have all temporary console logs, scratch files, and authoring scaffolding been removed?
      - Is `git status` clean with only the intended feature files modified?
```
