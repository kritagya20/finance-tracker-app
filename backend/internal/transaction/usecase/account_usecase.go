package usecase

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type CreateAccountRequest struct {
	Name            string              `json:"name"`
	Type            domain.AccountType  `json:"type"`
	MaskNumber      *string             `json:"mask_number,omitempty"`
	StartingBalance domain.IntegerMoney `json:"starting_balance"` // in paise
	Currency        string              `json:"currency"`
	InstitutionName *string             `json:"institution_name,omitempty"`
	Color           *string             `json:"color,omitempty"`
}

type UpdateAccountRequest struct {
	Name            *string `json:"name,omitempty"`
	MaskNumber      *string `json:"mask_number,omitempty"`
	InstitutionName *string `json:"institution_name,omitempty"`
	Color           *string `json:"color,omitempty"`
	IsActive        *bool   `json:"is_active,omitempty"`
}

type AccountUseCase struct {
	accountRepo domain.AccountRepository
}

func NewAccountUseCase(accountRepo domain.AccountRepository) *AccountUseCase {
	return &AccountUseCase{
		accountRepo: accountRepo,
	}
}

func (uc *AccountUseCase) CreateAccount(ctx context.Context, userID uuid.UUID, req CreateAccountRequest) (*domain.Account, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, domain.ErrInvalidAccountName
	}

	curr := strings.TrimSpace(req.Currency)
	if curr == "" {
		curr = "INR"
	}

	now := time.Now().UTC()
	acc := &domain.Account{
		ID:              uuid.New(),
		UserID:          userID,
		Name:            name,
		Type:            req.Type,
		MaskNumber:      req.MaskNumber,
		CurrentBalance:  req.StartingBalance,
		Currency:        curr,
		InstitutionName: req.InstitutionName,
		Color:           req.Color,
		IsActive:        true,
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := uc.accountRepo.Create(ctx, acc); err != nil {
		return nil, err
	}
	return acc, nil
}

func (uc *AccountUseCase) GetAccount(ctx context.Context, userID, id uuid.UUID) (*domain.Account, error) {
	return uc.accountRepo.GetByID(ctx, userID, id)
}

func (uc *AccountUseCase) ListAccounts(ctx context.Context, userID uuid.UUID) ([]domain.Account, error) {
	return uc.accountRepo.List(ctx, userID)
}

func (uc *AccountUseCase) UpdateAccount(ctx context.Context, userID, id uuid.UUID, req UpdateAccountRequest) (*domain.Account, error) {
	existing, err := uc.accountRepo.GetByID(ctx, userID, id)
	if err != nil {
		return nil, domain.ErrAccountNotFound
	}

	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		existing.Name = strings.TrimSpace(*req.Name)
	}
	if req.MaskNumber != nil {
		existing.MaskNumber = req.MaskNumber
	}
	if req.InstitutionName != nil {
		existing.InstitutionName = req.InstitutionName
	}
	if req.Color != nil {
		existing.Color = req.Color
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	existing.UpdatedAt = time.Now().UTC()
	if err := uc.accountRepo.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (uc *AccountUseCase) DeleteAccount(ctx context.Context, userID, id uuid.UUID) error {
	return uc.accountRepo.Delete(ctx, userID, id)
}
