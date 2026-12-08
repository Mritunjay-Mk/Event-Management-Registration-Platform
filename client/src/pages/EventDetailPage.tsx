import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Lock,
  LockOpen,
  MapPin,
  Percent,
  RefreshCw,
  Search,
  Ticket,
  Users,
  Video,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import type { EventRegistrationItemDto } from "@ems/shared";
import { RegistrationDetailModal } from "@/components/events/RegistrationDetailModal";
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
import {
  useEventAnalytics,
  useEventRegistrations,
  useExportRegistrationsCsv,
} from "@/hooks/useEventRegistrations";
import { useEvent, useUpdateEventStatus } from "@/hooks/useEvents";
import { formatIstDateTime } from "@/lib/date";

const STATUS_BADGE_CLASS: Record<string, string> = {
  published: "border-emerald-200 bg-emerald-50 text-emerald-700",
  draft: "border-slate-200 bg-slate-100 text-slate-700",
  unpublished: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
};

function formatShortIstDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function formatTrendDayLabel(yyyyMmDd: string): string {
  const parsed = new Date(`${yyyyMmDd}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return yyyyMmDd;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

function EventDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="shadow-sm">
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-28" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ticketFilter, setTicketFilter] = useState("");
  const [page, setPage] = useState(1);
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [selectedRegistration, setSelectedRegistration] =
    useState<EventRegistrationItemDto | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const {
    data: event,
    isLoading: eventLoading,
    isError: eventError,
    error: eventErrObj,
  } = useEvent(id);

  const {
    data: analytics,
    isLoading: analyticsLoading,
    isFetching: analyticsFetching,
    refetch: refetchAnalytics,
  } = useEventAnalytics(id);

  const {
    data: registrationsData,
    isLoading: registrationsLoading,
    isFetching: registrationsFetching,
    refetch: refetchRegistrations,
  } = useEventRegistrations(id, {
    page,
    limit: 20,
    search: debouncedSearch,
    ticketCategoryId: ticketFilter,
  });

  const statusMutation = useUpdateEventStatus(id ?? "");
  const exportMutation = useExportRegistrationsCsv(
    id ?? "",
    event?.slug ?? "event"
  );

  if (eventLoading) {
    return <EventDetailSkeleton />;
  }

  if (eventError || !event) {
    return (
      <Card className="mx-auto max-w-lg border-destructive/30 shadow-sm">
        <CardHeader>
          <CardTitle className="text-destructive">Event not found</CardTitle>
          <CardDescription>
            {eventErrObj instanceof Error
              ? eventErrObj.message
              : "This event could not be loaded or belongs to another organization."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/dashboard/events">
              <ArrowLeft className="h-4 w-4" />
              Back to Events
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const handleCopyPublicUrl = async () => {
    const url = `${window.location.origin}/event/${event.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(true);
      toast.success("Public event link copied");
      setTimeout(() => setCopiedSlug(false), 1800);
    } catch {
      toast.error("Unable to copy public link");
    }
  };

  const handleRefresh = () => {
    void refetchAnalytics();
    void refetchRegistrations();
  };

  const handleToggleRegistrations = () => {
    statusMutation.mutate(
      event.registrationsClosed
        ? "reopen_registrations"
        : "close_registrations"
    );
  };

  const handleExportCsv = () => {
    exportMutation.mutate({
      search: debouncedSearch,
      ticketCategoryId: ticketFilter,
    });
  };

  const registrations = registrationsData?.registrations ?? [];
  const pagination = registrationsData?.pagination ?? {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  };

  const rangeStart =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(
    pagination.total,
    pagination.page * pagination.limit
  );

  const maxDailyCount = Math.max(
    1,
    ...(analytics?.dailyTrend.map((d) => d.count) ?? [1])
  );

  const isRefreshing = analyticsFetching || registrationsFetching;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <Link
            to="/dashboard/events"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Events
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {event.name}
            </h2>
            <Badge
              variant="outline"
              className={`capitalize ${
                STATUS_BADGE_CLASS[event.status] ?? ""
              }`}
            >
              {event.status}
            </Badge>
            {event.registrationsClosed && (
              <Badge
                variant="outline"
                className="border-amber-200 bg-amber-50 text-amber-800"
              >
                Registrations Closed
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              {formatShortIstDate(event.date)}
              {event.startTime ? ` · ${event.startTime} - ${event.endTime} IST` : ""}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {event.mode === "online" ? (
                <>
                  <Video className="h-3.5 w-3.5 text-slate-400" />
                  Online Event
                </>
              ) : (
                <>
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {event.venue || "Offline"}
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>

          <Button asChild variant="outline" size="sm">
            <Link to={`/dashboard/events/${event.id}/wizard`}>
              <Edit3 className="h-3.5 w-3.5" />
              Edit Wizard
            </Link>
          </Button>

          <Button asChild variant="outline" size="sm">
            <Link to={`/dashboard/events/${event.id}/preview`}>
              <Eye className="h-3.5 w-3.5" />
              Preview
            </Link>
          </Button>

          {event.status === "published" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyPublicUrl}
              >
                {copiedSlug ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied Link
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </Button>

              <Button asChild variant="outline" size="sm">
                <Link to={`/event/${event.slug}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Public Page
                </Link>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleRegistrations}
                disabled={statusMutation.isPending}
              >
                {event.registrationsClosed ? (
                  <>
                    <LockOpen className="h-3.5 w-3.5" />
                    Reopen Registrations
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Close Registrations
                  </>
                )}
              </Button>
            </>
          )}

          {(event.status === "draft" || event.status === "unpublished") && (
            <Button
              type="button"
              size="sm"
              onClick={() => statusMutation.mutate("publish")}
              disabled={statusMutation.isPending}
            >
              Publish Event
            </Button>
          )}
        </div>
      </div>

      <section
        aria-label="Live event analytics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription className="text-xs font-medium text-slate-600">
              Total Registrations
            </CardDescription>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-semibold tabular-nums text-slate-900">
                {analytics?.totalRegistrations ?? 0}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Across {analytics?.uniqueTicketTiers ?? 0} ticket tiers
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription className="text-xs font-medium text-slate-600">
              Seats Remaining
            </CardDescription>
            <Ticket className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-semibold tabular-nums text-slate-900">
                {analytics?.remainingSeats ?? 0}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Of {analytics?.totalCapacity ?? 0} total capacity
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription className="text-xs font-medium text-slate-600">
              Capacity Fill Rate
            </CardDescription>
            <Percent className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-semibold tabular-nums text-slate-900">
                {analytics?.fillRatePercent ?? 0}%
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Live every 30s or on refresh
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription className="text-xs font-medium text-slate-600">
              Registered Today (IST)
            </CardDescription>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-semibold tabular-nums text-slate-900">
                {analytics?.todayRegistrations ?? 0}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Since 12:00 AM IST today
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Ticket className="h-4 w-4 text-primary" />
              Ticket Tier Breakdown
            </CardTitle>
            <CardDescription>
              Live seat consumption across each ticket category
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : !analytics || analytics.ticketBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500">
                No ticket categories configured yet. Add ticket tiers in Step 3
                of the event wizard.
              </p>
            ) : (
              <div className="space-y-4">
                {analytics.ticketBreakdown.map((tier) => (
                  <div key={tier.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900">
                        {tier.name}
                      </span>
                      <span className="tabular-nums text-xs text-slate-600">
                        {tier.registeredCount} / {tier.quantity} registered (
                        {tier.remainingSeats} left)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${tier.fillPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" />
              Daily Registrations (IST)
            </CardTitle>
            <CardDescription>
              Recent registration trend over active signup days
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analyticsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : !analytics || analytics.dailyTrend.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500">
                Daily signup bars will appear once attendees start registering.
              </div>
            ) : (
              <div className="space-y-2.5">
                {analytics.dailyTrend.map((point) => {
                  const barWidth = Math.max(
                    6,
                    Math.round((point.count / maxDailyCount) * 100)
                  );
                  return (
                    <div
                      key={point.date}
                      className="flex items-center gap-3 text-xs"
                    >
                      <span className="w-16 shrink-0 font-medium text-slate-600">
                        {formatTrendDayLabel(point.date)}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right font-semibold tabular-nums text-slate-900">
                        {point.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="shadow-sm">
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Registered Participants
              </CardTitle>
              <CardDescription>
                Search attendees, filter by ticket category, view responses, or
                export to CSV.
              </CardDescription>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={exportMutation.isPending || pagination.total === 0}
            >
              <Download className="h-4 w-4" />
              {exportMutation.isPending ? "Exporting..." : "Export CSV"}
            </Button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, email, phone, or REG-ID..."
                className="bg-white pl-9"
                aria-label="Search participants"
              />
            </div>

            <select
              value={ticketFilter}
              onChange={(e) => {
                setTicketFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by ticket tier"
              className="h-9 rounded-md border border-input bg-white px-3 text-sm text-slate-700 shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-56"
            >
              <option value="">All Ticket Tiers</option>
              {analytics?.ticketBreakdown.map((tier) => (
                <option key={tier.id} value={tier.id}>
                  {tier.name} ({tier.registeredCount})
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {registrationsLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : registrations.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-slate-50/70 px-6 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-primary">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                {debouncedSearch || ticketFilter
                  ? "No matching participants"
                  : "No registrations yet"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {debouncedSearch || ticketFilter
                  ? "Try adjusting your search query or selecting a different ticket tier."
                  : "Once attendees sign up on your public event page, their records and form answers appear here."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Registration ID</th>
                    <th className="px-4 py-3 font-medium">Attendee</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Ticket Tier</th>
                    <th className="px-4 py-3 font-medium">Registered At</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Responses
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-white">
                  {registrations.map((reg) => (
                    <tr
                      key={reg.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {reg.registrationId}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{reg.name}</p>
                        <p className="text-xs text-slate-500">{reg.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {reg.phone || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary" className="text-xs">
                          {reg.ticketCategoryName}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatIstDateTime(reg.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedRegistration(reg)}
                        >
                          View Answers
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.total > 0 && (
            <div className="flex flex-col items-center justify-between gap-3 pt-1 text-xs text-slate-600 sm:flex-row">
              <p className="tabular-nums">
                Showing {rangeStart}–{rangeEnd} of {pagination.total} registrations
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <span className="px-2 font-medium tabular-nums text-slate-700">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((prev) =>
                      Math.min(pagination.totalPages, prev + 1)
                    )
                  }
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <RegistrationDetailModal
        registration={selectedRegistration}
        formFields={event.formFields}
        onClose={() => setSelectedRegistration(null)}
      />
    </div>
  );
}
