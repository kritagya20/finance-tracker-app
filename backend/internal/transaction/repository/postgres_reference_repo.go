package repository

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type PostgresReferenceRepository struct {
	db DBTX
}

func NewPostgresReferenceRepository(db DBTX) *PostgresReferenceRepository {
	return &PostgresReferenceRepository{db: db}
}

func (r *PostgresReferenceRepository) GetBootstrap(ctx context.Context) (*domain.ReferenceBootstrap, error) {
	bundle := &domain.ReferenceBootstrap{
		Currencies:      []domain.RefCurrency{},
		DropdownOptions: map[string][]domain.RefDropdownOption{},
		BankParsers:     []domain.RefBankParser{},
		SupportContent:  []domain.RefSupportContent{},
	}

	// 1. Currencies
	currRows, err := r.db.Query(ctx,
		`SELECT code, symbol, name, region, locale, decimal_places,
		        default_numbering_system, is_enabled, status_tag, sort_order
		 FROM ref_currencies
		 ORDER BY sort_order ASC, code ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("list ref_currencies: %w", err)
	}
	defer currRows.Close()
	for currRows.Next() {
		var c domain.RefCurrency
		if err := currRows.Scan(
			&c.Code, &c.Symbol, &c.Name, &c.Region, &c.Locale, &c.DecimalPlaces,
			&c.DefaultNumberingSystem, &c.IsEnabled, &c.StatusTag, &c.SortOrder,
		); err != nil {
			return nil, fmt.Errorf("scan ref_currency: %w", err)
		}
		bundle.Currencies = append(bundle.Currencies, c)
	}
	if err := currRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate ref_currencies: %w", err)
	}

	// 2. Dropdown Options grouped by group_key
	optRows, err := r.db.Query(ctx,
		`SELECT group_key, value, label, description, sort_order, metadata
		 FROM ref_dropdown_options
		 WHERE is_active = TRUE
		 ORDER BY group_key ASC, sort_order ASC, id ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("list ref_dropdown_options: %w", err)
	}
	defer optRows.Close()
	for optRows.Next() {
		var o domain.RefDropdownOption
		var metaBytes []byte
		if err := optRows.Scan(&o.GroupKey, &o.Value, &o.Label, &o.Description, &o.SortOrder, &metaBytes); err != nil {
			return nil, fmt.Errorf("scan ref_dropdown_option: %w", err)
		}
		o.Metadata = map[string]any{}
		if len(metaBytes) > 0 {
			_ = json.Unmarshal(metaBytes, &o.Metadata)
		}
		bundle.DropdownOptions[o.GroupKey] = append(bundle.DropdownOptions[o.GroupKey], o)
	}
	if err := optRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate ref_dropdown_options: %w", err)
	}

	// 3. Bank Parsers
	bankRows, err := r.db.Query(ctx,
		`SELECT bank_code, display_name, sms_regex, csv_preset_enabled,
		        csv_preset_label, csv_header_keywords, sort_order
		 FROM ref_bank_parsers
		 WHERE is_active = TRUE
		 ORDER BY sort_order ASC, bank_code ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("list ref_bank_parsers: %w", err)
	}
	defer bankRows.Close()
	for bankRows.Next() {
		var b domain.RefBankParser
		if err := bankRows.Scan(
			&b.BankCode, &b.DisplayName, &b.SmsRegex, &b.CsvPresetEnabled,
			&b.CsvPresetLabel, &b.CsvHeaderKeywords, &b.SortOrder,
		); err != nil {
			return nil, fmt.Errorf("scan ref_bank_parser: %w", err)
		}
		if b.CsvHeaderKeywords == nil {
			b.CsvHeaderKeywords = []string{}
		}
		bundle.BankParsers = append(bundle.BankParsers, b)
	}
	if err := bankRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate ref_bank_parsers: %w", err)
	}

	// 4. Support / About / SMS Templates / Keyword Rules
	supRows, err := r.db.Query(ctx,
		`SELECT id, content_type, title, body, metadata, sort_order
		 FROM ref_support_content
		 WHERE is_active = TRUE
		 ORDER BY content_type ASC, sort_order ASC, id ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("list ref_support_content: %w", err)
	}
	defer supRows.Close()
	for supRows.Next() {
		var s domain.RefSupportContent
		var metaBytes []byte
		if err := supRows.Scan(&s.ID, &s.ContentType, &s.Title, &s.Body, &metaBytes, &s.SortOrder); err != nil {
			return nil, fmt.Errorf("scan ref_support_content: %w", err)
		}
		s.Metadata = map[string]any{}
		if len(metaBytes) > 0 {
			_ = json.Unmarshal(metaBytes, &s.Metadata)
		}
		bundle.SupportContent = append(bundle.SupportContent, s)
	}
	if err := supRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate ref_support_content: %w", err)
	}

	return bundle, nil
}
