package http

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	authDomain "github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	authHttp "github.com/kritagyasingh/finance-tracker-backend/internal/auth/delivery/http"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/export"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/idempotency"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/importer"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/notify"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

type TransactionHandler struct {
	txUC              *usecase.TransactionUseCase
	accountUC         *usecase.AccountUseCase
	categoryUC        *usecase.CategoryUseCase
	budgetUC          *usecase.BudgetUseCase
	analyticsUC       *usecase.AnalyticsUseCase
	smsUC             *usecase.SmsIngestUseCase
	splitUC           *usecase.SplitUseCase
	complianceUC      *usecase.ComplianceUseCase
	reportExportUC    *usecase.ReportExportUseCase
	recurringUC       *usecase.RecurringUseCase
	statementImportUC *usecase.StatementImportUseCase
	ingestKeyRepo     authDomain.IngestKeyRepository
	userRepo          authDomain.UserRepository
	pushTokenRepo     domain.PushTokenRepository
	rateLimiter       authDomain.RateLimiter
	idempotencyStore  idempotency.Store
}

func NewTransactionHandler(
	txUC *usecase.TransactionUseCase,
	accountUC *usecase.AccountUseCase,
	categoryUC *usecase.CategoryUseCase,
	budgetUC *usecase.BudgetUseCase,
	analyticsUC *usecase.AnalyticsUseCase,
	smsUC *usecase.SmsIngestUseCase,
) *TransactionHandler {
	return &TransactionHandler{
		txUC:        txUC,
		accountUC:   accountUC,
		categoryUC:  categoryUC,
		budgetUC:    budgetUC,
		analyticsUC: analyticsUC,
		smsUC:       smsUC,
	}
}

func (h *TransactionHandler) SetSplitUseCase(splitUC *usecase.SplitUseCase) {
	h.splitUC = splitUC
}

func (h *TransactionHandler) SetComplianceUseCase(complianceUC *usecase.ComplianceUseCase) {
	h.complianceUC = complianceUC
}

func (h *TransactionHandler) SetReportExportUseCase(reportExportUC *usecase.ReportExportUseCase) {
	h.reportExportUC = reportExportUC
}

func (h *TransactionHandler) SetRecurringUseCase(recurringUC *usecase.RecurringUseCase) {
	h.recurringUC = recurringUC
}

func (h *TransactionHandler) SetStatementImportUseCase(statementImportUC *usecase.StatementImportUseCase) {
	h.statementImportUC = statementImportUC
}

func (h *TransactionHandler) SetRateLimiter(limiter authDomain.RateLimiter) {
	h.rateLimiter = limiter
}

func (h *TransactionHandler) SetIdempotencyStore(store idempotency.Store) {
	h.idempotencyStore = store
}

func (h *TransactionHandler) SetIngestKeyRepository(repo authDomain.IngestKeyRepository) {
	h.ingestKeyRepo = repo
}

func (h *TransactionHandler) SetUserRepository(repo authDomain.UserRepository) {
	h.userRepo = repo
}

func (h *TransactionHandler) SetPushTokenRepository(repo domain.PushTokenRepository) {
	h.pushTokenRepo = repo
}

func (h *TransactionHandler) getUserID(r *http.Request) (uuid.UUID, bool) {
	return authHttp.GetUserIDFromContext(r.Context())
}

func (h *TransactionHandler) respondDomainError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrTransactionNotFound):
		response.Error(w, http.StatusNotFound, response.CodeTransactionNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrAccountNotFound):
		response.Error(w, http.StatusNotFound, response.CodeAccountNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrCategoryNotFound):
		response.Error(w, http.StatusNotFound, response.CodeCategoryNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrBudgetNotFound):
		response.Error(w, http.StatusNotFound, response.CodeBudgetNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrSplitContactNotFound):
		response.Error(w, http.StatusNotFound, response.CodeSplitContactNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrRecurringSeriesNotFound):
		response.Error(w, http.StatusNotFound, response.CodeRecurringSeriesNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrDuplicateSms):
		response.Error(w, http.StatusConflict, response.CodeDuplicateSms, err.Error(), nil)
	case errors.Is(err, domain.ErrAccountInUse):
		response.Error(w, http.StatusConflict, response.CodeAccountInUse, err.Error(), nil)
	case errors.Is(err, domain.ErrCategoryInUse):
		response.Error(w, http.StatusConflict, response.CodeCategoryInUse, err.Error(), nil)
	case errors.Is(err, domain.ErrSplitContactInUse):
		response.Error(w, http.StatusConflict, response.CodeSplitContactInUse, err.Error(), nil)
	case errors.Is(err, domain.ErrSettledTransactionLocked):
		response.Error(w, http.StatusConflict, response.CodeSettledTransactionLocked, err.Error(), nil)
	case errors.Is(err, domain.ErrCannotModifyDefaultCategory):
		response.Error(w, http.StatusForbidden, response.CodeCannotModifyDefaultCategory, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidAmount),
		errors.Is(err, domain.ErrInvalidSplitTotal),
		errors.Is(err, domain.ErrInvalidTransferTarget),
		errors.Is(err, domain.ErrMissingMerchant),
		errors.Is(err, domain.ErrInvalidAccountName),
		errors.Is(err, domain.ErrInvalidCategoryName),
		errors.Is(err, domain.ErrInvalidContactName),
		errors.Is(err, domain.ErrInvalidSettlement),
		errors.Is(err, domain.ErrInvalidBudgetLimit),
		errors.Is(err, domain.ErrInsufficientBalance),
		errors.Is(err, domain.ErrInvalidBugReport),
		errors.Is(err, domain.ErrInvalidRecurringSeries):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeValidationFailed, err.Error(), nil)
	case errors.Is(err, domain.ErrNoDataToExport):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeNoDataToExport, err.Error(), nil)
	case errors.Is(err, domain.ErrExportLimitExceeded):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeExportLimitExceeded, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidDateRange):
		response.Error(w, http.StatusBadRequest, response.CodeInvalidDateRange, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidExportFormat):
		response.Error(w, http.StatusBadRequest, response.CodeInvalidExportFormat, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidCursor):
		response.Error(w, http.StatusBadRequest, response.CodeInvalidCursor, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidDate):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeInvalidDate, err.Error(), nil)
	case errors.Is(err, domain.ErrStatementTooLarge), errors.Is(err, importer.ErrFileTooLarge):
		response.Error(w, http.StatusRequestEntityTooLarge, response.CodeStatementTooLarge, err.Error(), nil)
	case errors.Is(err, importer.ErrPdfNotSupported):
		response.Error(w, http.StatusUnprocessableEntity, response.CodePDFNotSupported, err.Error(), nil)
	case errors.Is(err, importer.ErrLegacyBinaryXls):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeLegacyXLSNotSupported, err.Error(), nil)
	case errors.Is(err, importer.ErrUnsupportedBinary),
		errors.Is(err, importer.ErrZipBombDetected),
		errors.Is(err, domain.ErrUnsupportedStatementFormat):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeUnsupportedStatementFormat, err.Error(), nil)
	case errors.Is(err, importer.ErrTooManyRows):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeStatementTooManyRows, err.Error(), nil)
	case errors.Is(err, importer.ErrEmptyStatement),
		errors.Is(err, importer.ErrNoTransactionsFound),
		errors.Is(err, domain.ErrStatementNoRows),
		errors.Is(err, domain.ErrStatementParseFailed):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeStatementParseFailed, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidSmsPayload):
		response.Error(w, http.StatusBadRequest, response.CodeInvalidSmsPayload, err.Error(), nil)
	case errors.Is(err, domain.ErrSmsAutoDetectDisabled):
		response.Error(w, http.StatusForbidden, response.CodeSmsAutoDetectDisabled, err.Error(), nil)
	case errors.Is(err, domain.ErrInvalidPushToken):
		response.Error(w, http.StatusUnprocessableEntity, response.CodeInvalidPushToken, err.Error(), nil)
	default:
		slog.Error("unhandled_domain_error",
			slog.String("correlation_id", strings.TrimSpace(w.Header().Get("X-Correlation-ID"))),
			slog.Any("error", err),
		)
		response.InternalServerError(w)
	}
}

// =====================================================================
// Transaction Handlers
// =====================================================================

func (h *TransactionHandler) HandleCreateTransaction(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req CreateTransactionRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	txDate := time.Now().UTC()
	if req.Date != nil && !req.Date.IsZero() {
		txDate = *req.Date
	}

	res, err := h.txUC.CreateTransaction(r.Context(), userID, usecase.CreateTransactionRequest{
		AccountID:            req.AccountID,
		DestinationAccountID: req.DestinationAccountID,
		CategoryID:           req.CategoryID,
		Type:                 req.Type,
		Amount:               req.Amount,
		Currency:             req.Currency,
		MerchantName:         req.MerchantName,
		Date:                 txDate,
		Source:               req.Source,
		Notes:                req.Notes,
		IsSplit:              req.IsSplit,
		Splits:               req.Splits,
		PersonalShareAmount:  req.PersonalShareAmount,
		PaidByContactID:      req.PaidByContactID,
		PeerSplits:           req.PeerSplits,
		IsSettlement:         req.IsSettlement,
		SettlementContactID:  req.SettlementContactID,
		IsRefund:             req.IsRefund,
		LinkedTransactionID:  req.LinkedTransactionID,
		SmsReferenceID:       req.SmsReferenceID,
		RecurringSeriesID:    req.RecurringSeriesID,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusCreated, "Transaction recorded successfully", res, nil)
}

func (h *TransactionHandler) HandleBatchCreateTransactions(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req BatchCreateTransactionsRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	items := make([]usecase.CreateTransactionRequest, 0, len(req.Transactions))
	for _, item := range req.Transactions {
		txDate := time.Now().UTC()
		if item.Date != nil && !item.Date.IsZero() {
			txDate = *item.Date
		}
		src := item.Source
		if src == "" {
			src = domain.SourceCSVImport
		}
		items = append(items, usecase.CreateTransactionRequest{
			AccountID:            item.AccountID,
			DestinationAccountID: item.DestinationAccountID,
			CategoryID:           item.CategoryID,
			Type:                 item.Type,
			Amount:               item.Amount,
			Currency:             item.Currency,
			MerchantName:         item.MerchantName,
			Date:                 txDate,
			Source:               src,
			Notes:                item.Notes,
			IsRefund:             item.IsRefund,
			SmsReferenceID:       item.SmsReferenceID,
			RecurringSeriesID:    item.RecurringSeriesID,
		})
	}

	res, err := h.txUC.BatchCreateTransactions(r.Context(), userID, items)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, "Batch transactions imported successfully", res, nil)
}

func (h *TransactionHandler) HandleGetTransaction(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid transaction reference", nil)
		return
	}

	tx, err := h.txUC.GetTransaction(r.Context(), userID, id)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Transaction retrieved successfully", tx, nil)
}

func parseAmountBucketsParam(raw string) []domain.AmountRangeBucket {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	buckets := make([]domain.AmountRangeBucket, 0, len(parts))
	m200 := domain.IntegerMoney(20000)
	m500 := domain.IntegerMoney(50000)
	m2000 := domain.IntegerMoney(200000)
	m5000 := domain.IntegerMoney(500000)

	for _, p := range parts {
		switch strings.TrimSpace(strings.ToUpper(p)) {
		case "UP_TO_200":
			buckets = append(buckets, domain.AmountRangeBucket{Max: &m200})
		case "200_TO_500":
			buckets = append(buckets, domain.AmountRangeBucket{Min: &m200, MinExclusive: true, Max: &m500})
		case "500_TO_2000":
			buckets = append(buckets, domain.AmountRangeBucket{Min: &m500, MinExclusive: true, Max: &m2000})
		case "2000_TO_5000":
			buckets = append(buckets, domain.AmountRangeBucket{Min: &m2000, MinExclusive: true, Max: &m5000})
		case "ABOVE_5000":
			buckets = append(buckets, domain.AmountRangeBucket{Min: &m5000, MinExclusive: true})
		}
	}
	return buckets
}

func (h *TransactionHandler) HandleListTransactions(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	q := r.URL.Query()
	filter := domain.TransactionFilter{
		Limit:           50,
		Offset:          0,
		TZOffsetMinutes: 330,
	}

	if limitStr := q.Get("limit"); limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			filter.Limit = l
		}
	}
	if offsetStr := q.Get("offset"); offsetStr != "" {
		if o, err := strconv.Atoi(offsetStr); err == nil && o >= 0 {
			filter.Offset = o
		}
	}
	if typeStr := q.Get("type"); typeStr != "" {
		t := domain.TransactionType(typeStr)
		filter.Type = &t
	}
	if catStr := q.Get("category_id"); catStr != "" {
		if catID, err := uuid.Parse(catStr); err == nil {
			filter.CategoryID = &catID
		}
	}
	if accStr := q.Get("account_id"); accStr != "" {
		if accID, err := uuid.Parse(accStr); err == nil {
			filter.AccountID = &accID
		}
	}
	if seriesStr := q.Get("recurring_series_id"); seriesStr != "" {
		if seriesID, err := uuid.Parse(seriesStr); err == nil {
			filter.RecurringSeriesID = &seriesID
		}
	}
	if srcStr := q.Get("source"); srcStr != "" {
		s := domain.TransactionSource(srcStr)
		filter.Source = &s
	}
	if startStr := q.Get("start_date"); startStr != "" {
		if st, err := time.Parse(time.RFC3339, startStr); err == nil {
			filter.StartDate = &st
		} else if d, err := time.Parse("2006-01-02", startStr); err == nil {
			filter.StartDate = &d
		}
	}
	if endStr := q.Get("end_date"); endStr != "" {
		if et, err := time.Parse(time.RFC3339, endStr); err == nil {
			filter.EndDate = &et
		} else if d, err := time.Parse("2006-01-02", endStr); err == nil {
			eod := d.Add(24*time.Hour - time.Nanosecond)
			filter.EndDate = &eod
		}
	}
	if searchStr := q.Get("q"); searchStr != "" {
		filter.SearchQuery = &searchStr
	}
	if bucketsRaw := q.Get("amount_buckets"); bucketsRaw != "" {
		filter.AmountBuckets = parseAmountBucketsParam(bucketsRaw)
	}
	if strings.EqualFold(strings.TrimSpace(q.Get("payment_type")), "INVESTMENT") {
		filter.InvestmentOnly = true
	}
	if tzStr := q.Get("tz_offset"); tzStr != "" {
		if tz, err := strconv.Atoi(tzStr); err == nil && tz >= -720 && tz <= 840 {
			filter.TZOffsetMinutes = tz
		}
	}

	includeTotals := q.Get("include_totals") == "true" || q.Get("include_totals") == "1"
	groupRecurring := q.Get("group_recurring") == "true" || q.Get("group_recurring") == "1"
	cursorRaw := strings.TrimSpace(q.Get("cursor"))
	useCursorMode := cursorRaw != "" || includeTotals || groupRecurring || q.Get("mode") == "cursor"

	if cursorRaw != "" {
		cur, err := domain.DecodeTransactionCursor(cursorRaw)
		if err != nil {
			h.respondDomainError(w, err)
			return
		}
		filter.Cursor = cur
	}
	filter.IncludeMonthlyTotals = includeTotals
	filter.GroupRecurring = groupRecurring

	if useCursorMode {
		feed, err := h.txUC.ListTransactionFeed(r.Context(), userID, filter)
		if err != nil {
			h.respondDomainError(w, err)
			return
		}
		txs := feed.Transactions
		if txs == nil {
			txs = []domain.Transaction{}
		}
		res := TransactionListResponseDTO{
			Transactions:  txs,
			Total:         int64(len(txs)),
			Limit:         filter.Limit,
			Offset:        0,
			NextCursor:    feed.NextCursor,
			HasMore:       feed.HasMore,
			MonthlyTotals: feed.MonthlyTotals,
			SeriesRollups: feed.SeriesRollups,
		}
		response.JSON(w, http.StatusOK, "Transactions retrieved successfully", res, nil)
		return
	}

	txs, total, err := h.txUC.ListTransactions(r.Context(), userID, filter)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	if txs == nil {
		txs = []domain.Transaction{}
	}

	res := TransactionListResponseDTO{
		Transactions: txs,
		Total:        total,
		Limit:        filter.Limit,
		Offset:       filter.Offset,
		HasMore:      int64(filter.Offset+len(txs)) < total,
	}

	response.JSON(w, http.StatusOK, "Transactions retrieved successfully", res, nil)
}

func (h *TransactionHandler) HandleUpdateTransaction(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid transaction reference", nil)
		return
	}

	var req UpdateTransactionRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	res, err := h.txUC.UpdateTransaction(r.Context(), userID, id, usecase.UpdateTransactionRequest{
		AccountID:            req.AccountID,
		DestinationAccountID: req.DestinationAccountID,
		CategoryID:           req.CategoryID,
		Type:                 req.Type,
		Amount:               req.Amount,
		MerchantName:         req.MerchantName,
		Date:                 req.Date,
		Notes:                req.Notes,
		IsSplit:              req.IsSplit,
		Splits:               req.Splits,
		PersonalShareAmount:  req.PersonalShareAmount,
		PaidByContactID:      req.PaidByContactID,
		PeerSplits:           req.PeerSplits,
		RecurringSeriesID:    req.RecurringSeriesID,
		ClearRecurringSeries: req.ClearRecurringSeries,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Transaction updated successfully", res, nil)
}

func (h *TransactionHandler) HandleDeleteTransaction(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid transaction reference", nil)
		return
	}

	if err := h.txUC.DeleteTransaction(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Transaction deleted successfully", nil, nil)
}

// =====================================================================
// Account Handlers
// =====================================================================

func (h *TransactionHandler) HandleCreateAccount(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req CreateAccountRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	acc, err := h.accountUC.CreateAccount(r.Context(), userID, usecase.CreateAccountRequest{
		Name:                 req.Name,
		Type:                 req.Type,
		MaskNumber:           req.MaskNumber,
		StartingBalance:      req.StartingBalance,
		CreditLimit:          req.CreditLimit,
		AvailableCreditLimit: req.AvailableCreditLimit,
		IsBalanceCalibrated:  req.IsBalanceCalibrated,
		Currency:             req.Currency,
		InstitutionName:      req.InstitutionName,
		Color:                req.Color,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusCreated, "Account created successfully", acc, nil)
}

func (h *TransactionHandler) HandleGetAccount(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid account reference", nil)
		return
	}

	acc, err := h.accountUC.GetAccount(r.Context(), userID, id)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Account retrieved successfully", acc, nil)
}

func (h *TransactionHandler) HandleListAccounts(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	accounts, err := h.accountUC.ListAccounts(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Accounts retrieved successfully", accounts, nil)
}

func (h *TransactionHandler) HandleUpdateAccount(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid account reference", nil)
		return
	}

	var req UpdateAccountRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	acc, err := h.accountUC.UpdateAccount(r.Context(), userID, id, usecase.UpdateAccountRequest{
		Name:                 req.Name,
		MaskNumber:           req.MaskNumber,
		InstitutionName:      req.InstitutionName,
		Color:                req.Color,
		CurrentBalance:       req.CurrentBalance,
		CreditLimit:          req.CreditLimit,
		AvailableCreditLimit: req.AvailableCreditLimit,
		IsBalanceCalibrated:  req.IsBalanceCalibrated,
		ReconciliationNotes:  req.ReconciliationNotes,
		IsActive:             req.IsActive,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Account updated successfully", acc, nil)
}

func (h *TransactionHandler) HandleDeleteAccount(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid account reference", nil)
		return
	}

	if err := h.accountUC.DeleteAccount(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Account deleted successfully", nil, nil)
}

// =====================================================================
// Category Handlers
// =====================================================================

func (h *TransactionHandler) HandleCreateCategory(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req CreateCategoryRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	cat, err := h.categoryUC.CreateCategory(r.Context(), userID, usecase.CreateCategoryRequest{
		Name:           req.Name,
		IconName:       req.IconName,
		ColorHex:       req.ColorHex,
		BgClass:        req.BgClass,
		TextClass:      req.TextClass,
		Classification: req.Classification,
		IsIncome:       req.IsIncome,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusCreated, "Category created successfully", cat, nil)
}

func (h *TransactionHandler) HandleGetCategory(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid category reference", nil)
		return
	}

	cat, err := h.categoryUC.GetCategory(r.Context(), id)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Category retrieved successfully", cat, nil)
}

func (h *TransactionHandler) HandleListCategories(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	categories, err := h.categoryUC.ListCategories(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Categories retrieved successfully", categories, nil)
}

func (h *TransactionHandler) HandleUpdateCategory(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid category reference", nil)
		return
	}

	var req UpdateCategoryRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	cat, err := h.categoryUC.UpdateCategory(r.Context(), userID, id, usecase.UpdateCategoryRequest{
		Name:           req.Name,
		IconName:       req.IconName,
		ColorHex:       req.ColorHex,
		BgClass:        req.BgClass,
		TextClass:      req.TextClass,
		Classification: req.Classification,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Category updated successfully", cat, nil)
}

func (h *TransactionHandler) HandleDeleteCategory(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid category reference", nil)
		return
	}

	if err := h.categoryUC.DeleteCategory(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Category deleted successfully", nil, nil)
}

// =====================================================================
// Budget Handlers
// =====================================================================

func (h *TransactionHandler) HandleUpsertBudget(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req UpsertBudgetRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	budget, err := h.budgetUC.UpsertBudget(r.Context(), userID, usecase.UpsertBudgetRequest{
		CategoryID:     req.CategoryID,
		LimitAmount:    req.LimitAmount,
		Period:         req.Period,
		AlertThreshold: req.AlertThreshold,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Budget envelope saved successfully", budget, nil)
}

func (h *TransactionHandler) HandleListBudgets(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	budgets, err := h.budgetUC.ListBudgets(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Budgets retrieved successfully", budgets, nil)
}

func (h *TransactionHandler) HandleDeleteBudget(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid budget reference", nil)
		return
	}

	if err := h.budgetUC.DeleteBudget(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Budget deleted successfully", nil, nil)
}

// =====================================================================
// Analytics Handlers
// =====================================================================

func (h *TransactionHandler) parseDateRange(r *http.Request) (time.Time, time.Time) {
	q := r.URL.Query()
	var start, end time.Time
	if s := q.Get("start_date"); s != "" {
		start, _ = time.Parse(time.RFC3339, s)
	}
	if e := q.Get("end_date"); e != "" {
		end, _ = time.Parse(time.RFC3339, e)
	}
	return start, end
}

func (h *TransactionHandler) HandleGetSummary(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	sum, err := h.analyticsUC.GetSummary(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Financial summary retrieved successfully", sum, nil)
}

func (h *TransactionHandler) HandleGetCashFlow(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	start, end := h.parseDateRange(r)
	pts, err := h.analyticsUC.GetCashFlow(r.Context(), userID, start, end)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Cash flow retrieved successfully", pts, nil)
}

func (h *TransactionHandler) HandleGetCategorySpend(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	start, end := h.parseDateRange(r)
	pts, err := h.analyticsUC.GetCategorySpend(r.Context(), userID, start, end)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Category spend retrieved successfully", pts, nil)
}

func (h *TransactionHandler) HandleGetTopMerchants(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	limit := 5
	if lStr := r.URL.Query().Get("limit"); lStr != "" {
		if l, err := strconv.Atoi(lStr); err == nil && l > 0 {
			limit = l
		}
	}

	start, end := h.parseDateRange(r)
	pts, err := h.analyticsUC.GetTopMerchants(r.Context(), userID, start, end, limit)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Top merchants retrieved successfully", pts, nil)
}

func (h *TransactionHandler) HandleGetDailySpend(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	start, end := h.parseDateRange(r)
	pts, err := h.analyticsUC.GetDailySpend(r.Context(), userID, start, end)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Daily spend retrieved successfully", pts, nil)
}

func (h *TransactionHandler) HandleGetNeedsWants(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	start, end := h.parseDateRange(r)
	rep, err := h.analyticsUC.GetNeedsWants(r.Context(), userID, start, end)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Needs/wants report retrieved successfully", rep, nil)
}

func (h *TransactionHandler) HandleGetVelocity(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	start, end := h.parseDateRange(r)
	rep, err := h.analyticsUC.GetVelocity(r.Context(), userID, start, end)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Spend velocity retrieved successfully", rep, nil)
}

// =====================================================================
// Profile Handlers
// =====================================================================

func (h *TransactionHandler) HandleGetReferenceBootstrap(w http.ResponseWriter, r *http.Request) {
	bundle, err := h.analyticsUC.GetReferenceBootstrap(r.Context())
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	w.Header().Set("Cache-Control", "public, max-age=300")
	response.JSON(w, http.StatusOK, "Reference catalog retrieved successfully", bundle, nil)
}

func (h *TransactionHandler) HandleGetProfile(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	p, err := h.analyticsUC.GetProfile(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "User profile retrieved successfully", p, nil)
}

func (h *TransactionHandler) HandleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req UpdateProfileRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	p, err := h.analyticsUC.UpsertProfile(r.Context(), userID, usecase.UpdateProfileRequest{
		Name:                 req.Name,
		Currency:             req.Currency,
		CurrencySymbol:       req.CurrencySymbol,
		MonthlyIncome:        req.MonthlyIncome,
		PrimaryGoal:          req.PrimaryGoal,
		EmploymentType:       req.EmploymentType,
		SavingsTargetPercent: req.SavingsTargetPercent,
		BudgetStartDay:       req.BudgetStartDay,
		OnboardingCompleted:  req.OnboardingCompleted,
		ThemePreference:      req.ThemePreference,
		PrivacyHideBalances:  req.PrivacyHideBalances,
		NumberingSystem:      req.NumberingSystem,
		DecimalMode:          req.DecimalMode,
		TargetNeedsPercent:   req.TargetNeedsPercent,
		TargetWantsPercent:     req.TargetWantsPercent,
		AutoDetectSms:          req.AutoDetectSms,
		AutoBackupEnabled:      req.AutoBackupEnabled,
		ActivityGroupRecurring: req.ActivityGroupRecurring,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	if req.AutoDetectSms != nil && !*req.AutoDetectSms && h.ingestKeyRepo != nil {
		_ = h.ingestKeyRepo.RevokeByUser(r.Context(), userID)
	}

	response.JSON(w, http.StatusOK, "User profile updated successfully", p, nil)
}

// =====================================================================
// Notification Handlers
// =====================================================================

func (h *TransactionHandler) HandleListNotifications(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	unreadOnly := r.URL.Query().Get("unread_only") == "true"
	limit := 50
	if lStr := r.URL.Query().Get("limit"); lStr != "" {
		if l, err := strconv.Atoi(lStr); err == nil && l > 0 {
			limit = l
		}
	}

	notes, err := h.analyticsUC.ListNotifications(r.Context(), userID, unreadOnly, limit)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Notifications retrieved successfully", notes, nil)
}

func (h *TransactionHandler) HandleCreateNotification(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	var req CreateNotificationRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}
	if strings.TrimSpace(req.Title) == "" || strings.TrimSpace(req.Message) == "" {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidNotification, "Title and message are required", nil)
		return
	}

	note, err := h.analyticsUC.CreateNotification(r.Context(), userID, usecase.CreateNotificationRequest{
		Type:          req.Type,
		Title:         req.Title,
		Message:       req.Message,
		TransactionID: req.TransactionID,
		Metadata:      req.Metadata,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, "Notification created successfully", note, nil)
}

func (h *TransactionHandler) HandleMarkNotificationRead(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid notification reference", nil)
		return
	}

	if err := h.analyticsUC.MarkNotificationAsRead(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Notification marked as read", nil, nil)
}

func (h *TransactionHandler) HandleMarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	if err := h.analyticsUC.MarkAllNotificationsAsRead(r.Context(), userID); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "All notifications marked as read", nil, nil)
}

func (h *TransactionHandler) HandleDeleteNotification(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid notification reference", nil)
		return
	}

	if err := h.analyticsUC.DeleteNotification(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "Notification deleted successfully", nil, nil)
}

func (h *TransactionHandler) HandleClearAllNotifications(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	if err := h.analyticsUC.ClearAllNotifications(r.Context(), userID); err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusOK, "All notifications cleared successfully", nil, nil)
}

func (h *TransactionHandler) HandleRegisterPushToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.pushTokenRepo == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeNotReady, response.MsgServiceNotReady, nil)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4*1024)
	var req RegisterPushTokenRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}
	platform := strings.ToLower(strings.TrimSpace(req.Platform))
	if !notify.IsValidExpoPushToken(req.ExpoPushToken) || (platform != "android" && platform != "ios") {
		h.respondDomainError(w, domain.ErrInvalidPushToken)
		return
	}
	tok := &domain.DevicePushToken{
		UserID:        userID,
		ExpoPushToken: strings.TrimSpace(req.ExpoPushToken),
		Platform:      platform,
	}
	if err := h.pushTokenRepo.Upsert(r.Context(), tok); err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Push token registered successfully", tok, nil)
}

func (h *TransactionHandler) HandleUnregisterPushToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.pushTokenRepo == nil {
		response.JSON(w, http.StatusOK, "Push token removed", nil, nil)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4*1024)
	var req struct {
		ExpoPushToken string `json:"expo_push_token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}
	if err := h.pushTokenRepo.DeleteByToken(r.Context(), userID, strings.TrimSpace(req.ExpoPushToken)); err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Push token removed successfully", nil, nil)
}

// =====================================================================
// SMS Ingest Handler & Scoped Ingest Key Management
// =====================================================================

func (h *TransactionHandler) HandleGetIngestKeyStatus(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.ingestKeyRepo == nil {
		response.JSON(w, http.StatusOK, "Ingest key status fetched", &CreateIngestKeyStatusDTO{Active: false}, nil)
		return
	}
	status, err := h.ingestKeyRepo.GetStatusByUser(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	dto := &CreateIngestKeyStatusDTO{
		Active:     status.Active,
		KeyPrefix:  status.KeyPrefix,
		Platform:   status.Platform,
		LastUsedAt: status.LastUsedAt,
		CreatedAt:  status.CreatedAt,
	}
	response.JSON(w, http.StatusOK, "Ingest key status fetched", dto, nil)
}

func (h *TransactionHandler) HandleCreateIngestKey(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.ingestKeyRepo == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeNotReady, response.MsgServiceNotReady, nil)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4*1024)
	var req CreateIngestKeyRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil && !errors.Is(err, io.EOF) {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}
	rec, rawKey, err := h.ingestKeyRepo.CreateOrRotate(r.Context(), userID, req.Platform)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, "Scoped SMS ingest key generated", CreateIngestKeyResponseDTO{
		IngestKey: rawKey,
		Status: &CreateIngestKeyStatusDTO{
			Active:    true,
			KeyPrefix: rec.KeyPrefix,
			Platform:  rec.Platform,
			CreatedAt: &rec.CreatedAt,
		},
	}, nil)
}

func (h *TransactionHandler) HandleRevokeIngestKey(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.ingestKeyRepo != nil {
		if err := h.ingestKeyRepo.RevokeByUser(r.Context(), userID); err != nil {
			h.respondDomainError(w, err)
			return
		}
	}
	response.JSON(w, http.StatusOK, "Scoped SMS ingest key revoked", nil, nil)
}

func (h *TransactionHandler) HandleIngestSMS(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	var req IngestSmsRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	ts := time.Now().UTC()
	if req.Timestamp != nil && !req.Timestamp.IsZero() {
		ts = *req.Timestamp
	}

	isAutoCapture := authHttp.GetIngestAuthModeFromContext(r.Context()) == authHttp.IngestAuthModeIngestKey ||
		strings.EqualFold(strings.TrimSpace(req.Mode), "auto")

	tx, err := h.smsUC.IngestSMS(r.Context(), userID, usecase.IngestSmsRequest{
		Sender:        req.Sender,
		Body:          req.Body,
		Timestamp:     ts,
		IsAutoCapture: isAutoCapture,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	response.JSON(w, http.StatusCreated, "SMS parsed and transaction recorded successfully", tx, nil)
}

// =====================================================================
// Peer Split Contacts & Settlement Handlers
// =====================================================================

func (h *TransactionHandler) HandleCreateSplitContact(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.splitUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSplitsUnavailable, "Split tracking is currently unavailable", nil)
		return
	}

	var req CreateSplitContactRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	res, err := h.splitUC.CreateContact(r.Context(), userID, usecase.CreateContactRequest{
		Name:              req.Name,
		Phone:             req.Phone,
		IsDefaultFlatmate: req.IsDefaultFlatmate,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, "Split contact created successfully", res, nil)
}

func (h *TransactionHandler) HandleListSplitContacts(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.splitUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSplitsUnavailable, "Split tracking is currently unavailable", nil)
		return
	}

	contacts, err := h.splitUC.ListContacts(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Split contacts retrieved successfully", contacts, nil)
}

func (h *TransactionHandler) HandleUpdateSplitContact(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.splitUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSplitsUnavailable, "Split tracking is currently unavailable", nil)
		return
	}

	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid contact reference", nil)
		return
	}

	var req UpdateSplitContactRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	res, err := h.splitUC.UpdateContact(r.Context(), userID, id, usecase.UpdateContactRequest{
		Name:              req.Name,
		Phone:             req.Phone,
		IsDefaultFlatmate: req.IsDefaultFlatmate,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Split contact updated successfully", res, nil)
}

func (h *TransactionHandler) HandleDeleteSplitContact(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.splitUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSplitsUnavailable, "Split tracking is currently unavailable", nil)
		return
	}

	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid contact reference", nil)
		return
	}

	if err := h.splitUC.DeleteContact(r.Context(), userID, id); err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Split contact deleted successfully", nil, nil)
}

func (h *TransactionHandler) HandleGetContactLedgers(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.splitUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSplitsUnavailable, "Split tracking is currently unavailable", nil)
		return
	}

	ledgers, err := h.splitUC.GetContactLedgers(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Contact ledgers retrieved successfully", ledgers, nil)
}

func (h *TransactionHandler) HandleSettleContact(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.splitUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSplitsUnavailable, "Split tracking is currently unavailable", nil)
		return
	}

	var req SettleContactRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	res, err := h.splitUC.SettleContact(r.Context(), userID, domain.SettleContactRequest{
		ContactID:   req.ContactID,
		AccountID:   req.AccountID,
		CategoryID:  req.CategoryID,
		AmountPaise: req.AmountPaise,
		Notes:       req.Notes,
		SettledAt:   req.SettledAt,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Settlement recorded successfully", res, nil)
}

// =====================================================================
// Support & Data Portability Handlers
// =====================================================================

func (h *TransactionHandler) HandleSubmitBugReport(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.complianceUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSupportUnavailable, "Support service is currently unavailable", nil)
		return
	}

	var req SubmitBugReportRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	report, err := h.complianceUC.SubmitBugReport(r.Context(), userID, usecase.SubmitBugReportRequest{
		Title:       req.Title,
		Description: req.Description,
		Screen:      req.Screen,
		AppVersion:  req.AppVersion,
		Platform:    req.Platform,
		Metadata:    req.Metadata,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, "Bug report submitted successfully", report, nil)
}

func (h *TransactionHandler) HandleListBugReports(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.complianceUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeSupportUnavailable, "Support service is currently unavailable", nil)
		return
	}

	reports, err := h.complianceUC.ListBugReports(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Bug reports retrieved successfully", reports, nil)
}

func (h *TransactionHandler) HandleExportBackup(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.complianceUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeExportUnavailable, "Backup export is currently unavailable", nil)
		return
	}

	bundle, err := h.complianceUC.ExportBackup(r.Context(), userID)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Backup exported successfully", bundle, nil)
}

func (h *TransactionHandler) HandleImportBackup(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.complianceUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeImportUnavailable, "Backup import is currently unavailable", nil)
		return
	}

	var bundle domain.ProfileExportBundle
	if err := json.NewDecoder(r.Body).Decode(&bundle); err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidJSON, "Invalid backup file format", nil)
		return
	}

	res, err := h.complianceUC.ImportBackup(r.Context(), userID, bundle)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Backup imported successfully", res, nil)
}

// =====================================================================
// Bank-Grade Financial Statement Export Handlers (.xlsx / .pdf)
// =====================================================================

func parseExportDTOToUseCaseRequest(dto ReportExportRequestDTO) usecase.ReportExportRequest {
	req := usecase.ReportExportRequest{
		Format:             export.ReportFormat(strings.ToLower(strings.TrimSpace(dto.Format))),
		StartDate:          dto.StartDate,
		EndDate:            dto.EndDate,
		CategoryIDs:        dto.CategoryIDs,
		AccountID:          dto.AccountID,
		SearchQuery:        dto.SearchQuery,
		IncludeSplits:      dto.IncludeSplits,
		MaskAccountNumbers: dto.MaskAccountNumbers,
	}
	if dto.Type != nil && strings.TrimSpace(*dto.Type) != "" {
		t := domain.TransactionType(strings.ToUpper(strings.TrimSpace(*dto.Type)))
		req.Type = &t
	}
	if dto.Source != nil && strings.TrimSpace(*dto.Source) != "" {
		s := domain.TransactionSource(strings.ToUpper(strings.TrimSpace(*dto.Source)))
		req.Source = &s
	}
	return req
}

func (h *TransactionHandler) HandlePreviewReport(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.reportExportUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeExportUnavailable, "Statement export is currently unavailable", nil)
		return
	}

	var dto ReportExportRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&dto); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	preview, err := h.reportExportUC.PreviewReport(r.Context(), userID, parseExportDTOToUseCaseRequest(dto))
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Statement preview computed successfully", preview, nil)
}

func (h *TransactionHandler) HandleExportReport(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.reportExportUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeExportUnavailable, "Statement export is currently unavailable", nil)
		return
	}

	// Extend per-request write deadline to 30s for larger Excel/PDF generation streams.
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Now().Add(30 * time.Second))

	var dto ReportExportRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&dto); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}

	var fallbackEmail, fallbackMobile string
	if claims, okClaims := authHttp.GetUserClaimsFromContext(r.Context()); okClaims && claims != nil {
		fallbackEmail = claims.Email
		fallbackMobile = claims.Mobile
	}

	result, err := h.reportExportUC.GenerateReport(
		r.Context(),
		userID,
		fallbackEmail,
		fallbackMobile,
		parseExportDTOToUseCaseRequest(dto),
	)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}

	w.Header().Set("Content-Type", result.ContentType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, result.Filename))
	w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, private")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Export-Row-Count", strconv.Itoa(result.RowCount))
	w.Header().Set("Content-Length", strconv.Itoa(len(result.Bytes)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(result.Bytes)
}

// =====================================================================
// Recurring Series & Cumulative Groups Handlers
// =====================================================================

func parseRecurringTZOffset(r *http.Request) int {
	tzMins := 330
	if tzStr := r.URL.Query().Get("tz_offset"); tzStr != "" {
		if tz, err := strconv.Atoi(tzStr); err == nil && tz >= -720 && tz <= 840 {
			tzMins = tz
		}
	}
	return tzMins
}

func (h *TransactionHandler) HandleListRecurringSeries(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.recurringUC == nil {
		response.JSON(w, http.StatusOK, "Recurring series retrieved successfully", []domain.RecurringSeriesWithStats{}, nil)
		return
	}
	includeArchived := r.URL.Query().Get("include_archived") == "true" || r.URL.Query().Get("include_archived") == "1"
	items, err := h.recurringUC.ListSeries(r.Context(), userID, parseRecurringTZOffset(r), includeArchived)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	if items == nil {
		items = []domain.RecurringSeriesWithStats{}
	}
	response.JSON(w, http.StatusOK, "Recurring series retrieved successfully", items, nil)
}

func (h *TransactionHandler) HandleCreateRecurringSeries(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.recurringUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeRecurringUnavailable, "Recurring series feature is unavailable", nil)
		return
	}
	var dto CreateRecurringSeriesRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&dto); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}
	detail, err := h.recurringUC.CreateSeries(r.Context(), userID, usecase.CreateRecurringSeriesRequest{
		Title:             dto.Title,
		SeriesKind:        dto.SeriesKind,
		Type:              dto.Type,
		DefaultCategoryID: dto.DefaultCategoryID,
		DefaultAccountID:  dto.DefaultAccountID,
		ReferenceAmount:   dto.ReferenceAmount,
		MatchKeywords:     dto.MatchKeywords,
		GroupInFeed:       dto.GroupInFeed,
		Frequency:         dto.Frequency,
		DayOfMonth:        dto.DayOfMonth,
		NextDueDate:       dto.NextDueDate,
		RemindWhenDue:     dto.RemindWhenDue,
		AutoBackfill:      dto.AutoBackfill,
		TZOffsetMinutes:   parseRecurringTZOffset(r),
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusCreated, "Recurring series created successfully", detail, nil)
}

func (h *TransactionHandler) HandleGetRecurringSeries(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.recurringUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeRecurringUnavailable, "Recurring series feature is unavailable", nil)
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid series reference", nil)
		return
	}
	detail, err := h.recurringUC.GetSeriesDetail(r.Context(), userID, id, parseRecurringTZOffset(r))
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Recurring series retrieved successfully", detail, nil)
}

func (h *TransactionHandler) HandleUpdateRecurringSeries(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.recurringUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeRecurringUnavailable, "Recurring series feature is unavailable", nil)
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid series reference", nil)
		return
	}
	var dto UpdateRecurringSeriesRequestDTO
	if err := json.NewDecoder(r.Body).Decode(&dto); err != nil {
		response.InvalidJSON(w, response.CodeInvalidJSON)
		return
	}
	req := usecase.UpdateRecurringSeriesRequest{
		Title:             dto.Title,
		SeriesKind:        dto.SeriesKind,
		Type:              dto.Type,
		DefaultCategoryID: dto.DefaultCategoryID,
		ClearCategory:     dto.ClearCategory,
		DefaultAccountID:  dto.DefaultAccountID,
		ClearAccount:      dto.ClearAccount,
		ReferenceAmount:   dto.ReferenceAmount,
		ClearRefAmount:    dto.ClearRefAmount,
		GroupInFeed:       dto.GroupInFeed,
		Frequency:         dto.Frequency,
		DayOfMonth:        dto.DayOfMonth,
		NextDueDate:       dto.NextDueDate,
		RemindWhenDue:     dto.RemindWhenDue,
		Status:            dto.Status,
		TZOffsetMinutes:   parseRecurringTZOffset(r),
	}
	if dto.MatchKeywords != nil {
		req.MatchKeywords = *dto.MatchKeywords
		req.HasMatchKeywords = true
	}
	detail, err := h.recurringUC.UpdateSeries(r.Context(), userID, id, req)
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Recurring series updated successfully", detail, nil)
}

func (h *TransactionHandler) HandleDeleteRecurringSeries(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.recurringUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeRecurringUnavailable, "Recurring series feature is unavailable", nil)
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid series reference", nil)
		return
	}
	hardDelete := r.URL.Query().Get("hard") == "true" || r.URL.Query().Get("hard") == "1"
	if err := h.recurringUC.DeleteSeries(r.Context(), userID, id, hardDelete); err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Recurring series deleted successfully", nil, nil)
}

func (h *TransactionHandler) HandleBackfillRecurringSeries(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.recurringUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeRecurringUnavailable, "Recurring series feature is unavailable", nil)
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid series reference", nil)
		return
	}
	res, err := h.recurringUC.BackfillSeries(r.Context(), userID, id, parseRecurringTZOffset(r))
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Matching past transactions linked", res, nil)
}

func (h *TransactionHandler) HandleParseStatement(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.getUserID(r)
	if !ok {
		response.Unauthorized(w)
		return
	}
	if h.statementImportUC == nil {
		response.Error(w, http.StatusServiceUnavailable, response.CodeStatementImportUnavailable, "Statement upload parser is unavailable", nil)
		return
	}

	// Cap total multipart HTTP body slightly above 5 MB so form metadata fits while ensuring
	// ParseMultipartForm's in-memory threshold exceeds MaxBytesReader (zero disk temp files).
	const multipartEnvelopeLimit = importer.MaxUploadBytes + 128*1024
	r.Body = http.MaxBytesReader(w, r.Body, multipartEnvelopeLimit)
	if err := r.ParseMultipartForm(multipartEnvelopeLimit + 128*1024); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			response.Error(w, http.StatusRequestEntityTooLarge, response.CodeStatementTooLarge, importer.ErrFileTooLarge.Error(), nil)
			return
		}
		response.Error(w, http.StatusBadRequest, response.CodeInvalidMultipart, "Expected multipart/form-data upload with a statement file", nil)
		return
	}
	if r.MultipartForm != nil {
		defer func() {
			_ = r.MultipartForm.RemoveAll()
		}()
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeMissingFile, "Please choose an Excel (.xlsx/.xls) or CSV statement file", nil)
		return
	}
	defer file.Close()

	if header != nil && header.Size > importer.MaxUploadBytes {
		response.Error(w, http.StatusRequestEntityTooLarge, response.CodeStatementTooLarge, importer.ErrFileTooLarge.Error(), nil)
		return
	}

	rawBytes, err := io.ReadAll(io.LimitReader(file, importer.MaxUploadBytes+1))
	if err != nil {
		response.Error(w, http.StatusBadRequest, response.CodeFileReadFailed, "Could not read uploaded statement stream", nil)
		return
	}
	if len(rawBytes) > importer.MaxUploadBytes {
		response.Error(w, http.StatusRequestEntityTooLarge, response.CodeStatementTooLarge, importer.ErrFileTooLarge.Error(), nil)
		return
	}

	var accountID *uuid.UUID
	if rawAccID := strings.TrimSpace(r.FormValue("account_id")); rawAccID != "" {
		parsedAccID, parseErr := uuid.Parse(rawAccID)
		if parseErr != nil {
			response.Error(w, http.StatusBadRequest, response.CodeInvalidUUID, "Invalid account identifier", nil)
			return
		}
		accountID = &parsedAccID
	}

	preset := strings.TrimSpace(r.FormValue("preset"))
	if preset == "" {
		preset = "AUTO"
	}
	sheetName := strings.TrimSpace(r.FormValue("sheet_name"))

	var customMapping *importer.ColumnMapping
	if rawMapping := strings.TrimSpace(r.FormValue("custom_mapping")); rawMapping != "" {
		var m importer.ColumnMapping
		if decErr := json.Unmarshal([]byte(rawMapping), &m); decErr != nil {
			response.Error(w, http.StatusBadRequest, response.CodeInvalidCustomMapping, "Invalid custom column mapping JSON", nil)
			return
		}
		if m.DateIndex < 0 || m.NarrationIndex < 0 || m.DebitIndex < -1 || m.CreditIndex < -1 ||
			(m.AmountIndex != nil && *m.AmountIndex < -1) ||
			(m.DrCrIndex != nil && *m.DrCrIndex < -1) ||
			(m.RefIndex != nil && *m.RefIndex < -1) {
			response.Error(w, http.StatusUnprocessableEntity, response.CodeInvalidCustomMapping, "Column indexes must be non-negative", nil)
			return
		}
		customMapping = &m
	}

	res, err := h.statementImportUC.ParseStatement(r.Context(), userID, usecase.ParseStatementRequest{
		RawBytes:      rawBytes,
		AccountID:     accountID,
		Preset:        preset,
		SheetName:     sheetName,
		CustomMapping: customMapping,
	})
	if err != nil {
		h.respondDomainError(w, err)
		return
	}
	response.JSON(w, http.StatusOK, "Statement parsed successfully", res, nil)
}
