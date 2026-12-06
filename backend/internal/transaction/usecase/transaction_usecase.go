package usecase

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/importer"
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
	RecurringSeriesID    *uuid.UUID                   `json:"recurring_series_id,omitempty"`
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
	RecurringSeriesID    *uuid.UUID                   `json:"recurring_series_id,omitempty"`
	ClearRecurringSeries bool                         `json:"clear_recurring_series,omitempty"`
}

type TransactionUseCase struct {
	txRepo        domain.TransactionRepository
	accountRepo   domain.AccountRepository
	categoryRepo  domain.CategoryRepository
	budgetRepo    domain.BudgetRepository
	notifRepo     domain.NotificationRepository
	recurringRepo domain.RecurringRepository
	uow           domain.UnitOfWork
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

func (uc *TransactionUseCase) SetRecurringRepository(repo domain.RecurringRepository) {
	uc.recurringRepo = repo
}

func (uc *TransactionUseCase) SetNotificationDependencies(budgetRepo domain.BudgetRepository, notifRepo domain.NotificationRepository) {
	uc.budgetRepo = budgetRepo
	uc.notifRepo = notifRepo
}

func (uc *TransactionUseCase) resolveRecurringRepo(scope domain.TxScope) domain.RecurringRepository {
	if scope.RecurringRepo != nil {
		return scope.RecurringRepo
	}
	return uc.recurringRepo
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
			RecurringSeriesID:    req.RecurringSeriesID,
			CreatedAt:            now,
			UpdatedAt:            now,
		}

		if recRepo := uc.resolveRecurringRepo(scope); recRepo != nil {
			if tx.RecurringSeriesID != nil {
				if _, sErr := recRepo.GetSeriesByID(ctx, userID, *tx.RecurringSeriesID); sErr != nil {
					return sErr
				}
			} else if !tx.IsSettlement && !tx.IsRefund {
				noteStr := ""
				if tx.Notes != nil {
					noteStr = *tx.Notes
				}
				catID := tx.CategoryID
				if matchedID, mErr := recRepo.FindAutoMatchSeriesID(ctx, userID, tx.Type, tx.MerchantName, noteStr, &catID); mErr == nil && matchedID != nil {
					tx.RecurringSeriesID = matchedID
				}
			}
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

		if tx.Type == domain.TypeExpense && !tx.IsSettlement {
			budR := uc.budgetRepo
			if scope.BudgetRepo != nil {
				budR = scope.BudgetRepo
			}
			notR := uc.notifRepo
			if scope.NotificationRepo != nil {
				notR = scope.NotificationRepo
			}
			_ = checkAndEmitBudgetAlerts(ctx, userID, tx.CategoryID, tx.Date, &tx.ID, scope.TransactionRepo, budR, scope.CategoryRepo, notR)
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
		now := time.Now().UTC()

		nextRevision := 1
		for _, log := range existing.EditHistory {
			if log.RevisionNumber >= nextRevision {
				nextRevision = log.RevisionNumber + 1
			}
		}

		var editLogs []*domain.TransactionEditLog
		appendEditLog := func(field, prev, next, summary string) {
			f := field
			p := prev
			n := next
			editLogs = append(editLogs, &domain.TransactionEditLog{
				TransactionID:  existing.ID,
				UserID:         userID,
				RevisionNumber: nextRevision,
				FieldChanged:   &f,
				PreviousValue:  &p,
				NewValue:       &n,
				Summary:        summary,
				CreatedAt:      now,
			})
			nextRevision++
		}

		if req.Type != nil && *req.Type != existing.Type {
			appendEditLog(
				"type",
				string(existing.Type),
				string(*req.Type),
				fmt.Sprintf("Changed type from %s to %s", formatTxTypeLabel(existing.Type), formatTxTypeLabel(*req.Type)),
			)
			existing.Type = *req.Type
		}

		if req.AccountID != nil && *req.AccountID != existing.AccountID {
			oldAccName := "Previous account"
			if oldAcc, err := scope.AccountRepo.GetByID(ctx, userID, existing.AccountID); err == nil && oldAcc != nil {
				oldAccName = oldAcc.Name
			}
			newAcc, err := scope.AccountRepo.GetByID(ctx, userID, *req.AccountID)
			if err != nil {
				return domain.ErrAccountNotFound
			}
			appendEditLog(
				"account_id",
				existing.AccountID.String(),
				req.AccountID.String(),
				fmt.Sprintf("Changed account from %s to %s", oldAccName, newAcc.Name),
			)
			existing.AccountID = *req.AccountID
		}

		if req.DestinationAccountID != nil {
			var nextDest *uuid.UUID
			newDestName := "None"
			if *req.DestinationAccountID != uuid.Nil {
				destAcc, err := scope.AccountRepo.GetByID(ctx, userID, *req.DestinationAccountID)
				if err != nil {
					return domain.ErrAccountNotFound
				}
				idCopy := *req.DestinationAccountID
				nextDest = &idCopy
				newDestName = destAcc.Name
			}
			if !sameUUIDPtr(existing.DestinationAccountID, nextDest) {
				oldDestStr := ""
				oldDestName := "None"
				if existing.DestinationAccountID != nil {
					oldDestStr = existing.DestinationAccountID.String()
					if oldDest, err := scope.AccountRepo.GetByID(ctx, userID, *existing.DestinationAccountID); err == nil && oldDest != nil {
						oldDestName = oldDest.Name
					}
				}
				newDestStr := ""
				if nextDest != nil {
					newDestStr = nextDest.String()
				}
				appendEditLog(
					"destination_account_id",
					oldDestStr,
					newDestStr,
					fmt.Sprintf("Changed destination account from %s to %s", oldDestName, newDestName),
				)
			}
			existing.DestinationAccountID = nextDest
		} else if existing.Type != domain.TypeTransfer {
			existing.DestinationAccountID = nil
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
				appendEditLog(
					"amount",
					fmt.Sprintf("%d", oldAmount),
					fmt.Sprintf("%d", newAmount),
					fmt.Sprintf("Updated amount from ₹%.2f to ₹%.2f", float64(oldAmount)/100.0, float64(newAmount)/100.0),
				)
				existing.Amount = newAmount
			}
		}

		if req.MerchantName != nil {
			cleanMerchant := strings.TrimSpace(*req.MerchantName)
			if cleanMerchant != "" && cleanMerchant != existing.MerchantName {
				appendEditLog(
					"merchant_name",
					existing.MerchantName,
					cleanMerchant,
					fmt.Sprintf("Renamed merchant from \"%s\" to \"%s\"", truncateAuditSnippet(existing.MerchantName, 40), truncateAuditSnippet(cleanMerchant, 40)),
				)
				existing.MerchantName = cleanMerchant
			}
		}

		if req.CategoryID != nil && *req.CategoryID != existing.CategoryID {
			oldCatName := "Previous category"
			if oldCat, err := scope.CategoryRepo.GetByID(ctx, existing.CategoryID); err == nil && oldCat != nil {
				oldCatName = oldCat.Name
			}
			newCat, err := scope.CategoryRepo.GetByID(ctx, *req.CategoryID)
			if err != nil {
				return domain.ErrCategoryNotFound
			}
			appendEditLog(
				"category_id",
				existing.CategoryID.String(),
				req.CategoryID.String(),
				fmt.Sprintf("Updated category from %s to %s", oldCatName, newCat.Name),
			)
			existing.CategoryID = *req.CategoryID
		}

		if req.Date != nil && !req.Date.IsZero() {
			nextDate := req.Date.UTC()
			if !nextDate.Equal(existing.Date.UTC()) {
				appendEditLog(
					"date",
					existing.Date.UTC().Format(time.RFC3339),
					nextDate.Format(time.RFC3339),
					fmt.Sprintf("Changed date from %s to %s", existing.Date.Local().Format("02 Jan 2006"), req.Date.Local().Format("02 Jan 2006")),
				)
				existing.Date = *req.Date
			}
		}

		if req.Notes != nil {
			prevNotes := ""
			if existing.Notes != nil {
				prevNotes = strings.TrimSpace(*existing.Notes)
			}
			nextNotes := strings.TrimSpace(*req.Notes)
			if prevNotes != nextNotes {
				switch {
				case prevNotes == "" && nextNotes != "":
					appendEditLog("notes", prevNotes, nextNotes, fmt.Sprintf("Added notes: \"%s\"", truncateAuditSnippet(nextNotes, 60)))
				case prevNotes != "" && nextNotes == "":
					appendEditLog("notes", prevNotes, nextNotes, "Removed notes")
				default:
					appendEditLog(
						"notes",
						prevNotes,
						nextNotes,
						fmt.Sprintf("Updated notes from \"%s\" to \"%s\"", truncateAuditSnippet(prevNotes, 40), truncateAuditSnippet(nextNotes, 40)),
					)
				}
			}
			if nextNotes == "" {
				existing.Notes = nil
			} else {
				nCopy := nextNotes
				existing.Notes = &nCopy
			}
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

		if (req.PeerSplits != nil || req.PersonalShareAmount != nil || req.PaidByContactID != nil) &&
			hasPeerSplitConfigChanged(
				oldSnapshot.PeerSplits,
				oldSnapshot.PersonalShareAmount,
				oldSnapshot.PaidByContactID,
				existing.PeerSplits,
				existing.PersonalShareAmount,
				existing.PaidByContactID,
			) {
			effectiveShare := existing.Amount
			if existing.PersonalShareAmount != nil {
				effectiveShare = *existing.PersonalShareAmount
			}
			prevShare := oldSnapshot.Amount
			if oldSnapshot.PersonalShareAmount != nil {
				prevShare = *oldSnapshot.PersonalShareAmount
			}
			switch {
			case len(oldSnapshot.PeerSplits) == 0 && len(existing.PeerSplits) > 0:
				appendEditLog(
					"peer_splits",
					"unsplit",
					fmt.Sprintf("%d", effectiveShare),
					fmt.Sprintf("Split expense (₹%.2f your share)", float64(effectiveShare)/100.0),
				)
			case len(oldSnapshot.PeerSplits) > 0 && len(existing.PeerSplits) == 0:
				appendEditLog(
					"peer_splits",
					fmt.Sprintf("%d", prevShare),
					"unsplit",
					"Removed expense split",
				)
			default:
				appendEditLog(
					"peer_splits",
					fmt.Sprintf("%d", prevShare),
					fmt.Sprintf("%d", effectiveShare),
					fmt.Sprintf("Updated expense split (₹%.2f your share)", float64(effectiveShare)/100.0),
				)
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

		recRepo := uc.resolveRecurringRepo(scope)
		if req.ClearRecurringSeries && existing.RecurringSeriesID != nil {
			oldIDStr := existing.RecurringSeriesID.String()
			oldTitle := oldIDStr
			if recRepo != nil {
				if oldS, gErr := recRepo.GetSeriesByID(ctx, userID, *existing.RecurringSeriesID); gErr == nil {
					oldTitle = oldS.Title
				}
			}
			existing.RecurringSeriesID = nil
			appendEditLog("recurring_series_id", oldIDStr, "", fmt.Sprintf("Removed from %s series", oldTitle))
		} else if req.RecurringSeriesID != nil {
			if recRepo != nil {
				targetS, sErr := recRepo.GetSeriesByID(ctx, userID, *req.RecurringSeriesID)
				if sErr != nil {
					return sErr
				}
				if existing.RecurringSeriesID == nil || *existing.RecurringSeriesID != targetS.ID {
					oldVal := ""
					if existing.RecurringSeriesID != nil {
						oldVal = existing.RecurringSeriesID.String()
					}
					idCopy := targetS.ID
					existing.RecurringSeriesID = &idCopy
					appendEditLog("recurring_series_id", oldVal, targetS.ID.String(), fmt.Sprintf("Linked to %s series", targetS.Title))
				}
			} else if existing.RecurringSeriesID == nil || *existing.RecurringSeriesID != *req.RecurringSeriesID {
				idCopy := *req.RecurringSeriesID
				existing.RecurringSeriesID = &idCopy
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

		if err := scope.TransactionRepo.Update(ctx, existing, editLogs...); err != nil {
			return err
		}
		for _, log := range editLogs {
			if log != nil {
				existing.EditHistory = append(existing.EditHistory, *log)
			}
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

// BatchCreateTransactions imports multiple transactions (e.g., CSV/Excel statements) atomically,
// cleanly skipping duplicate reference IDs and replay keyless duplicates while guarding bounds.
func (uc *TransactionUseCase) BatchCreateTransactions(ctx context.Context, userID uuid.UUID, items []CreateTransactionRequest) (*BatchImportResult, error) {
	if len(items) == 0 {
		return &BatchImportResult{Transactions: []domain.Transaction{}}, nil
	}
	if len(items) > importer.MaxParsedRows {
		return nil, domain.ErrInvalidAmount
	}

	res := &BatchImportResult{
		Transactions: make([]domain.Transaction, 0, len(items)),
	}

	err := uc.withScope(ctx, func(scope domain.TxScope) error {
		seenRefs := make(map[string]bool)
		now := time.Now().UTC()

		var (
			needsKeylessLookup bool
			minDate, maxDate   time.Time
		)
		for _, req := range items {
			txSource := req.Source
			if txSource == "" {
				txSource = domain.SourceCSVImport
			}
			hasRef := req.SmsReferenceID != nil && strings.TrimSpace(*req.SmsReferenceID) != ""
			if !hasRef && txSource == domain.SourceCSVImport {
				needsKeylessLookup = true
			}
			d := req.Date
			if d.IsZero() {
				d = now
			}
			if minDate.IsZero() || d.Before(minDate) {
				minDate = d
			}
			if maxDate.IsZero() || d.After(maxDate) {
				maxDate = d
			}
		}

		// Preload existing transactions in the imported date window so keyless (no RefID) rows
		// cannot corrupt balances on accidental double-submit or repeat uploads.
		existingDBExactCounts := make(map[string]int)
		if needsKeylessLookup && !minDate.IsZero() {
			winStart := minDate.AddDate(0, 0, -1)
			winEnd := maxDate.AddDate(0, 0, 1)
			existing, _, listErr := scope.TransactionRepo.List(ctx, userID, domain.TransactionFilter{
				StartDate: &winStart,
				EndDate:   &winEnd,
				Limit:     5000,
			})
			if listErr == nil {
				for _, etx := range existing {
					k := etx.AccountID.String() + "|" + importer.BuildExactSignature(etx.Date, int64(etx.Amount), etx.MerchantName)
					existingDBExactCounts[k]++
				}
			}
		}

		for _, req := range items {
			if req.Amount <= 0 {
				continue
			}
			if int64(req.Amount) > importer.MaxAmountPaise {
				return domain.ErrInvalidAmount
			}
			cleanMerchant := importer.SanitizeSpreadsheetText(req.MerchantName, importer.MaxMerchantLen)
			if cleanMerchant == "" {
				continue
			}

			txDate := req.Date
			if txDate.IsZero() {
				txDate = now
			}
			if txDate.Year() < 1990 || txDate.After(now.AddDate(0, 0, 31)) {
				return domain.ErrInvalidDate
			}

			txSource := req.Source
			if txSource == "" {
				txSource = domain.SourceCSVImport
			}

			var cleanRef *string
			if req.SmsReferenceID != nil {
				sanitizedRef := importer.SanitizeSpreadsheetText(*req.SmsReferenceID, importer.MaxRefLen)
				if sanitizedRef != "" {
					cleanRef = &sanitizedRef
				}
			}

			if cleanRef != nil {
				if seenRefs[*cleanRef] {
					res.SkippedDuplicates++
					continue
				}
				exists, err := scope.TransactionRepo.ExistsBySmsRef(ctx, userID, *cleanRef)
				if err == nil && exists {
					res.SkippedDuplicates++
					continue
				}
				seenRefs[*cleanRef] = true
			} else if txSource == domain.SourceCSVImport {
				sigKey := req.AccountID.String() + "|" + importer.BuildExactSignature(txDate, int64(req.Amount), cleanMerchant)
				if existingDBExactCounts[sigKey] > 0 {
					existingDBExactCounts[sigKey]--
					res.SkippedDuplicates++
					continue
				}
			}

			var cleanNotes *string
			if req.Notes != nil {
				sanitizedNotes := importer.SanitizeSpreadsheetText(*req.Notes, 256)
				if sanitizedNotes != "" {
					cleanNotes = &sanitizedNotes
				}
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

			curr := req.Currency
			if curr == "" {
				curr = account.Currency
			}
			if curr == "" {
				curr = "INR"
			}

			recSeriesID := req.RecurringSeriesID
			if recSeriesID == nil && !req.IsRefund && !req.IsSettlement {
				if recRepo := uc.resolveRecurringRepo(scope); recRepo != nil {
					noteStr := ""
					if cleanNotes != nil {
						noteStr = *cleanNotes
					}
					catID := req.CategoryID
					if matchedID, mErr := recRepo.FindAutoMatchSeriesID(ctx, userID, req.Type, cleanMerchant, noteStr, &catID); mErr == nil && matchedID != nil {
						recSeriesID = matchedID
					}
				}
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
				Notes:                cleanNotes,
				SmsReferenceID:       cleanRef,
				IsRefund:             req.IsRefund,
				RecurringSeriesID:    recSeriesID,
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

func formatTxTypeLabel(t domain.TransactionType) string {
	switch t {
	case domain.TypeExpense:
		return "Expense"
	case domain.TypeIncome:
		return "Income"
	case domain.TypeTransfer:
		return "Transfer"
	default:
		return string(t)
	}
}

func truncateAuditSnippet(s string, maxRunes int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= maxRunes || maxRunes <= 3 {
		return string(r)
	}
	return string(r[:maxRunes-3]) + "..."
}

func sameUUIDPtr(a, b *uuid.UUID) bool {
	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

func hasPeerSplitConfigChanged(
	oldSplits []domain.PeerSplitAllocation,
	oldShare *domain.IntegerMoney,
	oldPaidBy *uuid.UUID,
	nextSplits []domain.PeerSplitAllocation,
	nextShare *domain.IntegerMoney,
	nextPaidBy *uuid.UUID,
) bool {
	if !sameUUIDPtr(oldPaidBy, nextPaidBy) {
		return true
	}
	if (oldShare == nil) != (nextShare == nil) {
		return true
	}
	if oldShare != nil && nextShare != nil && *oldShare != *nextShare {
		return true
	}
	if len(oldSplits) != len(nextSplits) {
		return true
	}
	for i := range oldSplits {
		if oldSplits[i].ContactID != nextSplits[i].ContactID ||
			oldSplits[i].Direction != nextSplits[i].Direction ||
			oldSplits[i].OwedAmount != nextSplits[i].OwedAmount {
			return true
		}
	}
	return false
}
