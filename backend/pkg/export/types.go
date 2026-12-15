package export

import "time"

// ReportFormat represents supported downloadable statement file formats.
type ReportFormat string

const (
	FormatXLSX ReportFormat = "xlsx"
	FormatPDF  ReportFormat = "pdf"
)

const (
	MaxXLSXRows     = 25000
	MaxPDFRows      = 2500
	MaxDateSpanDays = 1826 // ~5 years
	MaxXLSXNoteLen  = 500
	MaxPDFNoteLen   = 180
)

// StatementMeta contains non-sensitive display metadata for statement headers.
// Database UUIDs must never appear in any field of this package.
type StatementMeta struct {
	HolderName         string
	MaskedEmail        string
	MaskedMobile       string
	AccountScopeLabel  string
	StartDate          time.Time
	EndDate            time.Time
	GeneratedAt        time.Time
	IncludeSplits      bool
	MaskAccountNumbers bool
}

// StatementRow represents a single human-readable transaction row.
type StatementRow struct {
	Date               time.Time
	Description        string
	CategoryName       string
	AccountLabel       string
	PaidDebitedPaise   int64
	ReceivedCreditPaise int64
	NetSpendPaise      int64
	ReferenceAndNotes  string
	Tag                string // e.g. "", "Refund", "Transfer", "Settlement", "Split"
}

// CategorySummaryRow summarizes net spending per category for the selected period.
type CategorySummaryRow struct {
	CategoryName  string
	TxCount       int
	NetSpendPaise int64
	SharePercent  float64
}

// SharedBalanceRow represents a peer split allocation item without internal DB IDs.
type SharedBalanceRow struct {
	Date            time.Time
	PersonName      string
	Description     string
	TheyOweYouPaise int64
	YouOwePaise     int64
	SettledPaise    int64
	PendingPaise    int64
	Status          string
}

// StatementSummary contains period-level KPI totals matching analytics parity rules.
type StatementSummary struct {
	TotalIncomePaise      int64
	TotalOutflowPaise     int64
	TotalNetSpendPaise    int64
	RefundsReceivedPaise  int64
	NetSavingsPaise       int64
	TotalTransactions     int
	CategoryBreakdown     []CategorySummaryRow
}

// StatementData is the complete payload rendered into Excel (.xlsx) or PDF (.pdf).
type StatementData struct {
	Meta           StatementMeta
	Summary        StatementSummary
	Rows           []StatementRow
	SharedBalances []SharedBalanceRow
}
