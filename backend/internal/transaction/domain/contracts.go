package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// TransactionCursor encodes the strict total-order keyset boundary
// (date DESC, created_at DESC, id DESC).
type TransactionCursor struct {
	Date      time.Time
	CreatedAt time.Time
	ID        uuid.UUID
}

// AmountRangeBucket represents an inclusive minor-unit (paise) amount filter window.
type AmountRangeBucket struct {
	Min *IntegerMoney // exclusive lower bound (> Min) when MinExclusive is true, else inclusive
	Max *IntegerMoney // inclusive upper bound (<= Max)
	MinExclusive bool
}

// MonthlyTransactionTotal holds accurate per-month aggregates across the full matching query.
type MonthlyTransactionTotal struct {
	Year             int          `json:"year"`
	Month            int          `json:"month"`
	TotalIncome      IntegerMoney `json:"total_income"`
	TotalExpense     IntegerMoney `json:"total_expense"`
	TransactionCount int          `json:"transaction_count"`
}

// TransactionFeedResult holds a cursor-paginated feed batch alongside optional monthly totals.
type TransactionFeedResult struct {
	Transactions  []Transaction             `json:"transactions"`
	NextCursor    *string                   `json:"next_cursor,omitempty"`
	HasMore       bool                      `json:"has_more"`
	MonthlyTotals []MonthlyTransactionTotal `json:"monthly_totals,omitempty"`
	SeriesRollups []RecurringSeriesRollup   `json:"series_rollups,omitempty"`
}

type TransactionFilter struct {
	Type                 *TransactionType
	CategoryID           *uuid.UUID
	AccountID            *uuid.UUID
	RecurringSeriesID    *uuid.UUID
	Source               *TransactionSource
	StartDate            *time.Time
	EndDate              *time.Time
	SearchQuery          *string
	AmountBuckets        []AmountRangeBucket
	InvestmentOnly       bool
	GroupRecurring       bool
	Cursor               *TransactionCursor
	IncludeMonthlyTotals bool
	TZOffsetMinutes      int
	Limit                int
	Offset               int
}

type TransactionRepository interface {
	Create(ctx context.Context, tx *Transaction) error
	GetByID(ctx context.Context, userID, id uuid.UUID) (*Transaction, error)
	List(ctx context.Context, userID uuid.UUID, filter TransactionFilter) ([]Transaction, int64, error)
	ListFeed(ctx context.Context, userID uuid.UUID, filter TransactionFilter) (*TransactionFeedResult, error)
	Update(ctx context.Context, tx *Transaction, editLogs ...*TransactionEditLog) error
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
	GetSummary(ctx context.Context, userID uuid.UUID) (*FinanceSummary, error)
	GetCashFlow(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]CashFlowPoint, error)
	GetCategorySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]CategorySpendPoint, error)
	GetTopMerchants(ctx context.Context, userID uuid.UUID, start, end time.Time, limit int) ([]MerchantSpendPoint, error)
	GetDailySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]DailySpendPoint, error)
	GetNeedsWants(ctx context.Context, userID uuid.UUID, start, end time.Time) (*NeedsWantsReport, error)
	GetVelocity(ctx context.Context, userID uuid.UUID, start, end time.Time) (*VelocityReport, error)
}

type ProfileRepository interface {
	GetByUserID(ctx context.Context, userID uuid.UUID) (*UserFinancialProfile, error)
	Upsert(ctx context.Context, profile *UserFinancialProfile) error
}

type NotificationRepository interface {
	Create(ctx context.Context, notification *Notification) error
	List(ctx context.Context, userID uuid.UUID, unreadOnly bool, limit int) ([]Notification, error)
	MarkAsRead(ctx context.Context, userID, id uuid.UUID) error
	MarkAllAsRead(ctx context.Context, userID uuid.UUID) error
	Delete(ctx context.Context, userID, id uuid.UUID) error
	ClearAll(ctx context.Context, userID uuid.UUID) error
}

type PushTokenRepository interface {
	Upsert(ctx context.Context, token *DevicePushToken) error
	DeleteByToken(ctx context.Context, userID uuid.UUID, expoToken string) error
	ListActiveByUser(ctx context.Context, userID uuid.UUID) ([]DevicePushToken, error)
}

type SplitContactRepository interface {
	CreateContact(ctx context.Context, contact *SplitContact) error
	GetContactByID(ctx context.Context, userID, id uuid.UUID) (*SplitContact, error)
	ListContacts(ctx context.Context, userID uuid.UUID) ([]SplitContact, error)
	UpdateContact(ctx context.Context, contact *SplitContact) error
	DeleteContact(ctx context.Context, userID, id uuid.UUID) error
	ListAllocationsByUser(ctx context.Context, userID uuid.UUID) ([]PeerSplitAllocation, error)
	ListOpenAllocationsForContact(ctx context.Context, userID, contactID uuid.UUID) ([]PeerSplitAllocation, error)
	UpdateAllocation(ctx context.Context, alloc *PeerSplitAllocation) error
}

type BugReportRepository interface {
	Create(ctx context.Context, report *BugReport) error
	ListByUser(ctx context.Context, userID uuid.UUID) ([]BugReport, error)
}

type ReferenceRepository interface {
	GetBootstrap(ctx context.Context) (*ReferenceBootstrap, error)
}

type RecurringRepository interface {
	CreateSeries(ctx context.Context, series *RecurringSeries) error
	GetSeriesByID(ctx context.Context, userID, id uuid.UUID) (*RecurringSeries, error)
	ListSeriesWithStats(ctx context.Context, userID uuid.UUID, tzOffsetMinutes int, includeArchived bool) ([]RecurringSeriesWithStats, error)
	GetSeriesWithStats(ctx context.Context, userID, id uuid.UUID, tzOffsetMinutes int) (*RecurringSeriesWithStats, error)
	ListSeriesTransactions(ctx context.Context, userID, seriesID uuid.UUID, limit int) ([]Transaction, error)
	UpdateSeries(ctx context.Context, series *RecurringSeries) error
	ArchiveOrDeleteSeries(ctx context.Context, userID, id uuid.UUID, hardDelete bool) error
	CountUnlinkedKeywordMatches(ctx context.Context, userID uuid.UUID, series *RecurringSeries) (int64, IntegerMoney, error)
	LinkMatchingTransactions(ctx context.Context, userID uuid.UUID, series *RecurringSeries) (int64, error)
	FindAutoMatchSeriesID(ctx context.Context, userID uuid.UUID, txType TransactionType, merchant, note string, categoryID *uuid.UUID) (*uuid.UUID, error)
}

// TxScope bundles repositories operating inside an atomic database transaction (or mutex scope).
type TxScope struct {
	TransactionRepo  TransactionRepository
	AccountRepo      AccountRepository
	CategoryRepo     CategoryRepository
	BudgetRepo       BudgetRepository
	ProfileRepo      ProfileRepository
	NotificationRepo NotificationRepository
	SplitContactRepo SplitContactRepository
	RecurringRepo    RecurringRepository
}

// UnitOfWork executes mutating ledger operations atomically (via pgx.Tx in Postgres).
type UnitOfWork interface {
	WithinTransaction(ctx context.Context, fn func(scope TxScope) error) error
}
