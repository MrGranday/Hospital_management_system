export type LegacyPermissionMap = Readonly<Record<string, readonly string[]>>;

/**
 * Legacy (two-segment) permission keys mapped to the canonical
 * `<module>:<resource>:<action>` keys declared in each module config.
 *
 * The app currently has two permission vocabularies: legacy keys such as
 * `billing:collect` that server actions still require, and canonical keys
 * declared in `module.config.ts`. Role grants in the database use the legacy
 * vocabulary. This map lets a legacy grant satisfy a canonical check without
 * rewriting call sites or re-granting roles in the same change.
 *
 * Direction rules:
 * - Holding a legacy key satisfies any canonical key in its list.
 * - Holding a canonical key satisfies a legacy requirement only when that
 *   legacy key maps to exactly one canonical key (a true 1:1 equivalent).
 *   Coarse legacy keys (for example `emr:create`) intentionally do not work
 *   in reverse, because one fine-grained canonical key must not widen into the
 *   full legacy authority.
 */
export const LEGACY_PERMISSION_MAP = {
  // Reception / patients
  "patients:read": ["reception:patient:read"],
  "patients:create": ["reception:patient:create"],
  "patients:update": ["reception:patient:update"],
  "patients:archive": ["reception:patient:archive"],
  "patients:merge": ["reception:patient:merge"],
  "patients:export": ["reception:patient:export"],
  "patients:print": ["reception:patient:print"],
  "appointments:read": ["reception:appointment:read"],
  "appointments:create": ["reception:appointment:create"],
  "appointments:update": ["reception:appointment:update"],

  // Visits / OPD / EMR
  "visits:create": ["reception:visit:create", "opd:vitals:create"],
  "visits:read": ["opd:visit:read", "reception:visit:read"],
  "visits:update": [
    "opd:visit:update",
    "opd:visit:complete",
    "reception:visit:update",
    "opd:vitals:create",
    "opd:vitals:update",
    "finance:invoice:create",
    "finance:invoice:read",
  ],
  "emr:read": ["opd:visit:read"],
  "emr:create": [
    "opd:note:create",
    "opd:diagnosis:create",
    "opd:prescription:create",
    "reception:allergy:create",
  ],
  "emr:update": [
    "opd:note:addendum",
    "opd:prescription:issue",
    "reception:allergy:update",
  ],
  "emr:print": ["opd:prescription:print", "opd:certificate:print"],
  "prescriptions:read": ["pharmacy:prescription:read"],
  "prescriptions:create": ["opd:prescription:create"],
  "prescriptions:update": ["opd:prescription:issue"],

  // Laboratory
  "lab:read": ["lab:order:read", "lab:catalog:read"],
  "lab:create": ["lab:order:create", "lab:order:cancel", "lab:catalog:manage"],
  "lab:update": [
    "lab:result:create",
    "lab:sample:collect",
    "lab:sample:reject",
    "lab:order:cancel",
  ],
  "lab:verify": ["lab:result:verify"],
  "lab:print": ["lab:report:print"],

  // Radiology
  "imaging:read": ["radiology:order:read"],
  "imaging:create": ["radiology:order:create", "radiology:catalog:manage"],
  "imaging:update": [
    "radiology:report:create",
    "radiology:exam:perform",
    "radiology:attachment:upload",
  ],
  "imaging:print": ["radiology:report:print", "radiology:report:sign"],

  // Pharmacy
  "pharmacy:read": [
    "pharmacy:prescription:read",
    "pharmacy:stock:read",
    "pharmacy:catalog:read",
  ],
    "pharmacy:create": [
      "pharmacy:dispense:create",
      "pharmacy:sale:create",
      "pharmacy:return:create",
      "pharmacy:catalog:manage",
      "pharmacy:stock:adjust",
    ],
    "pharmacy:update": [
      "pharmacy:dispense:create",
      "pharmacy:sale:create",
      "pharmacy:return:create",
      "pharmacy:catalog:manage",
      "pharmacy:stock:adjust",
    ],

  // Billing / finance
  "billing:read": ["finance:invoice:read"],
  "billing:create": ["finance:invoice:create"],
  "billing:update": [
    "finance:invoice:void",
    "finance:invoice:issue",
    "finance:price:manage",
  ],
  "billing:void": ["finance:invoice:void"],
  "billing:approve": ["finance:discount:approve"],
  "billing:collect": [
    "finance:payment:create",
    "finance:deposit:create",
    "finance:session:open",
    "finance:session:close",
  ],
  "billing:discount": ["finance:discount:apply"],
  "billing:print": ["finance:invoice:print", "finance:payment:print"],
  "billing:export": ["finance:report:export"],
  "billing:release_unpaid": ["finance:waiver:apply"],
  "finance:read": [
    "finance:report:read",
    "finance:dashboard:read",
    "finance:payable:read",
  ],
  "finance:create": [
    "finance:expense:create",
    "finance:invoice:void",
    "finance:price:manage",
    "finance:payable:pay",
  ],
  "finance:update": ["finance:expense:approve"],
  "finance:export": ["finance:report:export"],

  // HR
  "hr:read": [
    "hr:staff:read",
    "hr:attendance:read",
    "hr:leave:read",
    "hr:document:read",
    "hr:report:read",
  ],
  "hr:create": [
    "hr:staff:create",
    "hr:department:manage",
    "hr:shift:manage",
    "hr:attendance:record",
    "hr:leave:request",
  ],
  "hr:update": [
    "hr:staff:update",
    "hr:department:manage",
    "hr:shift:manage",
    "hr:attendance:record",
    "hr:leave:approve",
  ],
  "hr:approve": ["hr:leave:approve"],
  "hr:manage": ["hr:department:manage"],

  // Inventory / purchasing
  "inventory:read": ["inventory:item:read", "inventory:dashboard:read"],
  "inventory:create": ["inventory:item:manage"],
  "inventory:update": [
    "inventory:item:manage",
    "inventory:stock:in",
    "inventory:stock:out",
    "inventory:stock:transfer",
  ],
  "inventory:adjust": ["inventory:stock:adjust"],
  "stock:adjust": ["inventory:stock:adjust"],
  "suppliers:read": ["inventory:supplier:read"],
  "suppliers:create": ["inventory:supplier:manage"],
  "suppliers:update": ["inventory:supplier:manage"],
  "purchases:read": [
    "inventory:item:read",
    "inventory:supplier:read",
    "inventory:dashboard:read",
  ],
  "purchases:create": [
    "inventory:po:create",
    "inventory:requisition:create",
    "inventory:grn:create",
    "inventory:return:create",
  ],
  "purchases:update": [
    "inventory:grn:create",
    "inventory:return:create",
    "inventory:requisition:issue",
  ],
  "purchases:approve": [
    "inventory:po:approve",
    "inventory:return:approve",
    "inventory:requisition:approve",
    "inventory:po:cancel",
  ],
  "purchases:print": ["inventory:po:print"],
  "purchasing:read": [
    "inventory:item:read",
    "inventory:supplier:read",
    "inventory:dashboard:read",
  ],
  "purchasing:create": [
    "inventory:po:create",
    "inventory:requisition:create",
    "inventory:grn:create",
    "inventory:return:create",
  ],
  "purchasing:update": [
    "inventory:grn:create",
    "inventory:return:create",
    "inventory:requisition:issue",
    "inventory:po:cancel",
  ],
  "purchasing:approve": [
    "inventory:po:approve",
    "inventory:return:approve",
    "inventory:requisition:approve",
  ],
} as const satisfies LegacyPermissionMap;

const MAP: LegacyPermissionMap = LEGACY_PERMISSION_MAP;

const ONE_TO_ONE_EQUIVALENTS = new Map<string, string>();
for (const [legacy, targets] of Object.entries(MAP)) {
  if (targets.length === 1) {
    ONE_TO_ONE_EQUIVALENTS.set(legacy, targets[0] as string);
  }
}

export function isCanonicalPermission(key: string): boolean {
  return key.split(":").length === 3;
}

export function permissionSatisfied(
  granted: readonly string[],
  required: string
): boolean {
  if (granted.includes(required)) return true;

  if (isCanonicalPermission(required)) {
    return granted.some((key) => MAP[key]?.includes(required) ?? false);
  }

  const equivalent = ONE_TO_ONE_EQUIVALENTS.get(required);
  return equivalent ? granted.includes(equivalent) : false;
}

export function anyPermissionSatisfied(
  granted: readonly string[],
  required: readonly string[]
): boolean {
  return required.some((permission) => permissionSatisfied(granted, permission));
}
