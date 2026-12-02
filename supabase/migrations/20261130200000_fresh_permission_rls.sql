-- Existing sessions can carry a JWT minted before a permission was granted.
-- Fall back to the current database permissions so RLS does not keep rejecting
-- a permission the user has already been granted. Super admins and audited
-- support sessions keep using the token's scoped permissions.

create or replace function private.has_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' -> 'permissions') ? permission,
    false
  )
  or (
    coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'super_admin'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'support_session_id', '') = ''
    and coalesce(
      (public.current_user_access() -> 'permissions') ? permission,
      false
    )
  );
$$;

grant execute on function private.has_permission(text) to authenticated, service_role;
