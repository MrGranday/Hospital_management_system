-- Phase 2: make nursing task completion a server-enforced pending -> completed
-- transition with optimistic concurrency. Drop the unused legacy definer RPC
-- that trusted caller-supplied user IDs and remove direct client updates.

drop function if exists public.complete_nursing_task(uuid, uuid, text);

drop policy if exists nursing_tasks_update on public.nursing_tasks;
revoke update on public.nursing_tasks from authenticated, anon;

create or replace function public.complete_nursing_task(
  p_task_id uuid,
  p_version integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_task public.nursing_tasks%rowtype;
begin
  if not (select private.has_permission('inpatient:task:complete')) then
    raise exception 'You do not have permission to complete nursing tasks.';
  end if;
  if v_hospital_id is null then
    raise exception 'No hospital is associated with this account.';
  end if;

  select * into v_task
  from public.nursing_tasks
  where id = p_task_id
    and hospital_id = v_hospital_id
  for update;

  if not found then
    raise exception 'Nursing task not found.';
  end if;
  if v_task.status <> 'pending' then
    raise exception 'Only pending nursing tasks can be completed.';
  end if;
  if v_task.version <> p_version then
    raise exception 'This task was updated by someone else. Reload and try again.';
  end if;

  update public.nursing_tasks
  set status = 'completed',
      completed_by = auth.uid(),
      completed_at = now()
  where id = v_task.id;
end;
$$;

revoke all on function public.complete_nursing_task(uuid, integer) from public, anon;
grant execute on function public.complete_nursing_task(uuid, integer) to authenticated;
