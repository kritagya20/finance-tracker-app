package usecase

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type CreateTransactionRequest struct {
	AccountID            uuid.UUID              `json:"account_id"`
	DestinationAccountID *uuid.UUID             `json:"destination_account_id,omitempty"`
	CategoryID           uuid.UUID              `json:"category_id"`
	Type                 domain.TransactionType `json:"type"`
	Amount               domain.IntegerMoney    `json:"amount"` // in paise
	Currency             string                 `json:"currency"`
	MerchantName         string                 `json:"merchant_name"`
	Date                 time.Time              `json:"date"`
	Source               domain.TransactionSource `json:"source"`
	Notes                *string                `json:"notes,omitempty"`
	IsSplit              bool                   `json:"is_split"`
	Splits               []domain.SplitItem     `json:"splits,omitempty"`
	RawSmsText           *string                `json:"raw_sms_text,omitempty"`
	SmsReferenceID       *string                `json:"sms_reference_id,omitempty"`
}

type UpdateTransactionRequest struct {
	AccountID            *uuid.UUID              `json:"account_id,omitempty"`
	DestinationAccountID *uuid.UUID              `json:"destination_account_id,omitempty"`
	CategoryID           *uuid.UUID              `json:"category_id,omitempty"`
	Type                 *domain.TransactionType `json:"type,omitempty"`
	Amount               *domain.IntegerMoney    `json:"amount,omitempty"`
	MerchantName         *string                 `json:"merchant_name,omitempty"`
	Date                 *time.Time              `json:"date,omitempty"`
	Notes                *string                 `json:"notes,omitempty"`
	IsSplit              *bool                   `json:"is_split,omitempty"`
	Splits               []domain.SplitItem      `json:"splits,omitempty"`
}

type TransactionUseCase struct {
	txRepo       domain.TransactionRepository
	accountRepo  domain.AccountRepository
	categoryRepo domain.CategoryRepository
}

func NewTransactionUseCase(
	txRepo domain.TransactionRepository,
	accountRepo domain.AccountRepository,
	categoryRepo domain.CategoryRepository,
) *TransactionUseCase {
	return &TransactionUseCase{
		txRepo:       txRepo,
		accountRepo:  accountRepo,
		categoryRepo: categoryRepo,
	}
}

func (uc *TransactionUseCase) CreateTransaction(ctx context.Context, userID uuid.UUID, req CreateTransactionRequest) (*domain.Transaction, error) {
	if req.Amount <= 0 {
		return nil, domain.ErrInvalidAmount
	}
	cleanMerchant := strings.TrimSpace(req.MerchantName)
	if cleanMerchant == "" {
		return nil, domain.ErrMissingMerchant
	}

	// Validate Source Account
	account, err := uc.accountRepo.GetByID(ctx, userID, req.AccountID)
	if err != nil {
		return nil, domain.ErrAccountNotFound
	}

	// Validate Category
	if _, err := uc.categoryRepo.GetByID(ctx, req.CategoryID); err != nil {
		return nil, domain.ErrCategoryNotFound
	}

	// Validate Transfer
	if req.Type == domain.TypeTransfer {
		if req.DestinationAccountID == nil || *req.DestinationAccountID == req.AccountID {
			return nil, domain.ErrInvalidTransferTarget
		}
		if _, err := uc.accountRepo.GetByID(ctx, userID, *req.DestinationAccountID); err != nil {
			return nil, domain.ErrAccountNotFound
		}
	}

	// Validate Splits
	if req.IsSplit {
		if len(req.Splits) == 0 {
			return nil, domain.ErrInvalidSplitTotal
		}
		var splitSum domain.IntegerMoney
		for i := range req.Splits {
			if req.Splits[i].Amount <= 0 {
				return nil, domain.ErrInvalidAmount
			}
			if _, err := uc.categoryRepo.GetByID(ctx, req.Splits[i].CategoryID); err != nil {
				return nil, domain.ErrCategoryNotFound
			}
			splitSum += req.Splits[i].Amount
			if req.Splits[i].ID == uuid.Nil {
				req.Splits[i].ID = uuid.New()
			}
			req.Splits[i].CreatedAt = time.Now().UTC()
		}
		if splitSum != req.Amount {
			return nil, domain.ErrInvalidSplitTotal
		}
	}

	currency := req.Currency
	if currency == "" {
		currency = account.Currency
	}
	if currency == "" {
		currency = "INR"
	}

	txDate := req.Date
	if txDate.IsZero() {
		txDate = time.Now().UTC()
	}

	txSource := req.Source
	if txSource == "" {
		txSource = domain.SourceManual
	}

	tx := &domain.Transaction{
		ID:                   uuid.New(),
		UserID:               userID,
		AccountID:            req.AccountID,
		DestinationAccountID: req.DestinationAccountID,
		CategoryID:           req.CategoryID,
		Type:                 req.Type,
		Amount:               req.Amount,
		Currency:             currency,
		MerchantName:         cleanMerchant,
		Date:                 txDate,
		Source:               txSource,
		Notes:                req.Notes,
		IsSplit:              req.IsSplit,
		Splits:               req.Splits,
		RawSmsText:           req.RawSmsText,
		SmsReferenceID:       req.SmsReferenceID,
		CreatedAt:            time.Now().UTC(),
		UpdatedAt:            time.Now().UTC(),
	}

	// Atomic Balance Adjustment
	switch tx.Type {
	case domain.TypeExpense:
		_ = uc.accountRepo.UpdateBalance(ctx, tx.AccountID, -tx.Amount)
	case domain.TypeIncome:
		_ = uc.accountRepo.UpdateBalance(ctx, tx.AccountID, tx.Amount)
	case domain.TypeTransfer:
		_ = uc.accountRepo.UpdateBalance(ctx, tx.AccountID, -tx.Amount)
		if tx.DestinationAccountID != nil {
			_ = uc.accountRepo.UpdateBalance(ctx, *tx.DestinationAccountID, tx.Amount)
		}
	}

	if err := uc.txRepo.Create(ctx, tx); err != nil {
		// Rollback balance on persistence failure
		switch tx.Type {
		case domain.TypeExpense:
			_ = uc.accountRepo.UpdateBalance(ctx, tx.AccountID, tx.Amount)
		case domain.TypeIncome:
			_ = uc.accountRepo.UpdateBalance(ctx, tx.AccountID, -tx.Amount)
		case domain.TypeTransfer:
			_ = uc.accountRepo.UpdateBalance(ctx, tx.AccountID, tx.Amount)
			if tx.DestinationAccountID != nil {
				_ = uc.accountRepo.UpdateBalance(ctx, *tx.DestinationAccountID, -tx.Amount)
			}
		}
		return nil, err
	}

	return tx, nil
}

func (uc *TransactionUseCase) UpdateTransaction(ctx context.Context, userID, id uuid.UUID, req UpdateTransactionRequest) (*domain.Transaction, error) {
	existing, err := uc.txRepo.GetByID(ctx, userID, id)
	if err != nil {
		return nil, domain.ErrTransactionNotFound
	}

	var fieldChanged string
	var prevVal, newVal string
	var summary string

	// Handle Amount changes with Balance Reconciliation
	if req.Amount != nil && *req.Amount > 0 && *req.Amount != existing.Amount {
		oldAmount := existing.Amount
		newAmount := *req.Amount
		delta := newAmount - oldAmount

		switch existing.Type {
		case domain.TypeExpense:
			_ = uc.accountRepo.UpdateBalance(ctx, existing.AccountID, -delta)
		case domain.TypeIncome:
			_ = uc.accountRepo.UpdateBalance(ctx, existing.AccountID, delta)
		case domain.TypeTransfer:
			_ = uc.accountRepo.UpdateBalance(ctx, existing.AccountID, -delta)
			if existing.DestinationAccountID != nil {
				_ = uc.accountRepo.UpdateBalance(ctx, *existing.DestinationAccountID, delta)
			}
		}

		fieldChanged = "amount"
		prevVal = fmt.Sprintf("%d", oldAmount)
		newVal = fmt.Sprintf("%d", newAmount)
		summary = fmt.Sprintf("Updated amount from ₹%.2f to ₹%.2f", float64(oldAmount)/100.0, float64(newAmount)/100.0)
		existing.Amount = newAmount
	}

	if req.MerchantName != nil && strings.TrimSpace(*req.MerchantName) != "" && *req.MerchantName != existing.MerchantName {
		if summary == "" {
			fieldChanged = "merchant_name"
			prevVal = existing.MerchantName
			newVal = *req.MerchantName
			summary = fmt.Sprintf("Updated merchant to %s", *req.MerchantName)
		}
		existing.MerchantName = strings.TrimSpace(*req.MerchantName)
	}

	if req.CategoryID != nil && *req.CategoryID != existing.CategoryID {
		if _, err := uc.categoryRepo.GetByID(ctx, *req.CategoryID); err != nil {
			return nil, domain.ErrCategoryNotFound
		}
		if summary == "" {
			fieldChanged = "category_id"
			prevVal = existing.CategoryID.String()
			newVal = req.CategoryID.String()
			summary = "Updated category assignment"
		}
		existing.CategoryID = *req.CategoryID
	}

	if req.Date != nil && !req.Date.IsZero() {
		existing.Date = *req.Date
	}
	if req.Notes != nil {
		existing.Notes = req.Notes
	}

	if req.IsSplit != nil {
		existing.IsSplit = *req.IsSplit
		if *req.IsSplit && len(req.Splits) > 0 {
			var splitSum domain.IntegerMoney
			for i := range req.Splits {
				splitSum += req.Splits[i].Amount
				if req.Splits[i].ID == uuid.Nil {
					req.Splits[i].ID = uuid.New()
				}
				req.Splits[i].TransactionID = existing.ID
				req.Splits[i].CreatedAt = time.Now().UTC()
			}
			if splitSum != existing.Amount {
				return nil, domain.ErrInvalidSplitTotal
			}
			existing.Splits = req.Splits
		}
	}

	var editLog *domain.TransactionEditLog
	if summary != "" {
		revNum := len(existing.EditHistory) + 1
		editLog = &domain.TransactionEditLog{
			TransactionID:  existing.ID,
			UserID:         userID,
			RevisionNumber: revNum,
			FieldChanged:   &fieldChanged,
			PreviousValue:  &prevVal,
			NewValue:       &newVal,
			Summary:        summary,
			CreatedAt:      time.Now().UTC(),
		}
	}

	if err := uc.txRepo.Update(ctx, existing, editLog); err != nil {
		return nil, err
	}

	return existing, nil
}

func (uc *TransactionUseCase) DeleteTransaction(ctx context.Context, userID, id uuid.UUID) error {
	existing, err := uc.txRepo.GetByID(ctx, userID, id)
	if err != nil {
		return domain.ErrTransactionNotFound
	}

	// Reverse balance impact
	switch existing.Type {
	case domain.TypeExpense:
		_ = uc.accountRepo.UpdateBalance(ctx, existing.AccountID, existing.Amount)
	case domain.TypeIncome:
		_ = uc.accountRepo.UpdateBalance(ctx, existing.AccountID, -existing.Amount)
	case domain.TypeTransfer:
		_ = uc.accountRepo.UpdateBalance(ctx, existing.AccountID, existing.Amount)
		if existing.DestinationAccountID != nil {
			_ = uc.accountRepo.UpdateBalance(ctx, *existing.DestinationAccountID, -existing.Amount)
		}
	}

	return uc.txRepo.Delete(ctx, userID, id)
}

func (uc *TransactionUseCase) GetTransaction(ctx context.Context, userID, id uuid.UUID) (*domain.Transaction, error) {
	return uc.txRepo.GetByID(ctx, userID, id)
}

func (uc *TransactionUseCase) ListTransactions(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) ([]domain.Transaction, int64, error) {
	return uc.txRepo.List(ctx, userID, filter)
}
