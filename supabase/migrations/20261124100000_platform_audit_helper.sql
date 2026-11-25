-- Platform audit helper for actions that happen outside a database trigger,
-- such as auth password resets. See PLATFORM_MODULES.md §10.

create or replace function public.record_platform_audit_event(
  p_action text,
  p_hospital_id uuid,
  p_target_table text,
  p_target_id uuid,
  p_details jsonb default '{}'::jsonb,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'not_super_admin';
  end if;

  insert into platform.audit_events (
    actor_id, actor_role, action, hospital_id, target_table, target_id, details, reason
  ) values (
    auth.uid(), 'super_admin', p_action, p_hospital_id, p_target_table, p_target_id,
    coalesce(p_details, '{}'::jsonb), p_reason
  );
end;
$$;

revoke all on function public.record_platform_audit_event(text, uuid, text, uuid, jsonb, text)
  from public, anon;
grant execute on function public.record_platform_audit_event(text, uuid, text, uuid, jsonb, text)
  to authenticated;
