-- ---------------------------------------------------------------------
-- 000006_payment_type_filter_list_and_all.up.sql
-- Adds 'ALL' option as default first entry for payment_type_filter and
-- removes subtitle descriptions from payment_type_filter options.
-- ---------------------------------------------------------------------

INSERT INTO ref_dropdown_options (group_key, value, label, description, sort_order, metadata, is_active)
VALUES ('payment_type_filter', 'ALL', 'All Types', NULL, 0, '{}'::jsonb, TRUE)
ON CONFLICT (group_key, value) DO UPDATE SET
    label = EXCLUDED.label,
    description = NULL,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

UPDATE ref_dropdown_options
SET description = NULL
WHERE group_key = 'payment_type_filter';
