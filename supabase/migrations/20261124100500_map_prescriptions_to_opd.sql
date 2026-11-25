-- Prescribing is a clinical OPD activity. Keep prescription permissions tied to
-- the OPD module so a clinic can prescribe without running an in-house pharmacy.

update public.permissions
set module = 'opd'
where module = 'prescriptions';
