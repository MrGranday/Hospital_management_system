-- Phase 2 security hardening: close default PUBLIC EXECUTE on unused
-- SECURITY DEFINER RPCs.
--
-- Several Phase D/E/F RPCs are not called by the application yet and trust
-- caller-supplied hospital/user identifiers instead of deriving them from the
-- session. PostgreSQL grants EXECUTE to PUBLIC by default, so leaving them in
-- place would let any authenticated (or anonymous) client operate on another
-- tenant's lab, stock, cashier or clinical records.
--
-- Revoke now. When a feature is wired up, create a validated wrapper that uses
-- private.current_hospital_id()/auth.uid(), checks the canonical permission,
-- and grant EXECUTE explicitly to authenticated.

do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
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
        'complete_nursing_task',
        'create_credit_note',
        'create_mar_from_dispensed_prescription',
        'create_notification',
        'create_refund',
        'create_stock_request',
        'create_walk_in_lab_order',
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
  loop
    execute format(
      'revoke execute on function %s from public, anon, authenticated',
      v_function
    );
  end loop;
end
$$;
