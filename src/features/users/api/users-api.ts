import { apiDelete, apiGet, apiPatch, apiPost, type QueryValue } from "@/lib/api/client";
import type { ActiveEmployee, PagedUsers, PublicUser } from "@/features/users/server/user-service";
import type { CreateUserInput, UpdateUserInput } from "@/schemas/user";

export interface InviteUserResult {
  user: PublicUser;
  inviteEmailStatus: string;
  inviteEmailErrorCode: string | null;
}

export interface ResetUserPasswordResult {
  emailStatus: string;
  emailErrorCode: string | null;
}

export function fetchUsers(params: Record<string, QueryValue>): Promise<PagedUsers> {
  return apiGet<PagedUsers>("/api/users", params);
}

export function fetchActiveEmployees(): Promise<ActiveEmployee[]> {
  return apiGet<ActiveEmployee[]>("/api/employees");
}

export function inviteUser(input: CreateUserInput): Promise<InviteUserResult> {
  return apiPost<InviteUserResult>("/api/users", input);
}

export function updateUser(input: { id: string; data: UpdateUserInput }): Promise<PublicUser> {
  return apiPatch<PublicUser>(`/api/users/${input.id}`, input.data);
}

export function deleteUser(id: string): Promise<{ deleted: true }> {
  return apiDelete<{ deleted: true }>(`/api/users/${id}`);
}

export function resetUserPassword(id: string): Promise<ResetUserPasswordResult> {
  return apiPost<ResetUserPasswordResult>(`/api/users/${id}/reset-password`);
}

export function bulkSetUserActive(input: {
  ids: string[];
  isActive: boolean;
}): Promise<{ updated: number; skipped: number }> {
  return apiPost<{ updated: number; skipped: number }>("/api/users/bulk-status", input);
}
