export function permissionSatisfied(
  granted: readonly string[],
  required: string,
): boolean {
  return granted.includes(required);
}

export function anyPermissionSatisfied(
  granted: readonly string[],
  required: readonly string[],
): boolean {
  return required.some((perm) => granted.includes(perm));
}
