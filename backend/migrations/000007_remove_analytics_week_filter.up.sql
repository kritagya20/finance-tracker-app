-- ---------------------------------------------------------------------
-- 000007_remove_analytics_week_filter.up.sql
-- Removes the confusing 'This Week' filter options from analytics
-- reference dropdowns and compacts remaining sort orders.
-- ---------------------------------------------------------------------

DELETE FROM ref_dropdown_options
WHERE (group_key = 'analytics_timeframe_option' AND value = 'WEEK')
   OR (group_key = 'analytics_date_preset' AND value = 'THIS_WEEK');

UPDATE ref_dropdown_options
SET sort_order = CASE value
    WHEN 'MONTH' THEN 1
    WHEN 'LAST_MONTH' THEN 2
    WHEN 'QUARTER' THEN 3
    WHEN 'YEAR' THEN 4
    ELSE sort_order
END
WHERE group_key = 'analytics_timeframe_option';

UPDATE ref_dropdown_options
SET sort_order = CASE value
    WHEN 'THIS_MONTH' THEN 1
    WHEN 'LAST_MONTH' THEN 2
    WHEN 'LAST_30_DAYS' THEN 3
    WHEN 'LAST_90_DAYS' THEN 4
    WHEN 'THIS_YEAR' THEN 5
    WHEN 'ALL' THEN 6
    ELSE sort_order
END
WHERE group_key = 'analytics_date_preset';
