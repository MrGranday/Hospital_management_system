-- Super-admin hospital profile updates.
-- Keeps the hospital row, settings row and platform audit event in one transaction.
-- See PLATFORM_MODULES.md §6.1 and §6.2.

create or replace function platform.update_hospital(
  p_hospital_id uuid,
  p_name text,
  p_country text,
  p_timezone text,
  p_currency text,
  p_tax_rate numeric,
  p_address text,
  p_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_country text := upper(btrim(coalesce(p_country, '')));
  v_timezone text := btrim(coalesce(p_timezone, ''));
  v_currency text := upper(btrim(coalesce(p_currency, '')));
  v_tax_rate numeric := coalesce(p_tax_rate, 0);
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_status text;
  v_before jsonb;
  v_after jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'not_super_admin';
  end if;

  select h.status, to_jsonb(h)
    into v_status, v_before
  from public.hospitals h
  where h.id = p_hospital_id;

  if v_before is null then
    raise exception 'hospital_not_found';
  end if;

  if v_status = 'archived' then
    raise exception 'hospital_archived';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'hospital_name_invalid';
  end if;

  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'country_invalid';
  end if;

  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'currency_invalid';
  end if;

  if v_timezone = '' or not exists (
    select 1 from pg_timezone_names tz where tz.name = v_timezone
  ) then
    raise exception 'timezone_invalid';
  end if;

  if v_tax_rate < 0 or v_tax_rate > 100 then
    raise exception 'tax_rate_invalid';
  end if;

  if v_address is not null and char_length(v_address) > 200 then
    raise exception 'address_invalid';
  end if;

  if v_phone is not null and char_length(v_phone) > 30 then
    raise exception 'phone_invalid';
  end if;

  update public.hospitals
  set
    name = v_name,
    country = v_country,
    timezone = v_timezone,
    currency = v_currency,
    address = v_address,
    phone = v_phone,
    updated_by = v_actor
  where id = p_hospital_id;

  update public.hospital_settings
  set
    currency = v_currency,
    timezone = v_timezone,
    tax_rate = v_tax_rate
  where hospital_id = p_hospital_id;

  select to_jsonb(h)
    into v_after
  from public.hospitals h
  where h.id = p_hospital_id;

  insert into platform.audit_events (
    actor_id,
    actor_role,
    action,
    hospital_id,
    target_table,
    target_id,
    details
  ) values (
    v_actor,
    'super_admin',
    'hospital.updated',
    p_hospital_id,
    'public.hospitals',
    p_hospital_id,
    jsonb_build_object('before', v_before, 'after', v_after)
  );
end;
$$;

create or replace function public.update_hospital(
  p_hospital_id uuid,
  p_name text,
  p_country text,
  p_timezone text,
  p_currency text,
  p_tax_rate numeric,
  p_address text,
  p_phone text
)
returns void
language sql
security definer
set search_path = ''
as $$
  select platform.update_hospital(
    p_hospital_id,
    p_name,
    p_country,
    p_timezone,
    p_currency,
    p_tax_rate,
    p_address,
    p_phone
  );
$$;

revoke all on function platform.update_hospital(uuid, text, text, text, text, numeric, text, text)
  from public, anon, authenticated;
revoke all on function public.update_hospital(uuid, text, text, text, text, numeric, text, text)
  from public, anon;
grant execute on function public.update_hospital(uuid, text, text, text, text, numeric, text, text)
  to authenticated, service_role;

notify pgrst, 'reload schema';
