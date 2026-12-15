package usecase

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type UpdateProfileRequest struct {
	Name                 *string              `json:"name,omitempty"`
	Currency             *string              `json:"currency,omitempty"`
	CurrencySymbol       *string              `json:"currency_symbol,omitempty"`
	MonthlyIncome        *domain.IntegerMoney `json:"monthly_income,omitempty"` // in paise
	PrimaryGoal          *string              `json:"primary_goal,omitempty"`
	EmploymentType       *string              `json:"employment_type,omitempty"`
	SavingsTargetPercent *int                 `json:"savings_target_percent,omitempty"`
	BudgetStartDay       *int                 `json:"budget_start_day,omitempty"`
	OnboardingCompleted  *bool                `json:"onboarding_completed,omitempty"`
	ThemePreference      *string              `json:"theme_preference,omitempty"`
	PrivacyHideBalances  *bool                `json:"privacy_hide_balances,omitempty"`
	NumberingSystem      *string              `json:"numbering_system,omitempty"`
	DecimalMode          *string              `json:"decimal_mode,omitempty"`
	TargetNeedsPercent     *int                 `json:"target_needs_percent,omitempty"`
	TargetWantsPercent     *int                 `json:"target_wants_percent,omitempty"`
	AutoDetectSms          *bool                `json:"auto_detect_sms,omitempty"`
	AutoBackupEnabled      *bool                `json:"auto_backup_enabled,omitempty"`
	ActivityGroupRecurring *bool                `json:"activity_group_recurring,omitempty"`
}

type CreateNotificationRequest struct {
	Type          string         `json:"type"`
	Title         string         `json:"title"`
	Message       string         `json:"message"`
	TransactionID *uuid.UUID     `json:"transaction_id,omitempty"`
	Metadata      map[string]any `json:"metadata,omitempty"`
}

type AnalyticsUseCase struct {
	analyticsRepo    domain.AnalyticsRepository
	profileRepo      domain.ProfileRepository
	notificationRepo domain.NotificationRepository
	referenceRepo    domain.ReferenceRepository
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

func (uc *AnalyticsUseCase) SetReferenceRepository(refRepo domain.ReferenceRepository) {
	uc.referenceRepo = refRepo
}

func (uc *AnalyticsUseCase) GetReferenceBootstrap(ctx context.Context) (*domain.ReferenceBootstrap, error) {
	if uc.referenceRepo == nil {
		return &domain.ReferenceBootstrap{
			Currencies:      []domain.RefCurrency{},
			DropdownOptions: map[string][]domain.RefDropdownOption{},
			BankParsers:     []domain.RefBankParser{},
			SupportContent:  []domain.RefSupportContent{},
		}, nil
	}
	return uc.referenceRepo.GetBootstrap(ctx)
}

func (uc *AnalyticsUseCase) GetProfile(ctx context.Context, userID uuid.UUID) (*domain.UserFinancialProfile, error) {
	return uc.profileRepo.GetByUserID(ctx, userID)
}

func (uc *AnalyticsUseCase) UpsertProfile(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (*domain.UserFinancialProfile, error) {
	existing, err := uc.profileRepo.GetByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}

	profile := *existing
	profile.UserID = userID
	if req.Name != nil && *req.Name != "" {
		profile.Name = *req.Name
	}
	if req.Currency != nil && *req.Currency != "" {
		profile.Currency = *req.Currency
	}
	if req.CurrencySymbol != nil && *req.CurrencySymbol != "" {
		profile.CurrencySymbol = *req.CurrencySymbol
	}
	if req.MonthlyIncome != nil {
		profile.MonthlyIncome = *req.MonthlyIncome
	}
	if req.PrimaryGoal != nil && *req.PrimaryGoal != "" {
		profile.PrimaryGoal = *req.PrimaryGoal
	}
	if req.EmploymentType != nil && *req.EmploymentType != "" {
		profile.EmploymentType = *req.EmploymentType
	}
	if req.SavingsTargetPercent != nil && *req.SavingsTargetPercent >= 0 && *req.SavingsTargetPercent <= 100 {
		profile.SavingsTargetPercent = *req.SavingsTargetPercent
	}
	if req.BudgetStartDay != nil && *req.BudgetStartDay >= 1 && *req.BudgetStartDay <= 28 {
		profile.BudgetStartDay = *req.BudgetStartDay
	}
	if req.OnboardingCompleted != nil {
		profile.OnboardingCompleted = *req.OnboardingCompleted
	}
	if req.ThemePreference != nil && *req.ThemePreference != "" {
		profile.ThemePreference = *req.ThemePreference
	}
	if req.PrivacyHideBalances != nil {
		profile.PrivacyHideBalances = *req.PrivacyHideBalances
	}
	if req.NumberingSystem != nil && *req.NumberingSystem != "" {
		profile.NumberingSystem = *req.NumberingSystem
	}
	if req.DecimalMode != nil && *req.DecimalMode != "" {
		profile.DecimalMode = *req.DecimalMode
	}
	if req.TargetNeedsPercent != nil && *req.TargetNeedsPercent >= 0 && *req.TargetNeedsPercent <= 100 {
		profile.TargetNeedsPercent = *req.TargetNeedsPercent
	}
	if req.TargetWantsPercent != nil && *req.TargetWantsPercent >= 0 && *req.TargetWantsPercent <= 100 {
		profile.TargetWantsPercent = *req.TargetWantsPercent
	}
	if req.AutoDetectSms != nil {
		profile.AutoDetectSms = *req.AutoDetectSms
	}
	if req.AutoBackupEnabled != nil {
		profile.AutoBackupEnabled = *req.AutoBackupEnabled
	}
	if req.ActivityGroupRecurring != nil {
		profile.ActivityGroupRecurring = *req.ActivityGroupRecurring
	}
	profile.UpdatedAt = time.Now().UTC()

	if err := uc.profileRepo.Upsert(ctx, &profile); err != nil {
		return nil, err
	}
	return &profile, nil
}

func (uc *AnalyticsUseCase) CreateNotification(ctx context.Context, userID uuid.UUID, req CreateNotificationRequest) (*domain.Notification, error) {
	t := req.Type
	if t == "" {
		t = "SYSTEM"
	}
	n := &domain.Notification{
		ID:            uuid.New(),
		UserID:        userID,
		Type:          t,
		Title:         req.Title,
		Message:       req.Message,
		TransactionID: req.TransactionID,
		Metadata:      req.Metadata,
		IsRead:        false,
	}
	if err := uc.notificationRepo.Create(ctx, n); err != nil {
		return nil, err
	}
	return n, nil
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
