-- ---------------------------------------------------------------------
-- 000004_static_reference_tables_and_preferences.up.sql
-- Static/reference lookup tables for frontend dropdowns, currencies,
-- bank parsers, support FAQs/about content, plus user preference columns.
-- ---------------------------------------------------------------------

-- 1. REFERENCE CURRENCIES TABLE
CREATE TABLE IF NOT EXISTS ref_currencies (
    code VARCHAR(10) PRIMARY KEY,
    symbol VARCHAR(10) NOT NULL,
    name VARCHAR(100) NOT NULL,
    region VARCHAR(100) NOT NULL,
    locale VARCHAR(20) NOT NULL DEFAULT 'en-IN',
    decimal_places INT NOT NULL DEFAULT 2,
    default_numbering_system VARCHAR(20) NOT NULL DEFAULT 'indian'
        CHECK (default_numbering_system IN ('indian', 'international')),
    is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    status_tag VARCHAR(50) NULL,
    sort_order INT NOT NULL DEFAULT 0
);

INSERT INTO ref_currencies (
    code, symbol, name, region, locale, decimal_places, default_numbering_system, is_enabled, status_tag, sort_order
) VALUES
    ('INR', '₹', 'Indian Rupee', 'India', 'en-IN', 2, 'indian', TRUE, 'Phase 1 Active', 1),
    ('USD', '$', 'US Dollar', 'United States', 'en-US', 2, 'international', FALSE, 'Coming in v2.0', 2),
    ('EUR', '€', 'Euro', 'European Union', 'en-IE', 2, 'international', FALSE, 'Coming in v2.0', 3),
    ('GBP', '£', 'British Pound', 'United Kingdom', 'en-GB', 2, 'international', FALSE, 'Coming in v2.0', 4),
    ('AED', 'د.إ', 'UAE Dirham', 'United Arab Emirates', 'en-AE', 2, 'international', FALSE, 'Coming in v2.0', 5),
    ('SGD', 'S$', 'Singapore Dollar', 'Singapore', 'en-SG', 2, 'international', FALSE, 'Coming in v2.0', 6),
    ('CAD', 'CA$', 'Canadian Dollar', 'Canada', 'en-CA', 2, 'international', FALSE, 'Coming in v2.0', 7),
    ('AUD', 'A$', 'Australian Dollar', 'Australia', 'en-AU', 2, 'international', FALSE, 'Coming in v2.0', 8),
    ('JPY', '¥', 'Japanese Yen', 'Japan', 'ja-JP', 0, 'international', FALSE, 'Coming in v2.0', 9),
    ('CHF', 'CHF', 'Swiss Franc', 'Switzerland', 'de-CH', 2, 'international', FALSE, 'Coming in v2.0', 10)
ON CONFLICT (code) DO UPDATE SET
    symbol = EXCLUDED.symbol,
    name = EXCLUDED.name,
    region = EXCLUDED.region,
    locale = EXCLUDED.locale,
    decimal_places = EXCLUDED.decimal_places,
    default_numbering_system = EXCLUDED.default_numbering_system,
    is_enabled = EXCLUDED.is_enabled,
    status_tag = EXCLUDED.status_tag,
    sort_order = EXCLUDED.sort_order;

-- 2. GENERIC DROPDOWN / PICKER / PRESET OPTIONS TABLE
CREATE TABLE IF NOT EXISTS ref_dropdown_options (
    id SERIAL PRIMARY KEY,
    group_key VARCHAR(64) NOT NULL,
    value VARCHAR(100) NOT NULL,
    label VARCHAR(150) NOT NULL,
    description TEXT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_ref_dropdown_group_value UNIQUE (group_key, value)
);

CREATE INDEX IF NOT EXISTS idx_ref_dropdown_group_order
    ON ref_dropdown_options(group_key, sort_order) WHERE is_active = TRUE;

INSERT INTO ref_dropdown_options (group_key, value, label, description, sort_order, metadata) VALUES
    -- Account types (AddAccountDrawer)
    ('account_type', 'SAVINGS', 'Bank Account', 'Savings or checking bank account', 1, '{"icon":"Landmark"}'),
    ('account_type', 'CHECKING', 'Checking Account', 'Daily transactional bank account', 2, '{"icon":"Landmark"}'),
    ('account_type', 'CREDIT_CARD', 'Credit Card', 'Credit card with statement limit tracking', 3, '{"icon":"CreditCard"}'),
    ('account_type', 'CASH', 'Cash Wallet', 'Physical cash on hand', 4, '{"icon":"Wallet"}'),
    ('account_type', 'INVESTMENT', 'Investment', 'Brokerage, mutual fund, or demat account', 5, '{"icon":"TrendingUp"}'),

    -- Accounts filter tabs (accounts.tsx)
    ('account_filter_tab', 'ALL', 'All', NULL, 1, '{}'),
    ('account_filter_tab', 'BANK', 'Banks', NULL, 2, '{}'),
    ('account_filter_tab', 'CARD', 'Cards', NULL, 3, '{}'),
    ('account_filter_tab', 'WALLET', 'Wallets', NULL, 4, '{}'),

    -- Category filter tabs (categories.tsx)
    ('category_filter_tab', 'ALL', 'All', NULL, 1, '{}'),
    ('category_filter_tab', 'EXPENSE', 'Expenses', NULL, 2, '{}'),
    ('category_filter_tab', 'INCOME', 'Income', NULL, 3, '{}'),
    ('category_filter_tab', 'INVESTMENT', 'Investments', NULL, 4, '{}'),

    -- Category classifications (AddCategoryDrawer / CategoryDrawer)
    ('category_classification', 'NEED', 'Need', 'Essential living expense', 1, '{"backend":"NEEDS"}'),
    ('category_classification', 'WANT', 'Want', 'Lifestyle & discretionary expense', 2, '{"backend":"WANTS"}'),
    ('category_classification', 'SAVING', 'Saving', 'Savings or long-term investment', 3, '{"backend":"SAVINGS_INVESTMENT"}'),

    -- Category color palette (AddCategoryDrawer)
    ('category_color_palette', '#f59e0b', 'Amber', NULL, 1, '{}'),
    ('category_color_palette', '#10b981', 'Emerald', NULL, 2, '{}'),
    ('category_color_palette', '#38bdf8', 'Sky', NULL, 3, '{}'),
    ('category_color_palette', '#a855f7', 'Violet', NULL, 4, '{}'),
    ('category_color_palette', '#ec4899', 'Pink', NULL, 5, '{}'),
    ('category_color_palette', '#f97316', 'Orange', NULL, 6, '{}'),
    ('category_color_palette', '#ef4444', 'Red', NULL, 7, '{}'),
    ('category_color_palette', '#06b6d4', 'Cyan', NULL, 8, '{}'),
    ('category_color_palette', '#6366f1', 'Indigo', NULL, 9, '{}'),
    ('category_color_palette', '#14b8a6', 'Teal', NULL, 10, '{}'),
    ('category_color_palette', '#84cc16', 'Lime', NULL, 11, '{}'),
    ('category_color_palette', '#eab308', 'Yellow', NULL, 12, '{}'),
    ('category_color_palette', '#8b5cf6', 'Purple', NULL, 13, '{}'),
    ('category_color_palette', '#d946ef', 'Fuchsia', NULL, 14, '{}'),
    ('category_color_palette', '#64748b', 'Slate', NULL, 15, '{}'),
    ('category_color_palette', '#0ea5e9', 'Blue', NULL, 16, '{}'),

    -- Analytics donut fallback palette
    ('analytics_chart_palette', '#f43f5e', 'Rose', NULL, 1, '{}'),
    ('analytics_chart_palette', '#8b5cf6', 'Violet', NULL, 2, '{}'),
    ('analytics_chart_palette', '#38bdf8', 'Sky', NULL, 3, '{}'),
    ('analytics_chart_palette', '#f59e0b', 'Amber', NULL, 4, '{}'),

    -- Transaction types
    ('transaction_type', 'EXPENSE', 'Expense', NULL, 1, '{}'),
    ('transaction_type', 'INCOME', 'Income', NULL, 2, '{}'),
    ('transaction_type', 'TRANSFER', 'Transfer', NULL, 3, '{}'),

    -- Activity source filter options
    ('transaction_source_filter', 'ALL', 'All entries', 'Show both auto-captured SMS & manual entries', 1, '{}'),
    ('transaction_source_filter', 'AUTO_SMS', 'SMS Auto-Detected', 'Parsed automatically from bank alerts', 2, '{"shortLabel":"SMS Auto"}'),
    ('transaction_source_filter', 'MANUAL', 'Manually Added', 'Entered directly via the Add Transaction drawer', 3, '{"shortLabel":"Manual"}'),

    -- Activity payment type filter cards
    ('payment_type_filter', 'MONEY_SENT', 'Money Sent', 'Expenses, purchases & debit transfers', 1, '{}'),
    ('payment_type_filter', 'MONEY_RECEIVED', 'Money Received', 'Salary credits, refunds & incoming', 2, '{}'),
    ('payment_type_filter', 'INVESTMENT', 'Investments', 'SIPs, stocks, mutual funds & wealth', 3, '{}'),
    ('payment_type_filter', 'SELF_TRANSFER', 'Self Transfers', 'Card bills & internal bank transfers', 4, '{}'),

    -- Activity date filter options
    ('date_filter_preset', 'LAST_30_DAYS', 'Last 30 days', NULL, 1, '{}'),
    ('date_filter_preset', 'LAST_3_MONTHS', 'Last 3 months', NULL, 2, '{}'),
    ('date_filter_preset', 'LAST_6_MONTHS', 'Last 6 months', NULL, 3, '{}'),
    ('date_filter_preset', 'THIS_MONTH', 'This month', NULL, 4, '{}'),
    ('date_filter_preset', 'THIS_YEAR', 'This year', NULL, 5, '{}'),
    ('date_filter_preset', 'ALL', 'All dates', NULL, 6, '{}'),

    -- Activity amount filter buckets (minor units in INR paise stored in metadata)
    ('amount_filter_bucket', 'UP_TO_200', 'Up to ₹200', NULL, 1, '{"minPaise":0,"maxPaise":20000}'),
    ('amount_filter_bucket', '200_TO_500', '₹200 - ₹500', NULL, 2, '{"minPaise":20000,"maxPaise":50000}'),
    ('amount_filter_bucket', '500_TO_2000', '₹500 - ₹2,000', NULL, 3, '{"minPaise":50000,"maxPaise":200000}'),
    ('amount_filter_bucket', '2000_TO_5000', '₹2,000 - ₹5,000', NULL, 4, '{"minPaise":200000,"maxPaise":500000}'),
    ('amount_filter_bucket', 'ABOVE_5000', 'Above ₹5,000', NULL, 5, '{"minPaise":500000,"maxPaise":null}'),

    -- Analytics presets & tabs
    ('analytics_date_preset', 'THIS_WEEK', 'This Week', NULL, 1, '{}'),
    ('analytics_date_preset', 'THIS_MONTH', 'This Month', NULL, 2, '{}'),
    ('analytics_date_preset', 'LAST_MONTH', 'Last Month', NULL, 3, '{}'),
    ('analytics_date_preset', 'LAST_30_DAYS', 'Last 30 Days', NULL, 4, '{}'),
    ('analytics_date_preset', 'LAST_90_DAYS', 'Last 90 Days', NULL, 5, '{}'),
    ('analytics_date_preset', 'THIS_YEAR', 'This Year', NULL, 6, '{}'),
    ('analytics_date_preset', 'ALL', 'All Time', NULL, 7, '{}'),

    ('analytics_timeframe_option', 'WEEK', 'This Week', 'Rolling 7-day breakdown', 1, '{}'),
    ('analytics_timeframe_option', 'MONTH', 'This Month', 'Current billing cycle', 2, '{}'),
    ('analytics_timeframe_option', 'LAST_MONTH', 'Last Month', 'Previous calendar month', 3, '{}'),
    ('analytics_timeframe_option', 'QUARTER', 'Last 3 Months', 'Rolling 90-day quarterly view', 4, '{}'),
    ('analytics_timeframe_option', 'YEAR', 'Year to Date', 'Annual cumulative summary', 5, '{}'),

    ('analytics_domain_tab', 'spending', 'Spending', NULL, 1, '{}'),
    ('analytics_domain_tab', 'income', 'Income', NULL, 2, '{}'),
    ('analytics_domain_tab', 'trends', 'Trends', NULL, 3, '{}'),
    ('analytics_domain_tab', 'habits', 'Habits', NULL, 4, '{}'),

    -- Presets & Quick amounts
    ('budget_preset', '2000', '₹2,000', NULL, 1, '{"amountRupees":2000}'),
    ('budget_preset', '5000', '₹5,000', NULL, 2, '{"amountRupees":5000}'),
    ('budget_preset', '10000', '₹10,000', NULL, 3, '{"amountRupees":10000}'),
    ('budget_preset', '25000', '₹25,000', NULL, 4, '{"amountRupees":25000}'),

    ('quick_amount', '100', '100', NULL, 1, '{"amountRupees":100}'),
    ('quick_amount', '500', '500', NULL, 2, '{"amountRupees":500}'),
    ('quick_amount', '1000', '1000', NULL, 3, '{"amountRupees":1000}'),
    ('quick_amount', '2000', '2000', NULL, 4, '{"amountRupees":2000}'),

    -- Onboarding / profile-setup options
    ('financial_goal', 'EMERGENCY_FUND', 'Emergency Fund', 'Build 3-6 months safety runway', 1, '{}'),
    ('financial_goal', 'SAVINGS_INVESTING', 'Savings & Investing', 'Grow long-term wealth systematically', 2, '{}'),
    ('financial_goal', 'EXPENSE_CONTROL', 'Expense Control', 'Track discretionary & category budgets', 3, '{}'),
    ('financial_goal', 'DEBT_FREE', 'Become Debt-Free', 'Clear credit dues & loans faster', 4, '{}'),

    ('employment_type', 'SALARIED', 'Salaried', 'Fixed monthly paycheck', 1, '{}'),
    ('employment_type', 'FREELANCE', 'Freelance', 'Project or contract payouts', 2, '{}'),
    ('employment_type', 'BUSINESS', 'Business', 'Self-employed or business income', 3, '{}'),
    ('employment_type', 'STUDENT', 'Student', 'Allowance or stipend', 4, '{}'),
    ('employment_type', 'OTHER', 'Other', 'Pension, rental, or mixed', 5, '{}'),

    ('allocation_preset', '50_30_20', '50 / 30 / 20', 'Balanced classic framework', 1, '{"needs":"50","wants":"30","savings":"20"}'),
    ('allocation_preset', '60_20_20', '60 / 20 / 20', 'Essential-heavy allocation', 2, '{"needs":"60","wants":"20","savings":"20"}'),
    ('allocation_preset', '40_30_30', '40 / 30 / 30', 'High-savings allocation', 3, '{"needs":"40","wants":"30","savings":"30"}'),

    -- Split modes & tabs
    ('split_mode', 'EQUAL', 'Equal', NULL, 1, '{}'),
    ('split_mode', 'EXACT', 'Amount', NULL, 2, '{}'),
    ('split_mode', 'SHARES', 'Shares', NULL, 3, '{}'),
    ('split_mode', 'PERCENT', 'Percent', NULL, 4, '{}'),

    ('splits_ledger_tab', 'OPEN', 'Open Splits', NULL, 1, '{}'),
    ('splits_ledger_tab', 'HISTORY', 'Settled', NULL, 2, '{}'),

    -- Export formats & presets
    ('export_format', 'xlsx', 'Excel (.xlsx)', 'Spreadsheet with formatted columns & totals', 1, '{}'),
    ('export_format', 'pdf', 'Statement (.pdf)', 'Bank-grade printable PDF statement', 2, '{}'),

    ('export_period_preset', 'THIS_MONTH', 'This Month', NULL, 1, '{}'),
    ('export_period_preset', 'LAST_MONTH', 'Last Month', NULL, 2, '{}'),
    ('export_period_preset', 'LAST_3_MONTHS', 'Last 3 Months', NULL, 3, '{}'),
    ('export_period_preset', 'FINANCIAL_YEAR', 'This FY', NULL, 4, '{}'),
    ('export_period_preset', 'CUSTOM', 'Custom Range', NULL, 5, '{}'),

    -- Numbering systems
    ('numbering_system', 'indian', 'Indian Numbering System', 'Lakhs & Crores (1,42,850.00)', 1, '{"example":"₹ 1,42,850.00"}'),
    ('numbering_system', 'international', 'International System', 'Millions & Billions (142,850.00)', 2, '{"example":"₹ 142,850.00"}'),

    -- Dashboard Quick Actions
    ('quick_action', 'expense', 'Add Expense', NULL, 1, '{"icon":"ArrowUpRight"}'),
    ('quick_action', 'income', 'Add Income', NULL, 2, '{"icon":"ArrowDownLeft"}'),
    ('quick_action', 'transfer', 'Transfer', NULL, 3, '{"icon":"ArrowLeftRight"}'),
    ('quick_action', 'scan', 'Scan Receipt', NULL, 4, '{"icon":"Scan"}'),

    -- CSV Import Column Keys
    ('csv_column_field', 'dateIndex', 'Date', NULL, 1, '{"optional":false}'),
    ('csv_column_field', 'narrationIndex', 'Narration', NULL, 2, '{"optional":false}'),
    ('csv_column_field', 'debitIndex', 'Debit', NULL, 3, '{"optional":true}'),
    ('csv_column_field', 'creditIndex', 'Credit', NULL, 4, '{"optional":true}'),
    ('csv_column_field', 'refIndex', 'Ref/UTR', NULL, 5, '{"optional":true}'),

    -- Profile Carousel Slides
    ('profile_highlight_slide', 'baseline', '50/30/20 Baseline Active', 'Target {needs}% needs, {wants}% wants & {savings}% savings configured cleanly.', 1, '{"ctaLabel":"Update Goal & Baseline","route":"/(auth)/profile-setup"}'),
    ('profile_highlight_slide', 'security', 'MPIN & Argon2id Protection', 'Credentials hashed using hardware-backed cryptographic protection.', 2, '{"ctaLabel":"Security Settings","route":"/(tabs)/profile/security"}'),
    ('profile_highlight_slide', 'backup', 'Cloud Database Sync Active', 'All ledgers, budgets, and splits are synced directly to your PostgreSQL backend.', 3, '{"ctaLabel":"Open Backup Vault","route":"/(tabs)/profile/backup"}')
ON CONFLICT (group_key, value) DO UPDATE SET
    label = EXCLUDED.label,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    metadata = EXCLUDED.metadata,
    is_active = TRUE;

-- 3. BANK PARSERS TABLE (SMS institutions & CSV import bank presets)
CREATE TABLE IF NOT EXISTS ref_bank_parsers (
    bank_code VARCHAR(30) PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL,
    sms_regex TEXT NOT NULL,
    csv_preset_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    csv_preset_label VARCHAR(100) NULL,
    csv_header_keywords TEXT[] NOT NULL DEFAULT '{}',
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO ref_bank_parsers (
    bank_code, display_name, sms_regex, csv_preset_enabled, csv_preset_label, csv_header_keywords, sort_order
) VALUES
    ('AUTO', 'Auto Detect', '', TRUE, 'Auto Detect', '{}', 0),
    ('HDFC', 'HDFC Bank', '\bhdfc(?:\s*bank)?\b', TRUE, 'HDFC Bank', ARRAY['narration','withdrawal amt','deposit amt','chq./ref.no.'], 1),
    ('ICICI', 'ICICI Bank', '\bicici(?:\s*bank)?\b', TRUE, 'ICICI Bank', ARRAY['transaction remarks','withdrawal amount','deposit amount'], 2),
    ('SBI', 'SBI', '\b(?:sbi|state\s*bank\s*of\s*india)\b', TRUE, 'SBI Bank', ARRAY['txn date','description','debit','credit'], 3),
    ('AXIS', 'Axis Bank', '\baxis(?:\s*bank)?\b', FALSE, NULL, '{}', 4),
    ('KOTAK', 'Kotak Bank', '\bkotak(?:\s*bank)?\b', FALSE, NULL, '{}', 5),
    ('INDUSIND', 'IndusInd Bank', '\bindusind(?:\s*bank)?\b', FALSE, NULL, '{}', 6),
    ('BOB', 'Bank of Baroda', '\b(?:bob|bank\s*of\s*baroda)\b', FALSE, NULL, '{}', 7),
    ('PNB', 'Punjab National Bank', '\b(?:pnb|punjab\s*national\s*bank)\b', FALSE, NULL, '{}', 8),
    ('CITI', 'Citibank', '\bciti(?:bank)?\b', FALSE, NULL, '{}', 9),
    ('SCB', 'Standard Chartered', '\b(?:stan\s*chart|standard\s*chartered)\b', FALSE, NULL, '{}', 10),
    ('AMEX', 'AMEX', '\b(?:amex|american\s*express)\b', FALSE, NULL, '{}', 11),
    ('HSBC', 'HSBC', '\bhsbc\b', FALSE, NULL, '{}', 12),
    ('RBL', 'RBL Bank', '\brbl(?:\s*bank)?\b', FALSE, NULL, '{}', 13),
    ('IDFC', 'IDFC First', '\bidfc(?:\s*first)?\b', FALSE, NULL, '{}', 14),
    ('YES', 'Yes Bank', '\byes\s*bank\b', FALSE, NULL, '{}', 15),
    ('CANARA', 'Canara Bank', '\bcanara(?:\s*bank)?\b', FALSE, NULL, '{}', 16),
    ('UNION', 'Union Bank', '\bunion\s*bank\b', FALSE, NULL, '{}', 17),
    ('FEDERAL', 'Federal Bank', '\bfederal\s*bank\b', FALSE, NULL, '{}', 18),
    ('CUSTOM', 'Custom Columns', '', TRUE, 'Custom', '{}', 99)
ON CONFLICT (bank_code) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    sms_regex = EXCLUDED.sms_regex,
    csv_preset_enabled = EXCLUDED.csv_preset_enabled,
    csv_preset_label = EXCLUDED.csv_preset_label,
    csv_header_keywords = EXCLUDED.csv_header_keywords,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

-- 4. SUPPORT, ABOUT, AND SAMPLE SMS CONTENT TABLE
CREATE TABLE IF NOT EXISTS ref_support_content (
    id VARCHAR(64) PRIMARY KEY,
    content_type VARCHAR(30) NOT NULL
        CHECK (content_type IN ('FAQ', 'APP_META', 'FEATURE_HIGHLIGHT', 'SMS_TEMPLATE', 'SMS_CATEGORY_RULE')),
    title VARCHAR(150) NOT NULL,
    body TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO ref_support_content (id, content_type, title, body, metadata, sort_order) VALUES
    ('faq-1', 'FAQ', 'How does on-device SMS parsing work?',
     'When SMS permissions are enabled, the app parses transaction amounts from bank SMS notifications and syncs structured ledger entries securely with your backend database.',
     '{}', 1),
    ('faq-2', 'FAQ', 'Can anyone access my financial records?',
     'No. Only you can access your financial records. Access is protected by your secret 6-digit MPIN, Argon2id hashing, and rotated JWT session tokens.',
     '{}', 2),
    ('faq-3', 'FAQ', 'How do I backup or transfer my data?',
     'Go to Profile → Backup Data. You can export a full JSON snapshot from PostgreSQL or generate Excel/PDF bank statements at any time.',
     '{}', 3),
    ('faq-4', 'FAQ', 'How do I add custom categories or accounts?',
     'Go to Profile → Preferences & Management. In "Categories", tap "+" to create custom spending categories. In "Payment Options", configure bank accounts, credit cards, or cash wallets.',
     '{}', 4),

    ('app-meta', 'APP_META', 'Finance Tracker',
     'Personal ledger, SMS parser, multi-account reconciliation, peer splits, and analytics powered by Go & PostgreSQL.',
     '{"version":"1.0.0","release":"Release 52","badge":"Backend Synced","developerInitials":"KC","developerName":"Kritagya Singh Chouhan","developerRole":"Software Engineer","developerSubtitle":"Backend Systems & Reliability • India","portfolioUrl":"https://portfolio-website-react-phi.vercel.app","githubUrl":"https://github.com/kritagya20","linkedinUrl":"https://linkedin.com/in/kritagyachouhan","supportEmail":"kritagya2022@gmail.com"}',
     1),

    ('feat-privacy', 'FEATURE_HIGHLIGHT', 'MPIN & Encrypted Storage',
     'Argon2id MPIN verification, JWT token rotation, and strictly isolated user ledger tables.',
     '{"icon":"Lock","color":"#34d399"}', 1),
    ('feat-sms', 'FEATURE_HIGHLIGHT', 'Smart Bank SMS Parsing',
     'Automatically extracts merchant, amount, account mask, and category from bank alerts.',
     '{"icon":"Sparkles","color":"#38bdf8"}', 2),
    ('feat-analytics', 'FEATURE_HIGHLIGHT', 'Visual Analytics & Insights',
     'Dynamic spending velocity curves, category budget envelopes, and cash-flow trajectories.',
     '{"icon":"CheckCircle2","color":"#a78bfa"}', 3),

    ('sms-tpl-1', 'SMS_TEMPLATE', 'Swiggy Food Delivery (₹480)',
     'Sent Rs.480.00 from HDFC Bank A/C **4102 to SWIGGY on 17-Sep-26. UPI Ref: 6291048821.', '{}', 1),
    ('sms-tpl-2', 'SMS_TEMPLATE', 'Amazon Shopping (₹1,499)',
     'Debited Rs.1,499.00 from ICICI Card **8819 at AMAZON INDIA on 17-Sep-26. Avl Lmt: Rs.83,501.', '{}', 2),
    ('sms-tpl-3', 'SMS_TEMPLATE', 'Uber Ride (₹320)',
     'Debited Rs.320.00 from HDFC Bank A/C **4102 at UBER INDIA on 18-Sep-26. Avl Bal: Rs.94,650.', '{}', 3),
    ('sms-tpl-4', 'SMS_TEMPLATE', 'Salary Credit (₹85,000)',
     'INR 85,000.00 credited to HDFC Bank A/C **4102 on 01-Sep-26 by TECHCORP SOLUTIONS PAYROLL. Ref: SAL7721.', '{}', 4),
    ('sms-tpl-5', 'SMS_TEMPLATE', 'Electricity Utility Bill (₹2,150)',
     'Paid Rs.2,150.00 from HDFC Bank A/C **4102 to BESCOM ELECTRICITY on 15-Sep-26. Transaction Successful.', '{}', 5),

    ('rule-dining', 'SMS_CATEGORY_RULE', 'Dining',
     'swiggy,zomato,starbucks,cafe,food,restaurant,dining', '{"categoryId":"00000000-0000-0000-0001-000000000001"}', 1),
    ('rule-groceries', 'SMS_CATEGORY_RULE', 'Groceries',
     'grocery,groceries,supermarket,blinkit,zepto,instamart,bigbasket,dmart', '{"categoryId":"00000000-0000-0000-0001-000000000002"}', 2),
    ('rule-fuel', 'SMS_CATEGORY_RULE', 'Fuel/Travel',
     'uber,ola,metro,fuel,petrol,diesel,irctc,indigo,rapido', '{"categoryId":"00000000-0000-0000-0001-000000000003"}', 3),
    ('rule-bills', 'SMS_CATEGORY_RULE', 'Bills',
     'bescom,electricity,airtel,jio,bill,broadband,recharge,water,gas,rent', '{"categoryId":"00000000-0000-0000-0001-000000000004"}', 4),
    ('rule-entertainment', 'SMS_CATEGORY_RULE', 'Entertainment',
     'netflix,spotify,prime,bookmyshow,pvr,movie,hotstar', '{"categoryId":"00000000-0000-0000-0001-000000000005"}', 5),
    ('rule-shopping', 'SMS_CATEGORY_RULE', 'Shopping',
     'amazon,flipkart,myntra,shopping,zara,nykaa,ajio', '{"categoryId":"00000000-0000-0000-0001-000000000006"}', 6),
    ('rule-salary', 'SMS_CATEGORY_RULE', 'Salary',
     'salary,payroll', '{"categoryId":"00000000-0000-0000-0001-000000000007"}', 7),
    ('rule-freelance', 'SMS_CATEGORY_RULE', 'Freelance',
     'freelance,consulting,invoice', '{"categoryId":"00000000-0000-0000-0001-000000000008"}', 8),
    ('rule-healthcare', 'SMS_CATEGORY_RULE', 'Healthcare',
     'pharmacy,apollo,hospital,clinic,medical,doctor', '{"categoryId":"00000000-0000-0000-0001-000000000010"}', 9),
    ('rule-investment', 'SMS_CATEGORY_RULE', 'Investment',
     'zerodha,groww,sip,mutual fund,stock,coin,ppf,nps', '{"categoryId":"00000000-0000-0000-0001-000000000011"}', 10),
    ('rule-transfer', 'SMS_CATEGORY_RULE', 'Transfer',
     'self transfer,own account,transfer,credit card bill', '{"categoryId":"00000000-0000-0000-0001-000000000012"}', 11)
ON CONFLICT (id) DO UPDATE SET
    content_type = EXCLUDED.content_type,
    title = EXCLUDED.title,
    body = EXCLUDED.body,
    metadata = EXCLUDED.metadata,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

-- 5. ADDITIONAL DEFAULT SYSTEM CATEGORIES
INSERT INTO categories (
    id, user_id, name, icon_name, color_hex, bg_class, text_class, classification, is_income, is_default
) VALUES
    ('00000000-0000-0000-0001-000000000010', NULL, 'Healthcare', 'Heart', '#ef4444', 'bg-red-500/15', 'text-red-400', 'NEEDS', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000011', NULL, 'Investment', 'TrendingUp', '#3b82f6', 'bg-blue-500/15', 'text-blue-400', 'SAVINGS_INVESTMENT', FALSE, TRUE),
    ('00000000-0000-0000-0001-000000000012', NULL, 'Transfer', 'ArrowLeftRight', '#6366f1', 'bg-indigo-500/15', 'text-indigo-400', 'UNCATEGORIZED', FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 6. USER FINANCIAL PROFILES: MOVE ALL USER PREFERENCES TO POSTGRES
ALTER TABLE user_financial_profiles
    ADD COLUMN IF NOT EXISTS theme_preference VARCHAR(20) NOT NULL DEFAULT 'system'
        CHECK (theme_preference IN ('system', 'dark', 'light')),
    ADD COLUMN IF NOT EXISTS privacy_hide_balances BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS numbering_system VARCHAR(20) NOT NULL DEFAULT 'indian'
        CHECK (numbering_system IN ('indian', 'international')),
    ADD COLUMN IF NOT EXISTS decimal_mode VARCHAR(20) NOT NULL DEFAULT 'auto'
        CHECK (decimal_mode IN ('auto', 'always', 'never')),
    ADD COLUMN IF NOT EXISTS target_needs_percent INT NOT NULL DEFAULT 50
        CHECK (target_needs_percent BETWEEN 0 AND 100),
    ADD COLUMN IF NOT EXISTS target_wants_percent INT NOT NULL DEFAULT 30
        CHECK (target_wants_percent BETWEEN 0 AND 100),
    ADD COLUMN IF NOT EXISTS auto_detect_sms BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS auto_backup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS last_backup_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_backup_checksum VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS last_backup_size_bytes BIGINT NULL;
