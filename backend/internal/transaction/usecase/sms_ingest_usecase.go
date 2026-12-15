package usecase

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/export"
)

type IngestSmsRequest struct {
	Sender        string    `json:"sender"`
	Body          string    `json:"body"`
	Timestamp     time.Time `json:"timestamp"`
	IsAutoCapture bool      `json:"-"`
}

type SmsIngestUseCase struct {
	txRepo        domain.TransactionRepository
	accountRepo   domain.AccountRepository
	categoryRepo  domain.CategoryRepository
	recurringRepo domain.RecurringRepository
	profileRepo   domain.ProfileRepository
	budgetRepo    domain.BudgetRepository
	notifRepo     domain.NotificationRepository
	uow           domain.UnitOfWork
}

func NewSmsIngestUseCase(
	txRepo domain.TransactionRepository,
	accountRepo domain.AccountRepository,
	categoryRepo domain.CategoryRepository,
) *SmsIngestUseCase {
	return &SmsIngestUseCase{
		txRepo:       txRepo,
		accountRepo:  accountRepo,
		categoryRepo: categoryRepo,
	}
}

func (uc *SmsIngestUseCase) SetRecurringRepository(repo domain.RecurringRepository) {
	uc.recurringRepo = repo
}

func (uc *SmsIngestUseCase) SetUnitOfWork(uow domain.UnitOfWork) {
	uc.uow = uow
}

func (uc *SmsIngestUseCase) SetProfileRepository(repo domain.ProfileRepository) {
	uc.profileRepo = repo
}

func (uc *SmsIngestUseCase) SetBudgetRepository(repo domain.BudgetRepository) {
	uc.budgetRepo = repo
}

func (uc *SmsIngestUseCase) SetNotificationRepository(repo domain.NotificationRepository) {
	uc.notifRepo = repo
}

const maxSmsBodyChars = 2000

var (
	nonTxOtpRegex     = regexp.MustCompile(`(?i)\b(otp|one\s*time\s*password|verification\s*code|cvv|do\s+not\s+share)\b`)
	nonTxDueRegex     = regexp.MustCompile(`(?i)\b(bill\s+due|payment\s+due|due\s+on|minimum\s+due|total\s+due|will\s+be\s+debited|auto\s*-?\s*pay\s+reminder|upcoming\s+mandate|collect\s+request)\b`)
	nonTxFailedRegex  = regexp.MustCompile(`(?i)\b(failed|declined|unsuccessful|could\s+not\s+be\s+processed|insufficient\s+(funds|balance)|rejected)\b`)
	refundSmsRegex    = regexp.MustCompile(`(?i)\b(refund|refunded|reversal|reversed|chargeback)\b`)
	ccBillSmsRegex    = regexp.MustCompile(`(?i)\b(cred|credit\s*card\s*(?:bill|payment)|cc\s*(?:bill|payment)|card\s*bill|payment\s+(?:of\s+[^\n]{1,32}\s+)?received\s+(?:on|towards)\s+[^\n]{0,40}card)\b`)
	atmWithdrawRegex  = regexp.MustCompile(`(?i)\b(atm|cash\s*wdl|cash\s*withdrawal|withdrawn\s+at)\b`)
	selfTransferRegex = regexp.MustCompile(`(?i)\b(self\s*transfer|own\s*account|upi\s*lite|wallet\s*load)\b`)

	amountRegex   = regexp.MustCompile(`(?i)(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,4})?)`)
	debitRegex    = regexp.MustCompile(`(?i)\b(debited|spent|paid|withdrawn|sent|deducted)\b`)
	creditRegex   = regexp.MustCompile(`(?i)\b(credited|received|deposited|refunded|refund|added)\b`)
	maskRegex           = regexp.MustCompile(`(?i)(?:a/c|account|card|ending)\s*(?:no\.?)?\s*[\*xX]*([0-9]{4})`)
	refRegex            = regexp.MustCompile(`(?i)(?:ref(?:erence)?|upi\s*ref|rrn|txn(?:\s*id)?)[/:\s#-]*([A-Za-z0-9]{4,40})`)
	debitMerchantRegex  = regexp.MustCompile(`(?i)\b(?:to|at|towards|for|vpa)\s+([A-Za-z0-9=+\-@\t][^\n]{1,40}?)(?:\s+(?:on|ref|via|val|avl|bal|credited|debited|from)\b|$)`)
	creditMerchantRegex = regexp.MustCompile(`(?i)\b(?:from|by|at)\s+([A-Za-z0-9=+\-@\t][^\n]{1,40}?)(?:\s+(?:on|ref|via|val|avl|bal|credited|debited|to)\b|$)`)
	merchantRegex       = regexp.MustCompile(`(?i)(?:to|at|towards|for|from)\s+([A-Za-z0-9=+\-@\t][^\n]{1,40}?)(?:\s+(?:on|ref|via|val|avl|bal|credited|debited)\b|$)`)
	accountPhraseRegex  = regexp.MustCompile(`(?i)^(?:bank\s+)?(?:a/c|account|card|xx|your\s+a/c)\b`)
)

func extractMerchantName(text string, isCreditMsg bool) string {
	order := []*regexp.Regexp{debitMerchantRegex, creditMerchantRegex, merchantRegex}
	if isCreditMsg {
		order = []*regexp.Regexp{creditMerchantRegex, debitMerchantRegex, merchantRegex}
	}
	for _, rx := range order {
		for _, m := range rx.FindAllStringSubmatch(text, -1) {
			if len(m) < 2 {
				continue
			}
			candidate := strings.TrimSpace(m[1])
			if candidate == "" || accountPhraseRegex.MatchString(candidate) {
				continue
			}
			if cleanM := export.SanitizeExcelText(candidate, 60); cleanM != "" {
				return cleanM
			}
		}
	}
	return "Unknown Merchant"
}

func (uc *SmsIngestUseCase) resolveScopeRepos(scope domain.TxScope) (
	domain.TransactionRepository,
	domain.AccountRepository,
	domain.CategoryRepository,
	domain.BudgetRepository,
	domain.ProfileRepository,
	domain.NotificationRepository,
	domain.RecurringRepository,
) {
	txR := uc.txRepo
	if scope.TransactionRepo != nil {
		txR = scope.TransactionRepo
	}
	accR := uc.accountRepo
	if scope.AccountRepo != nil {
		accR = scope.AccountRepo
	}
	catR := uc.categoryRepo
	if scope.CategoryRepo != nil {
		catR = scope.CategoryRepo
	}
	budR := uc.budgetRepo
	if scope.BudgetRepo != nil {
		budR = scope.BudgetRepo
	}
	profR := uc.profileRepo
	if scope.ProfileRepo != nil {
		profR = scope.ProfileRepo
	}
	notR := uc.notifRepo
	if scope.NotificationRepo != nil {
		notR = scope.NotificationRepo
	}
	recR := uc.recurringRepo
	if scope.RecurringRepo != nil {
		recR = scope.RecurringRepo
	}
	return txR, accR, catR, budR, profR, notR, recR
}

func (uc *SmsIngestUseCase) withScope(ctx context.Context, fn func(scope domain.TxScope) error) error {
	if uc.uow != nil {
		return uc.uow.WithinTransaction(ctx, fn)
	}
	return fn(domain.TxScope{
		TransactionRepo:  uc.txRepo,
		AccountRepo:      uc.accountRepo,
		CategoryRepo:     uc.categoryRepo,
		BudgetRepo:       uc.budgetRepo,
		ProfileRepo:      uc.profileRepo,
		NotificationRepo: uc.notifRepo,
		RecurringRepo:    uc.recurringRepo,
	})
}

func (uc *SmsIngestUseCase) IngestSMS(ctx context.Context, userID uuid.UUID, req IngestSmsRequest) (*domain.Transaction, error) {
	text := req.Body
	if strings.TrimSpace(text) == "" || len(text) > maxSmsBodyChars {
		return nil, domain.ErrInvalidSmsPayload
	}

	// Enforce explicit user toggle when called from background worker / Shortcuts auto-capture.
	if req.IsAutoCapture && uc.profileRepo != nil {
		profile, pErr := uc.profileRepo.GetByUserID(ctx, userID)
		if pErr != nil {
			return nil, fmt.Errorf("check profile auto_detect_sms setting: %w", pErr)
		}
		if profile != nil && !profile.AutoDetectSms {
			return nil, domain.ErrSmsAutoDetectDisabled
		}
	}

	// 0. Guard against non-transaction alerts (OTPs, reminders, declined attempts unless refund)
	if nonTxOtpRegex.MatchString(text) || nonTxDueRegex.MatchString(text) {
		return nil, domain.ErrInvalidSmsPayload
	}
	isRefund := refundSmsRegex.MatchString(text)
	if nonTxFailedRegex.MatchString(text) && !isRefund {
		return nil, domain.ErrInvalidSmsPayload
	}

	// 1. Parse Amount safely in minor units (integer paise)
	amtMatches := amountRegex.FindStringSubmatch(text)
	if len(amtMatches) < 2 {
		return nil, domain.ErrInvalidSmsPayload
	}
	intAmount, amtErr := parseDecimalRupeesToPaise(amtMatches[1])
	if amtErr != nil || intAmount <= 0 {
		return nil, domain.ErrInvalidAmount
	}

	// 2. Parse Transaction Type (Credit Card bill payment / ATM / Self-transfer -> TRANSFER)
	txType := domain.TypeExpense
	hasCredit := creditRegex.MatchString(text)
	hasDebit := debitRegex.MatchString(text)
	isCreditMsg := hasCredit && (!hasDebit || isRefund)
	isCcBill := ccBillSmsRegex.MatchString(text)
	isAtm := !isCreditMsg && atmWithdrawRegex.MatchString(text)
	isSelfXfer := selfTransferRegex.MatchString(text)

	if isCcBill || isAtm || isSelfXfer {
		txType = domain.TypeTransfer
	} else if isCreditMsg || isRefund {
		txType = domain.TypeIncome
	}

	// 3. Parse Reference ID
	var smsRef *string
	if refMatches := refRegex.FindStringSubmatch(text); len(refMatches) >= 2 {
		ref := strings.TrimSpace(refMatches[1])
		if len(ref) >= 4 && !regexp.MustCompile(`^[A-Za-z]{4}$`).MatchString(ref) {
			smsRef = &ref
		}
	}

	// 4. Parse & Sanitize Merchant Name (defends against CWE-1236)
	merchantName := extractMerchantName(text, isCreditMsg)

	// 5. Map Category
	categoryID := uc.inferCategory(merchantName, txType, isRefund)
	isSalaryCredit := txType == domain.TypeIncome && categoryID == domain.CatSalaryID

	txDate := req.Timestamp
	if txDate.IsZero() {
		txDate = time.Now().UTC()
	}

	senderClean := export.SanitizeExcelText(strings.TrimSpace(req.Sender), 40)
	if senderClean == "" {
		senderClean = "SMS-CAPTURE"
	}

	var maskMatch string
	if maskMatches := maskRegex.FindStringSubmatch(text); len(maskMatches) >= 2 {
		maskMatch = maskMatches[1]
	}

	var createdTx *domain.Transaction
	err := uc.withScope(ctx, func(scope domain.TxScope) error {
		txR, accR, catR, budR, _, notR, recR := uc.resolveScopeRepos(scope)

		if smsRef != nil {
			exists, err := txR.ExistsBySmsRef(ctx, userID, *smsRef)
			if err != nil {
				return fmt.Errorf("check duplicate sms ref: %w", err)
			}
			if exists {
				return domain.ErrDuplicateSms
			}
		}

		var targetAccount *domain.Account
		var createdAccount *domain.Account
		if maskMatch != "" {
			acc, err := accR.GetByMask(ctx, userID, maskMatch)
			if err != nil && !errors.Is(err, domain.ErrAccountNotFound) {
				return fmt.Errorf("lookup account by mask: %w", err)
			}
			if err == nil && acc != nil {
				targetAccount = acc
			}
		}

		if targetAccount == nil {
			accounts, err := accR.List(ctx, userID)
			if err != nil {
				return fmt.Errorf("list accounts for sms ingest: %w", err)
			}
			if len(accounts) == 0 {
				now := time.Now().UTC()
				defaultColor := "#10b981"
				accType := domain.AccountSavings
				accName := "Primary Bank"
				var maskPtr *string
				if maskMatch != "" {
					mCopy := maskMatch
					maskPtr = &mCopy
					if strings.Contains(strings.ToLower(text), "credit card") || strings.Contains(strings.ToLower(text), "card ending") {
						accType = domain.AccountCreditCard
						accName = "Credit Card"
					}
				}
				defaultAcc := &domain.Account{
					ID:                  uuid.New(),
					UserID:              userID,
					Name:                accName,
					Type:                accType,
					MaskNumber:          maskPtr,
					CurrentBalance:      0,
					Currency:            "INR",
					Color:               &defaultColor,
					IsBalanceCalibrated: true,
					IsActive:            true,
					CreatedAt:           now,
					UpdatedAt:           now,
				}
				if err := accR.Create(ctx, defaultAcc); err != nil {
					return fmt.Errorf("create default account: %w", err)
				}
				targetAccount = defaultAcc
				createdAccount = defaultAcc
			} else {
				targetAccount = &accounts[0]
			}
		}

		var destAccountID *uuid.UUID
		if txType == domain.TypeTransfer {
			allAccounts, err := accR.List(ctx, userID)
			if err != nil {
				return fmt.Errorf("list transfer destinations: %w", err)
			}
			for _, a := range allAccounts {
				if a.ID == targetAccount.ID || !a.IsActive {
					continue
				}
				if isCcBill && a.Type == domain.AccountCreditCard {
					id := a.ID
					destAccountID = &id
					break
				}
				if isAtm && a.Type == domain.AccountCash {
					id := a.ID
					destAccountID = &id
					break
				}
			}
		}

		rawText := req.Body
		now := time.Now().UTC()
		var recSeriesID *uuid.UUID
		if recR != nil && !isRefund {
			catCopy := categoryID
			if matchedID, mErr := recR.FindAutoMatchSeriesID(ctx, userID, txType, merchantName, rawText, &catCopy); mErr == nil && matchedID != nil {
				recSeriesID = matchedID
			}
		}

		tx := &domain.Transaction{
			ID:                   uuid.New(),
			UserID:               userID,
			AccountID:            targetAccount.ID,
			DestinationAccountID: destAccountID,
			CategoryID:           categoryID,
			Type:                 txType,
			Amount:               intAmount,
			Currency:             targetAccount.Currency,
			MerchantName:         merchantName,
			Date:                 txDate,
			Source:               domain.SourceAutoSMS,
			Notes:                ptr(fmt.Sprintf("Auto-parsed from SMS sender %s", senderClean)),
			RawSmsText:           &rawText,
			SmsReferenceID:       smsRef,
			RecurringSeriesID:    recSeriesID,
			CreatedAt:            now,
			UpdatedAt:            now,
		}

		if err := txR.Create(ctx, tx); err != nil {
			return err
		}

		sourceDelta := tx.Amount
		if tx.Type == domain.TypeExpense || (tx.Type == domain.TypeTransfer && !isCreditMsg) {
			sourceDelta = -tx.Amount
		}
		if err := accR.UpdateBalance(ctx, targetAccount.ID, sourceDelta); err != nil {
			return fmt.Errorf("update source balance: %w", err)
		}
		if tx.Type == domain.TypeTransfer && destAccountID != nil && !isCreditMsg {
			if err := accR.UpdateBalance(ctx, *destAccountID, tx.Amount); err != nil {
				return fmt.Errorf("update destination balance: %w", err)
			}
		}

		if err := emitSmsTransactionNotifications(ctx, userID, tx, createdAccount, isSalaryCredit, notR); err != nil {
			return fmt.Errorf("emit sms notification: %w", err)
		}

		if tx.Type == domain.TypeExpense {
			if err := checkAndEmitBudgetAlerts(ctx, userID, tx.CategoryID, tx.Date, &tx.ID, txR, budR, catR, notR); err != nil {
				return fmt.Errorf("check budget alerts: %w", err)
			}
		}

		createdTx = tx
		return nil
	})
	if err != nil {
		return nil, err
	}
	return createdTx, nil
}

func (uc *SmsIngestUseCase) inferCategory(merchant string, txType domain.TransactionType, isRefund bool) uuid.UUID {
	m := strings.ToLower(merchant)

	if txType == domain.TypeTransfer || isRefund {
		return domain.CatOtherID
	}

	if txType == domain.TypeIncome {
		if strings.Contains(m, "salary") || strings.Contains(m, "payroll") {
			return domain.CatSalaryID
		}
		return domain.CatFreelanceID
	}

	switch {
	case strings.Contains(m, "swiggy") || strings.Contains(m, "zomato") || strings.Contains(m, "starbucks") || strings.Contains(m, "mcdonald") || strings.Contains(m, "restaurant") || strings.Contains(m, "cafe"):
		return domain.CatDiningID
	case strings.Contains(m, "blinkit") || strings.Contains(m, "zepto") || strings.Contains(m, "instamart") || strings.Contains(m, "grocery") || strings.Contains(m, "dmart") || strings.Contains(m, "supermarket"):
		return domain.CatGroceriesID
	case strings.Contains(m, "uber") || strings.Contains(m, "ola") || strings.Contains(m, "petrol") || strings.Contains(m, "fuel") || strings.Contains(m, "hpcl") || strings.Contains(m, "bpcl") || strings.Contains(m, "metro"):
		return domain.CatFuelID
	case strings.Contains(m, "electricity") || strings.Contains(m, "bescom") || strings.Contains(m, "airtel") || strings.Contains(m, "jio") || strings.Contains(m, "broadband") || strings.Contains(m, "bill") || strings.Contains(m, "rent"):
		return domain.CatBillsID
	case strings.Contains(m, "netflix") || strings.Contains(m, "hotstar") || strings.Contains(m, "prime") || strings.Contains(m, "cinema") || strings.Contains(m, "pvr") || strings.Contains(m, "bookmyshow"):
		return domain.CatEntertainmentID
	case strings.Contains(m, "amazon") || strings.Contains(m, "flipkart") || strings.Contains(m, "myntra") || strings.Contains(m, "zara") || strings.Contains(m, "nykaa"):
		return domain.CatShoppingID
	default:
		return domain.CatOtherID
	}
}

func ptr(s string) *string {
	return &s
}
