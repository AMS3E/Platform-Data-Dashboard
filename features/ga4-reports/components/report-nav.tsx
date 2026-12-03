"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Select } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { GA4_REPORT_GROUPS, ga4ReportHref, groupReports, type Ga4ReportEntry } from "../report-registry";

function ReportLink({ accountId, report, current, nested }: { accountId: string; report: Ga4ReportEntry; current: string; nested: boolean }) {
  const active = report.id === current;
  return (
    <li>
      <Link
        href={ga4ReportHref(accountId, report.id)}
        aria-current={active ? "page" : undefined}
        title={report.label}
        className={cn(
          "relative flex min-h-8 items-center rounded-md py-1.5 pr-2.5 text-[13px] font-medium transition-colors",
          nested ? "pl-7" : "pl-2.5",
          active ? "bg-primary-soft text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
        )}
      >
        {active ? <span className="absolute -left-2 top-1.5 bottom-1.5 w-[3px] rounded-r bg-primary" aria-hidden="true" /> : null}
        <span className="truncate">{report.label}</span>
      </Link>
    </li>
  );
}

/**
 * The reporting sidebar of a GA4 property, arranged as in the owner's Google Analytics: Reports snapshot and Realtime
 * at the top, then collections (Business objectives, User) whose topics open and close, each listing its reports.
 * On narrow screens it is one native list of reports above the report.
 */
export function Ga4ReportNav({ accountId, current }: { accountId: string; current: string }) {
  const router = useRouter();
  // Unique per instance: a page left for another report stays mounted (hidden), and ids must not repeat.
  const baseId = useId();
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <>
      <div className="lg:hidden">
        <label htmlFor={`${baseId}-select`} className="mb-1 block text-xs font-medium text-muted-foreground">
          Report
        </label>
        <Select
          id={`${baseId}-select`}
          value={current}
          onChange={(e) => router.push(ga4ReportHref(accountId, e.target.value))}
          className="w-full"
        >
          {GA4_REPORT_GROUPS.map((group) => (
            <optgroup key={group.id} label={group.label ?? "Reports"}>
              {(group.reports ?? []).map((report) => (
                <option key={report.id} value={report.id}>
                  {report.label}
                </option>
              ))}
              {(group.topics ?? []).flatMap((topic) =>
                topic.reports.map((report) => (
                  <option key={report.id} value={report.id}>
                    {`${topic.label} · ${report.label}`}
                  </option>
                )),
              )}
            </optgroup>
          ))}
        </Select>
      </div>

      <nav aria-label="Google Analytics reports" className="hidden lg:block lg:sticky lg:top-4">
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-2">
          {GA4_REPORT_GROUPS.map((group, groupIndex) => {
            const groupKey = `group:${group.id}`;
            const groupOpen = !closed.has(groupKey);
            const groupListId = `${baseId}-${group.id}`;
            const holdsCurrent = groupReports(group).some((r) => r.id === current);
            return (
              <div key={group.id} className={cn(groupIndex > 0 && "border-t border-border pt-2")}>
                {group.label ? (
                  <button
                    type="button"
                    onClick={() => toggle(groupKey)}
                    aria-expanded={groupOpen}
                    aria-controls={groupListId}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium text-subtle-foreground hover:text-foreground"
                  >
                    {group.label}
                    {groupOpen ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                    {!groupOpen && holdsCurrent ? <span className="sr-only"> (holds the current report)</span> : null}
                  </button>
                ) : null}
                <div id={groupListId} hidden={!groupOpen} className="flex flex-col gap-0.5">
                  {group.reports?.length ? (
                    <ul className="flex flex-col gap-0.5">
                      {group.reports.map((report) => (
                        <ReportLink key={report.id} accountId={accountId} report={report} current={current} nested={false} />
                      ))}
                    </ul>
                  ) : null}
                  {(group.topics ?? []).map((topic) => {
                    const topicKey = `topic:${topic.id}`;
                    const topicOpen = !closed.has(topicKey);
                    const topicListId = `${baseId}-${topic.id}`;
                    return (
                      <div key={topic.id}>
                        <button
                          type="button"
                          onClick={() => toggle(topicKey)}
                          aria-expanded={topicOpen}
                          aria-controls={topicListId}
                          title={topic.label}
                          className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-[13px] font-medium text-foreground hover:bg-muted/60"
                        >
                          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform", !topicOpen && "-rotate-90")} aria-hidden="true" />
                          <span className="truncate">{topic.label}</span>
                        </button>
                        <ul id={topicListId} hidden={!topicOpen} aria-label={topic.label} className="mt-0.5 flex flex-col gap-0.5">
                          {topic.reports.map((report) => (
                            <ReportLink key={report.id} accountId={accountId} report={report} current={current} nested />
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </nav>
    </>
  );
}
