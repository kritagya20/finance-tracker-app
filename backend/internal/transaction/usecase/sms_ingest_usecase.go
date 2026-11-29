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
	txRepo       domain.TransactionRepository
	accountRepo  domain.AccountRepository
	categoryRepo domain.CategoryRepository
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

var (
	amountRegex   = regexp.MustCompile(`(?i)(?:Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)`)
	debitRegex    = regexp.MustCompile(`(?i)\b(debited|spent|paid|withdrawn|sent|deducted)\b`)
	creditRegex   = regexp.MustCompile(`(?i)\b(credited|received|deposited|refunded|added)\b`)
	maskRegex     = regexp.MustCompile(`(?i)(?:a/c|account|card|ending)\s*(?:no\.?)?\s*[\*xX]*([0-9]{4})`)
	refRegex      = regexp.MustCompile(`(?i)(?:ref(?:erence)?|upi\s*ref|rrn|txn(?:\s*id)?)[/:\s]*([a-zA-Z0-9]+)`)
	merchantRegex = regexp.MustCompile(`(?i)(?:to|at|towards|for)\s+([A-Za-z0-9\s\.\-_]{2,30}?)(?:\s+(?:on|ref|via|val|avl|bal)|$)`)
)

func (uc *SmsIngestUseCase) IngestSMS(ctx context.Context, userID uuid.UUID, req IngestSmsRequest) (*domain.Transaction, error) {
	text := req.Body
	if strings.TrimSpace(text) == "" {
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

	// 2. Parse Transaction Type
	txType := domain.TypeExpense
	if creditRegex.MatchString(text) && !debitRegex.MatchString(text) {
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
	categoryID := uc.inferCategory(merchantName, txType)

	txDate := req.Timestamp
	if txDate.IsZero() {
		txDate = time.Now().UTC()
	}

	rawText := req.Body
	now := time.Now().UTC()
	tx := &domain.Transaction{
		ID:             uuid.New(),
		UserID:         userID,
		AccountID:      targetAccount.ID,
		CategoryID:     categoryID,
		Type:           txType,
		Amount:         intAmount,
		Currency:       targetAccount.Currency,
		MerchantName:   merchantName,
		Date:           txDate,
		Source:         domain.SourceAutoSMS,
		Notes:          ptr(fmt.Sprintf("Auto-parsed from SMS sender %s", req.Sender)),
		RawSmsText:     &rawText,
		SmsReferenceID: smsRef,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	// Update account balance
	if tx.Type == domain.TypeExpense {
		_ = uc.accountRepo.UpdateBalance(ctx, targetAccount.ID, -tx.Amount)
	} else {
		_ = uc.accountRepo.UpdateBalance(ctx, targetAccount.ID, tx.Amount)
	}

	if err := uc.txRepo.Create(ctx, tx); err != nil {
		// Rollback balance on error
		if tx.Type == domain.TypeExpense {
			_ = uc.accountRepo.UpdateBalance(ctx, targetAccount.ID, tx.Amount)
		} else {
			_ = uc.accountRepo.UpdateBalance(ctx, targetAccount.ID, -tx.Amount)
		}
		return nil, err
	}

	return tx, nil
}

func (uc *SmsIngestUseCase) inferCategory(merchant string, txType domain.TransactionType) uuid.UUID {
	m := strings.ToLower(merchant)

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
