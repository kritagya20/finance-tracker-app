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
	AccountID            uuid.UUID                    `json:"account_id"`
	DestinationAccountID *uuid.UUID                   `json:"destination_account_id,omitempty"`
	CategoryID           uuid.UUID                    `json:"category_id"`
	Type                 domain.TransactionType       `json:"type"`
	Amount               domain.IntegerMoney          `json:"amount"` // in paise
	Currency             string                       `json:"currency"`
	MerchantName         string                       `json:"merchant_name"`
	Date                 time.Time                    `json:"date"`
	Source               domain.TransactionSource     `json:"source"`
	Notes                *string                      `json:"notes,omitempty"`
	IsSplit              bool                         `json:"is_split"`
	Splits               []domain.SplitItem           `json:"splits,omitempty"`
	RawSmsText           *string                      `json:"raw_sms_text,omitempty"`
	SmsReferenceID       *string                      `json:"sms_reference_id,omitempty"`
	PersonalShareAmount  *domain.IntegerMoney         `json:"personal_share_amount,omitempty"`
	PaidByContactID      *uuid.UUID                   `json:"paid_by_contact_id,omitempty"`
	PeerSplits           []domain.PeerSplitAllocation `json:"peer_splits,omitempty"`
	IsSettlement         bool                         `json:"is_settlement"`
	SettlementContactID  *uuid.UUID                   `json:"settlement_contact_id,omitempty"`
	IsRefund             bool                         `json:"is_refund"`
	LinkedTransactionID  *uuid.UUID                   `json:"linked_transaction_id,omitempty"`
}

type UpdateTransactionRequest struct {
	AccountID            *uuid.UUID                   `json:"account_id,omitempty"`
	DestinationAccountID *uuid.UUID                   `json:"destination_account_id,omitempty"`
	CategoryID           *uuid.UUID                   `json:"category_id,omitempty"`
	Type                 *domain.TransactionType      `json:"type,omitempty"`
	Amount               *domain.IntegerMoney         `json:"amount,omitempty"`
	MerchantName         *string                      `json:"merchant_name,omitempty"`
	Date                 *time.Time                   `json:"date,omitempty"`
	Notes                *string                      `json:"notes,omitempty"`
	IsSplit              *bool                        `json:"is_split,omitempty"`
	Splits               []domain.SplitItem           `json:"splits,omitempty"`
	PersonalShareAmount  *domain.IntegerMoney         `json:"personal_share_amount,omitempty"`
	PaidByContactID      *uuid.UUID                   `json:"paid_by_contact_id,omitempty"`
	PeerSplits           []domain.PeerSplitAllocation `json:"peer_splits,omitempty"`
}

type TransactionUseCase struct {
	txRepo       domain.TransactionRepository
	accountRepo  domain.AccountRepository
	categoryRepo domain.CategoryRepository
	uow          domain.UnitOfWork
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

// SetUnitOfWork attaches an ACID UnitOfWork (pgx.Tx in Postgres mode).
func (uc *TransactionUseCase) SetUnitOfWork(uow domain.UnitOfWork) {
	uc.uow = uow
}

func (uc *TransactionUseCase) withScope(ctx context.Context, fn func(scope domain.TxScope) error) error {
	if uc.uow != nil {
		return uc.uow.WithinTransaction(ctx, fn)
	}
	return fn(domain.TxScope{
		TransactionRepo: uc.txRepo,
		AccountRepo:     uc.accountRepo,
		CategoryRepo:    uc.categoryRepo,
	})
}

func (uc *TransactionUseCase) CreateTransaction(ctx context.Context, userID uuid.UUID, req CreateTransactionRequest) (*domain.Transaction, error) {
	if req.Amount <= 0 && !(req.IsSettlement && req.Amount == 0) {
		return nil, domain.ErrInvalidAmount
	}
	cleanMerchant := strings.TrimSpace(req.MerchantName)
	if cleanMerchant == "" {
		return nil, domain.ErrMissingMerchant
	}

	var createdTx *domain.Transaction
	err := uc.withScope(ctx, func(scope domain.TxScope) error {
		account, err := scope.AccountRepo.GetByID(ctx, userID, req.AccountID)
		if err != nil {
			return domain.ErrAccountNotFound
		}

		if _, err := scope.CategoryRepo.GetByID(ctx, req.CategoryID); err != nil {
			return domain.ErrCategoryNotFound
		}

		if req.Type == domain.TypeTransfer {
			if req.DestinationAccountID == nil || *req.DestinationAccountID == req.AccountID {
				return domain.ErrInvalidTransferTarget
			}
			if _, err := scope.AccountRepo.GetByID(ctx, userID, *req.DestinationAccountID); err != nil {
				return domain.ErrAccountNotFound
			}
		}

		if req.IsSplit {
			if len(req.Splits) == 0 {
				return domain.ErrInvalidSplitTotal
			}
			var splitSum domain.IntegerMoney
			for i := range req.Splits {
				if req.Splits[i].Amount <= 0 {
					return domain.ErrInvalidAmount
				}
				if _, err := scope.CategoryRepo.GetByID(ctx, req.Splits[i].CategoryID); err != nil {
					return domain.ErrCategoryNotFound
				}
				splitSum += req.Splits[i].Amount
				if req.Splits[i].ID == uuid.Nil {
					req.Splits[i].ID = uuid.New()
				}
				req.Splits[i].CreatedAt = time.Now().UTC()
			}
			if splitSum != req.Amount {
				return domain.ErrInvalidSplitTotal
			}
		}

		if req.PersonalShareAmount != nil && (*req.PersonalShareAmount < 0 || *req.PersonalShareAmount > req.Amount) {
			return domain.ErrInvalidSplitTotal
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

		now := time.Now().UTC()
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
			PersonalShareAmount:  req.PersonalShareAmount,
			PaidByContactID:      req.PaidByContactID,
			PeerSplits:           req.PeerSplits,
			IsSettlement:         req.IsSettlement,
			SettlementContactID:  req.SettlementContactID,
			IsRefund:             req.IsRefund,
			LinkedTransactionID:  req.LinkedTransactionID,
			CreatedAt:            now,
			UpdatedAt:            now,
		}

		if err := scope.TransactionRepo.Create(ctx, tx); err != nil {
			return err
		}

		srcDelta, destDelta := domain.ComputeAccountDeltas(*tx)
		if srcDelta != 0 {
			if err := scope.AccountRepo.UpdateBalance(ctx, tx.AccountID, srcDelta); err != nil {
				return err
			}
		}
		if destDelta != 0 && tx.DestinationAccountID != nil {
			if err := scope.AccountRepo.UpdateBalance(ctx, *tx.DestinationAccountID, destDelta); err != nil {
				return err
			}
		}

		// Link immutable refund inflow back onto original expense without overwriting original raw amount
		if tx.IsRefund && tx.LinkedTransactionID != nil && *tx.LinkedTransactionID != uuid.Nil {
			orig, err := scope.TransactionRepo.GetByID(ctx, userID, *tx.LinkedTransactionID)
			if err == nil && orig.Type == domain.TypeExpense {
				prevRefunded := orig.RefundedAmount
				orig.RefundedAmount += tx.Amount
				field := "refunded_amount"
				prevStr := fmt.Sprintf("%d", prevRefunded)
				newStr := fmt.Sprintf("%d", orig.RefundedAmount)
				editLog := &domain.TransactionEditLog{
					TransactionID:  orig.ID,
					UserID:         userID,
					RevisionNumber: len(orig.EditHistory) + 1,
					FieldChanged:   &field,
					PreviousValue:  &prevStr,
					NewValue:       &newStr,
					Summary:        fmt.Sprintf("Refund of ₹%.2f received from %s; net spend adjusted.", float64(tx.Amount)/100.0, tx.MerchantName),
					CreatedAt:      now,
				}
				if err := scope.TransactionRepo.Update(ctx, orig, editLog); err != nil {
					return err
				}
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

func (uc *TransactionUseCase) UpdateTransaction(ctx context.Context, userID, id uuid.UUID, req UpdateTransactionRequest) (*domain.Transaction, error) {
	var updatedTx *domain.Transaction
	err := uc.withScope(ctx, func(scope domain.TxScope) error {
		existing, err := scope.TransactionRepo.GetByID(ctx, userID, id)
		if err != nil {
			return domain.ErrTransactionNotFound
		}

		// Protect FIFO settlement ledger integrity on settled split transactions
		amountChanged := req.Amount != nil && *req.Amount != existing.Amount
		accountChanged := req.AccountID != nil && *req.AccountID != existing.AccountID
		destChanged := req.DestinationAccountID != nil && (existing.DestinationAccountID == nil || *req.DestinationAccountID != *existing.DestinationAccountID)
		typeChanged := req.Type != nil && *req.Type != existing.Type
		peerSplitsChanged := req.PeerSplits != nil

		if (amountChanged || accountChanged || destChanged || typeChanged || peerSplitsChanged) && domain.HasSettledPeerAllocations(*existing) {
			return domain.ErrSettledTransactionLocked
		}

		oldSnapshot := *existing

		var fieldChanged, prevVal, newVal, summary string

		if req.Type != nil && *req.Type != existing.Type {
			fieldChanged = "type"
			prevVal = string(existing.Type)
			newVal = string(*req.Type)
			summary = fmt.Sprintf("Updated type from %s to %s", existing.Type, *req.Type)
			existing.Type = *req.Type
		}

		if req.AccountID != nil && *req.AccountID != existing.AccountID {
			if _, err := scope.AccountRepo.GetByID(ctx, userID, *req.AccountID); err != nil {
				return domain.ErrAccountNotFound
			}
			if summary == "" {
				fieldChanged = "account_id"
				prevVal = existing.AccountID.String()
				newVal = req.AccountID.String()
				summary = "Updated account assignment"
			}
			existing.AccountID = *req.AccountID
		}

		if req.DestinationAccountID != nil {
			if *req.DestinationAccountID != uuid.Nil {
				if _, err := scope.AccountRepo.GetByID(ctx, userID, *req.DestinationAccountID); err != nil {
					return domain.ErrAccountNotFound
				}
			}
			existing.DestinationAccountID = req.DestinationAccountID
		}

		if existing.Type == domain.TypeTransfer {
			if existing.DestinationAccountID == nil || *existing.DestinationAccountID == existing.AccountID {
				return domain.ErrInvalidTransferTarget
			}
		}

		if req.Amount != nil {
			if *req.Amount <= 0 {
				return domain.ErrInvalidAmount
			}
			if *req.Amount != existing.Amount {
				oldAmount := existing.Amount
				newAmount := *req.Amount
				fieldChanged = "amount"
				prevVal = fmt.Sprintf("%d", oldAmount)
				newVal = fmt.Sprintf("%d", newAmount)
				summary = fmt.Sprintf("Updated amount from ₹%.2f to ₹%.2f", float64(oldAmount)/100.0, float64(newAmount)/100.0)
				existing.Amount = newAmount
			}
		}

		if req.MerchantName != nil && strings.TrimSpace(*req.MerchantName) != "" && *req.MerchantName != existing.MerchantName {
			if summary == "" {
				fieldChanged = "merchant_name"
				prevVal = existing.MerchantName
				newVal = strings.TrimSpace(*req.MerchantName)
				summary = fmt.Sprintf("Updated merchant to %s", newVal)
			}
			existing.MerchantName = strings.TrimSpace(*req.MerchantName)
		}

		if req.CategoryID != nil && *req.CategoryID != existing.CategoryID {
			if _, err := scope.CategoryRepo.GetByID(ctx, *req.CategoryID); err != nil {
				return domain.ErrCategoryNotFound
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
		if req.PersonalShareAmount != nil {
			if *req.PersonalShareAmount < 0 || *req.PersonalShareAmount > existing.Amount {
				return domain.ErrInvalidSplitTotal
			}
			existing.PersonalShareAmount = req.PersonalShareAmount
		}
		if req.PaidByContactID != nil {
			if *req.PaidByContactID == uuid.Nil {
				existing.PaidByContactID = nil
			} else {
				existing.PaidByContactID = req.PaidByContactID
			}
		}
		if req.PeerSplits != nil {
			existing.PeerSplits = req.PeerSplits
			if len(req.PeerSplits) == 0 {
				if req.PersonalShareAmount == nil {
					existing.PersonalShareAmount = nil
				}
				if req.PaidByContactID == nil {
					existing.PaidByContactID = nil
				}
			} else if req.PaidByContactID == nil && existing.PaidByContactID != nil {
				allOwedToYou := true
				for _, ps := range req.PeerSplits {
					if ps.Direction != domain.PeerDirOwedToYou {
						allOwedToYou = false
						break
					}
				}
				if allOwedToYou {
					existing.PaidByContactID = nil
				}
			}
		}

		if req.IsSplit != nil {
			existing.IsSplit = *req.IsSplit
			if *req.IsSplit && len(req.Splits) > 0 {
				var splitSum domain.IntegerMoney
				for i := range req.Splits {
					if req.Splits[i].Amount <= 0 {
						return domain.ErrInvalidAmount
					}
					splitSum += req.Splits[i].Amount
					if req.Splits[i].ID == uuid.Nil {
						req.Splits[i].ID = uuid.New()
					}
					req.Splits[i].TransactionID = existing.ID
					req.Splits[i].CreatedAt = time.Now().UTC()
				}
				if splitSum != existing.Amount {
					return domain.ErrInvalidSplitTotal
				}
				existing.Splits = req.Splits
			}
		}

		paidByChanged := (oldSnapshot.PaidByContactID == nil) != (existing.PaidByContactID == nil) ||
			(oldSnapshot.PaidByContactID != nil && existing.PaidByContactID != nil && *oldSnapshot.PaidByContactID != *existing.PaidByContactID)

		// Reverse prior deltas on old accounts and apply new deltas atomically
		if amountChanged || accountChanged || destChanged || typeChanged || paidByChanged {
			oldSrc, oldDest := domain.ComputeAccountDeltas(oldSnapshot)
			if oldSrc != 0 {
				if err := scope.AccountRepo.UpdateBalance(ctx, oldSnapshot.AccountID, -oldSrc); err != nil {
					return err
				}
			}
			if oldDest != 0 && oldSnapshot.DestinationAccountID != nil {
				if err := scope.AccountRepo.UpdateBalance(ctx, *oldSnapshot.DestinationAccountID, -oldDest); err != nil {
					return err
				}
			}

			newSrc, newDest := domain.ComputeAccountDeltas(*existing)
			if newSrc != 0 {
				if err := scope.AccountRepo.UpdateBalance(ctx, existing.AccountID, newSrc); err != nil {
					return err
				}
			}
			if newDest != 0 && existing.DestinationAccountID != nil {
				if err := scope.AccountRepo.UpdateBalance(ctx, *existing.DestinationAccountID, newDest); err != nil {
					return err
				}
			}
		}

		var editLog *domain.TransactionEditLog
		if summary != "" {
			editLog = &domain.TransactionEditLog{
				TransactionID:  existing.ID,
				UserID:         userID,
				RevisionNumber: len(existing.EditHistory) + 1,
				FieldChanged:   &fieldChanged,
				PreviousValue:  &prevVal,
				NewValue:       &newVal,
				Summary:        summary,
				CreatedAt:      time.Now().UTC(),
			}
		}

		if err := scope.TransactionRepo.Update(ctx, existing, editLog); err != nil {
			return err
		}
		updatedTx = existing
		return nil
	})
	if err != nil {
		return nil, err
	}
	return updatedTx, nil
}

func (uc *TransactionUseCase) DeleteTransaction(ctx context.Context, userID, id uuid.UUID) error {
	return uc.withScope(ctx, func(scope domain.TxScope) error {
		existing, err := scope.TransactionRepo.GetByID(ctx, userID, id)
		if err != nil {
			return domain.ErrTransactionNotFound
		}
		if domain.HasSettledPeerAllocations(*existing) {
			return domain.ErrSettledTransactionLocked
		}

		// Reverse refund adjustment on linked original expense before deletion
		if existing.IsRefund && existing.LinkedTransactionID != nil && *existing.LinkedTransactionID != uuid.Nil {
			if orig, err := scope.TransactionRepo.GetByID(ctx, userID, *existing.LinkedTransactionID); err == nil {
				prevRefunded := orig.RefundedAmount
				nextRefunded := orig.RefundedAmount - existing.Amount
				if nextRefunded < 0 {
					nextRefunded = 0
				}
				orig.RefundedAmount = nextRefunded
				field := "refunded_amount"
				prevStr := fmt.Sprintf("%d", prevRefunded)
				newStr := fmt.Sprintf("%d", nextRefunded)
				editLog := &domain.TransactionEditLog{
					TransactionID:  orig.ID,
					UserID:         userID,
					RevisionNumber: len(orig.EditHistory) + 1,
					FieldChanged:   &field,
					PreviousValue:  &prevStr,
					NewValue:       &newStr,
					Summary:        fmt.Sprintf("Refund entry of ₹%.2f removed; net spend restored.", float64(existing.Amount)/100.0),
					CreatedAt:      time.Now().UTC(),
				}
				if err := scope.TransactionRepo.Update(ctx, orig, editLog); err != nil {
					return err
				}
			}
		}

		srcDelta, destDelta := domain.ComputeAccountDeltas(*existing)
		if srcDelta != 0 {
			if err := scope.AccountRepo.UpdateBalance(ctx, existing.AccountID, -srcDelta); err != nil {
				return err
			}
		}
		if destDelta != 0 && existing.DestinationAccountID != nil {
			if err := scope.AccountRepo.UpdateBalance(ctx, *existing.DestinationAccountID, -destDelta); err != nil {
				return err
			}
		}

		return scope.TransactionRepo.Delete(ctx, userID, id)
	})
}

func (uc *TransactionUseCase) GetTransaction(ctx context.Context, userID, id uuid.UUID) (*domain.Transaction, error) {
	return uc.txRepo.GetByID(ctx, userID, id)
}

func (uc *TransactionUseCase) ListTransactions(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) ([]domain.Transaction, int64, error) {
	return uc.txRepo.List(ctx, userID, filter)
}

func (uc *TransactionUseCase) ListTransactionFeed(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) (*domain.TransactionFeedResult, error) {
	return uc.txRepo.ListFeed(ctx, userID, filter)
}

type BatchImportResult struct {
	ImportedCount     int                  `json:"imported_count"`
	SkippedDuplicates int                  `json:"skipped_duplicates"`
	Transactions      []domain.Transaction `json:"transactions"`
}

// BatchCreateTransactions imports multiple transactions (e.g., CSV statements) atomically,
// cleanly skipping duplicate sms_reference_id records while adjusting account balances once per row.
func (uc *TransactionUseCase) BatchCreateTransactions(ctx context.Context, userID uuid.UUID, items []CreateTransactionRequest) (*BatchImportResult, error) {
	if len(items) == 0 {
		return &BatchImportResult{Transactions: []domain.Transaction{}}, nil
	}
	if len(items) > 1000 {
		return nil, domain.ErrInvalidAmount
	}

	res := &BatchImportResult{
		Transactions: make([]domain.Transaction, 0, len(items)),
	}

	err := uc.withScope(ctx, func(scope domain.TxScope) error {
		seenRefs := make(map[string]bool)
		now := time.Now().UTC()

		for _, req := range items {
			if req.Amount <= 0 {
				continue
			}
			cleanMerchant := strings.TrimSpace(req.MerchantName)
			if cleanMerchant == "" {
				continue
			}
			if req.SmsReferenceID != nil && *req.SmsReferenceID != "" {
				refKey := strings.TrimSpace(*req.SmsReferenceID)
				if seenRefs[refKey] {
					res.SkippedDuplicates++
					continue
				}
				exists, err := scope.TransactionRepo.ExistsBySmsRef(ctx, userID, refKey)
				if err == nil && exists {
					res.SkippedDuplicates++
					continue
				}
				seenRefs[refKey] = true
			}

			account, err := scope.AccountRepo.GetByID(ctx, userID, req.AccountID)
			if err != nil {
				return domain.ErrAccountNotFound
			}
			if _, err := scope.CategoryRepo.GetByID(ctx, req.CategoryID); err != nil {
				return domain.ErrCategoryNotFound
			}
			if req.Type == domain.TypeTransfer {
				if req.DestinationAccountID == nil || *req.DestinationAccountID == req.AccountID {
					return domain.ErrInvalidTransferTarget
				}
				if _, err := scope.AccountRepo.GetByID(ctx, userID, *req.DestinationAccountID); err != nil {
					return domain.ErrAccountNotFound
				}
			}

			txDate := req.Date
			if txDate.IsZero() {
				txDate = now
			}
			txSource := req.Source
			if txSource == "" {
				txSource = domain.SourceCSVImport
			}
			curr := req.Currency
			if curr == "" {
				curr = account.Currency
			}
			if curr == "" {
				curr = "INR"
			}

			tx := &domain.Transaction{
				ID:                   uuid.New(),
				UserID:               userID,
				AccountID:            req.AccountID,
				DestinationAccountID: req.DestinationAccountID,
				CategoryID:           req.CategoryID,
				Type:                 req.Type,
				Amount:               req.Amount,
				Currency:             curr,
				MerchantName:         cleanMerchant,
				Date:                 txDate,
				Source:               txSource,
				Notes:                req.Notes,
				SmsReferenceID:       req.SmsReferenceID,
				IsRefund:             req.IsRefund,
				CreatedAt:            now,
				UpdatedAt:            now,
			}

			if err := scope.TransactionRepo.Create(ctx, tx); err != nil {
				if err == domain.ErrDuplicateSms {
					res.SkippedDuplicates++
					continue
				}
				return err
			}

			srcDelta, destDelta := domain.ComputeAccountDeltas(*tx)
			if srcDelta != 0 {
				if err := scope.AccountRepo.UpdateBalance(ctx, tx.AccountID, srcDelta); err != nil {
					return err
				}
			}
			if destDelta != 0 && tx.DestinationAccountID != nil {
				if err := scope.AccountRepo.UpdateBalance(ctx, *tx.DestinationAccountID, destDelta); err != nil {
					return err
				}
			}

			res.Transactions = append(res.Transactions, *tx)
			res.ImportedCount++
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return res, nil
}
