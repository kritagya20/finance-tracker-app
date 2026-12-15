package usecase_test

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
	"github.com/stretchr/testify/require"
)

type failingTxCreateRepo struct {
	domain.TransactionRepository
	err error
}

func (f *failingTxCreateRepo) Create(ctx context.Context, tx *domain.Transaction) error {
	return f.err
}

type failingTxScopeUOW struct {
	base *repository.MemoryUnitOfWork
	tx   domain.TransactionRepository
	acc  domain.AccountRepository
	not  domain.NotificationRepository
}

func (u *failingTxScopeUOW) WithinTransaction(ctx context.Context, fn func(scope domain.TxScope) error) error {
	return u.base.WithinTransaction(ctx, func(scope domain.TxScope) error {
		scope.TransactionRepo = &failingTxCreateRepo{
			TransactionRepository: scope.TransactionRepo,
			err:                   errors.New("simulated db failure"),
		}
		return fn(scope)
	})
}

func TestIngestSMS_PrecisionSecurityAndNotifications(t *testing.T) {
	ctx := context.Background()
	repos := repository.NewMemoryRepositories()
	smsUC := usecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	smsUC.SetUnitOfWork(repos.UnitOfWork)
	smsUC.SetProfileRepository(repos.ProfileRepo)
	smsUC.SetBudgetRepository(repos.BudgetRepo)
	smsUC.SetNotificationRepository(repos.NotificationRepo)

	userID := uuid.New()
	require.NoError(t, repos.ProfileRepo.Upsert(ctx, &domain.UserFinancialProfile{
		UserID:        userID,
		Currency:      "INR",
		AutoDetectSms: true,
	}))

	// Create dining budget ₹1,000 with 80% threshold
	require.NoError(t, repos.BudgetRepo.Upsert(ctx, &domain.Budget{
		ID:                    uuid.New(),
		UserID:                userID,
		CategoryID:            domain.CatDiningID,
		LimitAmount:           100000,
		Period:                "MONTHLY",
		AlertThresholdPercent: 80,
	}))

	// 1. Float precision edge ("1.005" -> 101 paise exact, ₹ prefix, formula-like merchant neutralized)
	tx1, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "Paid ₹1.005 from Bank A/C **4102 to =SUM(1+2) at Swiggy Ref: REF1001",
	})
	require.NoError(t, err)
	require.Equal(t, domain.IntegerMoney(101), tx1.Amount)
	require.True(t, strings.HasPrefix(tx1.MerchantName, "'="), "merchant formula prefix must be escaped, got %q", tx1.MerchantName)

	// RawSmsText MUST NOT serialize in JSON API payloads
	rawJSON, err := json.Marshal(tx1)
	require.NoError(t, err)
	require.NotContains(t, string(rawJSON), "raw_sms_text")

	// Auto-created default account + first SMS should emit notifications (without raw SMS text)
	notifs, err := repos.NotificationRepo.List(ctx, userID, false, 50)
	require.NoError(t, err)
	require.GreaterOrEqual(t, len(notifs), 2)
	for _, n := range notifs {
		require.NotContains(t, n.Message, "REF1001")
	}

	// 2. Salary credit classification & notification
	txSal, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "INR 85,000.00 credited to Bank A/C **4102 from ACME PAYROLL SALARY Ref: SAL9001",
	})
	require.NoError(t, err)
	require.Equal(t, domain.TypeIncome, txSal.Type)
	require.Equal(t, domain.CatSalaryID, txSal.CategoryID)

	// 3. Budget alert fires ONCE at 80% threshold (dedupe blocks duplicate alert on second small spend)
	_, err = smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "Debited Rs.850.00 from Bank A/C **4102 at Swiggy Ref: SWG850",
		Timestamp: time.Now().UTC(),
	})
	require.NoError(t, err)
	_, err = smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "Debited Rs.50.00 from Bank A/C **4102 at Swiggy Ref: SWG050",
		Timestamp: time.Now().UTC(),
	})
	require.NoError(t, err)

	notifsAfterBudget, err := repos.NotificationRepo.List(ctx, userID, false, 50)
	require.NoError(t, err)
	budgetAlertCount := 0
	for _, n := range notifsAfterBudget {
		if n.Type == "BUDGET_ALERT" {
			budgetAlertCount++
		}
	}
	require.Equal(t, 1, budgetAlertCount, "expected exactly 1 BUDGET_ALERT for 80%% milestone per cycle")

	// 4. OTP & Oversized rejections
	_, err = smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "123456 is your OTP for transaction of Rs. 5000. Do not share.",
	})
	require.ErrorIs(t, err, domain.ErrInvalidSmsPayload)

	_, err = smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   strings.Repeat("a", 2100),
	})
	require.ErrorIs(t, err, domain.ErrInvalidSmsPayload)

	// 5. AutoDetectSms disabled blocks IsAutoCapture, allows manual Quick-Detect
	require.NoError(t, repos.ProfileRepo.Upsert(ctx, &domain.UserFinancialProfile{
		UserID:        userID,
		Currency:      "INR",
		AutoDetectSms: false,
	}))
	_, err = smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender:        "VM-HDFCBK",
		Body:          "Paid Rs.200.00 to Zomato Ref: ZOM111",
		IsAutoCapture: true,
	})
	require.ErrorIs(t, err, domain.ErrSmsAutoDetectDisabled)

	manualTx, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender:        "QUICK-DETECT",
		Body:          "Paid Rs.200.00 to Zomato Ref: ZOM112",
		IsAutoCapture: false,
	})
	require.NoError(t, err)
	require.Equal(t, domain.IntegerMoney(20000), manualTx.Amount)
}

func TestIngestSMS_AtomicRollbackOnFailure(t *testing.T) {
	ctx := context.Background()
	repos := repository.NewMemoryRepositories()
	memUOW := repos.UnitOfWork.(*repository.MemoryUnitOfWork)

	userID := uuid.New()
	acc := &domain.Account{
		ID:             uuid.New(),
		UserID:         userID,
		Name:           "HDFC",
		Type:           domain.AccountSavings,
		Currency:       "INR",
		CurrentBalance: 100000,
		IsActive:       true,
	}
	require.NoError(t, repos.AccountRepo.Create(ctx, acc))

	smsUC := usecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	smsUC.SetUnitOfWork(&failingTxScopeUOW{base: memUOW})

	_, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "Paid Rs.450.00 to Swiggy Ref: FAILTX1",
	})
	require.Error(t, err)

	afterAcc, err := repos.AccountRepo.GetByID(ctx, userID, acc.ID)
	require.NoError(t, err)
	require.Equal(t, domain.IntegerMoney(100000), afterAcc.CurrentBalance, "failed tx must roll back balance")
}
