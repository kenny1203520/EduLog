-- Count accounts linked to one sign-in provider before an administrator deletes
-- it. GoTrue deletes the provider row only and leaves auth.identities in place,
-- so the API shows this impact first. Counts only; no user data is returned.
CREATE OR REPLACE FUNCTION public.auth_provider_identity_usage(p_provider text)
RETURNS TABLE(linked bigint, sole_method bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    count(DISTINCT i.user_id),
    count(DISTINCT i.user_id) FILTER (WHERE NOT EXISTS (
      SELECT 1 FROM auth.identities other
      WHERE other.user_id = i.user_id AND other.provider <> p_provider
    ))
  FROM auth.identities i
  WHERE i.provider = p_provider
$$;
REVOKE ALL ON FUNCTION public.auth_provider_identity_usage(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_provider_identity_usage(text) TO service_role;
NOTIFY pgrst, 'reload schema';
