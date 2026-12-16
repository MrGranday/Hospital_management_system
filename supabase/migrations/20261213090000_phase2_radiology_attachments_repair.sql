-- Phase 2: restore the security and audit contract on radiology attachments
-- after the phase D4 table rebuild, and align permissions with canonical keys.

drop trigger if exists radiology_attachments_audit on public.radiology_attachments;
create trigger radiology_attachments_audit
after insert or update or delete on public.radiology_attachments
for each row execute function private.write_audit_event();

create index if not exists radiology_attachments_hospital_order_active_idx
  on public.radiology_attachments (hospital_id, order_id, created_at desc)
  where deleted_at is null;

alter table public.radiology_attachments enable row level security;

drop policy if exists radiology_attachments_hospital on public.radiology_attachments;
drop policy if exists radiology_attachments_select on public.radiology_attachments;
drop policy if exists radiology_attachments_insert on public.radiology_attachments;
drop policy if exists radiology_attachments_update on public.radiology_attachments;

create policy radiology_attachments_select on public.radiology_attachments
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
  and (select private.has_permission('radiology:order:read'))
);

create policy radiology_attachments_insert on public.radiology_attachments
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('radiology:attachment:upload'))
);

create policy radiology_attachments_update on public.radiology_attachments
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
  and (select private.has_permission('radiology:attachment:upload'))
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('radiology:attachment:upload'))
);

revoke all on public.radiology_attachments from authenticated, anon;
grant select on public.radiology_attachments to authenticated;
grant insert (
  hospital_id,
  order_id,
  radiology_report_id,
  file_name,
  file_path,
  file_size,
  mime_type,
  attachment_type,
  uploaded_by
) on public.radiology_attachments to authenticated;
grant update (deleted_at) on public.radiology_attachments to authenticated;

drop policy if exists radiology_attachments_storage_select on storage.objects;
drop policy if exists radiology_attachments_storage_insert on storage.objects;
drop policy if exists radiology_attachments_storage_delete on storage.objects;

create policy radiology_attachments_storage_select on storage.objects
for select to authenticated
using (
  bucket_id = 'radiology-attachments'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('radiology:order:read'))
);

create policy radiology_attachments_storage_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'radiology-attachments'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('radiology:attachment:upload'))
);

create policy radiology_attachments_storage_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'radiology-attachments'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('radiology:attachment:upload'))
);

create or replace function public.delete_radiology_attachment(p_attachment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
begin
  if v_hospital is null
    or not (select private.has_permission('radiology:attachment:upload')) then
    raise exception 'not_authorized';
  end if;

  update public.radiology_attachments
  set deleted_at = now(),
      updated_at = now()
  where id = p_attachment_id
    and hospital_id = v_hospital
    and deleted_at is null;

  return found;
end;
$$;

revoke execute on function public.delete_radiology_attachment(uuid) from public, anon;
grant execute on function public.delete_radiology_attachment(uuid) to authenticated;
