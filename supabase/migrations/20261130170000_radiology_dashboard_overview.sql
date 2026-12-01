create or replace function public.hospital_radiology_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_timezone text;
  v_today date;
  v_day_start timestamptz;
  v_day_end timestamptz;
begin
  if v_hospital is null then
    raise exception 'hospital_required';
  end if;

  if not private.module_enabled('radiology')
     or not private.has_permission('radiology:dashboard:read') then
    return null;
  end if;

  select h.timezone into v_timezone
  from public.hospitals h
  where h.id = v_hospital;

  v_today := (now() at time zone v_timezone)::date;
  v_day_start := v_today::timestamp at time zone v_timezone;
  v_day_end := (v_today + 1)::timestamp at time zone v_timezone;

  return jsonb_build_object(
    'pending', (
      select count(*) from public.orders o
      where o.hospital_id = v_hospital
        and o.kind = 'radiology'
        and o.deleted_at is null
        and o.status = 'ordered'
    ),
    'inProgress', (
      select count(*) from public.orders o
      where o.hospital_id = v_hospital
        and o.kind = 'radiology'
        and o.deleted_at is null
        and o.status in ('sample_collected', 'in_progress')
    ),
    'completedToday', (
      select count(*) from public.orders o
      where o.hospital_id = v_hospital
        and o.kind = 'radiology'
        and o.deleted_at is null
        and o.status = 'completed'
        and o.updated_at >= v_day_start
        and o.updated_at < v_day_end
    ),
    'statPending', (
      select count(*) from public.orders o
      where o.hospital_id = v_hospital
        and o.kind = 'radiology'
        and o.deleted_at is null
        and o.priority = 'stat'
        and o.status not in ('completed', 'cancelled')
    )
  );
end;
$$;

revoke execute on function public.hospital_radiology_overview() from public, anon;
grant execute on function public.hospital_radiology_overview() to authenticated;
