"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EM_DASH, formatDateTime, humanize } from "@/lib/format";
import { useGetAuditLogsQuery } from "../api/admin-api";

export function AuditPanel() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(0);
  const logs = useGetAuditLogsQuery({ action: action.trim().toUpperCase() || undefined, page });

  return (
    <div className="flex flex-col gap-4">
      <Field label="Action" hint="For example LOGIN_FAILED or CONNECTION_CREATED" className="w-72">
        {(p) => (
          <Input
            {...p}
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(0);
            }}
          />
        )}
      </Field>
      {logs.isLoading ? (
        <Skeleton className="h-64" />
      ) : logs.isError ? (
        <ErrorState error={logs.error} onRetry={logs.refetch} />
      ) : (logs.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No audit entries" />
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Outcome</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.data!.items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs">{formatDateTime(log.occurredAt)}</TableCell>
                    <TableCell className="text-sm">{log.actorDisplayName ?? humanize(log.actorType)}</TableCell>
                    <TableCell className="font-mono text-xs">{log.action}</TableCell>
                    <TableCell className="text-xs">
                      {log.targetType ? `${humanize(log.targetType)} ${log.targetId ?? ""}` : EM_DASH}
                    </TableCell>
                    <TableCell>
                      <Badge variant={log.outcome === "SUCCESS" ? "success" : log.outcome === "DENIED" ? "warning" : "destructive"}>
                        {humanize(log.outcome)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Pagination page={logs.data?.page} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
