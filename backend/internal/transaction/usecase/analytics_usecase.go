package usecase

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type UpdateProfileRequest struct {
	Currency             string              `json:"currency"`
	CurrencySymbol       string              `json:"currency_symbol"`
	MonthlyIncome        domain.IntegerMoney `json:"monthly_income"` // in paise
	PrimaryGoal          string              `json:"primary_goal"`
	EmploymentType       string              `json:"employment_type"`
	SavingsTargetPercent int                 `json:"savings_target_percent"`
	BudgetStartDay       int                 `json:"budget_start_day"`
	OnboardingCompleted  bool                `json:"onboarding_completed"`
}

type AnalyticsUseCase struct {
	analyticsRepo    domain.AnalyticsRepository
	profileRepo      domain.ProfileRepository
	notificationRepo domain.NotificationRepository
}

func NewAnalyticsUseCase(
	analyticsRepo domain.AnalyticsRepository,
	profileRepo domain.ProfileRepository,
	notificationRepo domain.NotificationRepository,
) *AnalyticsUseCase {
	return &AnalyticsUseCase{
		analyticsRepo:    analyticsRepo,
		profileRepo:      profileRepo,
		notificationRepo: notificationRepo,
	}
}

func (uc *AnalyticsUseCase) GetSummary(ctx context.Context, userID uuid.UUID) (*domain.FinanceSummary, error) {
	return uc.analyticsRepo.GetSummary(ctx, userID)
}

func (uc *AnalyticsUseCase) GetCashFlow(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.CashFlowPoint, error) {
	if start.IsZero() {
		now := time.Now().UTC()
		start = now.AddDate(0, -6, 0)
	}
	if end.IsZero() {
		end = time.Now().UTC()
	}
	return uc.analyticsRepo.GetCashFlow(ctx, userID, start, end)
}

func (uc *AnalyticsUseCase) GetCategorySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.CategorySpendPoint, error) {
	if start.IsZero() {
		now := time.Now().UTC()
		start = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	if end.IsZero() {
		end = time.Now().UTC()
	}
	return uc.analyticsRepo.GetCategorySpend(ctx, userID, start, end)
}

func (uc *AnalyticsUseCase) GetTopMerchants(ctx context.Context, userID uuid.UUID, start, end time.Time, limit int) ([]domain.MerchantSpendPoint, error) {
	if start.IsZero() {
		now := time.Now().UTC()
		start = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	if end.IsZero() {
		end = time.Now().UTC()
	}
	if limit <= 0 {
		limit = 5
	}
	return uc.analyticsRepo.GetTopMerchants(ctx, userID, start, end, limit)
}

func (uc *AnalyticsUseCase) GetDailySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.DailySpendPoint, error) {
	if start.IsZero() {
		now := time.Now().UTC()
		start = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	if end.IsZero() {
		end = time.Now().UTC()
	}
	return uc.analyticsRepo.GetDailySpend(ctx, userID, start, end)
}

func (uc *AnalyticsUseCase) GetNeedsWants(ctx context.Context, userID uuid.UUID, start, end time.Time) (*domain.NeedsWantsReport, error) {
	if start.IsZero() {
		now := time.Now().UTC()
		start = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	if end.IsZero() {
		end = time.Now().UTC()
	}
	return uc.analyticsRepo.GetNeedsWants(ctx, userID, start, end)
}

func (uc *AnalyticsUseCase) GetVelocity(ctx context.Context, userID uuid.UUID, start, end time.Time) (*domain.VelocityReport, error) {
	if start.IsZero() {
		now := time.Now().UTC()
		start = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	if end.IsZero() {
		end = time.Now().UTC()
	}
	return uc.analyticsRepo.GetVelocity(ctx, userID, start, end)
}

func (uc *AnalyticsUseCase) GetProfile(ctx context.Context, userID uuid.UUID) (*domain.UserFinancialProfile, error) {
	return uc.profileRepo.GetByUserID(ctx, userID)
}

func (uc *AnalyticsUseCase) UpsertProfile(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (*domain.UserFinancialProfile, error) {
	curr := req.Currency
	if curr == "" {
		curr = "INR"
	}
	sym := req.CurrencySymbol
	if sym == "" {
		sym = "₹"
	}
	startDay := req.BudgetStartDay
	if startDay <= 0 || startDay > 31 {
		startDay = 1
	}
	savePct := req.SavingsTargetPercent
	if savePct <= 0 || savePct > 100 {
		savePct = 20
	}

	profile := &domain.UserFinancialProfile{
		UserID:               userID,
		Currency:             curr,
		CurrencySymbol:       sym,
		MonthlyIncome:        req.MonthlyIncome,
		PrimaryGoal:          req.PrimaryGoal,
		EmploymentType:       req.EmploymentType,
		SavingsTargetPercent: savePct,
		BudgetStartDay:       startDay,
		OnboardingCompleted:  req.OnboardingCompleted,
		UpdatedAt:            time.Now().UTC(),
	}

	if err := uc.profileRepo.Upsert(ctx, profile); err != nil {
		return nil, err
	}
	return profile, nil
}

func (uc *AnalyticsUseCase) ListNotifications(ctx context.Context, userID uuid.UUID, unreadOnly bool, limit int) ([]domain.Notification, error) {
	if limit <= 0 {
		limit = 50
	}
	return uc.notificationRepo.List(ctx, userID, unreadOnly, limit)
}

func (uc *AnalyticsUseCase) MarkNotificationAsRead(ctx context.Context, userID, id uuid.UUID) error {
	return uc.notificationRepo.MarkAsRead(ctx, userID, id)
}

func (uc *AnalyticsUseCase) MarkAllNotificationsAsRead(ctx context.Context, userID uuid.UUID) error {
	return uc.notificationRepo.MarkAllAsRead(ctx, userID)
}

func (uc *AnalyticsUseCase) DeleteNotification(ctx context.Context, userID, id uuid.UUID) error {
	return uc.notificationRepo.Delete(ctx, userID, id)
}

func (uc *AnalyticsUseCase) ClearAllNotifications(ctx context.Context, userID uuid.UUID) error {
	return uc.notificationRepo.ClearAll(ctx, userID)
}
