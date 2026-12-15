package usecase

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	authDomain "github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/export"
)

var exportIST = time.FixedZone("IST", 5*3600+30*60)

// ReportExportRequest specifies filter criteria and formatting options for downloadable bank statements.
type ReportExportRequest struct {
	Format             export.ReportFormat
	StartDate          *string
	EndDate            *string
	Type               *domain.TransactionType
	CategoryIDs        []uuid.UUID
	AccountID          *uuid.UUID
	Source             *domain.TransactionSource
	SearchQuery        *string
	IncludeSplits      bool
	MaskAccountNumbers bool
}

// ReportPreviewResult returns the preflight transaction count and format eligibility.
type ReportPreviewResult struct {
	MatchingCount int  `json:"matching_count"`
	CanExportXLSX bool `json:"can_export_xlsx"`
	CanExportPDF  bool `json:"can_export_pdf"`
	MaxXLSXRows   int  `json:"max_xlsx_rows"`
	MaxPDFRows    int  `json:"max_pdf_rows"`
}

// ReportExportResult returns generated file bytes alongside clean filename & content type headers.
type ReportExportResult struct {
	Bytes       []byte
	Filename    string
	ContentType string
	RowCount    int
}

// ReportExportUseCase orchestrates secure, tenant-scoped financial statement generation.
type ReportExportUseCase struct {
	txRepo    domain.TransactionRepository
	accRepo   domain.AccountRepository
	catRepo   domain.CategoryRepository
	splitRepo domain.SplitContactRepository
	userRepo  authDomain.UserRepository
}

func NewReportExportUseCase(
	txRepo domain.TransactionRepository,
	accRepo domain.AccountRepository,
	catRepo domain.CategoryRepository,
	splitRepo domain.SplitContactRepository,
	userRepo authDomain.UserRepository,
) *ReportExportUseCase {
	return &ReportExportUseCase{
		txRepo:    txRepo,
		accRepo:   accRepo,
		catRepo:   catRepo,
		splitRepo: splitRepo,
		userRepo:  userRepo,
	}
}

func (uc *ReportExportUseCase) SetUserRepository(userRepo authDomain.UserRepository) {
	uc.userRepo = userRepo
}

// PreviewReport counts matching transactions before downloading so the UI can guard limits.
func (uc *ReportExportUseCase) PreviewReport(ctx context.Context, userID uuid.UUID, req ReportExportRequest) (*ReportPreviewResult, error) {
	start, end, err := normalizeExportDateRange(req.StartDate, req.EndDate)
	if err != nil {
		return nil, err
	}

	txs, err := uc.fetchMatchingTransactions(ctx, userID, req, start, end)
	if err != nil {
		return nil, err
	}

	count := len(txs)
	return &ReportPreviewResult{
		MatchingCount: count,
		CanExportXLSX: count >= 1 && count <= export.MaxXLSXRows,
		CanExportPDF:  count >= 1 && count <= export.MaxPDFRows,
		MaxXLSXRows:   export.MaxXLSXRows,
		MaxPDFRows:    export.MaxPDFRows,
	}, nil
}

// GenerateReport builds a bank-grade Excel (.xlsx) or PDF (.pdf) statement without exposing any DB UUIDs.
func (uc *ReportExportUseCase) GenerateReport(
	ctx context.Context,
	userID uuid.UUID,
	fallbackEmail string,
	fallbackMobile string,
	req ReportExportRequest,
) (*ReportExportResult, error) {
	if req.Format != export.FormatXLSX && req.Format != export.FormatPDF {
		return nil, domain.ErrInvalidExportFormat
	}

	start, end, err := normalizeExportDateRange(req.StartDate, req.EndDate)
	if err != nil {
		return nil, err
	}

	txs, err := uc.fetchMatchingTransactions(ctx, userID, req, start, end)
	if err != nil {
		return nil, err
	}

	rowCount := len(txs)
	if rowCount == 0 {
		return nil, domain.ErrNoDataToExport
	}
	if req.Format == export.FormatPDF && rowCount > export.MaxPDFRows {
		return nil, domain.ErrExportLimitExceeded
	}
	if req.Format == export.FormatXLSX && rowCount > export.MaxXLSXRows {
		return nil, domain.ErrExportLimitExceeded
	}

	// Deterministic reverse-chronological statement order
	sort.SliceStable(txs, func(i, j int) bool {
		if !txs[i].Date.Equal(txs[j].Date) {
			return txs[i].Date.After(txs[j].Date)
		}
		return txs[i].CreatedAt.After(txs[j].CreatedAt)
	})

	// Lookup dictionaries (map UUIDs internally only -> emit zero UUIDs to report structs)
	accounts, _ := uc.accRepo.List(ctx, userID)
	accMap := make(map[uuid.UUID]domain.Account, len(accounts))
	for _, a := range accounts {
		accMap[a.ID] = a
	}

	categories, _ := uc.catRepo.List(ctx, userID)
	catMap := make(map[uuid.UUID]domain.Category, len(categories))
	for _, c := range categories {
		catMap[c.ID] = c
	}

	var contactNames map[uuid.UUID]string
	if uc.splitRepo != nil {
		contacts, _ := uc.splitRepo.ListContacts(ctx, userID)
		contactNames = make(map[uuid.UUID]string, len(contacts))
		for _, c := range contacts {
			contactNames[c.ID] = c.Name
		}
	}

	holderName := "Account Holder"
	emailVal := fallbackEmail
	mobileVal := fallbackMobile
	if uc.userRepo != nil {
		if u, uErr := uc.userRepo.FindByID(ctx, userID); uErr == nil && u != nil {
			if strings.TrimSpace(u.Name) != "" {
				holderName = u.Name
			}
			if u.Email != "" {
				emailVal = u.Email
			}
			if u.Mobile != "" {
				mobileVal = u.Mobile
			}
		}
	}

	scopeLabel := "All Accounts"
	if req.AccountID != nil {
		if a, ok := accMap[*req.AccountID]; ok {
			scopeLabel = export.MaskAccountLabel(a.Name, a.MaskNumber, req.MaskAccountNumbers)
		}
	}

	rows := make([]export.StatementRow, 0, len(txs))
	catSpendAgg := make(map[string]*export.CategorySummaryRow)
	var summary export.StatementSummary
	summary.TotalTransactions = len(txs)

	for _, tx := range txs {
		catName := "Uncategorized"
		if c, ok := catMap[tx.CategoryID]; ok && c.Name != "" {
			catName = c.Name
		} else if tx.Type == domain.TypeTransfer {
			catName = "Transfer"
		} else if tx.IsSettlement {
			catName = "Settlement"
		}

		accLabel := "Account"
		if tx.PaidByContactID != nil && *tx.PaidByContactID != uuid.Nil {
			if name, ok := contactNames[*tx.PaidByContactID]; ok && name != "" {
				accLabel = "Paid by " + name
			} else {
				accLabel = "Paid by Contact"
			}
		} else if a, ok := accMap[tx.AccountID]; ok {
			accLabel = export.MaskAccountLabel(a.Name, a.MaskNumber, req.MaskAccountNumbers)
			if tx.Type == domain.TypeTransfer && tx.DestinationAccountID != nil {
				if dst, okDst := accMap[*tx.DestinationAccountID]; okDst {
					accLabel = accLabel + " -> " + export.MaskAccountLabel(dst.Name, dst.MaskNumber, req.MaskAccountNumbers)
				}
			}
		}

		var paidPaise, creditPaise int64
		netSpend := int64(domain.EffectiveExpenseAmount(tx))
		effIncome := int64(domain.EffectiveIncomeAmount(tx))

		switch {
		case tx.PaidByContactID != nil && *tx.PaidByContactID != uuid.Nil:
			// Friend paid upfront — money did not leave user's own bank/card account directly
			paidPaise = 0
			creditPaise = 0
		case tx.IsRefund:
			creditPaise = int64(tx.Amount)
			summary.RefundsReceivedPaise += int64(tx.Amount)
		case tx.Type == domain.TypeIncome:
			creditPaise = int64(tx.Amount)
		case tx.Type == domain.TypeExpense:
			paidPaise = int64(tx.Amount)
		case tx.Type == domain.TypeTransfer:
			// If viewing filtered destination account only, show transfer as credit; otherwise debit/transfer
			if req.AccountID != nil && tx.DestinationAccountID != nil && *tx.DestinationAccountID == *req.AccountID {
				creditPaise = int64(tx.Amount)
			} else {
				paidPaise = int64(tx.Amount)
			}
		}

		summary.TotalIncomePaise += effIncome
		summary.TotalOutflowPaise += paidPaise
		summary.TotalNetSpendPaise += netSpend

		if netSpend > 0 {
			entry, ok := catSpendAgg[catName]
			if !ok {
				entry = &export.CategorySummaryRow{CategoryName: catName}
				catSpendAgg[catName] = entry
			}
			entry.TxCount++
			entry.NetSpendPaise += netSpend
		}

		var tag string
		switch {
		case tx.IsRefund:
			tag = "Refund"
		case tx.IsSettlement:
			tag = "Settlement"
		case tx.Type == domain.TypeTransfer:
			tag = "Transfer"
		case len(tx.PeerSplits) > 0 || (tx.PaidByContactID != nil && *tx.PaidByContactID != uuid.Nil):
			tag = "Split"
		}

		refParts := make([]string, 0, 2)
		if tx.SmsReferenceID != nil && strings.TrimSpace(*tx.SmsReferenceID) != "" {
			refParts = append(refParts, "Ref: "+strings.TrimSpace(*tx.SmsReferenceID))
		}
		if tx.Notes != nil && strings.TrimSpace(*tx.Notes) != "" {
			refParts = append(refParts, strings.TrimSpace(*tx.Notes))
		}

		rows = append(rows, export.StatementRow{
			Date:                tx.Date,
			Description:         tx.MerchantName,
			CategoryName:        catName,
			AccountLabel:        accLabel,
			PaidDebitedPaise:    paidPaise,
			ReceivedCreditPaise: creditPaise,
			NetSpendPaise:       netSpend,
			ReferenceAndNotes:   strings.Join(refParts, " | "),
			Tag:                 tag,
		})
	}

	summary.NetSavingsPaise = summary.TotalIncomePaise - summary.TotalNetSpendPaise

	// Compute category percentages sorted descending by spend
	breakdown := make([]export.CategorySummaryRow, 0, len(catSpendAgg))
	for _, catRow := range catSpendAgg {
		if summary.TotalNetSpendPaise > 0 {
			catRow.SharePercent = float64(catRow.NetSpendPaise) * 100.0 / float64(summary.TotalNetSpendPaise)
		}
		breakdown = append(breakdown, *catRow)
	}
	sort.Slice(breakdown, func(i, j int) bool {
		return breakdown[i].NetSpendPaise > breakdown[j].NetSpendPaise
	})
	summary.CategoryBreakdown = breakdown

	var sharedRows []export.SharedBalanceRow
	if req.IncludeSplits && uc.splitRepo != nil {
		allocs, _ := uc.splitRepo.ListAllocationsByUser(ctx, userID)
		txByID := make(map[uuid.UUID]domain.Transaction, len(txs))
		for _, tx := range txs {
			txByID[tx.ID] = tx
		}

		for _, alloc := range allocs {
			tx, matchedTx := txByID[alloc.TransactionID]
			txDate := alloc.CreatedAt
			desc := "Shared Expense"
			if matchedTx {
				txDate = tx.Date
				desc = tx.MerchantName
			} else if txFetched, fetchErr := uc.txRepo.GetByID(ctx, userID, alloc.TransactionID); fetchErr == nil && txFetched != nil {
				if txFetched.Date.Before(start) || txFetched.Date.After(end) {
					continue
				}
				if req.AccountID != nil && txFetched.AccountID != *req.AccountID {
					continue
				}
				txDate = txFetched.Date
				desc = txFetched.MerchantName
			} else if alloc.CreatedAt.Before(start) || alloc.CreatedAt.After(end) {
				continue
			}

			var owedToYou, youOwe int64
			if alloc.Direction == domain.PeerDirOwedToYou {
				owedToYou = int64(alloc.OwedAmount)
			} else {
				youOwe = int64(alloc.OwedAmount)
			}
			pending := int64(alloc.OwedAmount - alloc.SettledAmount)
			if pending < 0 {
				pending = 0
			}

			sharedRows = append(sharedRows, export.SharedBalanceRow{
				Date:            txDate,
				PersonName:      alloc.ContactName,
				Description:     desc,
				TheyOweYouPaise: owedToYou,
				YouOwePaise:     youOwe,
				SettledPaise:    int64(alloc.SettledAmount),
				PendingPaise:    pending,
				Status:          string(alloc.Status),
			})
		}
		sort.SliceStable(sharedRows, func(i, j int) bool {
			return sharedRows[i].Date.After(sharedRows[j].Date)
		})
	}

	stmtData := export.StatementData{
		Meta: export.StatementMeta{
			HolderName:         holderName,
			MaskedEmail:        export.MaskEmail(emailVal),
			MaskedMobile:       export.MaskMobile(mobileVal),
			AccountScopeLabel:  scopeLabel,
			StartDate:          start,
			EndDate:            end,
			GeneratedAt:        time.Now().In(exportIST),
			IncludeSplits:      req.IncludeSplits,
			MaskAccountNumbers: req.MaskAccountNumbers,
		},
		Summary:        summary,
		Rows:           rows,
		SharedBalances: sharedRows,
	}

	startStr := start.In(exportIST).Format("2006-01-02")
	endStr := end.In(exportIST).Format("2006-01-02")
	baseFilename := fmt.Sprintf("statement_%s_to_%s", startStr, endStr)

	if req.Format == export.FormatXLSX {
		raw, buildErr := export.BuildExcelStatement(stmtData)
		if buildErr != nil {
			return nil, buildErr
		}
		return &ReportExportResult{
			Bytes:       raw,
			Filename:    baseFilename + ".xlsx",
			ContentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			RowCount:    rowCount,
		}, nil
	}

	raw, buildErr := export.BuildPDFStatement(stmtData)
	if buildErr != nil {
		return nil, buildErr
	}
	return &ReportExportResult{
		Bytes:       raw,
		Filename:    baseFilename + ".pdf",
		ContentType: "application/pdf",
		RowCount:    rowCount,
	}, nil
}

func (uc *ReportExportUseCase) fetchMatchingTransactions(
	ctx context.Context,
	userID uuid.UUID,
	req ReportExportRequest,
	start time.Time,
	end time.Time,
) ([]domain.Transaction, error) {
	filter := domain.TransactionFilter{
		Type:        req.Type,
		AccountID:   req.AccountID,
		Source:      req.Source,
		StartDate:   &start,
		EndDate:     &end,
		SearchQuery: req.SearchQuery,
		Limit:       export.MaxXLSXRows + 50,
		Offset:      0,
	}
	if len(req.CategoryIDs) == 1 {
		catID := req.CategoryIDs[0]
		filter.CategoryID = &catID
	} else if len(req.CategoryIDs) > 1 {
		filter.Limit = 100000
	}

	txs, _, err := uc.txRepo.List(ctx, userID, filter)
	if err != nil {
		return nil, err
	}

	if len(req.CategoryIDs) <= 1 {
		return txs, nil
	}

	catSet := make(map[uuid.UUID]struct{}, len(req.CategoryIDs))
	for _, id := range req.CategoryIDs {
		catSet[id] = struct{}{}
	}
	filtered := make([]domain.Transaction, 0, len(txs))
	for _, tx := range txs {
		if _, ok := catSet[tx.CategoryID]; ok {
			filtered = append(filtered, tx)
		}
	}
	return filtered, nil
}

func normalizeExportDateRange(startPtr, endPtr *string) (time.Time, time.Time, error) {
	now := time.Now().In(exportIST)
	defaultEnd := time.Date(now.Year(), now.Month(), now.Day(), 23, 59, 59, 999999999, exportIST)
	defaultStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, exportIST)

	start := defaultStart
	end := defaultEnd

	if startPtr != nil && strings.TrimSpace(*startPtr) != "" {
		parsed, dateOnly, err := parseFlexibleDate(strings.TrimSpace(*startPtr), false)
		if err != nil {
			return time.Time{}, time.Time{}, domain.ErrInvalidDateRange
		}
		if dateOnly {
			start = time.Date(parsed.Year(), parsed.Month(), parsed.Day(), 0, 0, 0, 0, exportIST)
		} else {
			start = parsed
		}
	}

	if endPtr != nil && strings.TrimSpace(*endPtr) != "" {
		parsed, dateOnly, err := parseFlexibleDate(strings.TrimSpace(*endPtr), true)
		if err != nil {
			return time.Time{}, time.Time{}, domain.ErrInvalidDateRange
		}
		if dateOnly {
			end = time.Date(parsed.Year(), parsed.Month(), parsed.Day(), 23, 59, 59, 999999999, exportIST)
		} else {
			end = parsed
		}
	}

	if end.Before(start) {
		return time.Time{}, time.Time{}, domain.ErrInvalidDateRange
	}
	maxSpan := time.Duration(export.MaxDateSpanDays)*24*time.Hour + 24*time.Hour
	if end.Sub(start) > maxSpan {
		return time.Time{}, time.Time{}, domain.ErrInvalidDateRange
	}

	return start.UTC(), end.UTC(), nil
}

func parseFlexibleDate(raw string, isEnd bool) (time.Time, bool, error) {
	if t, err := time.Parse("2006-01-02", raw); err == nil {
		_ = isEnd
		return t, true, nil
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		return t, false, nil
	}
	return time.Time{}, false, fmt.Errorf("invalid date format")
}
