-- Dashboard permissions and a tenant-scoped, permission-gated dashboard snapshot.
-- The snapshot is computed server-side so the browser never receives raw PHI.

alter table public.permissions
  drop constraint if exists permissions_key_format;

alter table public.permissions
  add constraint permissions_key_format
  check (key ~ '^[a-z_]+:[a-z_]+(:[a-z_]+)?$');

insert into public.permissions (key, module, action, label)
values
  ('reception:dashboard:read', 'reception', 'dashboard:read', 'Read reception dashboard'),
  ('opd:dashboard:read', 'opd', 'dashboard:read', 'Read OPD dashboard'),
  ('lab:dashboard:read', 'lab', 'dashboard:read', 'Read lab dashboard'),
  ('radiology:dashboard:read', 'radiology', 'dashboard:read', 'Read radiology dashboard'),
  ('pharmacy:dashboard:read', 'pharmacy', 'dashboard:read', 'Read pharmacy dashboard'),
  ('inventory:dashboard:read', 'inventory', 'dashboard:read', 'Read inventory dashboard'),
  ('finance:dashboard:read', 'finance', 'dashboard:read', 'Read finance dashboard'),
  ('hr:dashboard:read', 'hr', 'dashboard:read', 'Read HR dashboard'),
  ('inpatient:dashboard:read', 'inpatient', 'dashboard:read', 'Read inpatient dashboard')
on conflict (key) do update
set module = excluded.module,
    action = excluded.action,
    label = excluded.label;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (
  values
    ('doctor', 'reception:dashboard:read'),
    ('doctor', 'opd:dashboard:read'),
    ('doctor', 'lab:dashboard:read'),
    ('doctor', 'radiology:dashboard:read'),
    ('doctor', 'pharmacy:dashboard:read'),
    ('nurse', 'reception:dashboard:read'),
    ('nurse', 'opd:dashboard:read'),
    ('nurse', 'lab:dashboard:read'),
    ('nurse', 'pharmacy:dashboard:read'),
    ('nurse', 'inpatient:dashboard:read'),
    ('receptionist', 'reception:dashboard:read'),
    ('receptionist', 'opd:dashboard:read'),
    ('cashier', 'finance:dashboard:read'),
    ('cashier', 'pharmacy:dashboard:read'),
    ('pharmacist', 'pharmacy:dashboard:read'),
    ('pharmacist', 'inventory:dashboard:read'),
    ('lab_technician', 'lab:dashboard:read'),
    ('radiology_technician', 'radiology:dashboard:read'),
    ('inventory_manager', 'inventory:dashboard:read'),
    ('inventory_manager', 'pharmacy:dashboard:read'),
    ('accountant', 'finance:dashboard:read'),
    ('hr_manager', 'hr:dashboard:read'),
    ('auditor', 'reception:dashboard:read'),
    ('auditor', 'opd:dashboard:read'),
    ('auditor', 'lab:dashboard:read'),
    ('auditor', 'radiology:dashboard:read'),
    ('auditor', 'pharmacy:dashboard:read'),
    ('auditor', 'inventory:dashboard:read'),
    ('auditor', 'finance:dashboard:read'),
    ('auditor', 'hr:dashboard:read'),
    ('auditor', 'inpatient:dashboard:read')
) as grants(role_key, permission_key)
join public.roles r on r.key = grants.role_key and r.hospital_id is null
join public.permissions p on p.key = grants.permission_key
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id, hospital_id)
select r.id, p.id, r.hospital_id
from public.roles r
join public.permissions p
  on p.module = any (array[
    'reception', 'opd', 'lab', 'radiology', 'pharmacy',
    'inventory', 'finance', 'hr', 'inpatient'
  ])
 and p.action = 'dashboard:read'
where r.key = 'hospital_admin'
  and r.hospital_id is not null
on conflict do nothing;

create or replace function public.hospital_dashboard_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_name text;
  v_currency text;
  v_timezone text;
  v_today date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_month_start timestamptz;
  v_result jsonb;
begin
  if v_hospital is null then
    raise exception 'hospital_required';
  end if;

  select h.name, h.currency, h.timezone
    into v_name, v_currency, v_timezone
  from public.hospitals h
  where h.id = v_hospital;

  v_today := (now() at time zone v_timezone)::date;
  v_day_start := v_today::timestamp at time zone v_timezone;
  v_day_end := (v_today + 1)::timestamp at time zone v_timezone;
  v_month_start := date_trunc('month', v_today)::timestamp at time zone v_timezone;

  v_result := jsonb_build_object(
    'hospital', jsonb_build_object(
      'id', v_hospital,
      'name', v_name,
      'currency', v_currency,
      'timezone', v_timezone
    ),
    'generatedAt', now()
  );

  if private.module_enabled('reception')
     and private.has_permission('reception:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'reception', jsonb_build_object(
        'patientsTotal', (
          select count(*) from public.patients p
          where p.hospital_id = v_hospital and p.deleted_at is null
        ),
        'patientsToday', (
          select count(*) from public.patients p
          where p.hospital_id = v_hospital
            and p.deleted_at is null
            and p.created_at >= v_day_start
            and p.created_at < v_day_end
        ),
        'patientsMonth', (
          select count(*) from public.patients p
          where p.hospital_id = v_hospital
            and p.deleted_at is null
            and p.created_at >= v_month_start
        ),
        'appointmentsToday', (
          select count(*) from public.appointments a
          where a.hospital_id = v_hospital
            and a.deleted_at is null
            and a.starts_at >= v_day_start
            and a.starts_at < v_day_end
            and a.status <> 'cancelled'
        ),
        'queueLength', (
          select count(*) from public.visits v
          where v.hospital_id = v_hospital
            and v.deleted_at is null
            and v.status in ('waiting', 'vitals')
        ),
        'averageWaitMinutes', coalesce((
          select round(avg(extract(epoch from (v.started_at - v.created_at)) / 60))::int
          from public.visits v
          where v.hospital_id = v_hospital
            and v.deleted_at is null
            and v.started_at is not null
            and v.created_at >= v_day_start
            and v.created_at < v_day_end
        ), 0)
      )
    );
  end if;

  if private.module_enabled('opd')
     and private.has_permission('opd:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'opd', jsonb_build_object(
        'visitsToday', (
          select count(*) from public.visits v
          where v.hospital_id = v_hospital
            and v.deleted_at is null
            and v.created_at >= v_day_start
            and v.created_at < v_day_end
            and v.status <> 'cancelled'
        ),
        'waitingNow', (
          select count(*) from public.visits v
          where v.hospital_id = v_hospital
            and v.deleted_at is null
            and v.status in ('waiting', 'vitals')
        ),
        'completedToday', (
          select count(*) from public.visits v
          where v.hospital_id = v_hospital
            and v.deleted_at is null
            and v.status = 'completed'
            and v.completed_at >= v_day_start
            and v.completed_at < v_day_end
        ),
        'topDiagnoses', coalesce((
          select jsonb_agg(jsonb_build_object(
            'description', d.description,
            'count', d.total
          ))
          from (
            select description, count(*) as total
            from public.diagnoses
            where hospital_id = v_hospital
              and deleted_at is null
              and diagnosed_at >= now() - interval '30 days'
            group by description
            order by total desc
            limit 5
          ) d
        ), '[]'::jsonb)
      )
    );
  end if;

  if private.module_enabled('lab')
     and private.has_permission('lab:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'lab', jsonb_build_object(
        'pending', (
          select count(*) from public.lab_orders l
          where l.hospital_id = v_hospital
            and l.deleted_at is null
            and l.status = 'ordered'
        ),
        'inProgress', (
          select count(*) from public.lab_orders l
          where l.hospital_id = v_hospital
            and l.deleted_at is null
            and l.status in ('sample_collected', 'in_progress')
        ),
        'completedToday', (
          select count(*) from public.lab_orders l
          where l.hospital_id = v_hospital
            and l.deleted_at is null
            and l.status = 'completed'
            and l.completed_at >= v_day_start
            and l.completed_at < v_day_end
        ),
        'criticalAlerts', (
          select count(*)
          from public.lab_results r
          join public.lab_order_items i on i.id = r.lab_order_item_id
          where r.hospital_id = v_hospital
            and r.deleted_at is null
            and r.is_abnormal
            and r.verified_by is null
            and i.status <> 'cancelled'
        ),
        'averageTurnaroundMinutes', coalesce((
          select round(avg(extract(epoch from (l.completed_at - l.ordered_at)) / 60))::int
          from public.lab_orders l
          where l.hospital_id = v_hospital
            and l.deleted_at is null
            and l.status = 'completed'
            and l.completed_at >= v_day_start
            and l.completed_at < v_day_end
        ), 0)
      )
    );
  end if;

  if private.module_enabled('pharmacy')
     and private.has_permission('pharmacy:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'pharmacy', jsonb_build_object(
        'prescriptionsWaiting', (
          select count(*) from public.prescriptions p
          where p.hospital_id = v_hospital
            and p.deleted_at is null
            and p.status = 'active'
            and not exists (
              select 1 from public.dispensations d
              where d.prescription_id = p.id
                and d.deleted_at is null
            )
        ),
        'outOfStockCount', (
          select count(*)
          from public.items i
          left join (
            select item_id, sum(quantity) as quantity
            from public.stock_movements
            where hospital_id = v_hospital
            group by item_id
          ) s on s.item_id = i.id
          where i.hospital_id = v_hospital
            and i.deleted_at is null
            and coalesce(s.quantity, 0) <= 0
        ),
        'expiringSoonCount', (
          select count(*)
          from public.item_batches b
          join (
            select batch_id, sum(quantity) as quantity
            from public.stock_movements
            where hospital_id = v_hospital
              and batch_id is not null
            group by batch_id
          ) s on s.batch_id = b.id
          where b.hospital_id = v_hospital
            and b.deleted_at is null
            and s.quantity > 0
            and b.expiry_date between v_today and v_today + 30
        ),
        'stockValueMinor', coalesce((
          select sum(s.quantity * b.cost_price_minor)::bigint
          from public.item_batches b
          join (
            select batch_id, sum(quantity) as quantity
            from public.stock_movements
            where hospital_id = v_hospital
              and batch_id is not null
            group by batch_id
          ) s on s.batch_id = b.id
          where b.hospital_id = v_hospital
            and b.deleted_at is null
            and s.quantity > 0
        ), 0)
      )
    );
  end if;

  if private.module_enabled('inventory')
     and private.has_permission('inventory:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'inventory', jsonb_build_object(
        'outOfStockItems', (
          select count(*)
          from public.items i
          left join (
            select item_id, sum(quantity) as quantity
            from public.stock_movements
            where hospital_id = v_hospital
            group by item_id
          ) s on s.item_id = i.id
          where i.hospital_id = v_hospital
            and i.deleted_at is null
            and coalesce(s.quantity, 0) <= 0
        ),
        'openPurchaseOrders', (
          select count(*) from public.purchase_orders po
          where po.hospital_id = v_hospital
            and po.deleted_at is null
            and po.status in ('draft', 'sent', 'approved')
        ),
        'recentReceipts', (
          select count(*) from public.goods_receipts gr
          where gr.hospital_id = v_hospital
            and gr.deleted_at is null
            and gr.received_at >= now() - interval '7 days'
        )
      )
    );
  end if;

  if private.module_enabled('finance')
     and private.has_permission('finance:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'finance', jsonb_build_object(
        'revenueTodayMinor', coalesce((
          select sum(p.amount_minor)::bigint from public.payments p
          where p.hospital_id = v_hospital
            and p.deleted_at is null
            and p.paid_at >= v_day_start
            and p.paid_at < v_day_end
        ), 0),
        'revenueMonthMinor', coalesce((
          select sum(p.amount_minor)::bigint from public.payments p
          where p.hospital_id = v_hospital
            and p.deleted_at is null
            and p.paid_at >= v_month_start
        ), 0),
        'cashCollectedTodayMinor', coalesce((
          select sum(p.amount_minor)::bigint from public.payments p
          where p.hospital_id = v_hospital
            and p.deleted_at is null
            and p.payment_method = 'cash'
            and p.paid_at >= v_day_start
            and p.paid_at < v_day_end
        ), 0),
        'outstandingTotalMinor', coalesce((
          select sum(greatest(i.total_minor - coalesce((
            select sum(p.amount_minor)
            from public.payments p
            where p.invoice_id = i.id and p.deleted_at is null
          ), 0), 0))::bigint
          from public.invoices i
          where i.hospital_id = v_hospital
            and i.deleted_at is null
            and i.status in ('issued', 'partially_paid')
        ), 0)
      )
    );
  end if;

  if private.module_enabled('hr')
     and private.has_permission('hr:dashboard:read') then
    v_result := v_result || jsonb_build_object(
      'hr', jsonb_build_object(
        'staffCount', (
          select count(*) from public.staff s
          where s.hospital_id = v_hospital
            and s.deleted_at is null
            and s.is_active
        ),
        'onLeaveToday', (
          select count(*) from public.leave_requests l
          where l.hospital_id = v_hospital
            and l.deleted_at is null
            and l.status = 'approved'
            and l.start_date <= v_today
            and l.end_date >= v_today
        ),
        'attendanceRate', (
          select case
            when count(s.id) = 0 then 0
            else round(
              100.0 * count(a.id) filter (
                where a.status in ('present', 'late')
              ) / count(s.id)
            )::int
          end
          from public.staff s
          left join public.attendance a
            on a.staff_id = s.id
           and a.attendance_date = v_today
           and a.deleted_at is null
          where s.hospital_id = v_hospital
            and s.deleted_at is null
            and s.is_active
        )
      )
    );
  end if;

  return v_result;
end;
$$;

revoke all on function public.hospital_dashboard_overview() from public, anon;
grant execute on function public.hospital_dashboard_overview() to authenticated;
