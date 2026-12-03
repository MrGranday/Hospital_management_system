alter table public.hospital_settings
  add column if not exists notification_preferences jsonb not null default '{}'::jsonb;

grant update (notification_preferences) on public.hospital_settings to authenticated;

create policy hospitals_update_settings on public.hospitals
for update to authenticated
using (
  id = (select private.current_hospital_id())
  and (select private.has_permission('settings:update'))
)
with check (
  id = (select private.current_hospital_id())
  and (select private.has_permission('settings:update'))
);

grant update (name, address, phone, country, timezone, currency)
  on public.hospitals to authenticated;
