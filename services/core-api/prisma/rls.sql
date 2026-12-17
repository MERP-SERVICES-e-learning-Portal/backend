-- Idempotent PostgreSQL Row-Level Security (RLS) policies for multi-tenant isolation.
-- Apply with: psql "$DIRECT_URL" -f prisma/rls.sql

DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'Course',
    'ApprovalRequest',
    'AuditLog',
    'EmailDeliveryLog',
    'Order',
    'StorageObject',
    'Coupon',
    'WebhookEndpoint',
    'ApiKey',
    'EmailCampaign',
    'DocumentIngestionJob',
    'RegistrationForm'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (
         current_setting(''app.current_org_id'', true) IS NULL
         OR current_setting(''app.current_org_id'', true) = ''''
         OR "organizationId"::text = current_setting(''app.current_org_id'', true)
       ) WITH CHECK (
         current_setting(''app.current_org_id'', true) IS NULL
         OR current_setting(''app.current_org_id'', true) = ''''
         OR "organizationId"::text = current_setting(''app.current_org_id'', true)
       );',
      tbl
    );
  END LOOP;
END $$;
