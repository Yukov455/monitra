CREATE MATERIALIZED VIEW IF NOT EXISTS monitra.check_results_hourly_mv
TO monitra.check_results_hourly
AS SELECT
    check_id,
    org_id,
    toStartOfHour(checked_at) AS hour,
    status,
    avg(response_ms) AS avg_response_ms,
    count() AS checks_count,
    countIf(status = 'up') AS up_count,
    countIf(status = 'down') AS down_count
FROM monitra.check_results
GROUP BY check_id, org_id, hour, status;
