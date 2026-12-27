"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileSpreadsheet,
  FileText,
  KeyRound,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import {
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { toast } from "sonner";
import type { Actor, Role } from "@/types/domain";
import { ROLES } from "@/types/domain";
import { ROLE_META } from "@/features/qc/constants";
import type { PublicUser } from "@/features/users/server/user-service";
import { createUserSchema } from "@/schemas/user";
import { useQuery } from "@tanstack/react-query";
import { useBulkSetUserActive } from "@/features/users/hooks/use-bulk-set-user-active";
import { useDeleteUser } from "@/features/users/hooks/use-delete-user";
import {
  useInviteUser,
} from "@/features/users/hooks/use-invite-user";
import { useResetUserPassword } from "@/features/users/hooks/use-reset-user-password";
import { useUpdateUser } from "@/features/users/hooks/use-update-user";
import { useUsers } from "@/features/users/hooks/use-users";
import { fetchEmailDeliveries } from "@/features/settings/api/settings-api";
import { userKeys } from "@/features/users/hooks/query-keys";
import { describeEmailFailure } from "@/lib/email/status";
import { ApiClientError, buildQuery, getApiErrorMessage, type QueryValue } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useTableSelection } from "@/hooks/use-table-selection";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { ActiveBadge, RoleBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { BulkActionBar } from "@/components/shared/bulk-action-bar";
import { SelectCheckbox } from "@/components/shared/select-checkbox";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ALL = "__all__";

type UserSortField = "name" | "email" | "role" | "createdAt";

const SORTABLE: Record<string, UserSortField> = {
  name: "name",
  email: "email",
  role: "role",
  createdAt: "createdAt",
};

/** Lower-priority columns hide on small screens so the table fits phones. */
const USER_COLUMN_VISIBILITY: Record<string, string> = {
  email: "hidden md:table-cell",
  createdAt: "hidden lg:table-cell",
};

const features = tableFeatures({ rowPaginationFeature, rowSortingFeature });
const columnHelper = createColumnHelper<typeof features, PublicUser>();

interface InviteForm {
  name: string;
  email: string;
  role: "ADMIN" | "EMPLOYEE";
}

interface EditForm {
  name: string;
  role: Role;
  isActive: boolean;
}

function asRole(value: string): Role {
  return (ROLES as readonly string[]).includes(value) ? (value as Role) : "EMPLOYEE";
}

function emailToast(prefix: string, status: string, errorCode?: string | null): void {
  if (status === "sent") {
    toast.success(`${prefix} email sent.`);
  } else {
    toast.warning(`${prefix} saved, but the email was not sent. ${describeEmailFailure(status, errorCode ?? undefined)}`, {
      duration: 9000,
    });
  }
}

export function UsersManagement({ actor }: { actor: Actor }) {
  const inviteUserMutation = useInviteUser();
  const updateUserMutation = useUpdateUser();
  const resetUserMutation = useResetUserPassword();
  const deleteUserMutation = useDeleteUser();
  const bulkStatusMutation = useBulkSetUserActive();
  const invitePending = inviteUserMutation.isPending;
  const editPending = updateUserMutation.isPending;
  const resetPending = resetUserMutation.isPending;
  const deletePending = deleteUserMutation.isPending;
  const bulkPending = bulkStatusMutation.isPending;
  const deliveriesQuery = useQuery({
    queryKey: userKeys.emailDeliveries,
    queryFn: fetchEmailDeliveries,
    staleTime: 10_000,
  });
  const latestDelivery = deliveriesQuery.data?.[0];
  const { selectedIds, clearSelection, toggleRow, togglePage } = useTableSelection();
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState<UserSortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState<InviteForm>({ name: "", email: "", role: "EMPLOYEE" });
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<PublicUser | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ name: "", role: "EMPLOYEE", isActive: true });
  const [editError, setEditError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<PublicUser | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PublicUser | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const queryParams = useMemo<Record<string, QueryValue>>(
    () => ({
      page,
      pageSize,
      search: debouncedSearch || undefined,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      sortBy,
      sortOrder,
    }),
    [page, pageSize, debouncedSearch, roleFilter, statusFilter, sortBy, sortOrder],
  );

  const usersQuery = useUsers(queryParams);
  const data = usersQuery.data;

  const openEdit = useCallback((target: PublicUser) => {
    setEditTarget(target);
    setEditForm({ name: target.name, role: target.role, isActive: target.isActive });
    setEditError(null);
  }, []);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("name", {
          header: "Name",
          cell: (info) => (
            <span className="inline-flex items-center gap-1.5 font-medium">
              {info.getValue()}
              {info.row.original.id === actor.id ? (
                <Badge tone="accent" className="normal-case tracking-normal">
                  You
                </Badge>
              ) : null}
            </span>
          ),
        }),
        columnHelper.accessor("email", {
          header: "Email",
          cell: (info) => <span className="text-ink-soft">{info.getValue()}</span>,
        }),
        columnHelper.accessor("role", {
          header: "Role",
          cell: (info) => <RoleBadge role={info.getValue()} />,
        }),
        columnHelper.accessor("isActive", {
          header: "Status",
          cell: (info) => (
            <span className="inline-flex items-center gap-1.5">
              <ActiveBadge isActive={info.getValue()} />
              {info.row.original.mustSetPassword ? (
                <Badge tone="hold" className="normal-case tracking-normal">
                  Invited
                </Badge>
              ) : null}
            </span>
          ),
        }),
        columnHelper.accessor("createdAt", {
          header: "Created",
          cell: (info) => <span className="whitespace-nowrap text-ink-soft">{formatDateTime(info.getValue())}</span>,
        }),
        columnHelper.accessor((row) => row.id, {
          id: "actions",
          header: "",
          cell: (info) => {
            const target = info.row.original;
            return (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Actions for ${target.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-52">
                  <DropdownMenuLabel>Manage account</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => openEdit(target)}>
                    <Pencil />
                    Edit user
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      setResetTarget(target);
                      setResetError(null);
                    }}
                  >
                    <KeyRound />
                    {target.mustSetPassword ? "Resend invitation" : "Send reset email"}
                  </DropdownMenuItem>
                  {target.id !== actor.id ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-reject focus:bg-reject-soft"
                        onSelect={() => {
                          setDeleteTarget(target);
                          setDeleteError(null);
                        }}
                      >
                        <Trash2 />
                        Delete user
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            );
          },
        }),
      ]),
    [actor.id, openEdit],
  );

  const table = useTable({
    features,
    columns,
    data: data?.items ?? [],
    manualPagination: true,
    manualSorting: true,
    rowCount: data?.total ?? 0,
  });

  function changePage(next: number) {
    clearSelection();
    setPage(next);
  }

  async function applyBulkStatus(isActive: boolean) {
    try {
      const result = await bulkStatusMutation.mutateAsync({ ids: [...selectedIds], isActive });
      const verb = isActive ? "activated" : "deactivated";
      toast.success(
        `${result.updated} user${result.updated === 1 ? "" : "s"} ${verb}${
          result.skipped > 0 ? ` (${result.skipped} already ${isActive ? "active" : "inactive"})` : ""
        }.`,
      );
      clearSelection();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  function toggleSort(columnId: string) {
    const field = SORTABLE[columnId];
    if (!field) return;
    if (sortBy === field) {
      setSortOrder((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder(field === "createdAt" ? "desc" : "asc");
    }
    clearSelection();
    setPage(1);
  }

  function openInviteDialog() {
    setInviteForm({ name: "", email: "", role: "EMPLOYEE" });
    setInviteError(null);
    setInviteOpen(true);
  }

  async function submitInvite() {
    setInviteError(null);
    const parsed = createUserSchema.safeParse({
      name: inviteForm.name,
      email: inviteForm.email,
      role: inviteForm.role,
    });
    if (!parsed.success) {
      setInviteError(parsed.error.issues[0]?.message ?? "Check the form values.");
      return;
    }
    try {
      const result = await inviteUserMutation.mutateAsync(parsed.data);
      emailToast("Account", result.inviteEmailStatus, result.inviteEmailErrorCode);
      setInviteOpen(false);
    } catch (error) {
      setInviteError(getApiErrorMessage(error));
    }
  }

  async function submitEdit() {
    if (!editTarget) return;
    setEditError(null);
    if (editForm.name.trim().length < 2) {
      setEditError("Enter the full name (at least 2 characters).");
      return;
    }
    try {
      await updateUserMutation.mutateAsync({
        id: editTarget.id,
        data: {
          name: editForm.name.trim(),
          role: editForm.role,
          isActive: editForm.isActive,
        },
      });
      toast.success("User account updated.");
      setEditTarget(null);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setEditError(error.message);
      } else {
        setEditError(getApiErrorMessage(error));
      }
    }
  }

  async function confirmReset() {
    if (!resetTarget) return;
    setResetError(null);
    try {
      const result = await resetUserMutation.mutateAsync(resetTarget.id);
      emailToast(
        resetTarget.mustSetPassword ? "Invitation" : "Password reset",
        result.emailStatus,
        result.emailErrorCode,
      );
      setResetTarget(null);
    } catch (error) {
      setResetError(getApiErrorMessage(error));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await deleteUserMutation.mutateAsync(deleteTarget.id);
      toast.success(`${deleteTarget.name} was deleted. The email address is free again.`);
      clearSelection();
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(getApiErrorMessage(error));
    }
  }

  const hasFilters = searchInput.trim().length > 0 || roleFilter !== "" || statusFilter !== "";
  const rows = table.getRowModel().rows;
  const isSelfEdit = editTarget?.id === actor.id;
  const pageIds = rows.map((row) => row.original.id);
  const selectedCount = selectedIds.size;
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageIds.some((id) => selectedIds.has(id));
  // With no selection, exports use the current filters. With a selection,
  // exports contain only the selected users.
  const exportScope =
    selectedCount > 0
      ? { ids: [...selectedIds].join(",") }
      : {
          search: debouncedSearch || undefined,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
        };
  const xlsxHref = `/api/users/export${buildQuery({ ...exportScope, format: "xlsx" })}`;
  const pdfHref = `/api/users/export${buildQuery({ ...exportScope, format: "pdf" })}`;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="User management"
        title="Users & roles"
        description="Invite Admins and Employees, change roles, turn access on or off, and send invitation or password reset emails."
        actions={
          <>
            <Button asChild variant="outline">
              <a href={xlsxHref}>
                <FileSpreadsheet />
                Excel
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={pdfHref}>
                <FileText />
                PDF
              </a>
            </Button>
            <Button type="button" onClick={openInviteDialog}>
              <UserPlus />
              Invite user
            </Button>
          </>
        }
      />

      {latestDelivery && latestDelivery.status !== "sent" ? (
        <Alert variant="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Email delivery problem.</strong> The last email to {latestDelivery.recipient} was not sent.{" "}
              {describeEmailFailure(latestDelivery.status, latestDelivery.errorCode ?? undefined)}
            </span>
            <Button asChild variant="outline" size="sm">
              <a href="/settings#email-delivery">Open email settings</a>
            </Button>
          </div>
        </Alert>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-end gap-3 px-3.5 py-3">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Label htmlFor="user-search" className="mb-1.5 block">
              Search
            </Label>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted" />
            <Input
              id="user-search"
              value={searchInput}
              onChange={(event) => {
                clearSelection();
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Name or email…"
              className="pl-8"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  clearSelection();
                  setSearchInput("");
                  setPage(1);
                }}
                className="absolute right-2 bottom-2.5 rounded-[3px] p-0.5 text-muted hover:text-ink"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="w-[150px] space-y-1.5">
            <Label htmlFor="user-role-filter">Role</Label>
            <Select
              value={roleFilter === "" ? ALL : roleFilter}
              onValueChange={(value) => {
                clearSelection();
                setRoleFilter(value === ALL ? "" : value);
                setPage(1);
              }}
            >
              <SelectTrigger id="user-role-filter">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All roles</SelectItem>
                {ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {ROLE_META[role].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-[150px] space-y-1.5">
            <Label htmlFor="user-status-filter">Status</Label>
            <Select
              value={statusFilter === "" ? ALL : statusFilter}
              onValueChange={(value) => {
                clearSelection();
                setStatusFilter(value === ALL ? "" : value);
                setPage(1);
              }}
            >
              <SelectTrigger id="user-status-filter">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                clearSelection();
                setSearchInput("");
                setRoleFilter("");
                setStatusFilter("");
                setPage(1);
              }}
            >
              <RotateCcw />
              Reset
            </Button>
          ) : null}
        </div>
      </Card>

      {usersQuery.isError ? (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{getApiErrorMessage(usersQuery.error)}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void usersQuery.refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : null}

      <Card className="overflow-hidden">
        {usersQuery.isPending && !data ? (
          <TableSkeleton rows={6} columns={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No users found"
            description={hasFilters ? "No users match the current filters." : "Invite the first Admin or Employee account."}
            action={
              <Button type="button" size="sm" onClick={openInviteDialog}>
                <UserPlus />
                Invite user
              </Button>
            }
          />
        ) : (
          <div className={cn("transition-opacity", usersQuery.isFetching && "opacity-60")}>
            <BulkActionBar selectedCount={selectedCount} onClear={clearSelection}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void applyBulkStatus(true)}
                disabled={bulkPending}
              >
                <UserCheck />
                Activate
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void applyBulkStatus(false)}
                disabled={bulkPending}
              >
                <UserX />
                Deactivate
              </Button>
            </BulkActionBar>
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id} className="hover:bg-transparent">
                    <TableHead className="w-10 pr-0">
                      <SelectCheckbox
                        checked={allPageSelected}
                        indeterminate={!allPageSelected && somePageSelected}
                        onChange={(checked) => togglePage(pageIds, checked)}
                        label="Select all users on this page"
                      />
                    </TableHead>
                    {headerGroup.headers.map((header) => {
                      const id = header.column.id;
                      const label =
                        typeof header.column.columnDef.header === "string"
                          ? header.column.columnDef.header
                          : "";
                      const sortable = Boolean(SORTABLE[id]);
                      const active = sortBy === id;
                      return (
                        <TableHead
                          key={header.id}
                          className={cn("text-left", USER_COLUMN_VISIBILITY[id])}
                          aria-sort={active ? (sortOrder === "asc" ? "ascending" : "descending") : sortable ? "none" : undefined}
                        >
                          {sortable ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(id)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-[3px] font-bold uppercase tracking-[0.08em] transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                                active ? "text-ink" : "text-ink-soft",
                              )}
                            >
                              {label}
                              {active ? (
                                sortOrder === "asc" ? (
                                  <ArrowUp className="size-3" />
                                ) : (
                                  <ArrowDown className="size-3" />
                                )
                              ) : (
                                <ArrowUpDown className="size-3 opacity-45" />
                              )}
                            </button>
                          ) : (
                            label
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const selected = selectedIds.has(row.original.id);
                  return (
                  <TableRow key={row.id} data-state={selected ? "selected" : undefined}>
                    <TableCell className="w-10 pr-0">
                      <SelectCheckbox
                        checked={selected}
                        onChange={(checked) => toggleRow(row.original.id, checked)}
                        label={`Select ${row.original.name}`}
                      />
                    </TableCell>
                    {row.getAllCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          cell.column.id === "actions" && "w-12 text-right",
                          USER_COLUMN_VISIBILITY[cell.column.id],
                        )}
                      >
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={data?.total ?? 0}
              totalPages={data?.totalPages ?? 1}
              onPageChange={changePage}
              onPageSizeChange={(next) => {
                clearSelection();
                setPageSize(next);
                setPage(1);
              }}
              itemLabel="users"
            />
          </div>
        )}
      </Card>

      {/* INVITE DIALOG */}
      <Dialog open={inviteOpen} onOpenChange={(open) => (!invitePending ? setInviteOpen(open) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite a user</DialogTitle>
            <DialogDescription>
              We will email a secure link so the user can set their own password. Passwords are never shown here.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {inviteError ? (
              <Alert variant="error">
                <span>{inviteError}</span>
              </Alert>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="invite-name">Full name *</Label>
              <Input
                id="invite-name"
                value={inviteForm.name}
                onChange={(event) => setInviteForm((form) => ({ ...form, name: event.target.value }))}
                placeholder="e.g. Rina Wijaya"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email *</Label>
              <Input
                id="invite-email"
                type="email"
                value={inviteForm.email}
                onChange={(event) => setInviteForm((form) => ({ ...form, email: event.target.value }))}
                placeholder="name@company.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Role *</Label>
              <Select
                value={inviteForm.role}
                onValueChange={(value) =>
                  setInviteForm((form) => ({ ...form, role: value === "ADMIN" ? "ADMIN" : "EMPLOYEE" }))
                }
              >
                <SelectTrigger id="invite-role">
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EMPLOYEE">Employee — QC operator</SelectItem>
                  <SelectItem value="ADMIN">Admin — operational administrator</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] leading-relaxed text-muted">
                {ROLE_META[inviteForm.role].description} To create another Super Admin, change the role of an
                existing user after invitation.
              </p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)} disabled={invitePending}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submitInvite()} disabled={invitePending}>
              <UserPlus />
              {invitePending ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT DIALOG */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (editPending) return;
          if (!open) {
            setEditTarget(null);
            setEditError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editTarget?.name ?? "user"}</DialogTitle>
            <DialogDescription>
              {editTarget?.email ?? ""} · Role and access changes are recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {editError ? (
              <Alert variant="error">
                <span>{editError}</span>
              </Alert>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Full name *</Label>
              <Input
                id="edit-name"
                value={editForm.name}
                placeholder="e.g. Rina Wijaya"
                onChange={(event) => setEditForm((form) => ({ ...form, name: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-role">Role</Label>
              <Select
                value={editForm.role}
                onValueChange={(value) => setEditForm((form) => ({ ...form, role: asRole(value) }))}
                disabled={isSelfEdit}
              >
                <SelectTrigger id="edit-role" disabled={isSelfEdit}>
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {ROLE_META[role].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isSelfEdit ? (
                <p className="text-[11px] text-muted">You cannot change your own role.</p>
              ) : (
                <p className="text-[11px] leading-relaxed text-muted">{ROLE_META[editForm.role].description}</p>
              )}
            </div>
            <label
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-[5px] border border-line bg-paper/60 p-3",
                isSelfEdit && "cursor-not-allowed opacity-70",
              )}
            >
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-ink"
                checked={editForm.isActive}
                disabled={isSelfEdit}
                onChange={(event) => setEditForm((form) => ({ ...form, isActive: event.target.checked }))}
              />
              <span>
                <span className="block text-[13px] font-semibold text-ink">Account is active</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                  {isSelfEdit
                    ? "You cannot deactivate your own account."
                    : "Inactive users cannot sign in. Their open sessions end at once. Their QC records stay unchanged."}
                </span>
              </span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditTarget(null)} disabled={editPending}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submitEdit()} disabled={editPending}>
              {editPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE DIALOG */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (deletePending) return;
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name ?? "user"}?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.email ?? ""} · This permanently removes the account and frees the email address
              for a new invitation. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {deleteError ? (
              <Alert variant="error">
                <span>{deleteError}</span>
              </Alert>
            ) : (
              <p className="text-sm leading-relaxed text-ink-soft">
                You cannot delete your own account or the last Super Admin. Users who have QC records or
                audit history cannot be deleted; deactivate those accounts instead.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={deletePending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void confirmDelete()}
              disabled={deletePending}
            >
              <Trash2 />
              {deletePending ? "Deleting…" : "Delete user"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RESET DIALOG */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (resetPending) return;
          if (!open) {
            setResetTarget(null);
            setResetError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {resetTarget?.mustSetPassword ? "Resend invitation" : "Send password reset email"}
            </DialogTitle>
            <DialogDescription>
              {resetTarget
                ? `${resetTarget.name} (${resetTarget.email}) receives a secure link that expires in 24 hours. Earlier links for this user stop working.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {resetError ? (
              <Alert variant="error">
                <span>{resetError}</span>
              </Alert>
            ) : (
              <p className="text-sm leading-relaxed text-ink-soft">
                Use this when the user did not receive the first email or forgot their password. No one can see
                or set the password for the user.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setResetTarget(null)} disabled={resetPending}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void confirmReset()} disabled={resetPending}>
              <KeyRound />
              {resetPending ? "Sending…" : resetTarget?.mustSetPassword ? "Send invitation" : "Send reset email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
