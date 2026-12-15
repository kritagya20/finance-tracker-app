package domain

import (
	"time"

	"github.com/google/uuid"
)

// IntegerMoney represents amounts in the lowest minor currency unit (e.g., paise, cents).
// ₹100.50 is represented as 10050. Eliminates floating-point drift.
type IntegerMoney int64

// Fixed system default category UUIDs seeded by migrations 000003 & 000004.
var (
	CatDiningID        = uuid.MustParse("00000000-0000-0000-0001-000000000001")
	CatGroceriesID     = uuid.MustParse("00000000-0000-0000-0001-000000000002")
	CatFuelID          = uuid.MustParse("00000000-0000-0000-0001-000000000003")
	CatBillsID         = uuid.MustParse("00000000-0000-0000-0001-000000000004")
	CatEntertainmentID = uuid.MustParse("00000000-0000-0000-0001-000000000005")
	CatShoppingID      = uuid.MustParse("00000000-0000-0000-0001-000000000006")
	CatSalaryID        = uuid.MustParse("00000000-0000-0000-0001-000000000007")
	CatFreelanceID     = uuid.MustParse("00000000-0000-0000-0001-000000000008")
	CatOtherID         = uuid.MustParse("00000000-0000-0000-0001-000000000009")
	CatHealthcareID    = uuid.MustParse("00000000-0000-0000-0001-000000000010")
	CatInvestmentID    = uuid.MustParse("00000000-0000-0000-0001-000000000011")
	CatTransferID      = uuid.MustParse("00000000-0000-0000-0001-000000000012")
)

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
	ClassNeeds         CategoryClassification = "NEEDS"
	ClassWants         CategoryClassification = "WANTS"
	ClassSavings       CategoryClassification = "SAVINGS_INVESTMENT"
	ClassIncome        CategoryClassification = "INCOME"
	ClassUncategorized CategoryClassification = "UNCATEGORIZED"
)

type PeerSplitStatus string

const (
	PeerStatusOpen    PeerSplitStatus = "OPEN"
	PeerStatusPartial PeerSplitStatus = "PARTIAL"
	PeerStatusSettled PeerSplitStatus = "SETTLED"
)

type PeerSplitDirection string

const (
	PeerDirOwedToYou PeerSplitDirection = "OWED_TO_YOU"
	PeerDirYouOwe    PeerSplitDirection = "YOU_OWE"
)

type SplitContact struct {
	ID                uuid.UUID `json:"id"`
	UserID            uuid.UUID `json:"user_id"`
	Name              string    `json:"name"`
	Phone             *string   `json:"phone,omitempty"`
	IsDefaultFlatmate bool      `json:"is_default_flatmate"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

type PeerSplitAllocation struct {
	ID              uuid.UUID          `json:"id"`
	TransactionID   uuid.UUID          `json:"transaction_id"`
	UserID          uuid.UUID          `json:"user_id"`
	ContactID       uuid.UUID          `json:"contact_id"`
	ContactName     string             `json:"contact_name"`
	Direction       PeerSplitDirection `json:"direction"`
	OwedAmount      IntegerMoney       `json:"owed_amount"`
	SettledAmount   IntegerMoney       `json:"settled_amount"`
	Status          PeerSplitStatus    `json:"status"`
	SettledAt       *time.Time         `json:"settled_at,omitempty"`
	SettlementTxIDs []uuid.UUID        `json:"settlement_tx_ids,omitempty"`
	CreatedAt       time.Time          `json:"created_at"`
	UpdatedAt       time.Time          `json:"updated_at"`
}

type ContactLedgerSummary struct {
	Contact               SplitContact  `json:"contact"`
	OwedToYouOpen         IntegerMoney  `json:"owed_to_you_open"`
	YouOweOpen            IntegerMoney  `json:"you_owe_open"`
	NetBalance            IntegerMoney  `json:"net_balance"`
	UnsettledCount        int           `json:"unsettled_count"`
	LastActivityAt        time.Time     `json:"last_activity_at"`
	UnsettledTransactions []Transaction `json:"unsettled_transactions"`
	SettledTransactions   []Transaction `json:"settled_transactions"`
	SettlementHistory     []Transaction `json:"settlement_history"`
}

type SettleContactRequest struct {
	ContactID    uuid.UUID    `json:"contact_id"`
	AccountID    uuid.UUID    `json:"account_id"`
	CategoryID   *uuid.UUID   `json:"category_id,omitempty"`
	AmountPaise  IntegerMoney `json:"amount_paise"`
	Notes        *string      `json:"notes,omitempty"`
	SettledAt    *time.Time   `json:"settled_at,omitempty"`
}

type SettleContactResult struct {
	SettlementTransaction *Transaction          `json:"settlement_transaction,omitempty"`
	UpdatedAllocations    []PeerSplitAllocation `json:"updated_allocations"`
	SettledTotalApplied   IntegerMoney          `json:"settled_total_applied"`
}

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
	ID                   uuid.UUID             `json:"id"`
	UserID               uuid.UUID             `json:"user_id"`
	AccountID            uuid.UUID             `json:"account_id"`
	DestinationAccountID *uuid.UUID            `json:"destination_account_id,omitempty"`
	CategoryID           uuid.UUID             `json:"category_id"`
	Type                 TransactionType       `json:"type"`
	Amount               IntegerMoney          `json:"amount"` // in paise
	Currency             string                `json:"currency"`
	MerchantName         string                `json:"merchant_name"`
	Date                 time.Time             `json:"date"`
	Source               TransactionSource     `json:"source"`
	Notes                *string               `json:"notes,omitempty"`
	IsSplit              bool                  `json:"is_split"`
	Splits               []SplitItem           `json:"splits,omitempty"`
	RawSmsText           *string               `json:"-"`
	SmsReferenceID       *string               `json:"sms_reference_id,omitempty"`
	PersonalShareAmount  *IntegerMoney         `json:"personal_share_amount,omitempty"`
	PaidByContactID      *uuid.UUID            `json:"paid_by_contact_id,omitempty"`
	PeerSplits           []PeerSplitAllocation `json:"peer_splits,omitempty"`
	IsSettlement         bool                  `json:"is_settlement"`
	SettlementContactID  *uuid.UUID            `json:"settlement_contact_id,omitempty"`
	IsRefund             bool                  `json:"is_refund"`
	LinkedTransactionID  *uuid.UUID            `json:"linked_transaction_id,omitempty"`
	RefundedAmount       IntegerMoney          `json:"refunded_amount"`
	RecurringSeriesID    *uuid.UUID            `json:"recurring_series_id,omitempty"`
	CreatedAt            time.Time             `json:"created_at"`
	UpdatedAt            time.Time             `json:"updated_at"`
	EditHistory          []TransactionEditLog  `json:"edit_history,omitempty"`
}

type Account struct {
	ID                   uuid.UUID     `json:"id"`
	UserID               uuid.UUID     `json:"user_id"`
	Name                 string        `json:"name"`
	Type                 AccountType   `json:"type"`
	Currency             string        `json:"currency"`
	CurrentBalance       IntegerMoney  `json:"current_balance"`
	CreditLimit          *IntegerMoney `json:"credit_limit,omitempty"`
	AvailableCreditLimit *IntegerMoney `json:"available_credit_limit,omitempty"`
	MaskNumber           *string       `json:"mask_number,omitempty"`
	InstitutionName      *string       `json:"institution_name,omitempty"`
	Color                *string       `json:"color,omitempty"`
	IsActive             bool          `json:"is_active"`
	InitialBalance       IntegerMoney  `json:"initial_balance"`
	IsBalanceCalibrated  bool          `json:"is_balance_calibrated"`
	LastReconciledAt     *time.Time    `json:"last_reconciled_at,omitempty"`
	ReconciliationNotes  *string       `json:"reconciliation_notes,omitempty"`
	CreatedAt            time.Time     `json:"created_at"`
	UpdatedAt            time.Time     `json:"updated_at"`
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
	LimitAmount           IntegerMoney `json:"limit_amount"` // in paise
	Period                string       `json:"period"`       // "MONTHLY", "WEEKLY"
	AlertThresholdPercent int          `json:"alert_threshold_percent"`
	CreatedAt             time.Time    `json:"created_at"`
	UpdatedAt             time.Time    `json:"updated_at"`
}

type FinanceSummary struct {
	TotalBalance              IntegerMoney `json:"total_balance"`
	MonthlyIncome             IntegerMoney `json:"monthly_income"`
	MonthlySpent              IntegerMoney `json:"monthly_spent"`
	MonthlyBudgetLimit        IntegerMoney `json:"monthly_budget_limit"`
	MonthlyBudgetSpent        IntegerMoney `json:"monthly_budget_spent"`
	BudgetUsedPercent         float64      `json:"budget_used_percent"`
	BudgetRemaining           IntegerMoney `json:"budget_remaining"`
	IsBalanceCalibrated       bool         `json:"is_balance_calibrated"`
	HasUncalibratedAccounts   bool         `json:"has_uncalibrated_accounts"`
	CalibratedAccountsCount   int          `json:"calibrated_accounts_count"`
	UncalibratedAccountsCount int          `json:"uncalibrated_accounts_count"`
	TotalOwedToYou            IntegerMoney `json:"total_owed_to_you"`
	TotalYouOwe               IntegerMoney `json:"total_you_owe"`
	TotalCreditCardDues       IntegerMoney `json:"total_credit_card_dues"`
}

type CashFlowPoint struct {
	Period string       `json:"period"` // e.g. "Sep 2026" or "12-Sep"
	Income IntegerMoney `json:"income"`
	Spent  IntegerMoney `json:"spent"`
	Net    IntegerMoney `json:"net"`
}

type CategorySpendPoint struct {
	CategoryID   uuid.UUID    `json:"category_id"`
	CategoryName string       `json:"category_name"`
	IconName     string       `json:"icon_name"`
	ColorHex     string       `json:"color_hex"`
	TotalAmount  IntegerMoney `json:"total_amount"`
	Percentage   float64      `json:"percentage"`
	Count        int          `json:"count"`
}

type MerchantSpendPoint struct {
	MerchantName string       `json:"merchant_name"`
	TotalAmount  IntegerMoney `json:"total_amount"`
	Count        int          `json:"count"`
}

type DailySpendPoint struct {
	Date   string       `json:"date"` // "YYYY-MM-DD"
	Amount IntegerMoney `json:"amount"`
	Count  int          `json:"count"`
}

type NeedsWantsReport struct {
	NeedsAmount       IntegerMoney `json:"needs_amount"`
	NeedsPercent      float64      `json:"needs_percent"`
	WantsAmount       IntegerMoney `json:"wants_amount"`
	WantsPercent      float64      `json:"wants_percent"`
	SavingsAmount     IntegerMoney `json:"savings_amount"`
	SavingsPercent    float64      `json:"savings_percent"`
	UnallocatedAmount IntegerMoney `json:"unallocated_amount"`
}

type VelocityReport struct {
	DailyAverage      IntegerMoney `json:"daily_average"`
	ProjectedMonth    IntegerMoney `json:"projected_month"`
	DaysInMonth       int          `json:"days_in_month"`
	DaysElapsed       int          `json:"days_elapsed"`
	VelocityVsPrevPct float64      `json:"velocity_vs_prev_pct"`
}

type UserFinancialProfile struct {
	UserID               uuid.UUID    `json:"user_id"`
	Name                 string       `json:"name,omitempty"`
	Email                string       `json:"email,omitempty"`
	Mobile               string       `json:"mobile,omitempty"`
	Currency             string       `json:"currency"`
	CurrencySymbol       string       `json:"currency_symbol"`
	MonthlyIncome        IntegerMoney `json:"monthly_income"`
	PrimaryGoal          string       `json:"primary_goal"`
	EmploymentType       string       `json:"employment_type"`
	SavingsTargetPercent int          `json:"savings_target_percent"`
	BudgetStartDay       int          `json:"budget_start_day"`
	OnboardingCompleted  bool         `json:"onboarding_completed"`
	ThemePreference      string       `json:"theme_preference"`
	PrivacyHideBalances  bool         `json:"privacy_hide_balances"`
	NumberingSystem      string       `json:"numbering_system"`
	DecimalMode          string       `json:"decimal_mode"`
	TargetNeedsPercent   int          `json:"target_needs_percent"`
	TargetWantsPercent   int          `json:"target_wants_percent"`
	AutoDetectSms          bool         `json:"auto_detect_sms"`
	AutoBackupEnabled      bool         `json:"auto_backup_enabled"`
	ActivityGroupRecurring bool         `json:"activity_group_recurring"`
	LastBackupAt           *time.Time   `json:"last_backup_at,omitempty"`
	LastBackupChecksum     *string      `json:"last_backup_checksum,omitempty"`
	LastBackupSizeBytes    *int64       `json:"last_backup_size_bytes,omitempty"`
	CreatedAt              time.Time    `json:"created_at"`
	UpdatedAt              time.Time    `json:"updated_at"`
}

type RefCurrency struct {
	Code                    string  `json:"code"`
	Symbol                  string  `json:"symbol"`
	Name                    string  `json:"name"`
	Region                  string  `json:"region"`
	Locale                  string  `json:"locale"`
	DecimalPlaces           int     `json:"decimal_places"`
	DefaultNumberingSystem  string  `json:"default_numbering_system"`
	IsEnabled               bool    `json:"is_enabled"`
	StatusTag               *string `json:"status_tag,omitempty"`
	SortOrder               int     `json:"sort_order"`
}

type RefDropdownOption struct {
	GroupKey    string         `json:"group_key"`
	Value       string         `json:"value"`
	Label       string         `json:"label"`
	Description *string        `json:"description,omitempty"`
	SortOrder   int            `json:"sort_order"`
	Metadata    map[string]any `json:"metadata"`
}

type RefBankParser struct {
	BankCode           string   `json:"bank_code"`
	DisplayName        string   `json:"display_name"`
	SmsRegex           string   `json:"sms_regex"`
	CsvPresetEnabled   bool     `json:"csv_preset_enabled"`
	CsvPresetLabel     *string  `json:"csv_preset_label,omitempty"`
	CsvHeaderKeywords  []string `json:"csv_header_keywords"`
	SortOrder          int      `json:"sort_order"`
}

type RefSupportContent struct {
	ID          string         `json:"id"`
	ContentType string         `json:"content_type"`
	Title       string         `json:"title"`
	Body        string         `json:"body"`
	Metadata    map[string]any `json:"metadata"`
	SortOrder   int            `json:"sort_order"`
}

type ReferenceBootstrap struct {
	Currencies      []RefCurrency                  `json:"currencies"`
	DropdownOptions map[string][]RefDropdownOption `json:"dropdown_options"`
	BankParsers     []RefBankParser                `json:"bank_parsers"`
	SupportContent  []RefSupportContent            `json:"support_content"`
}

type Notification struct {
	ID            uuid.UUID  `json:"id"`
	UserID        uuid.UUID  `json:"user_id"`
	Type          string     `json:"type"`
	Title         string     `json:"title"`
	Message       string     `json:"message"`
	TransactionID *uuid.UUID `json:"transaction_id,omitempty"`
	Metadata      any        `json:"metadata,omitempty"`
	DedupeKey     *string    `json:"-"`
	IsRead        bool       `json:"is_read"`
	CreatedAt     time.Time  `json:"created_at"`
}

type DevicePushToken struct {
	ID            uuid.UUID `json:"id"`
	UserID        uuid.UUID `json:"user_id"`
	ExpoPushToken string    `json:"expo_push_token"`
	Platform      string    `json:"platform"`
	IsActive      bool      `json:"is_active"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type BugReport struct {
	ID          uuid.UUID      `json:"id"`
	UserID      *uuid.UUID     `json:"user_id,omitempty"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Screen      *string        `json:"screen,omitempty"`
	AppVersion  *string        `json:"app_version,omitempty"`
	Platform    *string        `json:"platform,omitempty"`
	Metadata    map[string]any `json:"metadata,omitempty"`
	Status      string         `json:"status"`
	CreatedAt   time.Time      `json:"created_at"`
}

type ProfileExportBundle struct {
	SchemaVersion int                   `json:"schema_version"`
	ExportedAt    time.Time             `json:"exported_at"`
	Profile       *UserFinancialProfile `json:"profile,omitempty"`
	Accounts      []Account             `json:"accounts"`
	Categories    []Category            `json:"categories"`
	Budgets       []Budget              `json:"budgets"`
	SplitContacts []SplitContact        `json:"split_contacts"`
	Transactions  []Transaction         `json:"transactions"`
}

type ProfileImportResult struct {
	ImportedAccounts     int `json:"imported_accounts"`
	ImportedCategories   int `json:"imported_categories"`
	ImportedBudgets      int `json:"imported_budgets"`
	ImportedContacts     int `json:"imported_contacts"`
	ImportedTransactions int `json:"imported_transactions"`
	SkippedDuplicates    int `json:"skipped_duplicates"`
}

type RecurringSeriesKind string

const (
	SeriesKindTrackedGroup  RecurringSeriesKind = "TRACKED_GROUP"
	SeriesKindScheduledBill RecurringSeriesKind = "SCHEDULED_BILL"
)

type RecurringFrequency string

const (
	FreqWeekly    RecurringFrequency = "WEEKLY"
	FreqMonthly   RecurringFrequency = "MONTHLY"
	FreqQuarterly RecurringFrequency = "QUARTERLY"
	FreqYearly    RecurringFrequency = "YEARLY"
)

type RecurringStatus string

const (
	RecurringStatusActive   RecurringStatus = "ACTIVE"
	RecurringStatusPaused   RecurringStatus = "PAUSED"
	RecurringStatusArchived RecurringStatus = "ARCHIVED"
)

// RecurringSeries links repetitive or scheduled transactions under one cumulative ledger view.
type RecurringSeries struct {
	ID                uuid.UUID           `json:"id"`
	UserID            uuid.UUID           `json:"user_id"`
	Title             string              `json:"title"`
	SeriesKind        RecurringSeriesKind `json:"series_kind"`
	Type              TransactionType     `json:"type"`
	DefaultCategoryID *uuid.UUID          `json:"default_category_id,omitempty"`
	DefaultAccountID  *uuid.UUID          `json:"default_account_id,omitempty"`
	ReferenceAmount   *IntegerMoney       `json:"reference_amount,omitempty"`
	MatchKeywords     []string            `json:"match_keywords"`
	GroupInFeed       bool                `json:"group_in_feed"`
	Frequency         *RecurringFrequency `json:"frequency,omitempty"`
	DayOfMonth        *int                `json:"day_of_month,omitempty"`
	NextDueDate       *time.Time          `json:"next_due_date,omitempty"`
	RemindWhenDue     bool                `json:"remind_when_due"`
	Status            RecurringStatus     `json:"status"`
	CreatedAt         time.Time           `json:"created_at"`
	UpdatedAt         time.Time           `json:"updated_at"`
}

// RecurringSeriesRollup summarizes one month of transactions belonging to a grouped recurring series.
type RecurringSeriesRollup struct {
	SeriesID        uuid.UUID           `json:"series_id"`
	Title           string              `json:"title"`
	SeriesKind      RecurringSeriesKind `json:"series_kind"`
	Type            TransactionType     `json:"type"`
	CategoryID      *uuid.UUID          `json:"category_id,omitempty"`
	ReferenceAmount *IntegerMoney       `json:"reference_amount,omitempty"`
	Year            int                 `json:"year"`
	Month           int                 `json:"month"`
	TotalAmount     IntegerMoney        `json:"total_amount"`
	EntryCount      int64               `json:"entry_count"`
	AverageAmount   IntegerMoney        `json:"average_amount"`
	LatestDate      time.Time           `json:"latest_date"`
}

// RecurringSeriesWithStats augments RecurringSeries with month-over-month and cumulative totals.
type RecurringSeriesWithStats struct {
	RecurringSeries
	ThisMonthAmount IntegerMoney `json:"this_month_amount"`
	ThisMonthCount  int64        `json:"this_month_count"`
	PrevMonthAmount IntegerMoney `json:"prev_month_amount"`
	PrevMonthCount  int64        `json:"prev_month_count"`
	AllTimeAmount   IntegerMoney `json:"all_time_amount"`
	AllTimeCount    int64        `json:"all_time_count"`
	AverageAmount   IntegerMoney `json:"average_amount"`
	LastEntryDate   *time.Time   `json:"last_entry_date,omitempty"`
}

// RecurringSeriesDetail powers the drill-down drawer for a single series.
type RecurringSeriesDetail struct {
	Series             RecurringSeriesWithStats `json:"series"`
	Transactions       []Transaction            `json:"transactions"`
	UnlinkedMatchCount int64                    `json:"unlinked_match_count"`
	UnlinkedMatchTotal IntegerMoney             `json:"unlinked_match_total"`
}
