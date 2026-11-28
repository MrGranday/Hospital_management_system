import { z } from "zod";

export const roleNameSchema = z
  .string()
  .trim()
  .min(2, "Enter a role name.")
  .max(80, "Use 80 characters or fewer.");

export const roleDescriptionSchema = z
  .string()
  .trim()
  .max(240, "Use 240 characters or fewer.")
  .optional();

export const rolePermissionKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z_]+(:[a-z_]+){1,2}$/, "Choose a valid permission.");

export const roleCreateSchema = z.object({
  name: roleNameSchema,
  description: roleDescriptionSchema,
  permissionKeys: z
    .array(rolePermissionKeySchema)
    .min(1, "Choose at least one permission.")
    .max(80, "Choose 80 permissions or fewer."),
});

export type RoleCreateInput = z.infer<typeof roleCreateSchema>;

export const roleTemplateKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9._-]{1,40}[a-z0-9])?$/, "Choose a valid template.");
