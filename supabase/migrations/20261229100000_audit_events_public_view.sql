create or replace view public.hospital_audit_events
with (security_invoker = true)
as
select
  id,
  hospital_id,
  actor_id,
  actor_role,
  action,
  table_name,
  record_id,
  before,
  after,
  reason,
  occurred_at
from audit.events;

revoke all on public.hospital_audit_events from public, anon;
grant select on public.hospital_audit_events to authenticated;

create or replace view public.platform_audit_events
with (security_invoker = true)
as
select
  id,
  occurred_at,
  actor_id,
  actor_role,
  action,
  hospital_id,
  table_name,
  record_id,
  details,
  reason
from platform.audit_events;

revoke all on public.platform_audit_events from public, anon;
grant select on public.platform_audit_events to authenticated;
grant select, insert on public.platform_audit_events to service_role;
grant select, insert on platform.audit_events to service_role;
