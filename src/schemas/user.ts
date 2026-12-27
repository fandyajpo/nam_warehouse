import { z } from "zod";
import { ROLES } from "@/types/domain";

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: z.enum(["ADMIN", "EMPLOYEE"], { error: "Select Admin or Employee." }),
});

export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the full name.").max(100).optional(),
    role: z.enum(ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) => value.name !== undefined || value.role !== undefined || value.isActive !== undefined,
    "Nothing to update.",
  );

export type UpdateUserInput = z.input<typeof updateUserSchema>;

export const bulkUpdateUserStatusSchema = z.object({
  ids: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one user.")
    .max(200, "Select 200 users or fewer."),
  isActive: z.boolean(),
});

export type BulkUpdateUserStatusInput = z.input<typeof bulkUpdateUserStatusSchema>;

export const userExportQuerySchema = z.object({
  ids: z.string().trim().max(20000).optional(),
  search: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const userListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  sortBy: z.enum(["name", "email", "role", "createdAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type UserListQuery = z.output<typeof userListQuerySchema>;
