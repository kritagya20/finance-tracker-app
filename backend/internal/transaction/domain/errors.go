package domain

import "errors"

var (
	ErrTransactionNotFound         = errors.New("transaction not found")
	ErrAccountNotFound             = errors.New("account not found")
	ErrCategoryNotFound            = errors.New("category not found")
	ErrBudgetNotFound              = errors.New("budget not found")
	ErrSplitContactNotFound        = errors.New("split contact not found")
	ErrInvalidAmount               = errors.New("transaction amount must be greater than zero")
	ErrInvalidSplitTotal           = errors.New("sum of split amounts must equal total transaction amount")
	ErrDuplicateSms                = errors.New("transaction already ingested from this SMS reference")
	ErrInsufficientBalance         = errors.New("insufficient account balance for this operation")
	ErrInvalidTransferTarget       = errors.New("destination account cannot be identical to source account")
	ErrCategoryInUse               = errors.New("cannot delete category with linked active transactions")
	ErrAccountInUse                = errors.New("cannot delete account with linked active transactions")
	ErrSplitContactInUse           = errors.New("cannot delete split contact with linked peer split allocations")
	ErrSettledTransactionLocked    = errors.New("cannot modify amount or delete transaction with settled peer allocations")
	ErrInvalidDate                 = errors.New("invalid transaction date")
	ErrMissingMerchant             = errors.New("merchant name is required")
	ErrInvalidAccountName          = errors.New("account name is required")
	ErrInvalidCategoryName         = errors.New("category name is required")
	ErrInvalidContactName          = errors.New("split contact name is required")
	ErrInvalidSettlement           = errors.New("invalid settlement request")
	ErrCannotModifyDefaultCategory = errors.New("system default categories cannot be modified or deleted")
	ErrInvalidBudgetLimit          = errors.New("budget limit must be greater than zero")
	ErrInvalidSmsPayload           = errors.New("invalid or unparseable SMS payload")
)
