package http

import (
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

// Transaction DTOs
type CreateTransactionRequestDTO struct {
	AccountID            uuid.UUID                    `json:"account_id"`
	DestinationAccountID *uuid.UUID                   `json:"destination_account_id,omitempty"`
	CategoryID           uuid.UUID                    `json:"category_id"`
	Type                 domain.TransactionType       `json:"type"`
	Amount               domain.IntegerMoney          `json:"amount"` // paise
	Currency             string                       `json:"currency,omitempty"`
	MerchantName         string                       `json:"merchant_name"`
	Date                 *time.Time                   `json:"date,omitempty"`
	Source               domain.TransactionSource     `json:"source,omitempty"`
	Notes                *string                      `json:"notes,omitempty"`
	IsSplit              bool                         `json:"is_split"`
	Splits               []domain.SplitItem           `json:"splits,omitempty"`
	PersonalShareAmount  *domain.IntegerMoney         `json:"personal_share_amount,omitempty"`
	PaidByContactID      *uuid.UUID                   `json:"paid_by_contact_id,omitempty"`
	PeerSplits           []domain.PeerSplitAllocation `json:"peer_splits,omitempty"`
	IsSettlement         bool                         `json:"is_settlement"`
	SettlementContactID  *uuid.UUID                   `json:"settlement_contact_id,omitempty"`
	IsRefund             bool                         `json:"is_refund"`
	LinkedTransactionID  *uuid.UUID                   `json:"linked_transaction_id,omitempty"`
	SmsReferenceID       *string                      `json:"sms_reference_id,omitempty"`
	RecurringSeriesID    *uuid.UUID                   `json:"recurring_series_id,omitempty"`
}

type BatchCreateTransactionsRequestDTO struct {
	Transactions []CreateTransactionRequestDTO `json:"transactions"`
}

type UpdateTransactionRequestDTO struct {
	AccountID            *uuid.UUID                   `json:"account_id,omitempty"`
	DestinationAccountID *uuid.UUID                   `json:"destination_account_id,omitempty"`
	CategoryID           *uuid.UUID                   `json:"category_id,omitempty"`
	Type                 *domain.TransactionType      `json:"type,omitempty"`
	Amount               *domain.IntegerMoney         `json:"amount,omitempty"`
	MerchantName         *string                      `json:"merchant_name,omitempty"`
	Date                 *time.Time                   `json:"date,omitempty"`
	Notes                *string                      `json:"notes,omitempty"`
	IsSplit              *bool                        `json:"is_split,omitempty"`
	Splits               []domain.SplitItem           `json:"splits,omitempty"`
	PersonalShareAmount  *domain.IntegerMoney         `json:"personal_share_amount,omitempty"`
	PaidByContactID      *uuid.UUID                   `json:"paid_by_contact_id,omitempty"`
	PeerSplits           []domain.PeerSplitAllocation `json:"peer_splits,omitempty"`
	RecurringSeriesID    *uuid.UUID                   `json:"recurring_series_id,omitempty"`
	ClearRecurringSeries bool                         `json:"clear_recurring_series,omitempty"`
}

type TransactionListResponseDTO struct {
	Transactions  []domain.Transaction             `json:"transactions"`
	Total         int64                            `json:"total"`
	Limit         int                              `json:"limit"`
	Offset        int                              `json:"offset"`
	NextCursor    *string                          `json:"next_cursor,omitempty"`
	HasMore       bool                             `json:"has_more"`
	MonthlyTotals []domain.MonthlyTransactionTotal `json:"monthly_totals,omitempty"`
	SeriesRollups []domain.RecurringSeriesRollup   `json:"series_rollups,omitempty"`
}

// Account DTOs
type CreateAccountRequestDTO struct {
	Name                 string               `json:"name"`
	Type                 domain.AccountType   `json:"type"`
	MaskNumber           *string              `json:"mask_number,omitempty"`
	StartingBalance      domain.IntegerMoney  `json:"starting_balance"`
	CreditLimit          *domain.IntegerMoney `json:"credit_limit,omitempty"`
	AvailableCreditLimit *domain.IntegerMoney `json:"available_credit_limit,omitempty"`
	IsBalanceCalibrated  *bool                `json:"is_balance_calibrated,omitempty"`
	Currency             string               `json:"currency,omitempty"`
	InstitutionName      *string              `json:"institution_name,omitempty"`
	Color                *string              `json:"color,omitempty"`
}

type UpdateAccountRequestDTO struct {
	Name                 *string              `json:"name,omitempty"`
	MaskNumber           *string              `json:"mask_number,omitempty"`
	InstitutionName      *string              `json:"institution_name,omitempty"`
	Color                *string              `json:"color,omitempty"`
	CurrentBalance       *domain.IntegerMoney `json:"current_balance,omitempty"`
	CreditLimit          *domain.IntegerMoney `json:"credit_limit,omitempty"`
	AvailableCreditLimit *domain.IntegerMoney `json:"available_credit_limit,omitempty"`
	IsBalanceCalibrated  *bool                `json:"is_balance_calibrated,omitempty"`
	ReconciliationNotes  *string              `json:"reconciliation_notes,omitempty"`
	IsActive             *bool                `json:"is_active,omitempty"`
}

// Category DTOs
type CreateCategoryRequestDTO struct {
	Name           string                        `json:"name"`
	IconName       string                        `json:"icon_name"`
	ColorHex       string                        `json:"color_hex"`
	BgClass        string                        `json:"bg_class"`
	TextClass      string                        `json:"text_class"`
	Classification domain.CategoryClassification `json:"classification"`
	IsIncome       bool                          `json:"is_income"`
}

type UpdateCategoryRequestDTO struct {
	Name           *string                        `json:"name,omitempty"`
	IconName       *string                        `json:"icon_name,omitempty"`
	ColorHex       *string                        `json:"color_hex,omitempty"`
	BgClass        *string                        `json:"bg_class,omitempty"`
	TextClass      *string                        `json:"text_class,omitempty"`
	Classification *domain.CategoryClassification `json:"classification,omitempty"`
}

// Budget DTOs
type UpsertBudgetRequestDTO struct {
	CategoryID     uuid.UUID           `json:"category_id"`
	LimitAmount    domain.IntegerMoney `json:"limit_amount"`
	Period         string              `json:"period"`
	AlertThreshold int                 `json:"alert_threshold"`
}

// SMS Ingest DTO
type IngestSmsRequestDTO struct {
	Sender    string     `json:"sender"`
	Body      string     `json:"body"`
	Timestamp *time.Time `json:"timestamp,omitempty"`
	Mode      string     `json:"mode,omitempty"` // "auto" | "manual"
}

type CreateIngestKeyRequestDTO struct {
	Platform string `json:"platform"` // "ANDROID_BG" | "IOS_SHORTCUT"
}

type CreateIngestKeyResponseDTO struct {
	IngestKey string                    `json:"ingest_key"`
	Status    *CreateIngestKeyStatusDTO `json:"status,omitempty"`
}

type CreateIngestKeyStatusDTO struct {
	Active     bool       `json:"active"`
	KeyPrefix  string     `json:"key_prefix,omitempty"`
	Platform   string     `json:"platform,omitempty"`
	LastUsedAt *time.Time `json:"last_used_at,omitempty"`
	CreatedAt  *time.Time `json:"created_at,omitempty"`
}

type RegisterPushTokenRequestDTO struct {
	ExpoPushToken string `json:"expo_push_token"`
	Platform      string `json:"platform"` // "android" | "ios"
}

// Profile DTO (partial update safe)
type UpdateProfileRequestDTO struct {
	Name                 *string              `json:"name,omitempty"`
	Currency             *string              `json:"currency,omitempty"`
	CurrencySymbol       *string              `json:"currency_symbol,omitempty"`
	MonthlyIncome        *domain.IntegerMoney `json:"monthly_income,omitempty"`
	PrimaryGoal          *string              `json:"primary_goal,omitempty"`
	EmploymentType       *string              `json:"employment_type,omitempty"`
	SavingsTargetPercent *int                 `json:"savings_target_percent,omitempty"`
	BudgetStartDay       *int                 `json:"budget_start_day,omitempty"`
	OnboardingCompleted  *bool                `json:"onboarding_completed,omitempty"`
	ThemePreference      *string              `json:"theme_preference,omitempty"`
	PrivacyHideBalances  *bool                `json:"privacy_hide_balances,omitempty"`
	NumberingSystem      *string              `json:"numbering_system,omitempty"`
	DecimalMode          *string              `json:"decimal_mode,omitempty"`
	TargetNeedsPercent   *int                 `json:"target_needs_percent,omitempty"`
	TargetWantsPercent     *int                 `json:"target_wants_percent,omitempty"`
	AutoDetectSms          *bool                `json:"auto_detect_sms,omitempty"`
	AutoBackupEnabled      *bool                `json:"auto_backup_enabled,omitempty"`
	ActivityGroupRecurring *bool                `json:"activity_group_recurring,omitempty"`
}

type CreateNotificationRequestDTO struct {
	Type          string         `json:"type"`
	Title         string         `json:"title"`
	Message       string         `json:"message"`
	TransactionID *uuid.UUID     `json:"transaction_id,omitempty"`
	Metadata      map[string]any `json:"metadata,omitempty"`
}

// Split Contact & Settlement DTOs
type CreateSplitContactRequestDTO struct {
	Name              string  `json:"name"`
	Phone             *string `json:"phone,omitempty"`
	IsDefaultFlatmate bool    `json:"is_default_flatmate"`
}

type UpdateSplitContactRequestDTO struct {
	Name              *string `json:"name,omitempty"`
	Phone             *string `json:"phone,omitempty"`
	IsDefaultFlatmate *bool   `json:"is_default_flatmate,omitempty"`
}

type SettleContactRequestDTO struct {
	ContactID   uuid.UUID           `json:"contact_id"`
	AccountID   uuid.UUID           `json:"account_id"`
	CategoryID  *uuid.UUID          `json:"category_id,omitempty"`
	AmountPaise domain.IntegerMoney `json:"amount_paise"`
	Notes       *string             `json:"notes,omitempty"`
	SettledAt   *time.Time          `json:"settled_at,omitempty"`
}

// Support & Compliance DTOs
type SubmitBugReportRequestDTO struct {
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Screen      *string        `json:"screen,omitempty"`
	AppVersion  *string        `json:"app_version,omitempty"`
	Platform    *string        `json:"platform,omitempty"`
	Metadata    map[string]any `json:"metadata,omitempty"`
}

// Statement Export DTOs
type ReportExportRequestDTO struct {
	Format             string      `json:"format"`
	StartDate          *string     `json:"start_date,omitempty"`
	EndDate            *string     `json:"end_date,omitempty"`
	Type               *string     `json:"type,omitempty"`
	CategoryIDs        []uuid.UUID `json:"category_ids,omitempty"`
	AccountID          *uuid.UUID  `json:"account_id,omitempty"`
	Source             *string     `json:"source,omitempty"`
	SearchQuery        *string     `json:"q,omitempty"`
	IncludeSplits      bool        `json:"include_splits"`
	MaskAccountNumbers bool        `json:"mask_account_numbers"`
}

type ReportPreviewResponseDTO struct {
	MatchingCount int  `json:"matching_count"`
	CanExportXLSX bool `json:"can_export_xlsx"`
	CanExportPDF  bool `json:"can_export_pdf"`
	MaxXLSXRows   int  `json:"max_xlsx_rows"`
	MaxPDFRows    int  `json:"max_pdf_rows"`
}

// Recurring Series DTOs
type CreateRecurringSeriesRequestDTO struct {
	Title             string                     `json:"title"`
	SeriesKind        domain.RecurringSeriesKind `json:"series_kind"`
	Type              domain.TransactionType     `json:"type"`
	DefaultCategoryID *uuid.UUID                 `json:"default_category_id,omitempty"`
	DefaultAccountID  *uuid.UUID                 `json:"default_account_id,omitempty"`
	ReferenceAmount   *domain.IntegerMoney       `json:"reference_amount,omitempty"`
	MatchKeywords     []string                   `json:"match_keywords"`
	GroupInFeed       *bool                      `json:"group_in_feed,omitempty"`
	Frequency         *domain.RecurringFrequency `json:"frequency,omitempty"`
	DayOfMonth        *int                       `json:"day_of_month,omitempty"`
	NextDueDate       *time.Time                 `json:"next_due_date,omitempty"`
	RemindWhenDue     *bool                      `json:"remind_when_due,omitempty"`
	AutoBackfill      bool                       `json:"auto_backfill,omitempty"`
}

type UpdateRecurringSeriesRequestDTO struct {
	Title                *string                     `json:"title,omitempty"`
	SeriesKind           *domain.RecurringSeriesKind `json:"series_kind,omitempty"`
	Type                 *domain.TransactionType     `json:"type,omitempty"`
	DefaultCategoryID    *uuid.UUID                  `json:"default_category_id,omitempty"`
	ClearCategory        bool                        `json:"clear_default_category,omitempty"`
	DefaultAccountID     *uuid.UUID                  `json:"default_account_id,omitempty"`
	ClearAccount         bool                        `json:"clear_default_account,omitempty"`
	ReferenceAmount      *domain.IntegerMoney        `json:"reference_amount,omitempty"`
	ClearRefAmount       bool                        `json:"clear_reference_amount,omitempty"`
	MatchKeywords        *[]string                   `json:"match_keywords,omitempty"`
	GroupInFeed          *bool                       `json:"group_in_feed,omitempty"`
	Frequency            *domain.RecurringFrequency  `json:"frequency,omitempty"`
	DayOfMonth           *int                        `json:"day_of_month,omitempty"`
	NextDueDate          *time.Time                  `json:"next_due_date,omitempty"`
	RemindWhenDue        *bool                       `json:"remind_when_due,omitempty"`
	Status               *domain.RecurringStatus     `json:"status,omitempty"`
}
