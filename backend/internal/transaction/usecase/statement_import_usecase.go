package usecase

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/importer"
)

// StatementImportUseCase parses bank statements strictly in RAM, flags DB/intra-file duplicates,
// and enriches rows with matching RecurringSeries suggestions prior to user confirmation.
type StatementImportUseCase struct {
	txRepo        domain.TransactionRepository
	accountRepo   domain.AccountRepository
	recurringRepo domain.RecurringRepository
}

func NewStatementImportUseCase(
	txRepo domain.TransactionRepository,
	accountRepo domain.AccountRepository,
	recurringRepo domain.RecurringRepository,
) *StatementImportUseCase {
	return &StatementImportUseCase{
		txRepo:        txRepo,
		accountRepo:   accountRepo,
		recurringRepo: recurringRepo,
	}
}

type ParseStatementRequest struct {
	RawBytes      []byte
	AccountID     *uuid.UUID
	Preset        string
	SheetName     string
	CustomMapping *importer.ColumnMapping
}

// ParseStatement sniffs magic bytes, extracts rows strictly in memory, checks DB duplicates
// for the authenticated user's account, and annotates recurring series keyword matches.
func (uc *StatementImportUseCase) ParseStatement(
	ctx context.Context,
	userID uuid.UUID,
	req ParseStatementRequest,
) (*importer.ParsedStatement, error) {
	// Prevent IDOR: verify target account belongs to the authenticated user when supplied.
	if req.AccountID != nil && *req.AccountID != uuid.Nil {
		if _, err := uc.accountRepo.GetByID(ctx, userID, *req.AccountID); err != nil {
			return nil, domain.ErrAccountNotFound
		}
	}

	parsed, err := importer.DetectAndParseStatement(req.RawBytes, importer.ParseOptions{
		Preset:        req.Preset,
		SheetName:     req.SheetName,
		CustomMapping: req.CustomMapping,
	})
	if err != nil {
		return nil, mapImporterError(err)
	}

	// Determine min/max dates so DB dedupe queries only the relevant statement period.
	var minDate, maxDate time.Time
	parsedDates := make([]time.Time, len(parsed.Rows))
	for i := range parsed.Rows {
		t, parseErr := time.Parse(time.RFC3339, parsed.Rows[i].Date)
		if parseErr != nil {
			continue
		}
		parsedDates[i] = t
		if minDate.IsZero() || t.Before(minDate) {
			minDate = t
		}
		if maxDate.IsZero() || t.After(maxDate) {
			maxDate = t
		}
	}

	existingExactCounts := make(map[string]int)
	if !minDate.IsZero() {
		winStart := minDate.AddDate(0, 0, -1)
		winEnd := maxDate.AddDate(0, 0, 1)
		existing, _, listErr := uc.txRepo.List(ctx, userID, domain.TransactionFilter{
			AccountID: req.AccountID,
			StartDate: &winStart,
			EndDate:   &winEnd,
			Limit:     5000,
		})
		if listErr == nil {
			for _, etx := range existing {
				sig := importer.BuildExactSignature(etx.Date, int64(etx.Amount), etx.MerchantName)
				existingExactCounts[sig]++
			}
		}
	}

	var activeSeries []domain.RecurringSeriesWithStats
	if uc.recurringRepo != nil {
		if seriesList, sErr := uc.recurringRepo.ListSeriesWithStats(ctx, userID, 0, false); sErr == nil {
			activeSeries = seriesList
		}
	}

	seenRefsInBatch := make(map[string]bool)
	dupCount := 0
	validCount := 0
	var debitedPaise, creditedPaise int64

	for i := range parsed.Rows {
		row := &parsed.Rows[i]
		row.IsDuplicate = false
		row.DuplicateReason = ""

		// 1. Check Reference ID collision (intra-file case-insensitive or existing DB transaction for this user).
		if row.ReferenceID != "" {
			refKey := strings.ToLower(strings.TrimSpace(row.ReferenceID))
			if seenRefsInBatch[refKey] {
				row.IsDuplicate = true
				row.DuplicateReason = "REF_ID"
			} else {
				exists, refErr := uc.txRepo.ExistsBySmsRef(ctx, userID, row.ReferenceID)
				if refErr == nil && exists {
					row.IsDuplicate = true
					row.DuplicateReason = "REF_ID"
				} else {
					seenRefsInBatch[refKey] = true
				}
			}
		}

		// 2. If not matched by Ref ID, check exact-match (date|amount|merchant) against existing DB rows.
		if !row.IsDuplicate && !parsedDates[i].IsZero() {
			sig := importer.BuildExactSignature(parsedDates[i], row.Amount, row.MerchantName)
			if existingExactCounts[sig] > 0 {
				existingExactCounts[sig]--
				row.IsDuplicate = true
				row.DuplicateReason = "EXACT_MATCH"
			}
		}

		if row.IsDuplicate {
			dupCount++
		} else {
			validCount++
			if row.Type == "INCOME" {
				creditedPaise += row.Amount
			} else {
				debitedPaise += row.Amount
			}
		}

		// 3. Suggest matching RecurringSeries using the same keyword longest-match score.
		if !row.IsRefund && len(activeSeries) > 0 {
			if sid, stitle := matchRecurringSuggestion(activeSeries, domain.TransactionType(row.Type), row.MerchantName); sid != "" {
				row.SuggestedSeriesID = sid
				row.SuggestedSeries = stitle
			}
		}
	}
	parsed.DuplicateCount = dupCount
	parsed.ValidCount = validCount
	parsed.TotalDebitedPaise = debitedPaise
	parsed.TotalCreditPaise = creditedPaise

	return parsed, nil
}

func matchRecurringSuggestion(
	seriesList []domain.RecurringSeriesWithStats,
	txType domain.TransactionType,
	merchant string,
) (string, string) {
	haystack := strings.ToLower(strings.TrimSpace(merchant))
	if haystack == "" {
		return "", ""
	}
	var bestID, bestTitle string
	bestScore := 0
	for _, s := range seriesList {
		if s.Status != domain.RecurringStatusActive || s.Type != txType {
			continue
		}
		for _, kw := range s.MatchKeywords {
			trimmed := strings.ToLower(strings.TrimSpace(kw))
			if trimmed != "" && strings.Contains(haystack, trimmed) {
				score := len(trimmed) * 10
				if score > bestScore {
					bestScore = score
					bestID = s.ID.String()
					bestTitle = s.Title
				}
			}
		}
	}
	return bestID, bestTitle
}

func mapImporterError(err error) error {
	switch {
	case errors.Is(err, importer.ErrFileTooLarge):
		return domain.ErrStatementTooLarge
	case errors.Is(err, importer.ErrPdfNotSupported),
		errors.Is(err, importer.ErrLegacyBinaryXls),
		errors.Is(err, importer.ErrUnsupportedBinary),
		errors.Is(err, importer.ErrZipBombDetected):
		return err
	case errors.Is(err, importer.ErrEmptyStatement),
		errors.Is(err, importer.ErrNoTransactionsFound),
		errors.Is(err, importer.ErrTooManyRows):
		return err
	default:
		return domain.ErrStatementParseFailed
	}
}
