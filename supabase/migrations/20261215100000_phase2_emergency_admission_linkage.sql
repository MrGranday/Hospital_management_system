-- Phase 2: emergency cases may only enter the admitted state through the
-- atomic public.admit_emergency_case workflow, which creates the single linked
-- IPD admission. Direct client writes cannot bypass that linkage.

drop policy if exists emergency_cases_insert on public.emergency_cases;
create policy emergency_cases_insert on public.emergency_cases
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and status = 'waiting'
  and (select private.has_permission('inpatient:emergency:triage'))
);

drop policy if exists emergency_cases_update on public.emergency_cases;
create policy emergency_cases_update on public.emergency_cases
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and status in ('waiting', 'in_treatment')
  and (
    (select private.has_permission('inpatient:emergency:dispose'))
    or (select private.has_permission('inpatient:emergency:triage'))
  )
)
with check (
  hospital_id = (select private.current_hospital_id())
  and status in ('waiting', 'in_treatment', 'discharged', 'referred', 'died')
  and (
    (select private.has_permission('inpatient:emergency:dispose'))
    or (select private.has_permission('inpatient:emergency:triage'))
  )
);
