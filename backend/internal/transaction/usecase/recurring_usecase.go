package usecase

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type CreateRecurringSeriesRequest struct {
	Title             string                     `json:"title"`
	SeriesKind        domain.RecurringSeriesKind `json:"series_kind"`
	Type              domain.TransactionType     `json:"type"`
	DefaultCategoryID *uuid.UUID                 `json:"default_category_id,omitempty"`
	DefaultAccountID  *uuid.UUID                 `json:"default_account_id,omitempty"`
	ReferenceAmount   *domain.IntegerMoney       `json:"reference_amount,omitempty"`
	MatchKeywords     []string                   `json:"match_keywords"`
	GroupInFeed       *bool                      `json:"group_in_feed,omitempty"`
	Frequency         *domain.RecurringFrequency `json:"frequency,omitempty"`
	DayOfMonth        *int                       `json:"day_of_month,omitempty"`
	NextDueDate       *time.Time                 `json:"next_due_date,omitempty"`
	RemindWhenDue     *bool                      `json:"remind_when_due,omitempty"`
	AutoBackfill      bool                       `json:"auto_backfill,omitempty"`
	TZOffsetMinutes   int                        `json:"-"`
}

type UpdateRecurringSeriesRequest struct {
	Title             *string                     `json:"title,omitempty"`
	SeriesKind        *domain.RecurringSeriesKind `json:"series_kind,omitempty"`
	Type              *domain.TransactionType     `json:"type,omitempty"`
	DefaultCategoryID *uuid.UUID                  `json:"default_category_id,omitempty"`
	ClearCategory     bool                        `json:"clear_default_category,omitempty"`
	DefaultAccountID  *uuid.UUID                  `json:"default_account_id,omitempty"`
	ClearAccount      bool                        `json:"clear_default_account,omitempty"`
	ReferenceAmount   *domain.IntegerMoney        `json:"reference_amount,omitempty"`
	ClearRefAmount    bool                        `json:"clear_reference_amount,omitempty"`
	MatchKeywords     []string                    `json:"match_keywords,omitempty"`
	HasMatchKeywords  bool                        `json:"-"`
	GroupInFeed       *bool                       `json:"group_in_feed,omitempty"`
	Frequency         *domain.RecurringFrequency  `json:"frequency,omitempty"`
	DayOfMonth        *int                        `json:"day_of_month,omitempty"`
	NextDueDate       *time.Time                  `json:"next_due_date,omitempty"`
	RemindWhenDue     *bool                       `json:"remind_when_due,omitempty"`
	Status            *domain.RecurringStatus     `json:"status,omitempty"`
	TZOffsetMinutes   int                         `json:"-"`
}

type BackfillRecurringSeriesResult struct {
	LinkedCount int64                         `json:"linked_count"`
	Detail      *domain.RecurringSeriesDetail `json:"detail"`
}

type RecurringUseCase struct {
	recurringRepo domain.RecurringRepository
	uow           domain.UnitOfWork
}

func NewRecurringUseCase(recurringRepo domain.RecurringRepository, uow domain.UnitOfWork) *RecurringUseCase {
	return &RecurringUseCase{
		recurringRepo: recurringRepo,
		uow:           uow,
	}
}

func validateSeriesFields(series *domain.RecurringSeries) error {
	series.Title = strings.TrimSpace(series.Title)
	if series.Title == "" || len([]rune(series.Title)) > 150 {
		return domain.ErrInvalidRecurringSeries
	}
	if series.SeriesKind != domain.SeriesKindTrackedGroup && series.SeriesKind != domain.SeriesKindScheduledBill {
		return domain.ErrInvalidRecurringSeries
	}
	if series.Type == "" {
		series.Type = domain.TypeExpense
	}
	if series.Type != domain.TypeExpense && series.Type != domain.TypeIncome && series.Type != domain.TypeTransfer {
		return domain.ErrInvalidRecurringSeries
	}
	if series.ReferenceAmount != nil && *series.ReferenceAmount <= 0 {
		return domain.ErrInvalidRecurringSeries
	}
	if series.DayOfMonth != nil && (*series.DayOfMonth < 1 || *series.DayOfMonth > 31) {
		return domain.ErrInvalidRecurringSeries
	}
	if series.Frequency != nil {
		switch *series.Frequency {
		case domain.FreqWeekly, domain.FreqMonthly, domain.FreqQuarterly, domain.FreqYearly:
		default:
			return domain.ErrInvalidRecurringSeries
		}
	}
	if series.Status == "" {
		series.Status = domain.RecurringStatusActive
	}
	switch series.Status {
	case domain.RecurringStatusActive, domain.RecurringStatusPaused, domain.RecurringStatusArchived:
	default:
		return domain.ErrInvalidRecurringSeries
	}
	return nil
}

func (uc *RecurringUseCase) CreateSeries(ctx context.Context, userID uuid.UUID, req CreateRecurringSeriesRequest) (*domain.RecurringSeriesDetail, error) {
	kind := req.SeriesKind
	if kind == "" {
		kind = domain.SeriesKindTrackedGroup
	}
	txType := req.Type
	if txType == "" {
		txType = domain.TypeExpense
	}
	groupInFeed := kind == domain.SeriesKindTrackedGroup
	if req.GroupInFeed != nil {
		groupInFeed = *req.GroupInFeed
	}
	remind := false
	if req.RemindWhenDue != nil {
		remind = *req.RemindWhenDue
	}

	series := &domain.RecurringSeries{
		UserID:            userID,
		Title:             req.Title,
		SeriesKind:        kind,
		Type:              txType,
		DefaultCategoryID: req.DefaultCategoryID,
		DefaultAccountID:  req.DefaultAccountID,
		ReferenceAmount:   req.ReferenceAmount,
		MatchKeywords:     req.MatchKeywords,
		GroupInFeed:       groupInFeed,
		Frequency:         req.Frequency,
		DayOfMonth:        req.DayOfMonth,
		NextDueDate:       req.NextDueDate,
		RemindWhenDue:     remind,
		Status:            domain.RecurringStatusActive,
	}
	if err := validateSeriesFields(series); err != nil {
		return nil, err
	}

	err := uc.runTx(ctx, func(repo domain.RecurringRepository) error {
		if err := repo.CreateSeries(ctx, series); err != nil {
			return err
		}
		if req.AutoBackfill && len(series.MatchKeywords) > 0 {
			if _, err := repo.LinkMatchingTransactions(ctx, userID, series); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return uc.GetSeriesDetail(ctx, userID, series.ID, req.TZOffsetMinutes)
}

func (uc *RecurringUseCase) ListSeries(ctx context.Context, userID uuid.UUID, tzOffsetMinutes int, includeArchived bool) ([]domain.RecurringSeriesWithStats, error) {
	return uc.recurringRepo.ListSeriesWithStats(ctx, userID, tzOffsetMinutes, includeArchived)
}

func (uc *RecurringUseCase) GetSeriesDetail(ctx context.Context, userID, seriesID uuid.UUID, tzOffsetMinutes int) (*domain.RecurringSeriesDetail, error) {
	stats, err := uc.recurringRepo.GetSeriesWithStats(ctx, userID, seriesID, tzOffsetMinutes)
	if err != nil {
		return nil, err
	}
	txs, err := uc.recurringRepo.ListSeriesTransactions(ctx, userID, seriesID, 200)
	if err != nil {
		return nil, err
	}
	if txs == nil {
		txs = []domain.Transaction{}
	}
	unlinkedCount, unlinkedTotal, err := uc.recurringRepo.CountUnlinkedKeywordMatches(ctx, userID, &stats.RecurringSeries)
	if err != nil {
		return nil, err
	}
	return &domain.RecurringSeriesDetail{
		Series:             *stats,
		Transactions:       txs,
		UnlinkedMatchCount: unlinkedCount,
		UnlinkedMatchTotal: unlinkedTotal,
	}, nil
}

func (uc *RecurringUseCase) UpdateSeries(ctx context.Context, userID, seriesID uuid.UUID, req UpdateRecurringSeriesRequest) (*domain.RecurringSeriesDetail, error) {
	err := uc.runTx(ctx, func(repo domain.RecurringRepository) error {
		existing, err := repo.GetSeriesByID(ctx, userID, seriesID)
		if err != nil {
			return err
		}
		if req.Title != nil {
			existing.Title = *req.Title
		}
		if req.SeriesKind != nil {
			existing.SeriesKind = *req.SeriesKind
		}
		if req.Type != nil {
			existing.Type = *req.Type
		}
		if req.ClearCategory {
			existing.DefaultCategoryID = nil
		} else if req.DefaultCategoryID != nil {
			existing.DefaultCategoryID = req.DefaultCategoryID
		}
		if req.ClearAccount {
			existing.DefaultAccountID = nil
		} else if req.DefaultAccountID != nil {
			existing.DefaultAccountID = req.DefaultAccountID
		}
		if req.ClearRefAmount {
			existing.ReferenceAmount = nil
		} else if req.ReferenceAmount != nil {
			existing.ReferenceAmount = req.ReferenceAmount
		}
		if req.HasMatchKeywords {
			existing.MatchKeywords = req.MatchKeywords
		}
		if req.GroupInFeed != nil {
			existing.GroupInFeed = *req.GroupInFeed
		}
		if req.Frequency != nil {
			existing.Frequency = req.Frequency
		}
		if req.DayOfMonth != nil {
			existing.DayOfMonth = req.DayOfMonth
		}
		if req.NextDueDate != nil {
			existing.NextDueDate = req.NextDueDate
		}
		if req.RemindWhenDue != nil {
			existing.RemindWhenDue = *req.RemindWhenDue
		}
		if req.Status != nil {
			existing.Status = *req.Status
		}
		if err := validateSeriesFields(existing); err != nil {
			return err
		}
		return repo.UpdateSeries(ctx, existing)
	})
	if err != nil {
		return nil, err
	}
	return uc.GetSeriesDetail(ctx, userID, seriesID, req.TZOffsetMinutes)
}

func (uc *RecurringUseCase) DeleteSeries(ctx context.Context, userID, seriesID uuid.UUID, hardDelete bool) error {
	return uc.recurringRepo.ArchiveOrDeleteSeries(ctx, userID, seriesID, hardDelete)
}

func (uc *RecurringUseCase) BackfillSeries(ctx context.Context, userID, seriesID uuid.UUID, tzOffsetMinutes int) (*BackfillRecurringSeriesResult, error) {
	var linked int64
	err := uc.runTx(ctx, func(repo domain.RecurringRepository) error {
		series, err := repo.GetSeriesByID(ctx, userID, seriesID)
		if err != nil {
			return err
		}
		n, err := repo.LinkMatchingTransactions(ctx, userID, series)
		if err != nil {
			return err
		}
		linked = n
		return nil
	})
	if err != nil {
		return nil, err
	}
	detail, err := uc.GetSeriesDetail(ctx, userID, seriesID, tzOffsetMinutes)
	if err != nil {
		return nil, err
	}
	return &BackfillRecurringSeriesResult{
		LinkedCount: linked,
		Detail:      detail,
	}, nil
}

func (uc *RecurringUseCase) runTx(ctx context.Context, fn func(repo domain.RecurringRepository) error) error {
	if uc.uow != nil {
		return uc.uow.WithinTransaction(ctx, func(scope domain.TxScope) error {
			if scope.RecurringRepo != nil {
				return fn(scope.RecurringRepo)
			}
			return fn(uc.recurringRepo)
		})
	}
	return fn(uc.recurringRepo)
}
