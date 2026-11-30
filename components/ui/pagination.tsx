import type { PageMeta } from "@/lib/api-types";
import { Button } from "./button";

export function Pagination({ page, onPageChange }: { page: PageMeta | undefined; onPageChange: (page: number) => void }) {
  if (!page || page.totalPages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">
        Page {page.number + 1} of {page.totalPages} · {page.totalElements} items
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page.number === 0} onClick={() => onPageChange(page.number - 1)}>
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page.number + 1 >= page.totalPages}
          onClick={() => onPageChange(page.number + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
