create unique index if not exists profiles_username_global_key
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.preload_hospital(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', h.id,
    'code', h.code,
    'name', h.name,
    'status', h.status,
    'timezone', h.timezone,
    'currency', h.currency,
    'modules', coalesce(
      (
        select jsonb_agg(hm.module_key order by hm.module_key)
        from public.hospital_modules hm
        where hm.hospital_id = h.id and hm.enabled
      ),
      '[]'::jsonb
    )
  )
  from public.hospitals h
  where h.code = lower(btrim(coalesce(p_code, '')))
  limit 1;
$$;

revoke all on function public.preload_hospital(text) from public;
grant execute on function public.preload_hospital(text) to anon, authenticated;
