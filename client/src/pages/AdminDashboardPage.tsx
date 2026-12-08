import { useEffect, useState } from "react";
import {
  Activity,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Search,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { AdminEventItemDto, AdminOrganizationItemDto } from "@ems/shared";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAdminEvents,
  useAdminOrganizations,
  useAdminOverview,
  useModerateAdminEventStatus,
  useToggleOrganizationStatus,
} from "@/hooks/useAdmin";
import { formatIstDateTime } from "@/lib/date";
import { useAuthStore } from "@/stores/authStore";

type AdminTab = "organizations" | "events";

const EVENT_STATUS_BADGE: Record<string, string> = {
  published: "border-emerald-200 bg-emerald-50 text-emerald-700",
  draft: "border-slate-200 bg-slate-100 text-slate-700",
  unpublished: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
};

export default function AdminDashboardPage() {
  const currentUser = useAuthStore((state) => state.user);
  const [activeTab, setActiveTab] = useState<AdminTab>("organizations");

  const [orgSearchInput, setOrgSearchInput] = useState("");
  const [debouncedOrgSearch, setDebouncedOrgSearch] = useState("");
  const [orgStatusFilter, setOrgStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [orgPage, setOrgPage] = useState(1);

  const [eventSearchInput, setEventSearchInput] = useState("");
  const [debouncedEventSearch, setDebouncedEventSearch] = useState("");
  const [eventStatusFilter, setEventStatusFilter] = useState<string>("all");
  const [eventPage, setEventPage] = useState(1);

  const [pendingOrgAction, setPendingOrgAction] = useState<{
    org: AdminOrganizationItemDto;
    isActive: boolean;
  } | null>(null);

  const [pendingEventAction, setPendingEventAction] = useState<{
    event: AdminEventItemDto;
    status: "published" | "unpublished" | "cancelled";
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedOrgSearch(orgSearchInput.trim());
      setOrgPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [orgSearchInput]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedEventSearch(eventSearchInput.trim());
      setEventPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [eventSearchInput]);

  const { data: overview, isLoading: overviewLoading } = useAdminOverview();
  const { data: orgData, isLoading: orgsLoading } = useAdminOrganizations({
    page: orgPage,
    limit: 15,
    search: debouncedOrgSearch,
    status: orgStatusFilter,
  });
  const { data: eventData, isLoading: eventsLoading } = useAdminEvents({
    page: eventPage,
    limit: 15,
    search: debouncedEventSearch,
    status: eventStatusFilter,
  });

  const toggleOrgMutation = useToggleOrganizationStatus();
  const moderateEventMutation = useModerateAdminEventStatus();

  const kpiCards = [
    {
      label: "Organizations",
      value: overview?.totalOrganizations ?? 0,
      icon: Building2,
    },
    {
      label: "Active Orgs",
      value: overview?.activeOrganizations ?? 0,
      icon: Activity,
    },
    {
      label: "Total Events",
      value: overview?.totalEvents ?? 0,
      icon: Calendar,
    },
    {
      label: "Published Events",
      value: overview?.publishedEvents ?? 0,
      icon: Globe,
    },
    {
      label: "Registrations",
      value: overview?.totalRegistrations ?? 0,
      icon: Ticket,
    },
    {
      label: "CRM Contacts",
      value: overview?.totalContacts ?? 0,
      icon: Users,
    },
  ];

  const handleConfirmOrgToggle = async () => {
    if (!pendingOrgAction) return;
    try {
      await toggleOrgMutation.mutateAsync({
        id: pendingOrgAction.org.id,
        isActive: pendingOrgAction.isActive,
      });
      setPendingOrgAction(null);
    } catch {
      // Toast handled in hook
    }
  };

  const handleConfirmEventStatus = async () => {
    if (!pendingEventAction) return;
    try {
      await moderateEventMutation.mutateAsync({
        id: pendingEventAction.event.id,
        status: pendingEventAction.status,
      });
      setPendingEventAction(null);
    } catch {
      // Toast handled in hook
    }
  };

  const orgs = orgData?.organizations ?? [];
  const orgPagination = orgData?.pagination ?? {
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  };

  const events = eventData?.events ?? [];
  const eventPagination = eventData?.pagination ?? {
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Platform Admin Oversight
            </h2>
            <Badge variant="secondary" className="gap-1 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Admin
            </Badge>
          </div>
          <p className="text-sm text-slate-600">
            Monitor platform organizations, registration volume, and moderate
            hosted events.
          </p>
        </div>
      </div>

      <section
        aria-label="Platform totals"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium text-slate-600">
                  {item.label}
                </CardDescription>
                <Icon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                {overviewLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <p className="text-2xl font-semibold tabular-nums text-slate-900">
                    {item.value}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      <div className="flex gap-2 border-b pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("organizations")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "organizations"
              ? "bg-primary text-primary-foreground"
              : "border bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Organizations ({overview?.totalOrganizations ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("events")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "events"
              ? "bg-primary text-primary-foreground"
              : "border bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          All Platform Events ({overview?.totalEvents ?? 0})
        </button>
      </div>

      {activeTab === "organizations" ? (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "active", "inactive"] as const).map((statusVal) => (
                <button
                  key={statusVal}
                  type="button"
                  onClick={() => {
                    setOrgStatusFilter(statusVal);
                    setOrgPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    orgStatusFilter === statusVal
                      ? "bg-accent text-accent-foreground"
                      : "border bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {statusVal}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={orgSearchInput}
                onChange={(e) => setOrgSearchInput(e.target.value)}
                placeholder="Search org name or email..."
                className="bg-white pl-9"
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {orgsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : orgs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No matching organizations found.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Organization</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Events</th>
                      <th className="px-4 py-3 font-medium">Registrations</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-white">
                    {orgs.map((org) => {
                      const isSelf = org.id === currentUser?.id;
                      return (
                        <tr key={org.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">
                              {org.name}
                            </p>
                            <p className="text-xs text-slate-500">{org.email}</p>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="secondary" className="uppercase text-[11px]">
                              {org.role}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">
                            {org.eventsCount}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">
                            {org.registrationsCount}
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant="outline"
                              className={
                                org.isActive
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-red-200 bg-red-50 text-red-700"
                              }
                            >
                              {org.isActive ? "Active" : "Deactivated"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isSelf ? (
                              <span className="text-xs text-slate-400">
                                Current Admin
                              </span>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setPendingOrgAction({
                                    org,
                                    isActive: !org.isActive,
                                  })
                                }
                              >
                                {org.isActive ? (
                                  <>
                                    <Ban className="h-3.5 w-3.5 text-destructive" />
                                    Deactivate
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Activate
                                  </>
                                )}
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {orgPagination.total > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">
                  {orgPagination.total} total organizations
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={orgPagination.page <= 1}
                    onClick={() => setOrgPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <span className="tabular-nums">
                    Page {orgPagination.page} of {orgPagination.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={orgPagination.page >= orgPagination.totalPages}
                    onClick={() =>
                      setOrgPage((p) =>
                        Math.min(orgPagination.totalPages, p + 1)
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
      ) : (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                ["all", "published", "draft", "unpublished", "cancelled"] as const
              ).map((statusVal) => (
                <button
                  key={statusVal}
                  type="button"
                  onClick={() => {
                    setEventStatusFilter(statusVal);
                    setEventPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    eventStatusFilter === statusVal
                      ? "bg-accent text-accent-foreground"
                      : "border bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {statusVal}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={eventSearchInput}
                onChange={(e) => setEventSearchInput(e.target.value)}
                placeholder="Search event title, category..."
                className="bg-white pl-9"
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {eventsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : events.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No matching platform events found.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Event</th>
                      <th className="px-4 py-3 font-medium">Organization</th>
                      <th className="px-4 py-3 font-medium">Event Date</th>
                      <th className="px-4 py-3 font-medium">Registrations</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Moderation
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-white">
                    {events.map((evt) => (
                      <tr key={evt.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-900">
                              {evt.name}
                            </span>
                            {evt.status === "published" && (
                              <Link
                                to={`/event/${evt.slug}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-slate-400 hover:text-primary"
                                title="Open Public Event"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {evt.category}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {evt.orgName}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {evt.date ? formatIstDateTime(evt.date) : "TBD"}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-700">
                          {evt.registrationsCount}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={`capitalize ${
                              EVENT_STATUS_BADGE[evt.status] ?? ""
                            }`}
                          >
                            {evt.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {evt.status === "published" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setPendingEventAction({
                                    event: evt,
                                    status: "unpublished",
                                  })
                                }
                              >
                                Unpublish
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setPendingEventAction({
                                    event: evt,
                                    status: "published",
                                  })
                                }
                              >
                                Publish
                              </Button>
                            )}
                            {evt.status !== "cancelled" && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:bg-red-50 hover:text-destructive"
                                onClick={() =>
                                  setPendingEventAction({
                                    event: evt,
                                    status: "cancelled",
                                  })
                                }
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {eventPagination.total > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">
                  {eventPagination.total} total events
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={eventPagination.page <= 1}
                    onClick={() => setEventPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <span className="tabular-nums">
                    Page {eventPagination.page} of {eventPagination.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      eventPagination.page >= eventPagination.totalPages
                    }
                    onClick={() =>
                      setEventPage((p) =>
                        Math.min(eventPagination.totalPages, p + 1)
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
      )}

      <ConfirmDialog
        open={Boolean(pendingOrgAction)}
        title={
          pendingOrgAction?.isActive
            ? "Activate organization?"
            : "Deactivate organization?"
        }
        description={
          pendingOrgAction?.isActive
            ? `Allow "${pendingOrgAction.org.name}" to sign in and manage events again.`
            : `Deactivating "${pendingOrgAction?.org.name ?? ""}" immediately blocks dashboard login and API access for that organization.`
        }
        confirmLabel={
          pendingOrgAction?.isActive ? "Activate" : "Deactivate Org"
        }
        destructive={!pendingOrgAction?.isActive}
        isLoading={toggleOrgMutation.isPending}
        onConfirm={handleConfirmOrgToggle}
        onCancel={() => setPendingOrgAction(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingEventAction)}
        title={`Set event status to "${pendingEventAction?.status ?? ""}"?`}
        description={`This will update "${pendingEventAction?.event.name ?? ""}" across the public site and organizer workspace.`}
        confirmLabel="Confirm"
        destructive={pendingEventAction?.status === "cancelled"}
        isLoading={moderateEventMutation.isPending}
        onConfirm={handleConfirmEventStatus}
        onCancel={() => setPendingEventAction(null)}
      />
    </div>
  );
}
