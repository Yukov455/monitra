-- Allow background workers (scheduler, analytics, alerter, remediation) to access
-- tenant data while API requests remain scoped via app.current_org_id.

CREATE OR REPLACE FUNCTION app_rls_visible(row_org_id UUID)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
    SELECT CASE
        WHEN coalesce(current_setting('app.worker_mode', true), '') = '1' THEN true
        ELSE row_org_id IS NOT DISTINCT FROM app_current_org_id()
    END;
$$;

DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'checks',
        'incidents',
        'alert_channels',
        'anomaly_detections',
        'predictive_forecasts',
        'agent_tokens',
        'agent_mtls_certificates',
        'system_metrics',
        'system_metrics_rollup_5m',
        'system_metrics_rollup_1h',
        'system_metrics_rollup_24h'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS org_isolation ON %I', t);
        EXECUTE format(
            'CREATE POLICY org_isolation ON %I FOR ALL '
            'USING (app_rls_visible(org_id)) WITH CHECK (app_rls_visible(org_id))',
            t
        );
    END LOOP;
END$$;

COMMENT ON FUNCTION app_rls_visible IS 'RLS: tenant row visible when API org context matches or worker_mode=1';
