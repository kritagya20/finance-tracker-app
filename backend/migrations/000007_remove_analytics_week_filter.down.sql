-- ---------------------------------------------------------------------
-- 000007_remove_analytics_week_filter.down.sql
-- Restores 'This Week' analytics reference options if rolled back.
-- ---------------------------------------------------------------------

INSERT INTO ref_dropdown_options (group_key, value, label, description, sort_order, metadata, is_active)
VALUES
    ('analytics_date_preset', 'THIS_WEEK', 'This Week', NULL, 1, '{}'::jsonb, TRUE),
    ('analytics_timeframe_option', 'WEEK', 'This Week', 'Rolling 7-day breakdown', 1, '{}'::jsonb, TRUE)
ON CONFLICT (group_key, value) DO UPDATE SET
    label = EXCLUDED.label,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

UPDATE ref_dropdown_options
SET sort_order = CASE value
    WHEN 'WEEK' THEN 1
    WHEN 'MONTH' THEN 2
    WHEN 'LAST_MONTH' THEN 3
    WHEN 'QUARTER' THEN 4
    WHEN 'YEAR' THEN 5
    ELSE sort_order
END
WHERE group_key = 'analytics_timeframe_option';

UPDATE ref_dropdown_options
SET sort_order = CASE value
    WHEN 'THIS_WEEK' THEN 1
    WHEN 'THIS_MONTH' THEN 2
    WHEN 'LAST_MONTH' THEN 3
    WHEN 'LAST_30_DAYS' THEN 4
    WHEN 'LAST_90_DAYS' THEN 5
    WHEN 'THIS_YEAR' THEN 6
    WHEN 'ALL' THEN 7
    ELSE sort_order
END
WHERE group_key = 'analytics_date_preset';
