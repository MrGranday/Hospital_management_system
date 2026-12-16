-- Unused SECURITY DEFINER RPCs must not be executable by client roles.
-- Run with: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname = any (array[
        'acknowledge_critical_result',
        'admit_er_patient_to_ward',
        'alert_overdue_nursing_tasks',
        'apply_credit_note',
        'calculate_lab_auto_flag',
        'check_billing_clearance_for_discharge',
        'check_expiring_items',
        'create_credit_note',
        'create_mar_from_dispensed_prescription',
        'create_notification',
        'create_refund',
        'create_stock_request',
        'create_walk_in_radiology_order',
        'discharge_patient',
        'er_quick_register_patient',
        'generate_daily_bed_charges',
        'get_lab_test_reference_range',
        'get_my_task_queue',
        'issue_stock_request',
        'mark_notification_read',
        'print_discharge_summary',
        'process_credit_note',
        'process_refund',
        'process_refund_payment',
        'process_stock_request',
        're_triage_emergency_case',
        'start_er_treatment'
      ]::text[])
      and (
        has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute')
      )
  $$,
  'unused SECURITY DEFINER RPCs are not executable by anon or authenticated'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.create_walk_in_lab_order(uuid, text, text, text, uuid, text, text, uuid[])'::regprocedure,
    'execute'
  )
  and has_function_privilege(
    'authenticated',
    'public.create_walk_in_lab_order(uuid, text, text, text, uuid, text, text, uuid[])'::regprocedure,
    'execute'
  ),
  'the used walk-in lab order RPC is authenticated-only'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.create_pharmacy_sale(jsonb, uuid, uuid, text, text, text, text, integer, text)'::regprocedure,
    'execute'
  )
  and has_function_privilege(
    'authenticated',
    'public.create_pharmacy_sale(jsonb, uuid, uuid, text, text, text, text, integer, text)'::regprocedure,
    'execute'
  ),
  'the walk-in pharmacy sale RPC is authenticated-only'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.start_lab_order(uuid)'::regprocedure,
    'execute'
  )
  and has_function_privilege(
    'authenticated',
    'public.start_lab_order(uuid)'::regprocedure,
    'execute'
  ),
  'the lab start transition RPC is authenticated-only'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.cancel_lab_order(uuid, text)'::regprocedure,
    'execute'
  )
  and has_function_privilege(
    'authenticated',
    'public.cancel_lab_order(uuid, text)'::regprocedure,
    'execute'
  ),
  'the lab cancel transition RPC is authenticated-only'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.complete_nursing_task(uuid, integer)'::regprocedure,
    'execute'
  )
  and has_function_privilege(
    'authenticated',
    'public.complete_nursing_task(uuid, integer)'::regprocedure,
    'execute'
  ),
  'the nursing task transition RPC is authenticated-only'
);

select * from finish();

rollback;
