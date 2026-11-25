-- Platform-only permissions must never be part of a hospital admin's computed
-- permission set. The token hook and private.effective_permissions() filter by
-- enabled modules, so a non-catalog module key keeps them super-admin only.

update public.permissions
set module = 'platform'
where key like 'hospitals:%';
