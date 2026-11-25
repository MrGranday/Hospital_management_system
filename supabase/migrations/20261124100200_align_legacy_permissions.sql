-- Align legacy two-part permission groups with the module catalog and mark
-- clinical-authoring permissions. The permission keys stay unchanged for the
-- existing Reception/Lab/Billing features.

update public.permissions
set module = 'reception'
where module in ('patients', 'appointments', 'visits', 'settings', 'users', 'roles', 'audit', 'reports', 'hospitals');

update public.permissions
set module = 'finance'
where module = 'billing';

update public.permissions
set module = 'opd'
where module = 'emr';

update public.permissions
set module = 'radiology'
where module = 'imaging';

update public.permissions
set module = 'pharmacy'
where module = 'prescriptions';

update public.permissions
set module = 'inventory'
where module in ('purchasing', 'purchases', 'suppliers', 'stock');

update public.permissions
set clinical_authoring = true
where key in (
  'emr:create',
  'emr:update',
  'lab:update',
  'lab:verify',
  'imaging:create',
  'imaging:update',
  'prescriptions:create',
  'prescriptions:update'
);
