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
	transactions  map[uuid.UUID]*domain.Transaction
	accounts      map[uuid.UUID]*domain.Account
	categories    map[uuid.UUID]*domain.Category
	budgets       map[string]*domain.Budget // key: userID:categoryID:period
	profiles      map[uuid.UUID]*domain.UserFinancialProfile
	notifications map[uuid.UUID]*domain.Notification
	editLogs      map[uuid.UUID][]domain.TransactionEditLog
}

// Fixed system category UUIDs for seamless foreign-key integrity
var (
	CatDiningID        = uuid.MustParse("00000000-0000-0000-0001-000000000001")
	CatGroceriesID     = uuid.MustParse("00000000-0000-0000-0001-000000000002")
	CatFuelID          = uuid.MustParse("00000000-0000-0000-0001-000000000003")
	CatBillsID         = uuid.MustParse("00000000-0000-0000-0001-000000000004")
	CatEntertainmentID = uuid.MustParse("00000000-0000-0000-0001-000000000005")
	CatShoppingID      = uuid.MustParse("00000000-0000-0000-0001-000000000006")
	CatSalaryID        = uuid.MustParse("00000000-0000-0000-0001-000000000007")
	CatFreelanceID     = uuid.MustParse("00000000-0000-0000-0001-000000000008")
	CatOtherID         = uuid.MustParse("00000000-0000-0000-0001-000000000009")
)

func NewMemoryStore() *MemoryStore {
	store := &MemoryStore{
		transactions:  make(map[uuid.UUID]*domain.Transaction),
		accounts:      make(map[uuid.UUID]*domain.Account),
		categories:    make(map[uuid.UUID]*domain.Category),
		budgets:       make(map[string]*domain.Budget),
		profiles:      make(map[uuid.UUID]*domain.UserFinancialProfile),
		notifications: make(map[uuid.UUID]*domain.Notification),
		editLogs:      make(map[uuid.UUID][]domain.TransactionEditLog),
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
}

func NewMemoryRepositories() *MemoryRepositories {
	store := NewMemoryStore()
	return &MemoryRepositories{
		Store:            store,
		TransactionRepo:  NewMemoryTransactionRepository(store),
		AccountRepo:      NewMemoryAccountRepository(store),
		CategoryRepo:     NewMemoryCategoryRepository(store),
		BudgetRepo:       NewMemoryBudgetRepository(store),
		AnalyticsRepo:    NewMemoryAnalyticsRepository(store),
		ProfileRepo:      NewMemoryProfileRepository(store),
		NotificationRepo: NewMemoryNotificationRepository(store),
	}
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

func (r *MemoryTransactionRepository) List(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) ([]domain.Transaction, int64, error) {
	r.store.mu.RLock()
	defer r.store.mu.RUnlock()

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
		if filter.AccountID != nil && tx.AccountID != *filter.AccountID {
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
		if filter.SearchQuery != nil && *filter.SearchQuery != "" {
			q := strings.ToLower(*filter.SearchQuery)
			mMatch := strings.Contains(strings.ToLower(tx.MerchantName), q)
			nMatch := tx.Notes != nil && strings.Contains(strings.ToLower(*tx.Notes), q)
			if !mMatch && !nMatch {
				continue
			}
		}
		txCopy := *tx
		matching = append(matching, txCopy)
	}

	// Sort by date DESC
	sort.Slice(matching, func(i, j int) bool {
		return matching[i].Date.After(matching[j].Date)
	})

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

func (r *MemoryTransactionRepository) Update(ctx context.Context, tx *domain.Transaction, editLog *domain.TransactionEditLog) error {
	r.store.mu.Lock()
	defer r.store.mu.Unlock()

	existing, exists := r.store.transactions[tx.ID]
	if !exists || existing.UserID != tx.UserID {
		return domain.ErrTransactionNotFound
	}
	tx.UpdatedAt = time.Now().UTC()
	txCopy := *tx
	r.store.transactions[tx.ID] = &txCopy

	if editLog != nil {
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

	var totalBalance domain.IntegerMoney
	for _, acc := range r.store.accounts {
		if acc.UserID == userID && acc.IsActive {
			totalBalance += acc.CurrentBalance
		}
	}

	now := time.Now().UTC()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	endOfMonth := startOfMonth.AddDate(0, 1, 0).Add(-time.Nanosecond)

	var monthlyIncome, monthlySpent domain.IntegerMoney
	for _, tx := range r.store.transactions {
		if tx.UserID == userID && (tx.Date.Equal(startOfMonth) || tx.Date.After(startOfMonth)) && (tx.Date.Equal(endOfMonth) || tx.Date.Before(endOfMonth)) {
			if tx.Type == domain.TypeIncome {
				monthlyIncome += tx.Amount
			} else if tx.Type == domain.TypeExpense {
				monthlySpent += tx.Amount
			}
		}
	}

	var monthlyBudgetLimit domain.IntegerMoney
	for _, b := range r.store.budgets {
		if b.UserID == userID && b.Period == "MONTHLY" {
			monthlyBudgetLimit += b.LimitAmount
		}
	}

	budgetRemaining := monthlyBudgetLimit - monthlySpent
	var usedPercent float64
	if monthlyBudgetLimit > 0 {
		usedPercent = math.Min(100.0, (float64(monthlySpent)/float64(monthlyBudgetLimit))*100.0)
	}

	return &domain.FinanceSummary{
		TotalBalance:       totalBalance,
		MonthlyIncome:      monthlyIncome,
		MonthlySpent:       monthlySpent,
		MonthlyBudgetLimit: monthlyBudgetLimit,
		MonthlyBudgetSpent: monthlySpent,
		BudgetUsedPercent:  usedPercent,
		BudgetRemaining:    budgetRemaining,
	}, nil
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
				aggMap[key].income += tx.Amount
			} else if tx.Type == domain.TypeExpense {
				aggMap[key].spent += tx.Amount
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
			if _, exists := spendMap[tx.CategoryID]; !exists {
				spendMap[tx.CategoryID] = &catAgg{}
			}
			spendMap[tx.CategoryID].amount += tx.Amount
			spendMap[tx.CategoryID].count++
			totalSpend += tx.Amount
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
		if tx.UserID == userID && tx.Type == domain.TypeExpense && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			mName := strings.TrimSpace(tx.MerchantName)
			if _, exists := mMap[mName]; !exists {
				mMap[mName] = &mAgg{}
			}
			mMap[mName].amount += tx.Amount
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
		if tx.UserID == userID && tx.Type == domain.TypeExpense && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			dayStr := tx.Date.Format("2006-01-02")
			if _, exists := dMap[dayStr]; !exists {
				dMap[dayStr] = &dAgg{}
			}
			dMap[dayStr].amount += tx.Amount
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
		if tx.UserID == userID && tx.Type == domain.TypeExpense && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			cat, exists := r.store.categories[tx.CategoryID]
			if !exists {
				unallocated += tx.Amount
				continue
			}
			switch cat.Classification {
			case domain.ClassNeeds:
				needs += tx.Amount
			case domain.ClassWants:
				wants += tx.Amount
			case domain.ClassSavings:
				savings += tx.Amount
			default:
				unallocated += tx.Amount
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
		if tx.UserID == userID && tx.Type == domain.TypeExpense && (tx.Date.Equal(start) || tx.Date.After(start)) && (tx.Date.Equal(end) || tx.Date.Before(end)) {
			totalSpent += tx.Amount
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
		// Return standard default profile
		now := time.Now().UTC()
		return &domain.UserFinancialProfile{
			UserID:               userID,
			Currency:             "INR",
			CurrencySymbol:       "₹",
			MonthlyIncome:        8500000, // ₹85,000
			PrimaryGoal:          "SAVINGS_INVESTING",
			EmploymentType:       "SALARIED",
			SavingsTargetPercent: 20,
			BudgetStartDay:       1,
			OnboardingCompleted:  true,
			CreatedAt:            now,
			UpdatedAt:            now,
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
