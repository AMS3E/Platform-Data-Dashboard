import { Info } from "lucide-react";
import type { QualityFlag } from "@/lib/api-types";
import { describeFlags } from "@/lib/flags";

export function FlagsNotice({ flags }: { flags: readonly QualityFlag[] | undefined }) {
  const unique = Array.from(new Set(flags ?? []));
  if (unique.length === 0) return null;
  return (
    <ul className="space-y-1 text-xs text-muted-foreground">
      {describeFlags(unique).map((text) => (
        <li key={text} className="flex gap-1.5">
          <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}
