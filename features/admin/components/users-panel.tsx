"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/form-controls";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { UserStatus, UserSummary } from "@/lib/api-types";
import { formatDateTime } from "@/lib/format";
import { errorMessage } from "@/lib/problem";
import { useAppSelector } from "@/store/hooks";
import {
  useGetRolesQuery,
  useGetUsersQuery,
  useUpdateUserRolesMutation,
  useUpdateUserStatusMutation,
} from "../api/admin-api";

function RolesDialog({ user, onClose }: { user: UserSummary | null; onClose: () => void }) {
  const roles = useGetRolesQuery();
  const [updateRoles, { isLoading, error, reset }] = useUpdateUserRolesMutation();
  const [selected, setSelected] = useState<Set<string>>(new Set(user?.roles ?? []));

  async function onSave() {
    if (!user) return;
    try {
      await updateRoles({ id: user.id, roles: Array.from(selected) }).unwrap();
      onClose();
    } catch {
      /* shown in dialog */
    }
  }

  return (
    <Dialog
      open={user !== null}
      onOpenChange={(open) => {
        if (open) return;
        reset();
        onClose();
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{`Roles of ${user?.displayName ?? ""}`}</DialogTitle>
        </DialogHeader>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Roles</legend>
          {(roles.data?.items ?? []).map((role) => (
            <label key={role.code} className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={selected.has(role.code)}
                onCheckedChange={() =>
                  setSelected((s) => {
                    const next = new Set(s);
                    if (next.has(role.code)) next.delete(role.code);
                    else next.add(role.code);
                    return next;
                  })
                }
              />
              <span>
                <span className="font-medium">{role.name}</span>
                <span className="block text-xs text-muted-foreground">{role.permissions.join(", ")}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {error ? <p className="text-sm text-danger">{errorMessage(error)}</p> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={onSave} loading={isLoading} disabled={selected.size === 0}>
            Save roles
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function UsersPanel() {
  const currentUserId = useAppSelector((s) => s.auth.user?.id);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<UserSummary | null>(null);
  const users = useGetUsersQuery({ q: q.trim() || undefined, status: status || undefined, page });
  const [updateStatus, statusState] = useUpdateUserStatusMutation();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Search" className="w-64">
          {(p) => <Input {...p} type="search" placeholder="Name or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />}
        </Field>
        <Field label="Status" className="w-44">
          {(p) => (
            <Select {...p} value={status} onChange={(e) => { setStatus(e.target.value as UserStatus | ""); setPage(0); }}>
              <option value="">Any</option>
              <option value="ACTIVE">Active</option>
              <option value="DISABLED">Disabled</option>
            </Select>
          )}
        </Field>
      </div>
      <div aria-live="polite">{statusState.isError ? <Alert variant="destructive"><AlertDescription>{errorMessage(statusState.error)}</AlertDescription></Alert> : null}</div>
      {users.isLoading ? (
        <Skeleton className="h-64" />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={users.refetch} />
      ) : (users.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No users found" />
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.data!.items.map((u) => {
                  const self = u.id === currentUserId;
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="font-medium">{u.displayName}</p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={u.status === "ACTIVE" ? "success" : "secondary"}>{u.status === "ACTIVE" ? "Active" : "Disabled"}</Badge>
                          {u.locked ? <Badge variant="warning">Locked</Badge> : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => (
                            <Badge key={r} variant="info">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">{formatDateTime(u.lastLoginAt)}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setEditing(u)}>
                            Roles
                          </Button>
                          {!self ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              loading={statusState.isLoading && statusState.originalArgs?.id === u.id}
                              onClick={() => updateStatus({ id: u.id, status: u.status === "ACTIVE" ? "DISABLED" : "ACTIVE" })}
                            >
                              {u.status === "ACTIVE" ? "Disable" : "Enable"}
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Pagination page={users.data?.page} onPageChange={setPage} />
        </>
      )}
      {editing ? <RolesDialog key={editing.id} user={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
