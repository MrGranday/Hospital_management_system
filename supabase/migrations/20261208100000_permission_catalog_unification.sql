-- Phase A.1: Permission Catalog Unification
-- Migrate DB permissions to match module.config.ts granular keys
-- Run after: 20261207060000_phase_c_pharmacy_dispensing.sql

-- ============================================================================
-- 1. Add missing granular permissions from module configs
-- ============================================================================

-- Finance module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('finance:invoice:read', 'finance', 'read', 'Read invoices', 'Read invoices', false, null),
  ('finance:invoice:create', 'finance', 'create', 'Create invoices', 'Create invoices', false, null),
  ('finance:invoice:issue', 'finance', 'issue', 'Issue invoices', 'Issue invoices', false, null),
  ('finance:invoice:void', 'finance', 'void', 'Void invoices', 'Void invoices', false, 'finance:approve'),
  ('finance:invoice:print', 'finance', 'print', 'Print invoices', 'Print invoices', false, null),
  ('finance:payment:create', 'finance', 'create', 'Create payments', 'Create payments', false, null),
  ('finance:payment:refund', 'finance', 'refund', 'Refund payments', 'Refund payments', false, 'finance:approve'),
  ('finance:payment:print', 'finance', 'print', 'Print receipts', 'Print receipts', false, null),
  ('finance:deposit:create', 'finance', 'create', 'Create deposits', 'Create deposits', false, null),
  ('finance:deposit:refund', 'finance', 'refund', 'Refund deposits', 'Refund deposits', false, 'finance:approve'),
  ('finance:discount:apply', 'finance', 'apply', 'Apply discounts', 'Apply discounts', false, null),
  ('finance:discount:approve', 'finance', 'approve', 'Approve discounts above limit', 'Approve discounts above limit', false, 'finance:approve'),
  ('finance:waiver:apply', 'finance', 'apply', 'Apply waivers', 'Apply waivers', false, null),
  ('finance:waiver:approve', 'finance', 'approve', 'Approve waivers', 'Approve waivers', false, 'finance:approve'),
  ('finance:session:open', 'finance', 'open', 'Open cash session', 'Open cash session', false, null),
  ('finance:session:close', 'finance', 'close', 'Close cash session', 'Close cash session', false, null),
  ('finance:session:review', 'finance', 'review', 'Review cash sessions', 'Review cash sessions', false, null),
  ('finance:expense:create', 'finance', 'create', 'Create expenses', 'Create expenses', false, null),
  ('finance:expense:approve', 'finance', 'approve', 'Approve expenses', 'Approve expenses', false, 'finance:approve'),
  ('finance:payable:read', 'finance', 'read', 'Read payables', 'Read payables', false, null),
  ('finance:payable:pay', 'finance', 'pay', 'Pay payables', 'Pay payables', false, 'finance:approve'),
  ('finance:price:manage', 'finance', 'manage', 'Manage price list', 'Manage price list', false, null),
  ('finance:report:read', 'finance', 'read', 'Read financial reports', 'Read financial reports', false, null),
  ('finance:report:export', 'finance', 'export', 'Export financial reports', 'Export financial reports', false, null),
  ('finance:dashboard:read', 'finance', 'read', 'Read finance dashboard', 'Read finance dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- HR module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('hr:staff:read', 'hr', 'read', 'Read staff records', 'Read staff records', false, null),
  ('hr:staff:create', 'hr', 'create', 'Create staff records', 'Create staff records', false, null),
  ('hr:staff:update', 'hr', 'update', 'Update staff records', 'Update staff records', false, null),
  ('hr:staff:archive', 'hr', 'archive', 'Archive staff records', 'Archive staff records', false, null),
  ('hr:department:manage', 'hr', 'manage', 'Manage departments', 'Manage departments', false, null),
  ('hr:document:read', 'hr', 'read', 'Read staff documents', 'Read staff documents', false, null),
  ('hr:document:upload', 'hr', 'upload', 'Upload staff documents', 'Upload staff documents', false, null),
  ('hr:shift:manage', 'hr', 'manage', 'Manage shifts', 'Manage shifts', false, null),
  ('hr:attendance:read', 'hr', 'read', 'Read attendance', 'Read attendance', false, null),
  ('hr:attendance:record', 'hr', 'record', 'Record attendance', 'Record attendance', false, null),
  ('hr:leave:read', 'hr', 'read', 'Read leave requests', 'Read leave requests', false, null),
  ('hr:leave:request', 'hr', 'request', 'Request leave', 'Request leave', false, null),
  ('hr:leave:approve', 'hr', 'approve', 'Approve leave', 'Approve leave', false, 'hr:approve'),
  ('hr:report:read', 'hr', 'read', 'Read HR reports', 'Read HR reports', false, null),
  ('hr:report:export', 'hr', 'export', 'Export HR reports', 'Export HR reports', false, null),
  ('hr:dashboard:read', 'hr', 'read', 'Read HR dashboard', 'Read HR dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- Inpatient module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('inpatient:ward:manage', 'inpatient', 'manage', 'Manage wards and beds', 'Manage wards and beds', false, null),
  ('inpatient:admission:create', 'inpatient', 'create', 'Create admissions', 'Create admissions', false, null),
  ('inpatient:admission:read', 'inpatient', 'read', 'Read admissions', 'Read admissions', false, null),
  ('inpatient:bed:assign', 'inpatient', 'assign', 'Assign beds', 'Assign beds', false, null),
  ('inpatient:bed:clean', 'inpatient', 'clean', 'Mark beds as cleaning', 'Mark beds as cleaning', false, null),
  ('inpatient:transfer:create', 'inpatient', 'create', 'Create transfers', 'Create transfers', false, null),
  ('inpatient:round:create', 'inpatient', 'create', 'Create ward rounds', 'Create ward rounds', true, null),
  ('inpatient:task:read', 'inpatient', 'read', 'Read nursing tasks', 'Read nursing tasks', false, null),
  ('inpatient:task:complete', 'inpatient', 'complete', 'Complete nursing tasks', 'Complete nursing tasks', false, null),
  ('inpatient:vitals:create', 'inpatient', 'create', 'Record inpatient vitals', 'Record inpatient vitals', false, null),
  ('inpatient:medication:administer', 'inpatient', 'administer', 'Administer medication', 'Administer medication', true, null),
  ('inpatient:discharge:create', 'inpatient', 'create', 'Create discharge', 'Create discharge', true, null),
  ('inpatient:discharge:print', 'inpatient', 'print', 'Print discharge summary', 'Print discharge summary', false, null),
  ('inpatient:emergency:triage', 'inpatient', 'triage', 'Triage emergency patients', 'Triage emergency patients', false, null),
  ('inpatient:emergency:dispose', 'inpatient', 'dispose', 'Dispose emergency patients', 'Dispose emergency patients', false, null),
  ('inpatient:dashboard:read', 'inpatient', 'read', 'Read inpatient dashboard', 'Read inpatient dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- Inventory module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('inventory:item:read', 'inventory', 'read', 'Read items', 'Read items', false, null),
  ('inventory:item:manage', 'inventory', 'manage', 'Manage items', 'Manage items', false, null),
  ('inventory:stock:in', 'inventory', 'in', 'Stock in', 'Stock in', false, null),
  ('inventory:stock:out', 'inventory', 'out', 'Stock out', 'Stock out', false, null),
  ('inventory:stock:transfer', 'inventory', 'transfer', 'Transfer stock', 'Transfer stock', false, null),
  ('inventory:stock:adjust', 'inventory', 'adjust', 'Adjust stock', 'Adjust stock', false, null),
  ('inventory:stock:count', 'inventory', 'count', 'Count stock', 'Count stock', false, null),
  ('inventory:requisition:create', 'inventory', 'create', 'Create requisitions', 'Create requisitions', false, null),
  ('inventory:requisition:approve', 'inventory', 'approve', 'Approve requisitions', 'Approve requisitions', false, 'purchasing:approve'),
  ('inventory:requisition:issue', 'inventory', 'issue', 'Issue requisitions', 'Issue requisitions', false, null),
  ('inventory:supplier:read', 'inventory', 'read', 'Read suppliers', 'Read suppliers', false, null),
  ('inventory:supplier:manage', 'inventory', 'manage', 'Manage suppliers', 'Manage suppliers', false, null),
  ('inventory:po:create', 'inventory', 'create', 'Create purchase orders', 'Create purchase orders', false, null),
  ('inventory:po:approve', 'inventory', 'approve', 'Approve purchase orders', 'Approve purchase orders', false, 'purchasing:approve'),
  ('inventory:po:cancel', 'inventory', 'cancel', 'Cancel purchase orders', 'Cancel purchase orders', false, 'purchasing:approve'),
  ('inventory:po:print', 'inventory', 'print', 'Print purchase orders', 'Print purchase orders', false, null),
  ('inventory:grn:create', 'inventory', 'create', 'Create goods receipts', 'Create goods receipts', false, null),
  ('inventory:return:create', 'inventory', 'create', 'Create purchase returns', 'Create purchase returns', false, null),
  ('inventory:return:approve', 'inventory', 'approve', 'Approve purchase returns', 'Approve purchase returns', false, 'purchasing:approve'),
  ('inventory:dashboard:read', 'inventory', 'read', 'Read inventory dashboard', 'Read inventory dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- Lab module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('lab:order:read', 'lab', 'read', 'Read lab orders', 'Read lab orders', false, null),
  ('lab:order:create', 'lab', 'create', 'Create lab orders', 'Create lab orders', false, null),
  ('lab:order:cancel', 'lab', 'cancel', 'Cancel lab orders', 'Cancel lab orders', false, null),
  ('lab:sample:collect', 'lab', 'collect', 'Collect samples', 'Collect samples', false, null),
  ('lab:sample:reject', 'lab', 'reject', 'Reject samples', 'Reject samples', false, null),
  ('lab:result:create', 'lab', 'create', 'Enter results', 'Enter results', true, null),
  ('lab:result:amend', 'lab', 'amend', 'Amend results', 'Amend results', true, null),
  ('lab:result:verify', 'lab', 'verify', 'Verify results', 'Verify results', true, 'lab:verify'),
  ('lab:report:print', 'lab', 'print', 'Print lab reports', 'Print lab reports', false, null),
  ('lab:catalog:read', 'lab', 'read', 'Read test catalog', 'Read test catalog', false, null),
  ('lab:catalog:manage', 'lab', 'manage', 'Manage test catalog', 'Manage test catalog', false, null),
  ('lab:dashboard:read', 'lab', 'read', 'Read lab dashboard', 'Read lab dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- OPD module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('opd:visit:read', 'opd', 'read', 'Read visits', 'Read visits', false, null),
  ('opd:visit:update', 'opd', 'update', 'Update visits', 'Update visits', false, null),
  ('opd:visit:complete', 'opd', 'complete', 'Complete visits', 'Complete visits', false, null),
  ('opd:vitals:create', 'opd', 'create', 'Record vitals', 'Record vitals', false, null),
  ('opd:vitals:update', 'opd', 'update', 'Update vitals', 'Update vitals', false, null),
  ('opd:note:create', 'opd', 'create', 'Create consultation notes', 'Create consultation notes', true, null),
  ('opd:note:addendum', 'opd', 'addendum', 'Add addendum to note', 'Add addendum to note', true, null),
  ('opd:diagnosis:create', 'opd', 'create', 'Add diagnoses', 'Add diagnoses', true, null),
  ('opd:prescription:create', 'opd', 'create', 'Create prescriptions', 'Create prescriptions', true, null),
  ('opd:prescription:issue', 'opd', 'issue', 'Issue prescriptions', 'Issue prescriptions', true, null),
  ('opd:prescription:cancel', 'opd', 'cancel', 'Cancel prescriptions', 'Cancel prescriptions', true, null),
  ('opd:prescription:print', 'opd', 'print', 'Print prescriptions', 'Print prescriptions', false, null),
  ('opd:order:create', 'opd', 'create', 'Create lab/radiology orders', 'Create lab/radiology orders', false, null),
  ('opd:certificate:create', 'opd', 'create', 'Create certificates', 'Create certificates', true, null),
  ('opd:certificate:print', 'opd', 'print', 'Print certificates', 'Print certificates', false, null),
  ('opd:dashboard:read', 'opd', 'read', 'Read OPD dashboard', 'Read OPD dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- Pharmacy module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('pharmacy:prescription:read', 'pharmacy', 'read', 'Read prescriptions', 'Read prescriptions', false, null),
  ('pharmacy:dispense:create', 'pharmacy', 'create', 'Create dispensations', 'Create dispensations', false, null),
  ('pharmacy:dispense:override_stock', 'pharmacy', 'override_stock', 'Override stock check', 'Override stock check', false, null),
  ('pharmacy:sale:create', 'pharmacy', 'create', 'Create POS sales', 'Create POS sales', false, null),
  ('pharmacy:sale:discount', 'pharmacy', 'discount', 'Apply discounts', 'Apply discounts', false, 'billing:discount'),
  ('pharmacy:stock:read', 'pharmacy', 'read', 'Read stock', 'Read stock', false, null),
  ('pharmacy:stock:adjust', 'pharmacy', 'adjust', 'Adjust stock', 'Adjust stock', false, null),
  ('pharmacy:stock:count', 'pharmacy', 'count', 'Count stock', 'Count stock', false, null),
  ('pharmacy:catalog:read', 'pharmacy', 'read', 'Read medicine catalog', 'Read medicine catalog', false, null),
  ('pharmacy:catalog:manage', 'pharmacy', 'manage', 'Manage medicine catalog', 'Manage medicine catalog', false, null),
  ('pharmacy:return:create', 'pharmacy', 'create', 'Create returns', 'Create returns', false, null),
  ('pharmacy:return:approve', 'pharmacy', 'approve', 'Approve returns', 'Approve returns', false, 'billing:approve'),
  ('pharmacy:dashboard:read', 'pharmacy', 'read', 'Read pharmacy dashboard', 'Read pharmacy dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- Radiology module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('radiology:order:read', 'radiology', 'read', 'Read imaging orders', 'Read imaging orders', false, null),
  ('radiology:order:create', 'radiology', 'create', 'Create imaging orders', 'Create imaging orders', false, null),
  ('radiology:order:cancel', 'radiology', 'cancel', 'Cancel imaging orders', 'Cancel imaging orders', false, null),
  ('radiology:exam:perform', 'radiology', 'perform', 'Perform exams', 'Perform exams', false, null),
  ('radiology:report:create', 'radiology', 'create', 'Create reports', 'Create reports', true, null),
  ('radiology:report:sign', 'radiology', 'sign', 'Sign reports', 'Sign reports', true, null),
  ('radiology:report:print', 'radiology', 'print', 'Print reports', 'Print reports', false, null),
  ('radiology:attachment:upload', 'radiology', 'upload', 'Upload attachments', 'Upload attachments', false, null),
  ('radiology:catalog:manage', 'radiology', 'manage', 'Manage exam catalog', 'Manage exam catalog', false, null),
  ('radiology:dashboard:read', 'radiology', 'read', 'Read radiology dashboard', 'Read radiology dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- Reception module
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group) VALUES
  ('reception:patient:read', 'reception', 'read', 'Read patients', 'Read patients', false, null),
  ('reception:patient:create', 'reception', 'create', 'Create patients', 'Create patients', false, null),
  ('reception:patient:update', 'reception', 'update', 'Update patients', 'Update patients', false, null),
  ('reception:patient:archive', 'reception', 'archive', 'Archive patients', 'Archive patients', false, null),
  ('reception:patient:merge', 'reception', 'merge', 'Merge duplicate patients', 'Merge duplicate patients', false, 'patients:merge'),
  ('reception:patient:export', 'reception', 'export', 'Export patients', 'Export patients', false, null),
  ('reception:patient:print', 'reception', 'print', 'Print patient records', 'Print patient records', false, null),
  ('reception:allergy:create', 'reception', 'create', 'Add allergies/alerts', 'Add allergies/alerts', true, null),
  ('reception:allergy:update', 'reception', 'update', 'Update allergies/alerts', 'Update allergies/alerts', true, null),
  ('reception:appointment:read', 'reception', 'read', 'Read appointments', 'Read appointments', false, null),
  ('reception:appointment:create', 'reception', 'create', 'Create appointments', 'Create appointments', false, null),
  ('reception:appointment:update', 'reception', 'update', 'Update appointments', 'Update appointments', false, null),
  ('reception:appointment:cancel', 'reception', 'cancel', 'Cancel appointments', 'Cancel appointments', false, null),
  ('reception:queue:read', 'reception', 'read', 'Read queue', 'Read queue', false, null),
  ('reception:queue:manage', 'reception', 'manage', 'Manage queue', 'Manage queue', false, null),
  ('reception:visit:create', 'reception', 'create', 'Create visits', 'Create visits', false, null),
  ('reception:dashboard:read', 'reception', 'read', 'Read reception dashboard', 'Read reception dashboard', false, null)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  clinical_authoring = EXCLUDED.clinical_authoring,
  sod_group = EXCLUDED.sod_group;

-- ============================================================================
-- 2. Update clinical_authoring flags for existing permissions
-- ============================================================================

UPDATE public.permissions SET clinical_authoring = true
WHERE key IN (
  'lab:verify',
  'pharmacy:create',
  'prescriptions:create',
  'prescriptions:update',
  'imaging:create',
  'imaging:update',
  'radiology:report:sign',
  'radiology:report:create',
  'emr:create',
  'emr:update',
  'inpatient:medication:administer',
  'inpatient:round:create',
  'inpatient:discharge:create',
  'opd:note:create',
  'opd:note:addendum',
  'opd:diagnosis:create',
  'opd:prescription:create',
  'opd:prescription:issue',
  'opd:prescription:cancel',
  'opd:certificate:create',
  'reception:allergy:create',
  'reception:allergy:update'
);

-- ============================================================================
-- 3. Add missing permissions referenced in code but not in DB
-- ============================================================================

-- purchasing:approve (referenced in inventory module config)
INSERT INTO public.permissions (key, module, action, description, label, clinical_authoring, sod_group)
VALUES ('purchasing:approve', 'inventory', 'approve', 'Approve purchase orders and returns', 'Approve purchase orders and returns', false, 'purchasing:approve')
ON CONFLICT (key) DO NOTHING;

-- Ensure billing:release_unpaid has clinical_authoring = false
UPDATE public.permissions SET clinical_authoring = false WHERE key = 'billing:release_unpaid';

-- Ensure billing:discount has clinical_authoring = false
UPDATE public.permissions SET clinical_authoring = false WHERE key = 'billing:discount';

-- ============================================================================
-- 4. Mark legacy generic permissions as deprecated (keep for backward compat)
-- ============================================================================

ALTER TABLE public.permissions ADD COLUMN IF NOT EXISTS deprecated boolean NOT NULL DEFAULT false;
ALTER TABLE public.permissions ADD COLUMN IF NOT EXISTS replaced_by text;

UPDATE public.permissions SET deprecated = true, replaced_by = 'finance:invoice:read, finance:invoice:create, finance:payment:create, finance:discount:apply'
WHERE key IN ('billing:read', 'billing:create', 'billing:update', 'billing:discount');

UPDATE public.permissions SET deprecated = true, replaced_by = 'finance:invoice:void'
WHERE key = 'billing:void';

UPDATE public.permissions SET deprecated = true, replaced_by = 'finance:invoice:print, finance:payment:print'
WHERE key = 'billing:print';

UPDATE public.permissions SET deprecated = true, replaced_by = 'finance:report:export'
WHERE key = 'billing:export';

UPDATE public.permissions SET deprecated = true, replaced_by = 'finance:read, finance:create, finance:update'
WHERE key IN ('finance:read', 'finance:create', 'finance:update');

UPDATE public.permissions SET deprecated = true, replaced_by = 'hr:staff:read, hr:staff:create, hr:staff:update, hr:department:manage'
WHERE key IN ('hr:read', 'hr:create', 'hr:update', 'hr:manage', 'hr:approve');

UPDATE public.permissions SET deprecated = true, replaced_by = 'inventory:item:read, inventory:item:manage, inventory:stock:adjust'
WHERE key IN ('inventory:read', 'inventory:create', 'inventory:update', 'inventory:adjust', 'stock:adjust');

UPDATE public.permissions SET deprecated = true, replaced_by = 'purchasing:create, purchasing:approve, purchasing:read, purchasing:update'
WHERE key IN ('purchases:create', 'purchases:read', 'purchases:update', 'purchases:approve', 'purchases:print');

UPDATE public.permissions SET deprecated = true, replaced_by = 'suppliers:read, suppliers:update'
WHERE key IN ('suppliers:create', 'suppliers:read', 'suppliers:update');

UPDATE public.permissions SET deprecated = true, replaced_by = 'lab:order:read, lab:order:create, lab:result:create, lab:result:verify'
WHERE key IN ('lab:read', 'lab:create', 'lab:update', 'lab:verify', 'lab:print');

UPDATE public.permissions SET deprecated = true, replaced_by = 'opd:visit:read, opd:visit:update, opd:note:create, opd:prescription:create'
WHERE key IN ('emr:read', 'emr:create', 'emr:update', 'emr:print');

UPDATE public.permissions SET deprecated = true, replaced_by = 'pharmacy:prescription:read, pharmacy:dispense:create, pharmacy:sale:create, pharmacy:stock:read, pharmacy:stock:adjust, pharmacy:catalog:read, pharmacy:catalog:manage, pharmacy:return:create, pharmacy:return:approve'
WHERE key IN ('pharmacy:read', 'pharmacy:create', 'pharmacy:update', 'prescriptions:read', 'prescriptions:create', 'prescriptions:update');

UPDATE public.permissions SET deprecated = true, replaced_by = 'radiology:order:read, radiology:order:create, radiology:report:create, radiology:report:sign, radiology:attachment:upload, radiology:catalog:manage'
WHERE key IN ('imaging:read', 'imaging:create', 'imaging:update', 'imaging:print', 'radiology:dashboard:read');

UPDATE public.permissions SET deprecated = true, replaced_by = 'reception:patient:read, reception:patient:create, reception:patient:update, reception:appointment:read, reception:appointment:create, reception:appointment:update, reception:appointment:cancel, reception:queue:read, reception:queue:manage, reception:visit:create, reception:dashboard:read'
WHERE key IN ('patients:read', 'patients:create', 'patients:update', 'patients:archive', 'patients:merge', 'patients:export', 'patients:print', 'appointments:read', 'appointments:create', 'appointments:update', 'visits:read', 'visits:create', 'visits:update', 'audit:read', 'audit:export', 'reports:read', 'reports:export', 'reports:print', 'roles:read', 'settings:read', 'settings:update', 'users:create', 'users:manage', 'users:read', 'users:update', 'reception:dashboard:read');

UPDATE public.permissions SET deprecated = true, replaced_by = 'roles:manage'
WHERE key = 'roles:manage';

-- ============================================================================
-- 5. Add CI test data: ensure all module config permissions exist in DB
-- ============================================================================

-- This migration ensures the permissions table is the single source of truth.
-- The CI test (permissions-consistency.test.ts) will verify parity.