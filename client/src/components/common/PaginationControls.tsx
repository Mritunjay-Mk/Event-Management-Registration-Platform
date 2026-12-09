import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationControlsProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  itemLabel?: string;
  pageSizeOptions?: number[];
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
}

function getVisiblePages(current: number, totalPages: number): Array<number | "..."> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | "..."> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) {
    pages.push("...");
  }

  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }

  if (end < totalPages - 1) {
    pages.push("...");
  }

  pages.push(totalPages);
  return pages;
}

export function PaginationControls({
  page,
  limit,
  total,
  totalPages,
  itemLabel = "items",
  pageSizeOptions,
  onPageChange,
  onLimitChange,
}: PaginationControlsProps) {
  if (total <= 0) {
    return null;
  }

  const safeTotalPages = Math.max(1, totalPages);
  const rangeStart = (page - 1) * limit + 1;
  const rangeEnd = Math.min(total, page * limit);
  const visiblePages = getVisiblePages(page, safeTotalPages);

  return (
    <div className="flex flex-col gap-3 border-t pt-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <p className="tabular-nums">
          Showing <span className="font-medium text-slate-900">{rangeStart}</span>–
          <span className="font-medium text-slate-900">{rangeEnd}</span> of{" "}
          <span className="font-medium text-slate-900">{total}</span> {itemLabel}
        </p>

        {pageSizeOptions && onLimitChange && (
          <label className="inline-flex items-center gap-1.5 text-slate-500">
            <span>Rows:</span>
            <select
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              aria-label={`Items per page for ${itemLabel}`}
              className="h-7 rounded-md border border-input bg-white px-2 text-xs text-slate-700 shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2.5"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
          Prev
        </Button>

        <div className="hidden items-center gap-1 sm:flex">
          {visiblePages.map((entry, idx) =>
            entry === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-400">
                ...
              </span>
            ) : (
              <Button
                key={entry}
                type="button"
                variant={entry === page ? "default" : "outline"}
                size="sm"
                className="h-8 min-w-8 px-2.5 tabular-nums"
                onClick={() => onPageChange(entry)}
                aria-current={entry === page ? "page" : undefined}
              >
                {entry}
              </Button>
            )
          )}
        </div>

        <span className="px-2 font-medium tabular-nums text-slate-700 sm:hidden">
          Page {page} of {safeTotalPages}
        </span>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2.5"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
