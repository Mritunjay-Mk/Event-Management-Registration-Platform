import { useEffect, useState } from "react";
import {
  BarChart3,
  Calendar,
  CalendarPlus,
  Edit3,
  ExternalLink,
  Eye,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getOptimizedImageUrl, type EventListItemDto } from "@ems/shared";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PaginationControls } from "@/components/common/PaginationControls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeleteEvent, useEvents } from "@/hooks/useEvents";

const STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
  { value: "unpublished", label: "Unpublished" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const STATUS_BADGE_CLASS: Record<string, string> = {
  published: "border-emerald-200 bg-emerald-50 text-emerald-700",
  draft: "border-slate-200 bg-slate-100 text-slate-700",
  unpublished: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
};

function formatEventDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

export default function EventsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(9);
  const [eventToDelete, setEventToDelete] = useState<EventListItemDto | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const { data, isLoading, isError, error, refetch } = useEvents({
    page,
    limit,
    status: statusFilter,
    search: debouncedSearch,
  });
  const deleteMutation = useDeleteEvent();

  const events = data?.events ?? [];
  const pagination = data?.pagination ?? {
    page: 1,
    limit,
    total: 0,
    totalPages: 1,
  };

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return;
    try {
      await deleteMutation.mutateAsync(eventToDelete.id);
      setEventToDelete(null);
    } catch {
      // Error toast handled in hook
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Events
          </h2>
          <p className="text-sm text-slate-600">
            Create, edit, and manage all events hosted by your organization.
          </p>
        </div>

        <Button asChild>
          <Link to="/dashboard/events/new">
            <Plus className="h-4 w-4" />
            Create Event
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab.value
                  ? "bg-primary text-primary-foreground"
                  : "border bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search events..."
            className="bg-white pl-9"
            aria-label="Search events"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="overflow-hidden shadow-sm">
              <Skeleton className="h-40 w-full rounded-none" />
              <CardHeader>
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-9 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card className="border-destructive/30 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Failed to load events
            </CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : "Something went wrong"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : events.length === 0 ? (
        <Card className="border-dashed shadow-sm">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
              <CalendarPlus className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {debouncedSearch || statusFilter !== "all"
                ? "No matching events found"
                : "No events created yet"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {debouncedSearch || statusFilter !== "all"
                ? "Try clearing your filters or searching with another keyword."
                : "Start the step-by-step wizard to set up your first event, banner, and registration workflow."}
            </p>
            <Button asChild className="mt-5">
              <Link to="/dashboard/events/new">
                <Plus className="h-4 w-4" />
                Create Event
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <Card key={event.id} className="flex flex-col overflow-hidden shadow-sm">
              <div className="relative h-40 w-full bg-slate-100">
                {event.bannerUrl ? (
                  <img
                    src={getOptimizedImageUrl(event.bannerUrl, 600)}
                    alt={event.name}
                    width={600}
                    height={240}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <Calendar className="h-8 w-8" />
                  </div>
                )}
                <Badge
                  variant="outline"
                  className={`absolute right-3 top-3 capitalize shadow-sm backdrop-blur-sm ${
                    STATUS_BADGE_CLASS[event.status] ?? "bg-white"
                  }`}
                >
                  {event.status}
                </Badge>
              </div>

              <CardHeader className="pb-3">
                <CardDescription className="text-xs font-medium text-primary">
                  {event.category}
                </CardDescription>
                <CardTitle className="line-clamp-1 text-base">
                  <Link
                    to={`/dashboard/events/${event.id}`}
                    className="hover:text-primary hover:underline"
                  >
                    {event.name}
                  </Link>
                </CardTitle>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between space-y-4">
                <div className="space-y-1.5 text-xs text-slate-600">
                  <p>
                    {formatEventDate(event.date)}
                    {event.startTime ? ` · ${event.startTime} - ${event.endTime} IST` : ""}
                  </p>
                  <p className="flex items-center gap-1.5">
                    {event.mode === "online" ? (
                      <>
                        <Video className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>Online Event</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{event.venue || "Offline"}</span>
                      </>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="tabular-nums">
                      {event.registrationsCount} registrations
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 border-t pt-3">
                  <Button asChild size="sm" variant="outline" className="flex-1">
                    <Link to={`/dashboard/events/${event.id}`}>
                      <BarChart3 className="h-3.5 w-3.5" />
                      Manage
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="ghost" aria-label={`Edit ${event.name}`}>
                    <Link to={`/dashboard/events/${event.id}/wizard`} title="Edit Wizard">
                      <Edit3 className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="ghost" aria-label={`Preview ${event.name}`}>
                    <Link to={`/dashboard/events/${event.id}/preview`} title="Preview">
                      <Eye className="h-4 w-4" />
                    </Link>
                  </Button>
                  {event.status === "published" && (
                    <Button asChild size="sm" variant="ghost" aria-label={`Open ${event.name}`}>
                      <Link
                        to={`/event/${event.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        title="Open Public Page"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setEventToDelete(event)}
                    className="text-destructive hover:bg-red-50 hover:text-destructive"
                    aria-label={`Delete ${event.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && !isError && pagination.total > 0 && (
        <PaginationControls
          page={pagination.page}
          limit={pagination.limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          itemLabel="events"
          pageSizeOptions={[6, 9, 18]}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(eventToDelete)}
        title="Delete event?"
        description={`This will permanently delete "${eventToDelete?.name ?? ""}" along with all of its ticket categories and registrations. This action cannot be undone.`}
        confirmLabel="Delete Event"
        destructive
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setEventToDelete(null)}
      />
    </div>
  );
}
