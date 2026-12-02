-- Production security hardening for CollectionSistem.
-- Backend application queries use the server-only Postgres connection.
-- Browser Supabase clients retain only the explicitly scoped profile/client access below.

-- 1) Tables that are server-only: enable RLS and remove direct client-role grants.
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraud_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.osint_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.osint_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_scores ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.assignments,
  public.attachments,
  public.audit_logs,
  public.call_logs,
  public.client_actions,
  public.client_notes,
  public.documents,
  public.followups,
  public.fraud_analysis,
  public.import_batches,
  public.legal_cases,
  public.osint_history,
  public.osint_results,
  public.risk_scores
FROM PUBLIC, anon, authenticated;

-- 2) Use a fixed-search_path SECURITY DEFINER helper so profile/user policies
--    can test admin status without recursively applying their own RLS policies.
CREATE OR REPLACE FUNCTION public.is_admin_user()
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

REVOKE ALL ON FUNCTION public.is_admin_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;

-- 3) Restrict profiles to authenticated users. Self-service updates are limited
--    to non-privileged profile fields; role/admin flags remain server-managed.
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (username, full_name) ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS profiles_select_self ON public.profiles;
CREATE POLICY profiles_select_self ON public.profiles
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_user())
  );

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_user())
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_user())
  );

-- 4) Users are readable only by the user themselves or an administrator.
REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.users TO authenticated;

DROP POLICY IF EXISTS "Users can view their own record" ON public.users;
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
CREATE POLICY users_select_self_or_admin ON public.users
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_admin_user())
  );

-- 5) Keep the existing ownership model, but scope it to authenticated users
--    and evaluate auth functions once per statement.
REVOKE ALL ON TABLE
  public.clients,
  public.client_phones,
  public.client_addresses,
  public.client_loans
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.clients,
  public.client_phones,
  public.client_addresses,
  public.client_loans
TO authenticated;

DROP POLICY IF EXISTS clients_select_policy ON public.clients;
CREATE POLICY clients_select_policy ON public.clients
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR owner_id = (SELECT auth.uid())
    OR created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS clients_insert_policy ON public.clients;
CREATE POLICY clients_insert_policy ON public.clients
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_admin_user())
    OR created_by = (SELECT auth.uid())
    OR owner_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS clients_update_policy ON public.clients;
CREATE POLICY clients_update_policy ON public.clients
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR owner_id = (SELECT auth.uid())
    OR created_by = (SELECT auth.uid())
  )
  WITH CHECK (
    (SELECT public.is_admin_user())
    OR owner_id = (SELECT auth.uid())
    OR created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS clients_delete_policy ON public.clients;
CREATE POLICY clients_delete_policy ON public.clients
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS client_phones_access_policy ON public.client_phones;
CREATE POLICY client_phones_access_policy ON public.client_phones
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = client_phones.client_id
        AND (
          (SELECT public.is_admin_user())
          OR c.owner_id = (SELECT auth.uid())
          OR c.created_by = (SELECT auth.uid())
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = client_phones.client_id
        AND (
          (SELECT public.is_admin_user())
          OR c.owner_id = (SELECT auth.uid())
          OR c.created_by = (SELECT auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS client_addresses_access_policy ON public.client_addresses;
CREATE POLICY client_addresses_access_policy ON public.client_addresses
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = client_addresses.client_id
        AND (
          (SELECT public.is_admin_user())
          OR c.owner_id = (SELECT auth.uid())
          OR c.created_by = (SELECT auth.uid())
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = client_addresses.client_id
        AND (
          (SELECT public.is_admin_user())
          OR c.owner_id = (SELECT auth.uid())
          OR c.created_by = (SELECT auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS client_loans_access_policy ON public.client_loans;
CREATE POLICY client_loans_access_policy ON public.client_loans
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = client_loans.client_id
        AND (
          (SELECT public.is_admin_user())
          OR c.owner_id = (SELECT auth.uid())
          OR c.created_by = (SELECT auth.uid())
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = client_loans.client_id
        AND (
          (SELECT public.is_admin_user())
          OR c.owner_id = (SELECT auth.uid())
          OR c.created_by = (SELECT auth.uid())
        )
    )
  );

-- 6) This function is trigger-only. Prevent direct RPC execution by API roles;
--    existing auth.users trigger execution remains intact.
REVOKE ALL ON FUNCTION public.handle_new_user_sync() FROM PUBLIC, anon, authenticated;

-- 7) Remove duplicate indexes while retaining the canonical FK indexes.
DROP INDEX IF EXISTS public.addresses_client_idx;
DROP INDEX IF EXISTS public.loans_client_idx;
DROP INDEX IF EXISTS public.phones_client_idx;
DROP INDEX IF EXISTS public.clients_owner_idx;
