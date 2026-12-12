-- Phase 1.11a: complete the RLS bridge for the legacy `pharmacy:update` key.
--
-- The merged bridge migration must not be edited (AGENTS rule 13). This
-- addendum adds the missing equivalence rows; the resolution function already
-- reads from the table, so no function change is needed.

insert into private.permission_equivalents (legacy_key, canonical_key)
values
  ('pharmacy:update', 'pharmacy:dispense:create'),
  ('pharmacy:update', 'pharmacy:sale:create'),
  ('pharmacy:update', 'pharmacy:return:create'),
  ('pharmacy:update', 'pharmacy:catalog:manage'),
  ('pharmacy:update', 'pharmacy:stock:adjust')
on conflict (legacy_key, canonical_key) do nothing;
