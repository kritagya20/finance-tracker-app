package usecase

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type CreateContactRequest struct {
	Name              string  `json:"name"`
	Phone             *string `json:"phone,omitempty"`
	IsDefaultFlatmate bool    `json:"is_default_flatmate"`
}

type UpdateContactRequest struct {
	Name              *string `json:"name,omitempty"`
	Phone             *string `json:"phone,omitempty"`
	IsDefaultFlatmate *bool   `json:"is_default_flatmate,omitempty"`
}

type SplitUseCase struct {
	splitRepo domain.SplitContactRepository
	txRepo    domain.TransactionRepository
	accRepo   domain.AccountRepository
	uow       domain.UnitOfWork
}

func NewSplitUseCase(
	splitRepo domain.SplitContactRepository,
	txRepo domain.TransactionRepository,
	accRepo domain.AccountRepository,
	uow domain.UnitOfWork,
) *SplitUseCase {
	return &SplitUseCase{
		splitRepo: splitRepo,
		txRepo:    txRepo,
		accRepo:   accRepo,
		uow:       uow,
	}
}

func (uc *SplitUseCase) CreateContact(ctx context.Context, userID uuid.UUID, req CreateContactRequest) (*domain.SplitContact, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, domain.ErrInvalidContactName
	}
	now := time.Now().UTC()
	c := &domain.SplitContact{
		ID:                uuid.New(),
		UserID:            userID,
		Name:              name,
		Phone:             req.Phone,
		IsDefaultFlatmate: req.IsDefaultFlatmate,
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	if err := uc.splitRepo.CreateContact(ctx, c); err != nil {
		return nil, err
	}
	return c, nil
}

func (uc *SplitUseCase) ListContacts(ctx context.Context, userID uuid.UUID) ([]domain.SplitContact, error) {
	return uc.splitRepo.ListContacts(ctx, userID)
}

func (uc *SplitUseCase) UpdateContact(ctx context.Context, userID, id uuid.UUID, req UpdateContactRequest) (*domain.SplitContact, error) {
	existing, err := uc.splitRepo.GetContactByID(ctx, userID, id)
	if err != nil {
		return nil, domain.ErrSplitContactNotFound
	}
	if req.Name != nil {
		clean := strings.TrimSpace(*req.Name)
		if clean == "" {
			return nil, domain.ErrInvalidContactName
		}
		existing.Name = clean
	}
	if req.Phone != nil {
		existing.Phone = req.Phone
	}
	if req.IsDefaultFlatmate != nil {
		existing.IsDefaultFlatmate = *req.IsDefaultFlatmate
	}
	if err := uc.splitRepo.UpdateContact(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (uc *SplitUseCase) DeleteContact(ctx context.Context, userID, id uuid.UUID) error {
	return uc.splitRepo.DeleteContact(ctx, userID, id)
}

func (uc *SplitUseCase) GetContactLedgers(ctx context.Context, userID uuid.UUID) ([]domain.ContactLedgerSummary, error) {
	contacts, err := uc.splitRepo.ListContacts(ctx, userID)
	if err != nil {
		return nil, err
	}
	txs, _, err := uc.txRepo.List(ctx, userID, domain.TransactionFilter{Limit: 10000, Offset: 0})
	if err != nil {
		return nil, err
	}

	contactMap := make(map[uuid.UUID]domain.SplitContact, len(contacts))
	for _, c := range contacts {
		contactMap[c.ID] = c
	}
	for _, tx := range txs {
		for _, s := range tx.PeerSplits {
			if _, ok := contactMap[s.ContactID]; !ok {
				name := s.ContactName
				if name == "" {
					name = "Shared Contact"
				}
				contactMap[s.ContactID] = domain.SplitContact{
					ID:        s.ContactID,
					UserID:    userID,
					Name:      name,
					CreatedAt: tx.CreatedAt,
					UpdatedAt: tx.UpdatedAt,
				}
			}
		}
	}

	summaries := make([]domain.ContactLedgerSummary, 0, len(contactMap))
	for _, contact := range contactMap {
		var owedToYouOpen, youOweOpen domain.IntegerMoney
		var unsettled, settled, history []domain.Transaction
		lastActivity := contact.CreatedAt

		for _, tx := range txs {
			if tx.IsSettlement && tx.SettlementContactID != nil && *tx.SettlementContactID == contact.ID {
				history = append(history, tx)
				if tx.Date.After(lastActivity) {
					lastActivity = tx.Date
				}
			}
			for _, split := range tx.PeerSplits {
				if split.ContactID != contact.ID {
					continue
				}
				if tx.Date.After(lastActivity) {
					lastActivity = tx.Date
				}
				rem := split.OwedAmount - split.SettledAmount
				if rem > 0 && split.Status != domain.PeerStatusSettled {
					unsettled = append(unsettled, tx)
					if split.Direction == domain.PeerDirOwedToYou {
						owedToYouOpen += rem
					} else {
						youOweOpen += rem
					}
				} else {
					settled = append(settled, tx)
				}
				break
			}
		}

		summaries = append(summaries, domain.ContactLedgerSummary{
			Contact:               contact,
			OwedToYouOpen:         owedToYouOpen,
			YouOweOpen:            youOweOpen,
			NetBalance:            owedToYouOpen - youOweOpen,
			UnsettledCount:        len(unsettled),
			LastActivityAt:        lastActivity,
			UnsettledTransactions: unsettled,
			SettledTransactions:   settled,
			SettlementHistory:     history,
		})
	}

	sort.SliceStable(summaries, func(i, j int) bool {
		aOpen := summaries[i].UnsettledCount > 0
		bOpen := summaries[j].UnsettledCount > 0
		if aOpen != bOpen {
			return aOpen
		}
		if summaries[i].Contact.IsDefaultFlatmate != summaries[j].Contact.IsDefaultFlatmate {
			return summaries[i].Contact.IsDefaultFlatmate
		}
		return summaries[i].LastActivityAt.After(summaries[j].LastActivityAt)
	})
	return summaries, nil
}

func (uc *SplitUseCase) SettleContact(ctx context.Context, userID uuid.UUID, req domain.SettleContactRequest) (*domain.SettleContactResult, error) {
	if req.AmountPaise < 0 {
		return nil, domain.ErrInvalidAmount
	}

	now := time.Now().UTC()
	if req.SettledAt != nil && !req.SettledAt.IsZero() {
		now = req.SettledAt.UTC()
	}

	var res domain.SettleContactResult
	run := func(scope domain.TxScope) error {
		contact, err := scope.SplitContactRepo.GetContactByID(ctx, userID, req.ContactID)
		if err != nil {
			return domain.ErrSplitContactNotFound
		}

		openAllocs, err := scope.SplitContactRepo.ListOpenAllocationsForContact(ctx, userID, req.ContactID)
		if err != nil {
			return err
		}
		if len(openAllocs) == 0 {
			return domain.ErrInvalidSettlement
		}

		txDates := make(map[uuid.UUID]time.Time, len(openAllocs))
		var totalOwed, totalOwe domain.IntegerMoney
		for _, a := range openAllocs {
			rem := a.OwedAmount - a.SettledAmount
			if a.Direction == domain.PeerDirOwedToYou {
				totalOwed += rem
			} else {
				totalOwe += rem
			}
			if _, ok := txDates[a.TransactionID]; !ok {
				if t, err := scope.TransactionRepo.GetByID(ctx, userID, a.TransactionID); err == nil {
					txDates[a.TransactionID] = t.Date
				} else {
					txDates[a.TransactionID] = a.CreatedAt
				}
			}
		}

		netBefore := totalOwed - totalOwe
		if netBefore == 0 && totalOwed == 0 {
			return domain.ErrInvalidSettlement
		}
		if netBefore == 0 && req.AmountPaise > 0 {
			return domain.ErrInvalidSettlement
		}
		if netBefore != 0 && req.AmountPaise == 0 && (totalOwed == 0 || totalOwe == 0) {
			return domain.ErrInvalidAmount
		}

		acc, err := scope.AccountRepo.GetByID(ctx, userID, req.AccountID)
		if err != nil {
			return domain.ErrAccountNotFound
		}

		catID := uuid.MustParse("00000000-0000-0000-0001-000000000009") // System "Other"
		if req.CategoryID != nil && *req.CategoryID != uuid.Nil {
			if _, err := scope.CategoryRepo.GetByID(ctx, *req.CategoryID); err != nil {
				return domain.ErrCategoryNotFound
			}
			catID = *req.CategoryID
		}

		var settlementTx *domain.Transaction
		var settlementTxID *uuid.UUID

		txType := domain.TypeTransfer
		if netBefore > 0 && req.AmountPaise > 0 {
			txType = domain.TypeIncome
		} else if netBefore < 0 && req.AmountPaise > 0 {
			txType = domain.TypeExpense
		}

		if req.AmountPaise > 0 {
			merchant := fmt.Sprintf("Settlement with %s", contact.Name)
			if netBefore > 0 {
				merchant = fmt.Sprintf("Settled by %s", contact.Name)
			} else if netBefore < 0 {
				merchant = fmt.Sprintf("Settled with %s", contact.Name)
			}
			sid := uuid.New()
			settlementTxID = &sid
			settlementTx = &domain.Transaction{
				ID:                  sid,
				UserID:              userID,
				AccountID:           acc.ID,
				CategoryID:          catID,
				Type:                txType,
				Amount:              req.AmountPaise,
				Currency:            acc.Currency,
				MerchantName:        merchant,
				Date:                now,
				Source:              domain.SourceManual,
				Notes:               req.Notes,
				IsSettlement:        true,
				SettlementContactID: &req.ContactID,
			}
			if err := scope.TransactionRepo.Create(ctx, settlementTx); err != nil {
				return err
			}
			delta, _ := domain.ComputeAccountDeltas(*settlementTx)
			if delta != 0 {
				if err := scope.AccountRepo.UpdateBalance(ctx, acc.ID, delta); err != nil {
					return err
				}
			}
		}

		plan := domain.PlanFifoSettlement(openAllocs, txDates, req.ContactID, req.AmountPaise, settlementTxID, now)
		for i := range plan.UpdatedAllocations {
			if err := scope.SplitContactRepo.UpdateAllocation(ctx, &plan.UpdatedAllocations[i]); err != nil {
				return err
			}
		}

		res = domain.SettleContactResult{
			SettlementTransaction: settlementTx,
			UpdatedAllocations:    plan.UpdatedAllocations,
			SettledTotalApplied:   plan.SettledTotalApplied,
		}
		return nil
	}

	if uc.uow != nil {
		if err := uc.uow.WithinTransaction(ctx, run); err != nil {
			return nil, err
		}
	} else {
		if err := run(domain.TxScope{
			TransactionRepo:  uc.txRepo,
			AccountRepo:      uc.accRepo,
			SplitContactRepo: uc.splitRepo,
		}); err != nil {
			return nil, err
		}
	}
	return &res, nil
}
