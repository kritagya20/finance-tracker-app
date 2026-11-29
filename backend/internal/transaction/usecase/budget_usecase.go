package usecase

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type UpsertBudgetRequest struct {
	CategoryID     uuid.UUID           `json:"category_id"`
	LimitAmount    domain.IntegerMoney `json:"limit_amount"` // in paise
	Period         string              `json:"period"`       // "MONTHLY", "WEEKLY", "ANNUAL"
	AlertThreshold int                 `json:"alert_threshold"`
}

type BudgetUseCase struct {
	budgetRepo   domain.BudgetRepository
	categoryRepo domain.CategoryRepository
}

func NewBudgetUseCase(budgetRepo domain.BudgetRepository, categoryRepo domain.CategoryRepository) *BudgetUseCase {
	return &BudgetUseCase{
		budgetRepo:   budgetRepo,
		categoryRepo: categoryRepo,
	}
}

func (uc *BudgetUseCase) UpsertBudget(ctx context.Context, userID uuid.UUID, req UpsertBudgetRequest) (*domain.Budget, error) {
	if req.LimitAmount <= 0 {
		return nil, domain.ErrInvalidBudgetLimit
	}
	if req.CategoryID == uuid.Nil {
		return nil, domain.ErrCategoryNotFound
	}
	if _, err := uc.categoryRepo.GetByID(ctx, req.CategoryID); err != nil {
		return nil, domain.ErrCategoryNotFound
	}

	period := strings.ToUpper(strings.TrimSpace(req.Period))
	if period == "" {
		period = "MONTHLY"
	}

	threshold := req.AlertThreshold
	if threshold <= 0 || threshold > 100 {
		threshold = 80
	}

	budget := &domain.Budget{
		ID:             uuid.New(),
		UserID:         userID,
		CategoryID:     req.CategoryID,
		LimitAmount:    req.LimitAmount,
		Period:         period,
		AlertThresholdPercent: threshold,
		CreatedAt:             time.Now().UTC(),
		UpdatedAt:             time.Now().UTC(),
	}

	if err := uc.budgetRepo.Upsert(ctx, budget); err != nil {
		return nil, err
	}
	return budget, nil
}

func (uc *BudgetUseCase) GetBudgetByCategory(ctx context.Context, userID, categoryID uuid.UUID) (*domain.Budget, error) {
	return uc.budgetRepo.GetByCategory(ctx, userID, categoryID)
}

func (uc *BudgetUseCase) ListBudgets(ctx context.Context, userID uuid.UUID) ([]domain.Budget, error) {
	return uc.budgetRepo.List(ctx, userID)
}

func (uc *BudgetUseCase) DeleteBudget(ctx context.Context, userID, id uuid.UUID) error {
	return uc.budgetRepo.Delete(ctx, userID, id)
}
