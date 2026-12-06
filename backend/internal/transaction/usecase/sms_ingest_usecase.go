package usecase

import (
	"context"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
)

type IngestSmsRequest struct {
	Sender    string    `json:"sender"`
	Body      string    `json:"body"`
	Timestamp time.Time `json:"timestamp"`
}

type SmsIngestUseCase struct {
	txRepo        domain.TransactionRepository
	accountRepo   domain.AccountRepository
	categoryRepo  domain.CategoryRepository
	recurringRepo domain.RecurringRepository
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

var (
	nonTxOtpRegex     = regexp.MustCompile(`(?i)\b(otp|one\s*time\s*password|verification\s*code|cvv|do\s+not\s+share)\b`)
	nonTxDueRegex     = regexp.MustCompile(`(?i)\b(bill\s+due|payment\s+due|due\s+on|minimum\s+due|total\s+due|will\s+be\s+debited|auto\s*-?\s*pay\s+reminder|upcoming\s+mandate|collect\s+request)\b`)
	nonTxFailedRegex  = regexp.MustCompile(`(?i)\b(failed|declined|unsuccessful|could\s+not\s+be\s+processed|insufficient\s+(funds|balance)|rejected)\b`)
	refundSmsRegex    = regexp.MustCompile(`(?i)\b(refund|refunded|reversal|reversed|chargeback)\b`)
	ccBillSmsRegex    = regexp.MustCompile(`(?i)\b(cred|credit\s*card\s*(bill|payment)|cc\s*(bill|payment)|card\s*bill|payment\s+(of\s+.*?\s+)?received\s+(on|towards)\s+.*?card)\b`)
	atmWithdrawRegex  = regexp.MustCompile(`(?i)\b(atm|cash\s*wdl|cash\s*withdrawal|withdrawn\s+at)\b`)
	selfTransferRegex = regexp.MustCompile(`(?i)\b(self\s*transfer|own\s*account|upi\s*lite|wallet\s*load)\b`)

	amountRegex   = regexp.MustCompile(`(?i)(?:Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)`)
	debitRegex    = regexp.MustCompile(`(?i)\b(debited|spent|paid|withdrawn|sent|deducted)\b`)
	creditRegex   = regexp.MustCompile(`(?i)\b(credited|received|deposited|refunded|refund|added)\b`)
	maskRegex     = regexp.MustCompile(`(?i)(?:a/c|account|card|ending)\s*(?:no\.?)?\s*[\*xX]*([0-9]{4})`)
	refRegex      = regexp.MustCompile(`(?i)(?:ref(?:erence)?|upi\s*ref|rrn|txn(?:\s*id)?)[/:\s#-]*([a-zA-Z0-9]{4,})`)
	merchantRegex = regexp.MustCompile(`(?i)(?:to|at|towards|for|from)\s+([A-Za-z0-9\s\.\-_]{2,30}?)(?:\s+(?:on|ref|via|val|avl|bal|credited|debited)|$)`)
)

func (uc *SmsIngestUseCase) IngestSMS(ctx context.Context, userID uuid.UUID, req IngestSmsRequest) (*domain.Transaction, error) {
	text := req.Body
	if strings.TrimSpace(text) == "" {
		return nil, domain.ErrInvalidSmsPayload
	}

	// 0. Guard against non-transaction alerts (OTPs, reminders, declined attempts unless refund)
	if nonTxOtpRegex.MatchString(text) || nonTxDueRegex.MatchString(text) {
		return nil, domain.ErrInvalidSmsPayload
	}
	isRefund := refundSmsRegex.MatchString(text)
	if nonTxFailedRegex.MatchString(text) && !isRefund {
		return nil, domain.ErrInvalidSmsPayload
	}

	// 1. Parse Amount
	amtMatches := amountRegex.FindStringSubmatch(text)
	if len(amtMatches) < 2 {
		return nil, domain.ErrInvalidSmsPayload
	}
	cleanAmtStr := strings.ReplaceAll(amtMatches[1], ",", "")
	floatAmt, err := strconv.ParseFloat(cleanAmtStr, 64)
	if err != nil || floatAmt <= 0 {
		return nil, domain.ErrInvalidAmount
	}
	intAmount := domain.IntegerMoney(floatAmt*100.0 + 0.5)

	// 2. Parse Transaction Type (Credit Card bill payment / ATM / Self-transfer -> TRANSFER)
	txType := domain.TypeExpense
	isCreditMsg := creditRegex.MatchString(text) && !debitRegex.MatchString(text)
	isCcBill := ccBillSmsRegex.MatchString(text)
	isAtm := !isCreditMsg && atmWithdrawRegex.MatchString(text)
	isSelfXfer := selfTransferRegex.MatchString(text)

	if isCcBill || isAtm || isSelfXfer {
		txType = domain.TypeTransfer
	} else if isCreditMsg || isRefund {
		txType = domain.TypeIncome
	}

	// 3. Parse Reference ID for Deduplication
	var smsRef *string
	refMatches := refRegex.FindStringSubmatch(text)
	if len(refMatches) >= 2 {
		ref := strings.TrimSpace(refMatches[1])
		smsRef = &ref
		exists, _ := uc.txRepo.ExistsBySmsRef(ctx, userID, ref)
		if exists {
			return nil, domain.ErrDuplicateSms
		}
	}

	// 4. Resolve Account
	var targetAccount *domain.Account
	maskMatches := maskRegex.FindStringSubmatch(text)
	if len(maskMatches) >= 2 {
		mask := maskMatches[1]
		acc, err := uc.accountRepo.GetByMask(ctx, userID, mask)
		if err == nil && acc != nil {
			targetAccount = acc
		}
	}

	if targetAccount == nil {
		accounts, err := uc.accountRepo.List(ctx, userID)
		if err != nil || len(accounts) == 0 {
			// Create a default Primary Account if none exists
			now := time.Now().UTC()
			defaultColor := "#10b981"
			defaultAcc := &domain.Account{
				ID:             uuid.New(),
				UserID:         userID,
				Name:           "Primary Bank",
				Type:           domain.AccountSavings,
				CurrentBalance: 0,
				Currency:       "INR",
				Color:          &defaultColor,
				IsActive:       true,
				CreatedAt:      now,
				UpdatedAt:      now,
			}
			_ = uc.accountRepo.Create(ctx, defaultAcc)
			targetAccount = defaultAcc
		} else {
			targetAccount = &accounts[0]
		}
	}

	// 5. Parse Merchant Name
	merchantName := "Unknown Merchant"
	mMatches := merchantRegex.FindStringSubmatch(text)
	if len(mMatches) >= 2 {
		cleanM := strings.TrimSpace(mMatches[1])
		if len(cleanM) > 0 {
			merchantName = cleanM
		}
	}

	// 6. Map Category based on Merchant Keywords
	categoryID := uc.inferCategory(merchantName, txType, isRefund)

	var destAccountID *uuid.UUID
	if txType == domain.TypeTransfer {
		allAccounts, _ := uc.accountRepo.List(ctx, userID)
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

	txDate := req.Timestamp
	if txDate.IsZero() {
		txDate = time.Now().UTC()
	}

	rawText := req.Body
	now := time.Now().UTC()
	var recSeriesID *uuid.UUID
	if uc.recurringRepo != nil && !isRefund {
		catCopy := categoryID
		if matchedID, mErr := uc.recurringRepo.FindAutoMatchSeriesID(ctx, userID, txType, merchantName, rawText, &catCopy); mErr == nil && matchedID != nil {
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
		Notes:                ptr(fmt.Sprintf("Auto-parsed from SMS sender %s", req.Sender)),
		RawSmsText:           &rawText,
		SmsReferenceID:       smsRef,
		RecurringSeriesID:    recSeriesID,
		CreatedAt:            now,
		UpdatedAt:            now,
	}

	// Update account balance safely for EXPENSE, INCOME, and TRANSFER movements
	sourceDelta := tx.Amount
	if tx.Type == domain.TypeExpense || (tx.Type == domain.TypeTransfer && !isCreditMsg) {
		sourceDelta = -tx.Amount
	}
	_ = uc.accountRepo.UpdateBalance(ctx, targetAccount.ID, sourceDelta)
	if tx.Type == domain.TypeTransfer && destAccountID != nil && !isCreditMsg {
		_ = uc.accountRepo.UpdateBalance(ctx, *destAccountID, tx.Amount)
	}

	if err := uc.txRepo.Create(ctx, tx); err != nil {
		// Rollback balance on error
		_ = uc.accountRepo.UpdateBalance(ctx, targetAccount.ID, -sourceDelta)
		if tx.Type == domain.TypeTransfer && destAccountID != nil && !isCreditMsg {
			_ = uc.accountRepo.UpdateBalance(ctx, *destAccountID, -tx.Amount)
		}
		return nil, err
	}

	return tx, nil
}

func (uc *SmsIngestUseCase) inferCategory(merchant string, txType domain.TransactionType, isRefund bool) uuid.UUID {
	m := strings.ToLower(merchant)

	if txType == domain.TypeTransfer || isRefund {
		return repository.CatOtherID
	}

	if txType == domain.TypeIncome {
		if strings.Contains(m, "salary") || strings.Contains(m, "payroll") {
			return repository.CatSalaryID
		}
		return repository.CatFreelanceID
	}

	switch {
	case strings.Contains(m, "swiggy") || strings.Contains(m, "zomato") || strings.Contains(m, "starbucks") || strings.Contains(m, "mcdonald") || strings.Contains(m, "restaurant") || strings.Contains(m, "cafe"):
		return repository.CatDiningID
	case strings.Contains(m, "blinkit") || strings.Contains(m, "zepto") || strings.Contains(m, "instamart") || strings.Contains(m, "grocery") || strings.Contains(m, "dmart") || strings.Contains(m, "supermarket"):
		return repository.CatGroceriesID
	case strings.Contains(m, "uber") || strings.Contains(m, "ola") || strings.Contains(m, "petrol") || strings.Contains(m, "fuel") || strings.Contains(m, "hpcl") || strings.Contains(m, "bpcl") || strings.Contains(m, "metro"):
		return repository.CatFuelID
	case strings.Contains(m, "electricity") || strings.Contains(m, "bescom") || strings.Contains(m, "airtel") || strings.Contains(m, "jio") || strings.Contains(m, "broadband") || strings.Contains(m, "bill") || strings.Contains(m, "rent"):
		return repository.CatBillsID
	case strings.Contains(m, "netflix") || strings.Contains(m, "hotstar") || strings.Contains(m, "prime") || strings.Contains(m, "cinema") || strings.Contains(m, "pvr") || strings.Contains(m, "bookmyshow"):
		return repository.CatEntertainmentID
	case strings.Contains(m, "amazon") || strings.Contains(m, "flipkart") || strings.Contains(m, "myntra") || strings.Contains(m, "zara") || strings.Contains(m, "nykaa"):
		return repository.CatShoppingID
	default:
		return repository.CatOtherID
	}
}

func ptr(s string) *string {
	return &s
}
