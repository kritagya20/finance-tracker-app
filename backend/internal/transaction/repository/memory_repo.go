package repository

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

// MemoryStore holds the in-memory state shared across all ledger repositories.
type MemoryStore struct {
	mu            sync.RWMutex
	uowMu         sync.Mutex
	transactions  map[uuid.UUID]*domain.Transaction
	accounts      map[uuid.UUID]*domain.Account
	categories    map[uuid.UUID]*domain.Category
	budgets       map[string]*domain.Budget // key: userID:categoryID:period
	profiles      map[uuid.UUID]*domain.UserFinancialProfile
	notifications map[uuid.UUID]*domain.Notification
	editLogs      map[uuid.UUID][]domain.TransactionEditLog
	splitContacts   map[uuid.UUID]*domain.SplitContact
	allocations     map[uuid.UUID]*domain.PeerSplitAllocation
	recurringSeries map[uuid.UUID]*domain.RecurringSeries
	pushTokens      map[string]*domain.DevicePushToken
	bugReports      []domain.BugReport
}

// Fixed system category UUIDs for backward compatibility (canonical definitions live in domain).
var (
	CatDiningID        = domain.CatDiningID
	CatGroceriesID     = domain.CatGroceriesID
	CatFuelID          = domain.CatFuelID
	CatBillsID         = domain.CatBillsID
	CatEntertainmentID = domain.CatEntertainmentID
	CatShoppingID      = domain.CatShoppingID
	CatSalaryID        = domain.CatSalaryID
	CatFreelanceID     = domain.CatFreelanceID
	CatOtherID         = domain.CatOtherID
)

func NewMemoryStore() *MemoryStore {
	store := &MemoryStore{
		transactions:    make(map[uuid.UUID]*domain.Transaction),
		accounts:        make(map[uuid.UUID]*domain.Account),
		categories:      make(map[uuid.UUID]*domain.Category),
		budgets:         make(map[string]*domain.Budget),
		profiles:        make(map[uuid.UUID]*domain.UserFinancialProfile),
		notifications:   make(map[uuid.UUID]*domain.Notification),
		editLogs:        make(map[uuid.UUID][]domain.TransactionEditLog),
		splitContacts:   make(map[uuid.UUID]*domain.SplitContact),
		allocations:     make(map[uuid.UUID]*domain.PeerSplitAllocation),
		recurringSeries: make(map[uuid.UUID]*domain.RecurringSeries),
		pushTokens:      make(map[string]*domain.DevicePushToken),
	}
	store.seedDefaults()
	return store
}

func (s *MemoryStore) seedDefaults() {
	now := time.Now().UTC()
	defaults := []domain.Category{
		{ID: CatDiningID, Name: "Dining", IconName: "UtensilsCrossed", ColorHex: "#f59e0b", BgClass: "bg-amber-500/15", TextClass: "text-amber-400", Classification: domain.ClassWants, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatGroceriesID, Name: "Groceries", IconName: "ShoppingCart", ColorHex: "#10b981", BgClass: "bg-emerald-500/15", TextClass: "text-emerald-400", Classification: domain.ClassNeeds, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatFuelID, Name: "Fuel/Travel", IconName: "Fuel", ColorHex: "#38bdf8", BgClass: "bg-sky-500/15", TextClass: "text-sky-400", Classification: domain.ClassNeeds, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatBillsID, Name: "Bills", IconName: "Receipt", ColorHex: "#a855f7", BgClass: "bg-violet-500/15", TextClass: "text-violet-400", Classification: domain.ClassNeeds, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatEntertainmentID, Name: "Entertainment", IconName: "Film", ColorHex: "#ec4899", BgClass: "bg-pink-500/15", TextClass: "text-pink-400", Classification: domain.ClassWants, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatShoppingID, Name: "Shopping", IconName: "ShoppingBag", ColorHex: "#f97316", BgClass: "bg-orange-500/15", TextClass: "text-orange-400", Classification: domain.ClassWants, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatSalaryID, Name: "Salary", IconName: "Briefcase", ColorHex: "#10b981", BgClass: "bg-emerald-500/15", TextClass: "text-emerald-400", Classification: domain.ClassIncome, IsIncome: true, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatFreelanceID, Name: "Freelance", IconName: "DollarSign", ColorHex: "#06b6d4", BgClass: "bg-cyan-500/15", TextClass: "text-cyan-400", Classification: domain.ClassIncome, IsIncome: true, IsDefault: true, CreatedAt: now, UpdatedAt: now},
		{ID: CatOtherID, Name: "Other", IconName: "CircleDollarSign", ColorHex: "#94a3b8", BgClass: "bg-slate-500/15", TextClass: "text-slate-400", Classification: domain.ClassUncategorized, IsIncome: false, IsDefault: true, CreatedAt: now, UpdatedAt: now},
	}
	for _, c := range defaults {
		catCopy := c
		s.categories[c.ID] = &catCopy
	}
}

// MemoryRepositories holds all repository implementations backed by a shared MemoryStore.
type MemoryRepositories struct {
	Store            *MemoryStore
	TransactionRepo  domain.TransactionRepository
	AccountRepo      domain.AccountRepository
	CategoryRepo     domain.CategoryRepository
	BudgetRepo       domain.BudgetRepository
	AnalyticsRepo    domain.AnalyticsRepository
	ProfileRepo      domain.ProfileRepository
	NotificationRepo domain.NotificationRepository
	SplitContactRepo domain.SplitContactRepository
	BugReportRepo    domain.BugReportRepository
	ReferenceRepo    domain.ReferenceRepository
	RecurringRepo    domain.RecurringRepository
	PushTokenRepo    domain.PushTokenRepository
	UnitOfWork       domain.UnitOfWork
}

func NewMemoryRepositories() *MemoryRepositories {
	store := NewMemoryStore()
	txRepo := NewMemoryTransactionRepository(store)
	accRepo := NewMemoryAccountRepository(store)
	catRepo := NewMemoryCategoryRepository(store)
	budRepo := NewMemoryBudgetRepository(store)
	profRepo := NewMemoryProfileRepository(store)
	notifRepo := NewMemoryNotificationRepository(store)
	splitRepo := NewMemorySplitContactRepository(store)
	bugRepo := NewMemoryBugReportRepository(store)
	recRepo := NewMemoryRecurringRepository(store)
	pushRepo := NewMemoryPushTokenRepository(store)
	return &MemoryRepositories{
		Store:            store,
		TransactionRepo:  txRepo,
		AccountRepo:      accRepo,
		CategoryRepo:     catRepo,
		BudgetRepo:       budRepo,
		AnalyticsRepo:    NewMemoryAnalyticsRepository(store),
		ProfileRepo:      profRepo,
		NotificationRepo: notifRepo,
		SplitContactRepo: splitRepo,
		BugReportRepo:    bugRepo,
		ReferenceRepo:    NewMemoryReferenceRepository(),
		RecurringRepo:    recRepo,
		PushTokenRepo:    pushRepo,
		UnitOfWork: &MemoryUnitOfWork{
			store: store,
			scope: domain.TxScope{
				TransactionRepo:  txRepo,
				AccountRepo:      accRepo,
				CategoryRepo:     catRepo,
				BudgetRepo:       budRepo,
				ProfileRepo:      profRepo,
				NotificationRepo: notifRepo,
				SplitContactRepo: splitRepo,
				RecurringRepo:    recRepo,
			},
		},
	}
}

type MemoryUnitOfWork struct {
	store *MemoryStore
	scope domain.TxScope
}

func (u *MemoryUnitOfWork) WithinTransaction(ctx context.Context, fn func(scope domain.TxScope) error) error {
	u.store.uowMu.Lock()
	defer u.store.uowMu.Unlock()

	u.store.mu.Lock()
	accSnap := make(map[uuid.UUID]*domain.Account, len(u.store.accounts))
	for k, v := range u.store.accounts {
		c := *v
		accSnap[k] = &c
	}
	txSnap := make(map[uuid.UUID]*domain.Transaction, len(u.store.transactions))
	for k, v := range u.store.transactions {
		c := *v
		txSnap[k] = &c
	}
	notifSnap := make(map[uuid.UUID]*domain.Notification, len(u.store.notifications))
	for k, v := range u.store.notifications {
		c := *v
		notifSnap[k] = &c
	}
	allocSnap := make(map[uuid.UUID]*domain.PeerSplitAllocation, len(u.store.allocations))
	for k, v := range u.store.allocations {
		c := *v
		allocSnap[k] = &c
	}
	u.store.mu.Unlock()

	if err := fn(u.scope); err != nil {
		u.store.mu.Lock()
		u.store.accounts = accSnap
		u.store.transactions = txSnap
		u.store.notifications = notifSnap
		u.store.allocations = allocSnap
		u.store.mu.Unlock()
		return err
	}
	return nil
}

// =====================================================================
// TransactionRepository Implementation
// =====================================================================

type MemoryTransactionRepository struct {
	store *MemoryStore
}

func NewMemoryTransactionRepository(store *MemoryStore) *MemoryTransactionRepository {
	return &MemoryTransactionRepository{store: store}
}

func (r *MemoryTransactionRepository) Create(ctx context.Context, tx *domain.Transaction) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	if tx.ID == uuid.Nil {
		tx.ID = uuid.New()
	}
	now := time.Now().UTC()
	tx.CreatedAt = now
	tx.UpdatedAt = now

	// Check SMS ref uniqueness if provided
	if tx.SmsReferenceID != nil && *tx.SmsReferenceID != "" {
		for _, existing := range r.store.transactions {
			if existing.UserID == tx.UserID && existing.SmsReferenceID != nil && *existing.SmsReferenceID == *tx.SmsReferenceID {
				return domain.ErrDuplicateSms
			}
		}
	}

	txCopy := *tx
	for i := range txCopy.PeerSplits {
		if txCopy.PeerSplits[i].ID == uuid.Nil {
			txCopy.PeerSplits[i].ID = uuid.New()
		}
		txCopy.PeerSplits[i].TransactionID = tx.ID
		txCopy.PeerSplits[i].UserID = tx.UserID
		if txCopy.PeerSplits[i].Status == "" {
			txCopy.PeerSplits[i].Status = domain.PeerStatusOpen
		}
		txCopy.PeerSplits[i].CreatedAt = now
		txCopy.PeerSplits[i].UpdatedAt = now
		aCopy := txCopy.PeerSplits[i]
		r.store.allocations[aCopy.ID] = &aCopy
	}
	r.store.transactions[tx.ID] = &txCopy
	return nil
}

func (r *MemoryTransactionRepository) GetByID(ctx context.Context, userID, id uuid.UUID) (*domain.Transaction, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	tx, exists := r.store.transactions[id]
	if !exists || tx.UserID != userID {
		return nil, domain.ErrTransactionNotFound
	}
	txCopy := *tx
	if logs, ok := r.store.editLogs[id]; ok {
		txCopy.EditHistory = logs
	}
	return &txCopy, nil
}

func (r *MemoryTransactionRepository) filterAndSortLocked(userID uuid.UUID, filter domain.TransactionFilter) []domain.Transaction {
	var matching []domain.Transaction
	for _, tx := range r.store.transactions {
		if tx.UserID != userID {
			continue
		}
		if filter.Type != nil && tx.Type != *filter.Type {
			continue
		}
		if filter.CategoryID != nil && tx.CategoryID != *filter.CategoryID {
			continue
		}
		if filter.AccountID != nil && tx.AccountID != *filter.AccountID && (tx.DestinationAccountID == nil || *tx.DestinationAccountID != *filter.AccountID) {
			continue
		}
		if filter.RecurringSeriesID != nil && (tx.RecurringSeriesID == nil || *tx.RecurringSeriesID != *filter.RecurringSeriesID) {
			continue
		}
		if filter.Source != nil && tx.Source != *filter.Source {
			continue
		}
		if filter.StartDate != nil && tx.Date.Before(*filter.StartDate) {
			continue
		}
		if filter.EndDate != nil && tx.Date.After(*filter.EndDate) {
			continue
		}
		if filter.SearchQuery != nil && strings.TrimSpace(*filter.SearchQuery) != "" {
			q := strings.ToLower(strings.TrimSpace(*filter.SearchQuery))
			mMatch := strings.Contains(strings.ToLower(tx.MerchantName), q)
			nMatch := tx.Notes != nil && strings.Contains(strings.ToLower(*tx.Notes), q)
			cMatch := false
			if cat, ok := r.store.categories[tx.CategoryID]; ok && cat != nil {
				cMatch = strings.Contains(strings.ToLower(cat.Name), q)
			}
			if !mMatch && !nMatch && !cMatch {
				continue
			}
		}
		if len(filter.AmountBuckets) > 0 {
			matchedBucket := false
			for _, b := range filter.AmountBuckets {
				okMin := b.Min == nil || (b.MinExclusive && tx.Amount > *b.Min) || (!b.MinExclusive && tx.Amount >= *b.Min)
				okMax := b.Max == nil || tx.Amount <= *b.Max
				if okMin && okMax {
					matchedBucket = true
					break
				}
			}
			if !matchedBucket {
				continue
			}
		}
		if filter.InvestmentOnly {
			cat, ok := r.store.categories[tx.CategoryID]
			isInv := ok && cat != nil && cat.Classification == domain.ClassSavings
			if !isInv {
				lm := strings.ToLower(tx.MerchantName)
				ln := ""
				if tx.Notes != nil {
					ln = strings.ToLower(*tx.Notes)
				}
				isInv = strings.Contains(lm, "invest") ||
					strings.Contains(lm, "sip") ||
					strings.Contains(lm, "zerodha") ||
					strings.Contains(lm, "groww") ||
					strings.Contains(ln, "mutual fund") ||
					strings.Contains(ln, "stock")
			}
			if !isInv {
				continue
			}
		}
		txCopy := *tx
		if logs, ok := r.store.editLogs[tx.ID]; ok && len(logs) > 0 {
			logsCopy := make([]domain.TransactionEditLog, len(logs))
			copy(logsCopy, logs)
			txCopy.EditHistory = logsCopy
		}
		matching = append(matching, txCopy)
	}

	// Deterministic total order: date DESC, created_at DESC, id DESC
	sort.Slice(matching, func(i, j int) bool {
		if !matching[i].Date.Equal(matching[j].Date) {
			return matching[i].Date.After(matching[j].Date)
		}
		if !matching[i].CreatedAt.Equal(matching[j].CreatedAt) {
			return matching[i].CreatedAt.After(matching[j].CreatedAt)
		}
		return matching[i].ID.String() > matching[j].ID.String()
	})
	return matching
}

func isBeforeTransactionCursor(tx domain.Transaction, cur domain.TransactionCursor) bool {
	if tx.Date.Before(cur.Date) {
		return true
	}
	if tx.Date.After(cur.Date) {
		return false
	}
	if tx.CreatedAt.Before(cur.CreatedAt) {
		return true
	}
	if tx.CreatedAt.After(cur.CreatedAt) {
		return false
	}
	return tx.ID.String() < cur.ID.String()
}

func (r *MemoryTransactionRepository) List(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) ([]domain.Transaction, int64, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	matching := r.filterAndSortLocked(userID, filter)
	total := int64(len(matching))
	offset := filter.Offset
	if offset > len(matching) {
		return []domain.Transaction{}, total, nil
	}
	end := len(matching)
	if filter.Limit > 0 && offset+filter.Limit < end {
		end = offset + filter.Limit
	}
	return matching[offset:end], total, nil
}

func (r *MemoryTransactionRepository) ListFeed(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) (*domain.TransactionFeedResult, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	matching := r.filterAndSortLocked(userID, filter)

	tzMins := filter.TZOffsetMinutes
	if tzMins < -720 || tzMins > 840 {
		tzMins = 330
	}
	loc := time.FixedZone("CLIENT", tzMins*60)

	var totals []domain.MonthlyTransactionTotal
	if filter.IncludeMonthlyTotals && filter.Cursor == nil {
		type monthKey struct{ y, m int }
		aggMap := make(map[monthKey]*domain.MonthlyTransactionTotal)
		orderKeys := make([]monthKey, 0)
		for _, tx := range matching {
			localT := tx.Date.In(loc)
			k := monthKey{y: localT.Year(), m: int(localT.Month())}
			agg, exists := aggMap[k]
			if !exists {
				agg = &domain.MonthlyTransactionTotal{Year: k.y, Month: k.m}
				aggMap[k] = agg
				orderKeys = append(orderKeys, k)
			}
			agg.TotalIncome += domain.EffectiveIncomeAmount(tx)
			agg.TotalExpense += domain.EffectiveExpenseAmount(tx)
			agg.TransactionCount++
		}
		sort.Slice(orderKeys, func(i, j int) bool {
			if orderKeys[i].y != orderKeys[j].y {
				return orderKeys[i].y > orderKeys[j].y
			}
			return orderKeys[i].m > orderKeys[j].m
		})
		totals = make([]domain.MonthlyTransactionTotal, 0, len(orderKeys))
		for _, k := range orderKeys {
			totals = append(totals, *aggMap[k])
		}
	}

	var seriesRollups []domain.RecurringSeriesRollup
	if filter.GroupRecurring && filter.Cursor == nil {
		type rollupKey struct {
			seriesID uuid.UUID
			y, m     int
		}
		rollupMap := make(map[rollupKey]*domain.RecurringSeriesRollup)
		rollupOrder := make([]rollupKey, 0)
		for _, tx := range matching {
			if tx.RecurringSeriesID == nil || tx.IsSettlement || tx.IsRefund {
				continue
			}
			s, ok := r.store.recurringSeries[*tx.RecurringSeriesID]
			if !ok || s.UserID != userID || !s.GroupInFeed || s.Status == domain.RecurringStatusArchived {
				continue
			}
			localT := tx.Date.In(loc)
			k := rollupKey{seriesID: s.ID, y: localT.Year(), m: int(localT.Month())}
			ru, exists := rollupMap[k]
			if !exists {
				catID := s.DefaultCategoryID
				if catID == nil {
					cid := tx.CategoryID
					catID = &cid
				}
				ru = &domain.RecurringSeriesRollup{
					SeriesID:        s.ID,
					Title:           s.Title,
					SeriesKind:      s.SeriesKind,
					Type:            s.Type,
					CategoryID:      catID,
					ReferenceAmount: s.ReferenceAmount,
					Year:            k.y,
					Month:           k.m,
					LatestDate:      tx.Date,
				}
				rollupMap[k] = ru
				rollupOrder = append(rollupOrder, k)
			}
			ru.TotalAmount += memoryEffectiveTxAmount(&tx)
			ru.EntryCount++
			if tx.Date.After(ru.LatestDate) {
				ru.LatestDate = tx.Date
			}
		}
		for _, k := range rollupOrder {
			ru := rollupMap[k]
			if ru.EntryCount > 0 {
				ru.AverageAmount = domain.IntegerMoney(int64(ru.TotalAmount) / ru.EntryCount)
			}
			seriesRollups = append(seriesRollups, *ru)
		}
		sort.Slice(seriesRollups, func(i, j int) bool {
			if !seriesRollups[i].LatestDate.Equal(seriesRollups[j].LatestDate) {
				return seriesRollups[i].LatestDate.After(seriesRollups[j].LatestDate)
			}
			return seriesRollups[i].Title < seriesRollups[j].Title
		})
	}

	limit := filter.Limit
	if limit <= 0 {
		limit = 30
	}
	if limit > 200 {
		limit = 200
	}

	paged := make([]domain.Transaction, 0, limit+1)
	for _, tx := range matching {
		if filter.GroupRecurring && tx.RecurringSeriesID != nil && !tx.IsSettlement && !tx.IsRefund {
			if s, ok := r.store.recurringSeries[*tx.RecurringSeriesID]; ok && s.UserID == userID && s.GroupInFeed && s.Status != domain.RecurringStatusArchived {
				continue
			}
		}
		if filter.Cursor != nil && !isBeforeTransactionCursor(tx, *filter.Cursor) {
			continue
		}
		paged = append(paged, tx)
		if len(paged) > limit {
			break
		}
	}

	hasMore := len(paged) > limit
	if hasMore {
		paged = paged[:limit]
	}

	var nextCursor *string
	if hasMore && len(paged) > 0 {
		last := paged[len(paged)-1]
		tok := domain.EncodeTransactionCursor(domain.TransactionCursor{
			Date:      last.Date,
			CreatedAt: last.CreatedAt,
			ID:        last.ID,
		})
		nextCursor = &tok
	}

	return &domain.TransactionFeedResult{
		Transactions:  paged,
		NextCursor:    nextCursor,
		HasMore:       hasMore,
		MonthlyTotals: totals,
		SeriesRollups: seriesRollups,
	}, nil
}

func (r *MemoryTransactionRepository) Update(ctx context.Context, tx *domain.Transaction, editLogs ...*domain.TransactionEditLog) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	existing, exists := r.store.transactions[tx.ID]
	if !exists || existing.UserID != tx.UserID {
		return domain.ErrTransactionNotFound
	}
	tx.UpdatedAt = time.Now().UTC()
	txCopy := *tx
	if !domain.HasSettledPeerAllocations(txCopy) {
		for allocID, a := range r.store.allocations {
			if a.TransactionID == tx.ID {
				delete(r.store.allocations, allocID)
			}
		}
		for i := range txCopy.PeerSplits {
			if txCopy.PeerSplits[i].ID == uuid.Nil {
				txCopy.PeerSplits[i].ID = uuid.New()
			}
			txCopy.PeerSplits[i].TransactionID = tx.ID
			txCopy.PeerSplits[i].UserID = tx.UserID
			if txCopy.PeerSplits[i].Status == "" {
				txCopy.PeerSplits[i].Status = domain.PeerStatusOpen
			}
			txCopy.PeerSplits[i].UpdatedAt = tx.UpdatedAt
			aCopy := txCopy.PeerSplits[i]
			r.store.allocations[aCopy.ID] = &aCopy
		}
	}
	r.store.transactions[tx.ID] = &txCopy

	for _, editLog := range editLogs {
		if editLog == nil {
			continue
		}
		r.store.editLogs[tx.ID] = append(r.store.editLogs[tx.ID], *editLog)
	}
	return nil
}

func (r *MemoryTransactionRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	existing, exists := r.store.transactions[id]
	if !exists || existing.UserID != userID {
		return domain.ErrTransactionNotFound
	}
	delete(r.store.transactions, id)
	delete(r.store.editLogs, id)
	for allocID, a := range r.store.allocations {
		if a.TransactionID == id {
			delete(r.store.allocations, allocID)
		}
	}
	return nil
}

func (r *MemoryTransactionRepository) ExistsBySmsRef(ctx context.Context, userID uuid.UUID, smsRef string) (bool, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.SmsReferenceID != nil && *tx.SmsReferenceID == smsRef {
			return true, nil
		}
	}
	return false, nil
}

// =====================================================================
// AccountRepository Implementation
// =====================================================================

type MemoryAccountRepository struct {
	store *MemoryStore
}

func NewMemoryAccountRepository(store *MemoryStore) *MemoryAccountRepository {
	return &MemoryAccountRepository{store: store}
}

func (r *MemoryAccountRepository) Create(ctx context.Context, account *domain.Account) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	if account.ID == uuid.Nil {
		account.ID = uuid.New()
	}
	now := time.Now().UTC()
	account.CreatedAt = now
	account.UpdatedAt = now
	accCopy := *account
	r.store.accounts[account.ID] = &accCopy
	return nil
}

func (r *MemoryAccountRepository) GetByID(ctx context.Context, userID, id uuid.UUID) (*domain.Account, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	acc, exists := r.store.accounts[id]
	if !exists || acc.UserID != userID {
		return nil, domain.ErrAccountNotFound
	}
	accCopy := *acc
	return &accCopy, nil
}

func (r *MemoryAccountRepository) GetByMask(ctx context.Context, userID uuid.UUID, mask string) (*domain.Account, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	cleanMask := strings.TrimSpace(strings.ReplaceAll(mask, "*", ""))
	for _, acc := range r.store.accounts {
		if acc.UserID == userID && acc.MaskNumber != nil {
			if strings.EqualFold(strings.TrimSpace(*acc.MaskNumber), cleanMask) {
				accCopy := *acc
				return &accCopy, nil
			}
		}
	}
	return nil, domain.ErrAccountNotFound
}

func (r *MemoryAccountRepository) List(ctx context.Context, userID uuid.UUID) ([]domain.Account, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var result []domain.Account
	for _, acc := range r.store.accounts {
		if acc.UserID == userID {
			result = append(result, *acc)
		}
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].CreatedAt.Before(result[j].CreatedAt)
	})
	return result, nil
}

func (r *MemoryAccountRepository) Update(ctx context.Context, account *domain.Account) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	existing, exists := r.store.accounts[account.ID]
	if !exists || existing.UserID != account.UserID {
		return domain.ErrAccountNotFound
	}
	account.UpdatedAt = time.Now().UTC()
	accCopy := *account
	r.store.accounts[account.ID] = &accCopy
	return nil
}

func (r *MemoryAccountRepository) UpdateBalance(ctx context.Context, accountID uuid.UUID, delta domain.IntegerMoney) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	acc, exists := r.store.accounts[accountID]
	if !exists {
		return domain.ErrAccountNotFound
	}
	acc.CurrentBalance += delta
	acc.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *MemoryAccountRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	acc, exists := r.store.accounts[id]
	if !exists || acc.UserID != userID {
		return domain.ErrAccountNotFound
	}

	// Check if active transactions link to this account
	for _, tx := range r.store.transactions {
		if tx.UserID == userID && (tx.AccountID == id || (tx.DestinationAccountID != nil && *tx.DestinationAccountID == id)) {
			return domain.ErrAccountInUse
		}
	}

	delete(r.store.accounts, id)
	return nil
}

// =====================================================================
// CategoryRepository Implementation
// =====================================================================

type MemoryCategoryRepository struct {
	store *MemoryStore
}

func NewMemoryCategoryRepository(store *MemoryStore) *MemoryCategoryRepository {
	return &MemoryCategoryRepository{store: store}
}

func (r *MemoryCategoryRepository) Create(ctx context.Context, category *domain.Category) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	if category.ID == uuid.Nil {
		category.ID = uuid.New()
	}
	now := time.Now().UTC()
	category.CreatedAt = now
	category.UpdatedAt = now
	catCopy := *category
	r.store.categories[category.ID] = &catCopy
	return nil
}

func (r *MemoryCategoryRepository) GetByID(ctx context.Context, id uuid.UUID) (*domain.Category, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	cat, exists := r.store.categories[id]
	if !exists {
		return nil, domain.ErrCategoryNotFound
	}
	catCopy := *cat
	return &catCopy, nil
}

func (r *MemoryCategoryRepository) List(ctx context.Context, userID uuid.UUID) ([]domain.Category, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var result []domain.Category
	for _, cat := range r.store.categories {
		if cat.IsDefault || (cat.UserID != nil && *cat.UserID == userID) {
			result = append(result, *cat)
		}
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].IsDefault != result[j].IsDefault {
			return result[i].IsDefault
		}
		return result[i].Name < result[j].Name
	})
	return result, nil
}

func (r *MemoryCategoryRepository) Update(ctx context.Context, category *domain.Category) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	existing, exists := r.store.categories[category.ID]
	if !exists {
		return domain.ErrCategoryNotFound
	}
	if existing.IsDefault {
		// Prevent modifying system defaults
		return nil
	}
	category.UpdatedAt = time.Now().UTC()
	catCopy := *category
	r.store.categories[category.ID] = &catCopy
	return nil
}

func (r *MemoryCategoryRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	cat, exists := r.store.categories[id]
	if !exists || (cat.UserID == nil || *cat.UserID != userID) {
		return domain.ErrCategoryNotFound
	}

	// Verify no transactions link to this category
	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.CategoryID == id {
			return domain.ErrCategoryInUse
		}
	}

	delete(r.store.categories, id)
	return nil
}

// =====================================================================
// BudgetRepository Implementation
// =====================================================================

type MemoryBudgetRepository struct {
	store *MemoryStore
}

func NewMemoryBudgetRepository(store *MemoryStore) *MemoryBudgetRepository {
	return &MemoryBudgetRepository{store: store}
}

func (r *MemoryBudgetRepository) Upsert(ctx context.Context, budget *domain.Budget) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	if budget.ID == uuid.Nil {
		budget.ID = uuid.New()
	}
	now := time.Now().UTC()
	budget.UpdatedAt = now

	key := fmt.Sprintf("%s:%s:%s", budget.UserID, budget.CategoryID, budget.Period)
	if existing, ok := r.store.budgets[key]; ok {
		budget.ID = existing.ID
		budget.CreatedAt = existing.CreatedAt
	} else {
		budget.CreatedAt = now
	}
	bCopy := *budget
	r.store.budgets[key] = &bCopy
	return nil
}

func (r *MemoryBudgetRepository) GetByCategory(ctx context.Context, userID, categoryID uuid.UUID) (*domain.Budget, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	key := fmt.Sprintf("%s:%s:MONTHLY", userID, categoryID)
	if b, ok := r.store.budgets[key]; ok {
		bCopy := *b
		return &bCopy, nil
	}
	return nil, domain.ErrBudgetNotFound
}

func (r *MemoryBudgetRepository) List(ctx context.Context, userID uuid.UUID) ([]domain.Budget, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var result []domain.Budget
	for _, b := range r.store.budgets {
		if b.UserID == userID {
			result = append(result, *b)
		}
	}
	return result, nil
}

func (r *MemoryBudgetRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	for key, b := range r.store.budgets {
		if b.UserID == userID && b.ID == id {
			delete(r.store.budgets, key)
			return nil
		}
	}
	return domain.ErrBudgetNotFound
}

// =====================================================================
// AnalyticsRepository Implementation
// =====================================================================

type MemoryAnalyticsRepository struct {
	store *MemoryStore
}

func NewMemoryAnalyticsRepository(store *MemoryStore) *MemoryAnalyticsRepository {
	return &MemoryAnalyticsRepository{store: store}
}

func (r *MemoryAnalyticsRepository) GetSummary(ctx context.Context, userID uuid.UUID) (*domain.FinanceSummary, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var accounts []domain.Account
	for _, acc := range r.store.accounts {
		if acc.UserID == userID {
			accounts = append(accounts, *acc)
		}
	}

	now := time.Now().UTC()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	endOfMonth := startOfMonth.AddDate(0, 1, 0).Add(-time.Nanosecond)

	var monthTxs []domain.Transaction
	for _, tx := range r.store.transactions {
		if tx.UserID == userID && (tx.Date.Equal(startOfMonth) || tx.Date.After(startOfMonth)) && (tx.Date.Equal(endOfMonth) || tx.Date.Before(endOfMonth)) {
			monthTxs = append(monthTxs, *tx)
		}
	}

	var budgets []domain.Budget
	for _, b := range r.store.budgets {
		if b.UserID == userID {
			budgets = append(budgets, *b)
		}
	}

	var allocations []domain.PeerSplitAllocation
	for _, a := range r.store.allocations {
		if a.UserID == userID {
			allocations = append(allocations, *a)
		}
	}

	return domain.ComputeFinanceSummary(accounts, monthTxs, budgets, allocations), nil
}

func (r *MemoryAnalyticsRepository) GetCashFlow(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.CashFlowPoint, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	type monthlyAgg struct {
		income domain.IntegerMoney
		spent  domain.IntegerMoney
	}
	aggMap := make(map[string]*monthlyAgg)

	for _, tx := range r.store.transactions {
		if tx.UserID == userID && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			key := tx.Date.Format("Jan 2006")
			if _, exists := aggMap[key]; !exists {
				aggMap[key] = &monthlyAgg{}
			}
			if tx.Type == domain.TypeIncome {
				aggMap[key].income += domain.EffectiveIncomeAmount(*tx)
			} else if tx.Type == domain.TypeExpense {
				aggMap[key].spent += domain.EffectiveExpenseAmount(*tx)
			}
		}
	}

	var points []domain.CashFlowPoint
	for period, val := range aggMap {
		points = append(points, domain.CashFlowPoint{
			Period: period,
			Income: val.income,
			Spent:  val.spent,
			Net:    val.income - val.spent,
		})
	}
	return points, nil
}

func (r *MemoryAnalyticsRepository) GetCategorySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.CategorySpendPoint, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	type catAgg struct {
		amount domain.IntegerMoney
		count  int
	}
	spendMap := make(map[uuid.UUID]*catAgg)
	var totalSpend domain.IntegerMoney

	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.Type == domain.TypeExpense && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			eff := domain.EffectiveExpenseAmount(*tx)
			if eff == 0 && (tx.IsSettlement || tx.IsRefund) {
				continue
			}
			if _, exists := spendMap[tx.CategoryID]; !exists {
				spendMap[tx.CategoryID] = &catAgg{}
			}
			spendMap[tx.CategoryID].amount += eff
			spendMap[tx.CategoryID].count++
			totalSpend += eff
		}
	}

	var points []domain.CategorySpendPoint
	for catID, agg := range spendMap {
		cat, exists := r.store.categories[catID]
		name, icon, color := "Other", "CircleDollarSign", "#94a3b8"
		if exists {
			name, icon, color = cat.Name, cat.IconName, cat.ColorHex
		}
		var pct float64
		if totalSpend > 0 {
			pct = (float64(agg.amount) / float64(totalSpend)) * 100.0
		}
		points = append(points, domain.CategorySpendPoint{
			CategoryID:   catID,
			CategoryName: name,
			IconName:     icon,
			ColorHex:     color,
			TotalAmount:  agg.amount,
			Percentage:   pct,
			Count:        agg.count,
		})
	}
	sort.Slice(points, func(i, j int) bool {
		return points[i].TotalAmount > points[j].TotalAmount
	})
	return points, nil
}

func (r *MemoryAnalyticsRepository) GetTopMerchants(ctx context.Context, userID uuid.UUID, start, end time.Time, limit int) ([]domain.MerchantSpendPoint, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	type mAgg struct {
		amount domain.IntegerMoney
		count  int
	}
	mMap := make(map[string]*mAgg)

	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.Type == domain.TypeExpense && !tx.IsSettlement && !tx.IsRefund && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			eff := domain.EffectiveExpenseAmount(*tx)
			mName := strings.TrimSpace(tx.MerchantName)
			if _, exists := mMap[mName]; !exists {
				mMap[mName] = &mAgg{}
			}
			mMap[mName].amount += eff
			mMap[mName].count++
		}
	}

	var points []domain.MerchantSpendPoint
	for mName, agg := range mMap {
		points = append(points, domain.MerchantSpendPoint{
			MerchantName: mName,
			TotalAmount:  agg.amount,
			Count:        agg.count,
		})
	}
	sort.Slice(points, func(i, j int) bool {
		return points[i].TotalAmount > points[j].TotalAmount
	})
	if limit > 0 && len(points) > limit {
		points = points[:limit]
	}
	return points, nil
}

func (r *MemoryAnalyticsRepository) GetDailySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.DailySpendPoint, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	type dAgg struct {
		amount domain.IntegerMoney
		count  int
	}
	dMap := make(map[string]*dAgg)

	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.Type == domain.TypeExpense && !tx.IsSettlement && !tx.IsRefund && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			eff := domain.EffectiveExpenseAmount(*tx)
			dayStr := tx.Date.Format("2006-01-02")
			if _, exists := dMap[dayStr]; !exists {
				dMap[dayStr] = &dAgg{}
			}
			dMap[dayStr].amount += eff
			dMap[dayStr].count++
		}
	}

	var points []domain.DailySpendPoint
	for dayStr, agg := range dMap {
		points = append(points, domain.DailySpendPoint{
			Date:   dayStr,
			Amount: agg.amount,
			Count:  agg.count,
		})
	}
	sort.Slice(points, func(i, j int) bool {
		return points[i].Date < points[j].Date
	})
	return points, nil
}

func (r *MemoryAnalyticsRepository) GetNeedsWants(ctx context.Context, userID uuid.UUID, start, end time.Time) (*domain.NeedsWantsReport, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var needs, wants, savings, unallocated domain.IntegerMoney
	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.Type == domain.TypeExpense && !tx.IsSettlement && !tx.IsRefund && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			eff := domain.EffectiveExpenseAmount(*tx)
			cat, exists := r.store.categories[tx.CategoryID]
			if !exists {
				unallocated += eff
				continue
			}
			switch cat.Classification {
			case domain.ClassNeeds:
				needs += eff
			case domain.ClassWants:
				wants += eff
			case domain.ClassSavings:
				savings += eff
			default:
				unallocated += eff
			}
		}
	}

	total := needs + wants + savings + unallocated
	var nPct, wPct, sPct float64
	if total > 0 {
		nPct = (float64(needs) / float64(total)) * 100.0
		wPct = (float64(wants) / float64(total)) * 100.0
		sPct = (float64(savings) / float64(total)) * 100.0
	}

	return &domain.NeedsWantsReport{
		NeedsAmount:       needs,
		NeedsPercent:      nPct,
		WantsAmount:       wants,
		WantsPercent:      wPct,
		SavingsAmount:     savings,
		SavingsPercent:    sPct,
		UnallocatedAmount: unallocated,
	}, nil
}

func (r *MemoryAnalyticsRepository) GetVelocity(ctx context.Context, userID uuid.UUID, start, end time.Time) (*domain.VelocityReport, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var totalSpent domain.IntegerMoney
	for _, tx := range r.store.transactions {
		if tx.UserID == userID && tx.Type == domain.TypeExpense && !tx.IsSettlement && !tx.IsRefund && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			totalSpent += domain.EffectiveExpenseAmount(*tx)
		}
	}

	now := time.Now().UTC()
	daysInMonth := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day()
	daysElapsed := int(math.Max(1, float64(now.Day())))

	dailyAvg := domain.IntegerMoney(float64(totalSpent) / float64(daysElapsed))
	projected := domain.IntegerMoney(float64(dailyAvg) * float64(daysInMonth))

	return &domain.VelocityReport{
		DailyAverage:      dailyAvg,
		ProjectedMonth:    projected,
		DaysInMonth:       daysInMonth,
		DaysElapsed:       daysElapsed,
		VelocityVsPrevPct: 0.0,
	}, nil
}

// =====================================================================
// ProfileRepository Implementation
// =====================================================================

type MemoryProfileRepository struct {
	store *MemoryStore
}

func NewMemoryProfileRepository(store *MemoryStore) *MemoryProfileRepository {
	return &MemoryProfileRepository{store: store}
}

func (r *MemoryProfileRepository) GetByUserID(ctx context.Context, userID uuid.UUID) (*domain.UserFinancialProfile, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	prof, ok := r.store.profiles[userID]
	if !ok {
		now := time.Now().UTC()
		return &domain.UserFinancialProfile{
			UserID:               userID,
			Currency:             "INR",
			CurrencySymbol:       "₹",
			MonthlyIncome:        0,
			PrimaryGoal:          "SAVINGS_INVESTING",
			EmploymentType:       "SALARIED",
			SavingsTargetPercent: 20,
			BudgetStartDay:       1,
			OnboardingCompleted:  false,
			ThemePreference:      "system",
			PrivacyHideBalances:  false,
			NumberingSystem:      "indian",
			DecimalMode:          "auto",
			TargetNeedsPercent:   50,
			TargetWantsPercent:   30,
			AutoDetectSms:          true,
			AutoBackupEnabled:      true,
			ActivityGroupRecurring: true,
			CreatedAt:              now,
			UpdatedAt:              now,
		}, nil
	}
	pCopy := *prof
	return &pCopy, nil
}

func (r *MemoryProfileRepository) Upsert(ctx context.Context, profile *domain.UserFinancialProfile) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	now := time.Now().UTC()
	profile.UpdatedAt = now
	if existing, ok := r.store.profiles[profile.UserID]; ok {
		profile.CreatedAt = existing.CreatedAt
	} else {
		profile.CreatedAt = now
	}
	pCopy := *profile
	r.store.profiles[profile.UserID] = &pCopy
	return nil
}

// =====================================================================
// NotificationRepository Implementation
// =====================================================================

type MemoryNotificationRepository struct {
	store *MemoryStore
}

func NewMemoryNotificationRepository(store *MemoryStore) *MemoryNotificationRepository {
	return &MemoryNotificationRepository{store: store}
}

func (r *MemoryNotificationRepository) Create(ctx context.Context, notification *domain.Notification) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	if notification.DedupeKey != nil && strings.TrimSpace(*notification.DedupeKey) != "" {
		dk := strings.TrimSpace(*notification.DedupeKey)
		for _, existing := range r.store.notifications {
			if existing.UserID == notification.UserID && existing.DedupeKey != nil && *existing.DedupeKey == dk {
				return nil
			}
		}
	}

	if notification.ID == uuid.Nil {
		notification.ID = uuid.New()
	}
	notification.CreatedAt = time.Now().UTC()
	nCopy := *notification
	r.store.notifications[notification.ID] = &nCopy
	return nil
}

func (r *MemoryNotificationRepository) List(ctx context.Context, userID uuid.UUID, unreadOnly bool, limit int) ([]domain.Notification, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var result []domain.Notification
	for _, n := range r.store.notifications {
		if n.UserID == userID {
			if unreadOnly && n.IsRead {
				continue
			}
			result = append(result, *n)
		}
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].CreatedAt.After(result[j].CreatedAt)
	})
	if limit > 0 && len(result) > limit {
		result = result[:limit]
	}
	return result, nil
}

func (r *MemoryNotificationRepository) MarkAsRead(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	n, exists := r.store.notifications[id]
	if !exists || n.UserID != userID {
		return nil
	}
	n.IsRead = true
	return nil
}

func (r *MemoryNotificationRepository) MarkAllAsRead(ctx context.Context, userID uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	for _, n := range r.store.notifications {
		if n.UserID == userID {
			n.IsRead = true
		}
	}
	return nil
}

func (r *MemoryNotificationRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	n, exists := r.store.notifications[id]
	if !exists || n.UserID != userID {
		return nil
	}
	delete(r.store.notifications, id)
	return nil
}

func (r *MemoryNotificationRepository) ClearAll(ctx context.Context, userID uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	for id, n := range r.store.notifications {
		if n.UserID == userID {
			delete(r.store.notifications, id)
		}
	}
	return nil
}

// =====================================================================
// SplitContactRepository Implementation
// =====================================================================

type MemorySplitContactRepository struct {
	store *MemoryStore
}

func NewMemorySplitContactRepository(store *MemoryStore) *MemorySplitContactRepository {
	return &MemorySplitContactRepository{store: store}
}

func (r *MemorySplitContactRepository) CreateContact(ctx context.Context, c *domain.SplitContact) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	if c.ID == uuid.Nil {
		c.ID = uuid.New()
	}
	now := time.Now().UTC()
	c.CreatedAt = now
	c.UpdatedAt = now
	cCopy := *c
	r.store.splitContacts[c.ID] = &cCopy
	return nil
}

func (r *MemorySplitContactRepository) GetContactByID(ctx context.Context, userID, id uuid.UUID) (*domain.SplitContact, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()
	c, exists := r.store.splitContacts[id]
	if !exists || c.UserID != userID {
		return nil, domain.ErrSplitContactNotFound
	}
	cCopy := *c
	return &cCopy, nil
}

func (r *MemorySplitContactRepository) ListContacts(ctx context.Context, userID uuid.UUID) ([]domain.SplitContact, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()
	var result []domain.SplitContact
	for _, c := range r.store.splitContacts {
		if c.UserID == userID {
			result = append(result, *c)
		}
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].IsDefaultFlatmate != result[j].IsDefaultFlatmate {
			return result[i].IsDefaultFlatmate
		}
		return result[i].CreatedAt.Before(result[j].CreatedAt)
	})
	return result, nil
}

func (r *MemorySplitContactRepository) UpdateContact(ctx context.Context, c *domain.SplitContact) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	existing, exists := r.store.splitContacts[c.ID]
	if !exists || existing.UserID != c.UserID {
		return domain.ErrSplitContactNotFound
	}
	c.UpdatedAt = time.Now().UTC()
	cCopy := *c
	r.store.splitContacts[c.ID] = &cCopy
	return nil
}

func (r *MemorySplitContactRepository) DeleteContact(ctx context.Context, userID, id uuid.UUID) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	existing, exists := r.store.splitContacts[id]
	if !exists || existing.UserID != userID {
		return domain.ErrSplitContactNotFound
	}
	for _, a := range r.store.allocations {
		if a.UserID == userID && a.ContactID == id {
			return domain.ErrSplitContactInUse
		}
	}
	delete(r.store.splitContacts, id)
	return nil
}

func (r *MemorySplitContactRepository) ListAllocationsByUser(ctx context.Context, userID uuid.UUID) ([]domain.PeerSplitAllocation, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()
	var result []domain.PeerSplitAllocation
	for _, a := range r.store.allocations {
		if a.UserID == userID {
			result = append(result, *a)
		}
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].CreatedAt.Before(result[j].CreatedAt)
	})
	return result, nil
}

func (r *MemorySplitContactRepository) ListOpenAllocationsForContact(ctx context.Context, userID, contactID uuid.UUID) ([]domain.PeerSplitAllocation, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()
	var result []domain.PeerSplitAllocation
	for _, a := range r.store.allocations {
		if a.UserID == userID && a.ContactID == contactID && a.Status != domain.PeerStatusSettled && (a.OwedAmount-a.SettledAmount) > 0 {
			result = append(result, *a)
		}
	}
	return result, nil
}

func (r *MemorySplitContactRepository) UpdateAllocation(ctx context.Context, a *domain.PeerSplitAllocation) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	existing, exists := r.store.allocations[a.ID]
	if !exists || existing.UserID != a.UserID {
		return domain.ErrTransactionNotFound
	}
	aCopy := *a
	r.store.allocations[a.ID] = &aCopy
	if tx, ok := r.store.transactions[a.TransactionID]; ok {
		for i := range tx.PeerSplits {
			if tx.PeerSplits[i].ID == a.ID || tx.PeerSplits[i].ContactID == a.ContactID {
				tx.PeerSplits[i] = aCopy
			}
		}
	}
	return nil
}

// =====================================================================
// BugReportRepository Implementation
// =====================================================================

type MemoryBugReportRepository struct {
	store *MemoryStore
}

func NewMemoryBugReportRepository(store *MemoryStore) *MemoryBugReportRepository {
	return &MemoryBugReportRepository{store: store}
}

func (r *MemoryBugReportRepository) Create(ctx context.Context, report *domain.BugReport) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	if report.ID == uuid.Nil {
		report.ID = uuid.New()
	}
	report.CreatedAt = time.Now().UTC()
	if report.Status == "" {
		report.Status = "OPEN"
	}
	r.store.bugReports = append(r.store.bugReports, *report)
	return nil
}

func (r *MemoryBugReportRepository) ListByUser(ctx context.Context, userID uuid.UUID) ([]domain.BugReport, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()
	var result []domain.BugReport
	for _, rep := range r.store.bugReports {
		if rep.UserID != nil && *rep.UserID == userID {
			result = append(result, rep)
		}
	}
	return result, nil
}

// =====================================================================
// ReferenceRepository Implementation (In-Memory Fallback for Tests)
// =====================================================================

type MemoryReferenceRepository struct{}

func NewMemoryReferenceRepository() *MemoryReferenceRepository {
	return &MemoryReferenceRepository{}
}

func (r *MemoryReferenceRepository) GetBootstrap(ctx context.Context) (*domain.ReferenceBootstrap, error) {
	statusActive := "Phase 1 Active"
	statusSoon := "Coming in v2.0"
	return &domain.ReferenceBootstrap{
		Currencies: []domain.RefCurrency{
			{Code: "INR", Symbol: "₹", Name: "Indian Rupee", Region: "India", Locale: "en-IN", DecimalPlaces: 2, DefaultNumberingSystem: "indian", IsEnabled: true, StatusTag: &statusActive, SortOrder: 1},
			{Code: "USD", Symbol: "$", Name: "US Dollar", Region: "United States", Locale: "en-US", DecimalPlaces: 2, DefaultNumberingSystem: "international", IsEnabled: false, StatusTag: &statusSoon, SortOrder: 2},
		},
		DropdownOptions: map[string][]domain.RefDropdownOption{
			"account_type": {
				{GroupKey: "account_type", Value: "SAVINGS", Label: "Bank Account", SortOrder: 1, Metadata: map[string]any{"icon": "Landmark"}},
				{GroupKey: "account_type", Value: "CREDIT_CARD", Label: "Credit Card", SortOrder: 2, Metadata: map[string]any{"icon": "CreditCard"}},
				{GroupKey: "account_type", Value: "CASH", Label: "Cash Wallet", SortOrder: 3, Metadata: map[string]any{"icon": "Wallet"}},
			},
			"transaction_type": {
				{GroupKey: "transaction_type", Value: "EXPENSE", Label: "Expense", SortOrder: 1, Metadata: map[string]any{}},
				{GroupKey: "transaction_type", Value: "INCOME", Label: "Income", SortOrder: 2, Metadata: map[string]any{}},
				{GroupKey: "transaction_type", Value: "TRANSFER", Label: "Transfer", SortOrder: 3, Metadata: map[string]any{}},
			},
		},
		BankParsers: []domain.RefBankParser{
			{BankCode: "HDFC", DisplayName: "HDFC Bank", SmsRegex: `\bhdfc(?:\s*bank)?\b`, CsvPresetEnabled: true, CsvHeaderKeywords: []string{"narration"}, SortOrder: 1},
		},
		SupportContent: []domain.RefSupportContent{},
	}, nil
}

// =====================================================================
// RecurringRepository Implementation (In-Memory)
// =====================================================================

type MemoryRecurringRepository struct {
	store *MemoryStore
}

func NewMemoryRecurringRepository(store *MemoryStore) *MemoryRecurringRepository {
	return &MemoryRecurringRepository{store: store}
}

func memoryEffectiveTxAmount(tx *domain.Transaction) domain.IntegerMoney {
	switch tx.Type {
	case domain.TypeIncome:
		return tx.Amount
	case domain.TypeExpense:
		return domain.EffectiveExpenseAmount(*tx)
	default:
		return tx.Amount
	}
}

func (r *MemoryRecurringRepository) CreateSeries(ctx context.Context, series *domain.RecurringSeries) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	if series.ID == uuid.Nil {
		series.ID = uuid.New()
	}
	now := time.Now().UTC()
	series.CreatedAt = now
	series.UpdatedAt = now
	series.MatchKeywords = normalizeKeywords(series.MatchKeywords)
	if series.Status == "" {
		series.Status = domain.RecurringStatusActive
	}
	if series.Type == "" {
		series.Type = domain.TypeExpense
	}
	sCopy := *series
	r.store.recurringSeries[series.ID] = &sCopy
	return nil
}

func (r *MemoryRecurringRepository) GetSeriesByID(ctx context.Context, userID, id uuid.UUID) (*domain.RecurringSeries, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	s, ok := r.store.recurringSeries[id]
	if !ok || s.UserID != userID {
		return nil, domain.ErrRecurringSeriesNotFound
	}
	sCopy := *s
	return &sCopy, nil
}

func (r *MemoryRecurringRepository) computeStatsLocked(userID uuid.UUID, s *domain.RecurringSeries, tzOffsetMinutes int) domain.RecurringSeriesWithStats {
	tzMins := tzOffsetMinutes
	if tzMins < -720 || tzMins > 840 {
		tzMins = 330
	}
	loc := time.FixedZone("CLIENT", tzMins*60)
	nowLocal := time.Now().In(loc)
	thisY, thisM := nowLocal.Year(), int(nowLocal.Month())
	prevLocal := time.Date(thisY, time.Month(thisM), 1, 0, 0, 0, 0, loc).AddDate(0, -1, 0)
	prevY, prevM := prevLocal.Year(), int(prevLocal.Month())

	out := domain.RecurringSeriesWithStats{RecurringSeries: *s}
	for _, tx := range r.store.transactions {
		if tx.UserID != userID || tx.RecurringSeriesID == nil || *tx.RecurringSeriesID != s.ID {
			continue
		}
		if tx.IsSettlement || tx.IsRefund {
			continue
		}
		amt := memoryEffectiveTxAmount(tx)
		out.AllTimeAmount += amt
		out.AllTimeCount++
		localD := tx.Date.In(loc)
		if localD.Year() == thisY && int(localD.Month()) == thisM {
			out.ThisMonthAmount += amt
			out.ThisMonthCount++
		} else if localD.Year() == prevY && int(localD.Month()) == prevM {
			out.PrevMonthAmount += amt
			out.PrevMonthCount++
		}
		if out.LastEntryDate == nil || tx.Date.After(*out.LastEntryDate) {
			d := tx.Date
			out.LastEntryDate = &d
		}
	}
	if out.AllTimeCount > 0 {
		out.AverageAmount = domain.IntegerMoney(int64(out.AllTimeAmount) / out.AllTimeCount)
	}
	return out
}

func (r *MemoryRecurringRepository) ListSeriesWithStats(ctx context.Context, userID uuid.UUID, tzOffsetMinutes int, includeArchived bool) ([]domain.RecurringSeriesWithStats, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	results := make([]domain.RecurringSeriesWithStats, 0)
	for _, s := range r.store.recurringSeries {
		if s.UserID != userID {
			continue
		}
		if !includeArchived && s.Status == domain.RecurringStatusArchived {
			continue
		}
		results = append(results, r.computeStatsLocked(userID, s, tzOffsetMinutes))
	}
	sort.Slice(results, func(i, j int) bool {
		ti := results[i].CreatedAt
		if results[i].LastEntryDate != nil {
			ti = *results[i].LastEntryDate
		}
		tj := results[j].CreatedAt
		if results[j].LastEntryDate != nil {
			tj = *results[j].LastEntryDate
		}
		if !ti.Equal(tj) {
			return ti.After(tj)
		}
		return results[i].Title < results[j].Title
	})
	return results, nil
}

func (r *MemoryRecurringRepository) GetSeriesWithStats(ctx context.Context, userID, id uuid.UUID, tzOffsetMinutes int) (*domain.RecurringSeriesWithStats, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	s, ok := r.store.recurringSeries[id]
	if !ok || s.UserID != userID {
		return nil, domain.ErrRecurringSeriesNotFound
	}
	stats := r.computeStatsLocked(userID, s, tzOffsetMinutes)
	return &stats, nil
}

func (r *MemoryRecurringRepository) ListSeriesTransactions(ctx context.Context, userID, seriesID uuid.UUID, limit int) ([]domain.Transaction, error) {
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	txRepo := NewMemoryTransactionRepository(r.store)
	items, _, err := txRepo.List(ctx, userID, domain.TransactionFilter{
		RecurringSeriesID: &seriesID,
		Limit:             limit,
	})
	return items, err
}

func (r *MemoryRecurringRepository) UpdateSeries(ctx context.Context, series *domain.RecurringSeries) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	existing, ok := r.store.recurringSeries[series.ID]
	if !ok || existing.UserID != series.UserID {
		return domain.ErrRecurringSeriesNotFound
	}
	series.CreatedAt = existing.CreatedAt
	series.UpdatedAt = time.Now().UTC()
	series.MatchKeywords = normalizeKeywords(series.MatchKeywords)
	sCopy := *series
	r.store.recurringSeries[series.ID] = &sCopy
	return nil
}

func (r *MemoryRecurringRepository) ArchiveOrDeleteSeries(ctx context.Context, userID, id uuid.UUID, hardDelete bool) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	s, ok := r.store.recurringSeries[id]
	if !ok || s.UserID != userID {
		return domain.ErrRecurringSeriesNotFound
	}
	if hardDelete {
		for _, tx := range r.store.transactions {
			if tx.UserID == userID && tx.RecurringSeriesID != nil && *tx.RecurringSeriesID == id {
				tx.RecurringSeriesID = nil
			}
		}
		delete(r.store.recurringSeries, id)
		return nil
	}
	s.Status = domain.RecurringStatusArchived
	s.GroupInFeed = false
	s.UpdatedAt = time.Now().UTC()
	return nil
}

func txMatchesSeriesKeywords(tx *domain.Transaction, keywords []string) bool {
	if len(keywords) == 0 {
		return false
	}
	hay := strings.ToLower(tx.MerchantName)
	if tx.Notes != nil {
		hay += " " + strings.ToLower(*tx.Notes)
	}
	for _, kw := range keywords {
		lower := strings.ToLower(strings.TrimSpace(kw))
		if lower != "" && strings.Contains(hay, lower) {
			return true
		}
	}
	return false
}

func (r *MemoryRecurringRepository) CountUnlinkedKeywordMatches(ctx context.Context, userID uuid.UUID, series *domain.RecurringSeries) (int64, domain.IntegerMoney, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	var count int64
	var total domain.IntegerMoney
	for _, tx := range r.store.transactions {
		if tx.UserID != userID || tx.RecurringSeriesID != nil || tx.Type != series.Type || tx.IsSettlement || tx.IsRefund {
			continue
		}
		if txMatchesSeriesKeywords(tx, series.MatchKeywords) {
			count++
			total += memoryEffectiveTxAmount(tx)
		}
	}
	return count, total, nil
}

func (r *MemoryRecurringRepository) LinkMatchingTransactions(ctx context.Context, userID uuid.UUID, series *domain.RecurringSeries) (int64, error) {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	var updated int64
	now := time.Now().UTC()
	sid := series.ID
	for _, tx := range r.store.transactions {
		if tx.UserID != userID || tx.RecurringSeriesID != nil || tx.Type != series.Type || tx.IsSettlement || tx.IsRefund {
			continue
		}
		if txMatchesSeriesKeywords(tx, series.MatchKeywords) {
			idCopy := sid
			tx.RecurringSeriesID = &idCopy
			tx.UpdatedAt = now
			updated++
		}
	}
	return updated, nil
}

func (r *MemoryRecurringRepository) FindAutoMatchSeriesID(
	ctx context.Context,
	userID uuid.UUID,
	txType domain.TransactionType,
	merchant, note string,
	categoryID *uuid.UUID,
) (*uuid.UUID, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

	haystack := strings.ToLower(strings.TrimSpace(merchant + " " + note))
	if haystack == "" {
		return nil, nil
	}
	var bestID *uuid.UUID
	bestScore := 0
	for _, s := range r.store.recurringSeries {
		if s.UserID != userID || s.Status != domain.RecurringStatusActive || s.Type != txType {
			continue
		}
		for _, kw := range s.MatchKeywords {
			trimmed := strings.ToLower(strings.TrimSpace(kw))
			if trimmed != "" && strings.Contains(haystack, trimmed) {
				score := len(trimmed) * 10
				if categoryID != nil && s.DefaultCategoryID != nil && *categoryID == *s.DefaultCategoryID {
					score += 5
				}
				if score > bestScore {
					idCopy := s.ID
					bestID = &idCopy
					bestScore = score
				}
			}
		}
	}
	return bestID, nil
}

// =====================================================================
// PushTokenRepository Implementation
// =====================================================================

type MemoryPushTokenRepository struct {
	store *MemoryStore
}

func NewMemoryPushTokenRepository(store *MemoryStore) *MemoryPushTokenRepository {
	return &MemoryPushTokenRepository{store: store}
}

func (r *MemoryPushTokenRepository) Upsert(ctx context.Context, tok *domain.DevicePushToken) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	if tok.ID == uuid.Nil {
		tok.ID = uuid.New()
	}
	now := time.Now().UTC()
	if tok.CreatedAt.IsZero() {
		tok.CreatedAt = now
	}
	tok.UpdatedAt = now
	tok.IsActive = true
	c := *tok
	r.store.pushTokens[tok.ExpoPushToken] = &c
	return nil
}

func (r *MemoryPushTokenRepository) DeleteByToken(ctx context.Context, userID uuid.UUID, expoToken string) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()
	if existing, ok := r.store.pushTokens[expoToken]; ok && existing.UserID == userID {
		delete(r.store.pushTokens, expoToken)
	}
	return nil
}

func (r *MemoryPushTokenRepository) ListActiveByUser(ctx context.Context, userID uuid.UUID) ([]domain.DevicePushToken, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()
	var out []domain.DevicePushToken
	for _, tok := range r.store.pushTokens {
		if tok.UserID == userID && tok.IsActive {
			out = append(out, *tok)
		}
	}
	return out, nil
}
