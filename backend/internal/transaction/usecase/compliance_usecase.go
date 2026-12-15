package usecase

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

var (
	emailPIIRegex   = regexp.MustCompile(`[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}`)
	jwtPIIRegex     = regexp.MustCompile(`eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+`)
	phonePIIRegex   = regexp.MustCompile(`(\+?\d{1,3}[\s\-]?)?\b[6-9]\d{9}\b`)
	longNumPIIRegex = regexp.MustCompile(`\b\d{8,19}\b`)
)

// RedactPII strips emails, phone numbers, JWTs, and long account/UTR numbers from diagnostic text.
func RedactPII(input string) string {
	out := jwtPIIRegex.ReplaceAllString(input, "[TOKEN_REDACTED]")
	out = emailPIIRegex.ReplaceAllString(out, "[EMAIL_REDACTED]")
	out = phonePIIRegex.ReplaceAllString(out, "[PHONE_REDACTED]")
	out = longNumPIIRegex.ReplaceAllString(out, "[NUMBER_REDACTED]")
	return out
}

type SubmitBugReportRequest struct {
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Screen      *string        `json:"screen,omitempty"`
	AppVersion  *string        `json:"app_version,omitempty"`
	Platform    *string        `json:"platform,omitempty"`
	Metadata    map[string]any `json:"metadata,omitempty"`
}

type ComplianceUseCase struct {
	txRepo    domain.TransactionRepository
	accRepo   domain.AccountRepository
	catRepo   domain.CategoryRepository
	budRepo   domain.BudgetRepository
	profRepo  domain.ProfileRepository
	splitRepo domain.SplitContactRepository
	bugRepo   domain.BugReportRepository
	uow       domain.UnitOfWork
}

func NewComplianceUseCase(
	txRepo domain.TransactionRepository,
	accRepo domain.AccountRepository,
	catRepo domain.CategoryRepository,
	budRepo domain.BudgetRepository,
	profRepo domain.ProfileRepository,
	splitRepo domain.SplitContactRepository,
	bugRepo domain.BugReportRepository,
	uow domain.UnitOfWork,
) *ComplianceUseCase {
	return &ComplianceUseCase{
		txRepo:    txRepo,
		accRepo:   accRepo,
		catRepo:   catRepo,
		budRepo:   budRepo,
		profRepo:  profRepo,
		splitRepo: splitRepo,
		bugRepo:   bugRepo,
		uow:       uow,
	}
}

func (uc *ComplianceUseCase) SubmitBugReport(ctx context.Context, userID uuid.UUID, req SubmitBugReportRequest) (*domain.BugReport, error) {
	title := strings.TrimSpace(req.Title)
	desc := strings.TrimSpace(req.Description)
	if title == "" || desc == "" {
		return nil, domain.ErrInvalidBugReport
	}

	sanitizedMeta := make(map[string]any, len(req.Metadata))
	for k, v := range req.Metadata {
		if strVal, ok := v.(string); ok {
			sanitizedMeta[k] = RedactPII(strVal)
		} else {
			sanitizedMeta[k] = v
		}
	}

	report := &domain.BugReport{
		ID:          uuid.New(),
		UserID:      &userID,
		Title:       RedactPII(title),
		Description: RedactPII(desc),
		Screen:      req.Screen,
		AppVersion:  req.AppVersion,
		Platform:    req.Platform,
		Metadata:    sanitizedMeta,
		Status:      "OPEN",
	}
	if err := uc.bugRepo.Create(ctx, report); err != nil {
		return nil, err
	}
	return report, nil
}

func (uc *ComplianceUseCase) ListBugReports(ctx context.Context, userID uuid.UUID) ([]domain.BugReport, error) {
	return uc.bugRepo.ListByUser(ctx, userID)
}

func (uc *ComplianceUseCase) ExportBackup(ctx context.Context, userID uuid.UUID) (*domain.ProfileExportBundle, error) {
	prof, err := uc.profRepo.GetByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	accs, err := uc.accRepo.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	allCats, err := uc.catRepo.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	var customCats []domain.Category
	for _, c := range allCats {
		if !c.IsDefault && c.UserID != nil && *c.UserID == userID {
			customCats = append(customCats, c)
		}
	}
	budgets, err := uc.budRepo.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	contacts, err := uc.splitRepo.ListContacts(ctx, userID)
	if err != nil {
		return nil, err
	}
	txs, _, err := uc.txRepo.List(ctx, userID, domain.TransactionFilter{Limit: 100000, Offset: 0})
	if err != nil {
		return nil, err
	}

	bundle := &domain.ProfileExportBundle{
		SchemaVersion: 1,
		ExportedAt:    time.Now().UTC(),
		Profile:       prof,
		Accounts:      accs,
		Categories:    customCats,
		Budgets:       budgets,
		SplitContacts: contacts,
		Transactions:  txs,
	}

	if prof != nil {
		if rawBytes, err := json.Marshal(bundle); err == nil {
			sum := sha256.Sum256(rawBytes)
			checksum := hex.EncodeToString(sum[:16])
			sizeBytes := int64(len(rawBytes))
			now := bundle.ExportedAt
			prof.LastBackupAt = &now
			prof.LastBackupChecksum = &checksum
			prof.LastBackupSizeBytes = &sizeBytes
			_ = uc.profRepo.Upsert(ctx, prof)
		}
	}

	return bundle, nil
}

func (uc *ComplianceUseCase) ImportBackup(ctx context.Context, userID uuid.UUID, bundle domain.ProfileExportBundle) (*domain.ProfileImportResult, error) {
	res := &domain.ProfileImportResult{}

	run := func(scope domain.TxScope) error {
		if bundle.Profile != nil {
			p := *bundle.Profile
			p.UserID = userID
			if err := scope.ProfileRepo.Upsert(ctx, &p); err != nil {
				return err
			}
		}

		// 1. Custom categories
		existingCats, err := scope.CategoryRepo.List(ctx, userID)
		if err != nil {
			return err
		}
		catSeen := make(map[uuid.UUID]bool, len(existingCats))
		for _, c := range existingCats {
			catSeen[c.ID] = true
		}
		for _, c := range bundle.Categories {
			if c.IsDefault || catSeen[c.ID] {
				res.SkippedDuplicates++
				continue
			}
			cCopy := c
			if cCopy.ID == uuid.Nil {
				cCopy.ID = uuid.New()
			}
			cCopy.UserID = &userID
			cCopy.IsDefault = false
			if err := scope.CategoryRepo.Create(ctx, &cCopy); err != nil {
				return err
			}
			catSeen[cCopy.ID] = true
			res.ImportedCategories++
		}

		// 2. Accounts (snapshot CurrentBalance preserved cleanly without double-delta)
		existingAccs, err := scope.AccountRepo.List(ctx, userID)
		if err != nil {
			return err
		}
		accSeen := make(map[uuid.UUID]bool, len(existingAccs))
		for _, a := range existingAccs {
			accSeen[a.ID] = true
		}
		for _, a := range bundle.Accounts {
			if accSeen[a.ID] {
				res.SkippedDuplicates++
				continue
			}
			aCopy := a
			if aCopy.ID == uuid.Nil {
				aCopy.ID = uuid.New()
			}
			aCopy.UserID = userID
			if err := scope.AccountRepo.Create(ctx, &aCopy); err != nil {
				return err
			}
			accSeen[aCopy.ID] = true
			res.ImportedAccounts++
		}

		// 3. Split contacts
		existingContacts, err := scope.SplitContactRepo.ListContacts(ctx, userID)
		if err != nil {
			return err
		}
		contactSeen := make(map[uuid.UUID]bool, len(existingContacts))
		for _, c := range existingContacts {
			contactSeen[c.ID] = true
		}
		for _, c := range bundle.SplitContacts {
			if contactSeen[c.ID] {
				res.SkippedDuplicates++
				continue
			}
			cCopy := c
			if cCopy.ID == uuid.Nil {
				cCopy.ID = uuid.New()
			}
			cCopy.UserID = userID
			if err := scope.SplitContactRepo.CreateContact(ctx, &cCopy); err != nil {
				return err
			}
			contactSeen[cCopy.ID] = true
			res.ImportedContacts++
		}

		// 4. Budgets
		for _, b := range bundle.Budgets {
			bCopy := b
			bCopy.UserID = userID
			if err := scope.BudgetRepo.Upsert(ctx, &bCopy); err != nil {
				return err
			}
			res.ImportedBudgets++
		}

		// 5. Transactions (dedup by ID or SmsReferenceID)
		existingTxs, _, err := scope.TransactionRepo.List(ctx, userID, domain.TransactionFilter{Limit: 100000, Offset: 0})
		if err != nil {
			return err
		}
		txSeen := make(map[uuid.UUID]bool, len(existingTxs))
		smsSeen := make(map[string]bool)
		for _, tx := range existingTxs {
			txSeen[tx.ID] = true
			if tx.SmsReferenceID != nil && *tx.SmsReferenceID != "" {
				smsSeen[*tx.SmsReferenceID] = true
			}
		}
		for _, tx := range bundle.Transactions {
			if txSeen[tx.ID] || (tx.SmsReferenceID != nil && *tx.SmsReferenceID != "" && smsSeen[*tx.SmsReferenceID]) {
				res.SkippedDuplicates++
				continue
			}
			txCopy := tx
			if txCopy.ID == uuid.Nil {
				txCopy.ID = uuid.New()
			}
			txCopy.UserID = userID
			for i := range txCopy.PeerSplits {
				txCopy.PeerSplits[i].UserID = userID
				txCopy.PeerSplits[i].TransactionID = txCopy.ID
			}
			if err := scope.TransactionRepo.Create(ctx, &txCopy); err != nil {
				if err == domain.ErrDuplicateSms {
					res.SkippedDuplicates++
					continue
				}
				return err
			}
			txSeen[txCopy.ID] = true
			if txCopy.SmsReferenceID != nil && *txCopy.SmsReferenceID != "" {
				smsSeen[*txCopy.SmsReferenceID] = true
			}
			res.ImportedTransactions++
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
			CategoryRepo:     uc.catRepo,
			BudgetRepo:       uc.budRepo,
			ProfileRepo:      uc.profRepo,
			SplitContactRepo: uc.splitRepo,
		}); err != nil {
			return nil, err
		}
	}

	return res, nil
}
