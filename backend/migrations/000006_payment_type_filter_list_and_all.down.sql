DELETE FROM ref_dropdown_options
WHERE group_key = 'payment_type_filter' AND value = 'ALL';

UPDATE ref_dropdown_options SET description = 'Expenses, purchases & debit transfers'
WHERE group_key = 'payment_type_filter' AND value = 'MONEY_SENT';

UPDATE ref_dropdown_options SET description = 'Salary credits, refunds & incoming'
WHERE group_key = 'payment_type_filter' AND value = 'MONEY_RECEIVED';

UPDATE ref_dropdown_options SET description = 'SIPs, stocks, mutual funds & wealth'
WHERE group_key = 'payment_type_filter' AND value = 'INVESTMENT';

UPDATE ref_dropdown_options SET description = 'Card bills & internal bank transfers'
WHERE group_key = 'payment_type_filter' AND value = 'SELF_TRANSFER';
