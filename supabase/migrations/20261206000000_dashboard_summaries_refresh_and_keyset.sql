-- Enterprise dashboard_summaries materialization & pg_cron lifecycle automation.
-- Additive migration only; never edits merged migrations.

create or replace function public.refresh_hospital_dashboard_summary(p_hospital_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today_start timestamptz;
  v_patients_total int := 0;
  v_patients_today int := 0;
  v_appointments_today int := 0;
begin
  select coalesce(timezone, 'UTC')
    into v_tz
  from public.hospitals
  where id = p_hospital_id and status = 'active';

  if v_tz is null then
    return;
  end if;

  v_today_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;

  select count(*)::int
    into v_patients_total
  from public.patients
  where hospital_id = p_hospital_id
    and deleted_at is null
    and merged_into_id is null;

  select count(*)::int
    into v_patients_today
  from public.patients
  where hospital_id = p_hospital_id
    and deleted_at is null
    and merged_into_id is null
    and created_at >= v_today_start;

  select count(*)::int
    into v_appointments_today
  from public.appointments
  where hospital_id = p_hospital_id
    and deleted_at is null
    and starts_at >= v_today_start
    and starts_at < v_today_start + interval '1 day';

  insert into public.dashboard_summaries (hospital_id, module_key, metric_key, period, value, computed_at)
  values (
    p_hospital_id,
    'reception',
    'overview',
    'today',
    jsonb_build_object(
      'patientsTotal', v_patients_total,
      'patientsToday', v_patients_today,
      'appointmentsToday', v_appointments_today
    ),
    now()
  )
  on conflict (hospital_id, module_key, metric_key, period)
  do update set
    value = excluded.value,
    computed_at = excluded.computed_at;
end;
$$;

create or replace function public.refresh_all_dashboard_summaries()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid;
  v_count int := 0;
begin
  for v_hospital_id in
    select id from public.hospitals where status = 'active'
  loop
    perform public.refresh_hospital_dashboard_summary(v_hospital_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.refresh_hospital_dashboard_summary(uuid) from public, anon, authenticated;
revoke all on function public.refresh_all_dashboard_summaries() from public, anon, authenticated;

-- Schedule pg_cron jobs when pg_cron is installed (Supabase Cloud / staging / prod)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'medicore-ensure-monthly-partitions',
      '5 0 1 * *',
      'select audit.ensure_monthly_partitions(3);'
    );
    perform cron.schedule(
      'medicore-refresh-dashboard-summaries',
      '*/5 * * * *',
      'select public.refresh_all_dashboard_summaries();'
    );
  end if;
end;
$$;
