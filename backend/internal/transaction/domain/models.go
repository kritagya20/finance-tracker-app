package domain

import (
	"time"

	"github.com/google/uuid"
)

// IntegerMoney represents amounts in the lowest minor currency unit (e.g., paise, cents).
// ₹100.50 is represented as 10050. Eliminates floating-point drift.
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
	ClassNeeds         CategoryClassification = "NEEDS"
	ClassWants         CategoryClassification = "WANTS"
	ClassSavings       CategoryClassification = "SAVINGS_INVESTMENT"
	ClassIncome        CategoryClassification = "INCOME"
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
	ID                  uuid.UUID    `json:"id"`
	UserID              uuid.UUID    `json:"user_id"`
	Name                string       `json:"name"`
	Type                AccountType  `json:"type"`
	Currency            string       `json:"currency"`
	CurrentBalance      IntegerMoney `json:"current_balance"`
	MaskNumber          *string      `json:"mask_number,omitempty"`
	InstitutionName     *string      `json:"institution_name,omitempty"`
	Color               *string      `json:"color,omitempty"`
	IsActive            bool         `json:"is_active"`
	IsBalanceCalibrated bool         `json:"is_balance_calibrated"`
	LastReconciledAt    *time.Time   `json:"last_reconciled_at,omitempty"`
	CreatedAt           time.Time    `json:"created_at"`
	UpdatedAt           time.Time    `json:"updated_at"`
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
	TotalBalance       IntegerMoney `json:"total_balance"`
	MonthlyIncome      IntegerMoney `json:"monthly_income"`
	MonthlySpent       IntegerMoney `json:"monthly_spent"`
	MonthlyBudgetLimit IntegerMoney `json:"monthly_budget_limit"`
	MonthlyBudgetSpent IntegerMoney `json:"monthly_budget_spent"`
	BudgetUsedPercent  float64      `json:"budget_used_percent"`
	BudgetRemaining    IntegerMoney `json:"budget_remaining"`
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
	DailyAverage     IntegerMoney `json:"daily_average"`
	ProjectedMonth   IntegerMoney `json:"projected_month"`
	DaysInMonth      int          `json:"days_in_month"`
	DaysElapsed      int          `json:"days_elapsed"`
	VelocityVsPrevPct float64     `json:"velocity_vs_prev_pct"`
}

type UserFinancialProfile struct {
	UserID               uuid.UUID    `json:"user_id"`
	Currency             string       `json:"currency"`
	CurrencySymbol       string       `json:"currency_symbol"`
	MonthlyIncome        IntegerMoney `json:"monthly_income"`
	PrimaryGoal          string       `json:"primary_goal"`
	EmploymentType       string       `json:"employment_type"`
	SavingsTargetPercent int          `json:"savings_target_percent"`
	BudgetStartDay       int          `json:"budget_start_day"`
	OnboardingCompleted  bool         `json:"onboarding_completed"`
	CreatedAt            time.Time    `json:"created_at"`
	UpdatedAt            time.Time    `json:"updated_at"`
}

type Notification struct {
	ID            uuid.UUID  `json:"id"`
	UserID        uuid.UUID  `json:"user_id"`
	Type          string     `json:"type"`
	Title         string     `json:"title"`
	Message       string     `json:"message"`
	TransactionID *uuid.UUID `json:"transaction_id,omitempty"`
	Metadata      any        `json:"metadata,omitempty"`
	IsRead        bool       `json:"is_read"`
	CreatedAt     time.Time  `json:"created_at"`
}
