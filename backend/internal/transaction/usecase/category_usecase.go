package usecase

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type CreateCategoryRequest struct {
	Name           string                        `json:"name"`
	IconName       string                        `json:"icon_name"`
	ColorHex       string                        `json:"color_hex"`
	BgClass        string                        `json:"bg_class"`
	TextClass      string                        `json:"text_class"`
	Classification domain.CategoryClassification `json:"classification"`
	IsIncome       bool                          `json:"is_income"`
}

type UpdateCategoryRequest struct {
	Name           *string                        `json:"name,omitempty"`
	IconName       *string                        `json:"icon_name,omitempty"`
	ColorHex       *string                        `json:"color_hex,omitempty"`
	BgClass        *string                        `json:"bg_class,omitempty"`
	TextClass      *string                        `json:"text_class,omitempty"`
	Classification *domain.CategoryClassification `json:"classification,omitempty"`
}

type CategoryUseCase struct {
	categoryRepo domain.CategoryRepository
}

func NewCategoryUseCase(categoryRepo domain.CategoryRepository) *CategoryUseCase {
	return &CategoryUseCase{
		categoryRepo: categoryRepo,
	}
}

func (uc *CategoryUseCase) CreateCategory(ctx context.Context, userID uuid.UUID, req CreateCategoryRequest) (*domain.Category, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, domain.ErrInvalidCategoryName
	}

	icon := strings.TrimSpace(req.IconName)
	if icon == "" {
		icon = "Tag"
	}

	color := strings.TrimSpace(req.ColorHex)
	if color == "" {
		color = "#64748b"
	}

	class := req.Classification
	if class == "" {
		class = domain.ClassUncategorized
	}

	now := time.Now().UTC()
	cat := &domain.Category{
		ID:             uuid.New(),
		UserID:         &userID,
		Name:           name,
		IconName:       icon,
		ColorHex:       color,
		BgClass:        req.BgClass,
		TextClass:      req.TextClass,
		Classification: class,
		IsIncome:       req.IsIncome,
		IsDefault:      false,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	if err := uc.categoryRepo.Create(ctx, cat); err != nil {
		return nil, err
	}
	return cat, nil
}

func (uc *CategoryUseCase) GetCategory(ctx context.Context, id uuid.UUID) (*domain.Category, error) {
	return uc.categoryRepo.GetByID(ctx, id)
}

func (uc *CategoryUseCase) ListCategories(ctx context.Context, userID uuid.UUID) ([]domain.Category, error) {
	return uc.categoryRepo.List(ctx, userID)
}

func (uc *CategoryUseCase) UpdateCategory(ctx context.Context, userID, id uuid.UUID, req UpdateCategoryRequest) (*domain.Category, error) {
	existing, err := uc.categoryRepo.GetByID(ctx, id)
	if err != nil {
		return nil, domain.ErrCategoryNotFound
	}
	if existing.IsDefault {
		return nil, domain.ErrCannotModifyDefaultCategory
	}
	if existing.UserID == nil || *existing.UserID != userID {
		return nil, domain.ErrCategoryNotFound
	}

	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		existing.Name = strings.TrimSpace(*req.Name)
	}
	if req.IconName != nil && strings.TrimSpace(*req.IconName) != "" {
		existing.IconName = strings.TrimSpace(*req.IconName)
	}
	if req.ColorHex != nil && strings.TrimSpace(*req.ColorHex) != "" {
		existing.ColorHex = strings.TrimSpace(*req.ColorHex)
	}
	if req.BgClass != nil {
		existing.BgClass = *req.BgClass
	}
	if req.TextClass != nil {
		existing.TextClass = *req.TextClass
	}
	if req.Classification != nil {
		existing.Classification = *req.Classification
	}

	existing.UpdatedAt = time.Now().UTC()
	if err := uc.categoryRepo.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (uc *CategoryUseCase) DeleteCategory(ctx context.Context, userID, id uuid.UUID) error {
	return uc.categoryRepo.Delete(ctx, userID, id)
}
