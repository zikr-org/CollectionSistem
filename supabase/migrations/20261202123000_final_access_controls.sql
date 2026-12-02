-- Final production access tightening and FK index coverage.
-- The SECURITY DEFINER implementation lives outside the exposed public API schema.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_admin_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    EXISTS (
      SELECT 1
      FROM public.profiles AS p
      WHERE p.user_id = auth.uid()
        AND (
          p.role::text IN ('admin', 'hidden_admin')
          OR p.is_admin IS TRUE
          OR p.is_hidden_admin IS TRUE
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = auth.uid()
        AND (
          u.role::text IN ('admin', 'hidden_admin')
          OR u.is_super_user IS TRUE
        )
    );
$function$;

REVOKE ALL ON FUNCTION private.is_admin_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin_user() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.is_admin_user();
$function$;

REVOKE ALL ON FUNCTION public.is_admin_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;

-- Explicit deny policies document the intended server-only boundary for API roles.
DROP POLICY IF EXISTS assignments_deny_direct_api ON public.assignments;
CREATE POLICY assignments_deny_direct_api ON public.assignments
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS attachments_deny_direct_api ON public.attachments;
CREATE POLICY attachments_deny_direct_api ON public.attachments
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS audit_logs_deny_direct_api ON public.audit_logs;
CREATE POLICY audit_logs_deny_direct_api ON public.audit_logs
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS call_logs_deny_direct_api ON public.call_logs;
CREATE POLICY call_logs_deny_direct_api ON public.call_logs
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS client_actions_deny_direct_api ON public.client_actions;
CREATE POLICY client_actions_deny_direct_api ON public.client_actions
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS client_notes_deny_direct_api ON public.client_notes;
CREATE POLICY client_notes_deny_direct_api ON public.client_notes
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS documents_deny_direct_api ON public.documents;
CREATE POLICY documents_deny_direct_api ON public.documents
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS followups_deny_direct_api ON public.followups;
CREATE POLICY followups_deny_direct_api ON public.followups
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS fraud_analysis_deny_direct_api ON public.fraud_analysis;
CREATE POLICY fraud_analysis_deny_direct_api ON public.fraud_analysis
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS import_batches_deny_direct_api ON public.import_batches;
CREATE POLICY import_batches_deny_direct_api ON public.import_batches
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS legal_cases_deny_direct_api ON public.legal_cases;
CREATE POLICY legal_cases_deny_direct_api ON public.legal_cases
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS osint_history_deny_direct_api ON public.osint_history;
CREATE POLICY osint_history_deny_direct_api ON public.osint_history
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS osint_results_deny_direct_api ON public.osint_results;
CREATE POLICY osint_results_deny_direct_api ON public.osint_results
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS risk_scores_deny_direct_api ON public.risk_scores;
CREATE POLICY risk_scores_deny_direct_api ON public.risk_scores
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

-- Cover foreign-key columns used for joins and parent deletes.
CREATE INDEX IF NOT EXISTS assignments_assigned_by_idx ON public.assignments (assigned_by);
CREATE INDEX IF NOT EXISTS assignments_client_id_idx ON public.assignments (client_id);
CREATE INDEX IF NOT EXISTS attachments_user_id_idx ON public.attachments (user_id);
CREATE INDEX IF NOT EXISTS call_logs_user_id_idx ON public.call_logs (user_id);
CREATE INDEX IF NOT EXISTS client_actions_user_id_idx ON public.client_actions (user_id);
CREATE INDEX IF NOT EXISTS client_notes_user_id_idx ON public.client_notes (user_id);
CREATE INDEX IF NOT EXISTS clients_import_batch_id_idx ON public.clients (import_batch_id);
CREATE INDEX IF NOT EXISTS documents_owner_user_id_idx ON public.documents (owner_user_id);
CREATE INDEX IF NOT EXISTS followups_user_id_idx ON public.followups (user_id);
CREATE INDEX IF NOT EXISTS import_batches_created_by_idx ON public.import_batches (created_by);
