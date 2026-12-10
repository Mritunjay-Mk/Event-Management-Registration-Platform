import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Ticket,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import type {
  AdminEventItemDto,
  AdminOrganizationItemDto,
} from "@ems/shared";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PaginationControls } from "@/components/common/PaginationControls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useAdminEvents,
  useAdminOrganizationDetail,
  useAdminOrganizations,
  useAdminOverview,
  useAdminRegistrations,
  useCreateAdminOrganization,
  useDeleteAdminEvent,
  useDeleteAdminOrganization,
  useModerateAdminEventStatus,
  useToggleOrganizationStatus,
  useUpdateAdminOrganization,
} from "@/hooks/useAdmin";
import { formatIstDateTime } from "@/lib/date";
import { useAuthStore } from "@/stores/authStore";

type ConsoleTab = "organizations" | "events" | "registrations";

const EVENT_STATUS_BADGE: Record<string, string> = {
  published: "border-emerald-200 bg-emerald-50 text-emerald-700",
  draft: "border-slate-200 bg-slate-100 text-slate-700",
  unpublished: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
};

interface OrgFormState {
  name: string;
  email: string;
  phone: string;
  password: string;
  description: string;
  isActive: boolean;
}

const INITIAL_CREATE_FORM: OrgFormState = {
  name: "",
  email: "",
  phone: "",
  password: "",
  description: "",
  isActive: true,
};

export function SiteManagerConsole() {
  const currentUser = useAuthStore((state) => state.user);
  const [activeTab, setActiveTab] = useState<ConsoleTab>("organizations");

  // Organizations filters
  const [orgSearchInput, setOrgSearchInput] = useState("");
  const [debouncedOrgSearch, setDebouncedOrgSearch] = useState("");
  const [orgStatusFilter, setOrgStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [orgRoleFilter, setOrgRoleFilter] = useState<"all" | "org" | "admin">(
    "all"
  );
  const [orgPage, setOrgPage] = useState(1);
  const [orgLimit, setOrgLimit] = useState(15);

  // Events filters
  const [eventSearchInput, setEventSearchInput] = useState("");
  const [debouncedEventSearch, setDebouncedEventSearch] = useState("");
  const [eventStatusFilter, setEventStatusFilter] = useState<string>("all");
  const [eventPage, setEventPage] = useState(1);
  const [eventLimit, setEventLimit] = useState(15);

  // Registrations filters
  const [regSearchInput, setRegSearchInput] = useState("");
  const [debouncedRegSearch, setDebouncedRegSearch] = useState("");
  const [regPage, setRegPage] = useState(1);
  const [regLimit, setRegLimit] = useState(15);

  // Modals & confirmations
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<OrgFormState>(INITIAL_CREATE_FORM);
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [editingOrg, setEditingOrg] = useState<AdminOrganizationItemDto | null>(
    null
  );
  const [editForm, setEditForm] = useState<OrgFormState>(INITIAL_CREATE_FORM);
  const [showEditPassword, setShowEditPassword] = useState(false);

  const [inspectOrgId, setInspectOrgId] = useState<string | null>(null);

  const [pendingOrgToggle, setPendingOrgToggle] = useState<{
    org: AdminOrganizationItemDto;
    isActive: boolean;
  } | null>(null);
  const [pendingOrgDelete, setPendingOrgDelete] =
    useState<AdminOrganizationItemDto | null>(null);

  const [pendingEventAction, setPendingEventAction] = useState<{
    event: AdminEventItemDto;
    status: "draft" | "published" | "unpublished" | "cancelled";
    registrationsClosed?: boolean;
  } | null>(null);
  const [pendingEventDelete, setPendingEventDelete] =
    useState<AdminEventItemDto | null>(null);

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

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedRegSearch(regSearchInput.trim());
      setRegPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [regSearchInput]);

  const {
    data: overview,
    isLoading: overviewLoading,
    refetch: refetchOverview,
    isFetching: overviewFetching,
  } = useAdminOverview();

  const {
    data: orgData,
    isLoading: orgsLoading,
    refetch: refetchOrgs,
  } = useAdminOrganizations({
    page: orgPage,
    limit: orgLimit,
    search: debouncedOrgSearch,
    status: orgStatusFilter,
    role: orgRoleFilter,
  });

  const {
    data: eventData,
    isLoading: eventsLoading,
    refetch: refetchEvents,
  } = useAdminEvents({
    page: eventPage,
    limit: eventLimit,
    search: debouncedEventSearch,
    status: eventStatusFilter,
  });

  const {
    data: regData,
    isLoading: regsLoading,
    refetch: refetchRegs,
  } = useAdminRegistrations(
    {
      page: regPage,
      limit: regLimit,
      search: debouncedRegSearch,
    },
    activeTab === "registrations"
  );

  const { data: orgDetail, isLoading: orgDetailLoading } =
    useAdminOrganizationDetail(inspectOrgId);

  const createOrgMutation = useCreateAdminOrganization();
  const updateOrgMutation = useUpdateAdminOrganization();
  const toggleOrgMutation = useToggleOrganizationStatus();
  const deleteOrgMutation = useDeleteAdminOrganization();
  const moderateEventMutation = useModerateAdminEventStatus();
  const deleteEventMutation = useDeleteAdminEvent();

  const kpiCards = [
    {
      label: "Registered Orgs",
      value: overview?.totalOrganizations ?? 0,
      hint: `${overview?.activeOrganizations ?? 0} active · ${overview?.inactiveOrganizations ?? 0} inactive`,
      icon: Building2,
    },
    {
      label: "Active Accounts",
      value: overview?.activeOrganizations ?? 0,
      hint: "Verified & active",
      icon: Activity,
    },
    {
      label: "Total Events",
      value: overview?.totalEvents ?? 0,
      hint: `${overview?.draftEvents ?? 0} drafts`,
      icon: Calendar,
    },
    {
      label: "Published Events",
      value: overview?.publishedEvents ?? 0,
      hint: "Live on platform",
      icon: Globe,
    },
    {
      label: "Registrations",
      value: overview?.totalRegistrations ?? 0,
      hint: `${overview?.totalAttendees ?? 0} total seats`,
      icon: Ticket,
    },
    {
      label: "CRM Contacts",
      value: overview?.totalContacts ?? 0,
      hint: "Across all orgs",
      icon: Users,
    },
  ];

  const handleRefreshAll = () => {
    void Promise.all([
      refetchOverview(),
      refetchOrgs(),
      refetchEvents(),
      refetchRegs(),
    ]);
  };

  const openEditModal = (org: AdminOrganizationItemDto) => {
    setEditingOrg(org);
    setShowEditPassword(false);
    setEditForm({
      name: org.name,
      email: org.email,
      phone: org.phone,
      password: "",
      description: org.description,
      isActive: org.isActive,
    });
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createOrgMutation.mutateAsync({
        name: createForm.name,
        email: createForm.email,
        phone: createForm.phone,
        password: createForm.password,
        description: createForm.description,
        role: "org",
        isActive: createForm.isActive,
      });
      setCreateModalOpen(false);
      setCreateForm(INITIAL_CREATE_FORM);
    } catch {
      // Toast handled in hook
    }
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    try {
      await updateOrgMutation.mutateAsync({
        id: editingOrg.id,
        updates: {
          name: editForm.name,
          phone: editForm.phone,
          description: editForm.description,
          isActive: editForm.isActive,
          ...(editForm.password ? { newPassword: editForm.password } : {}),
        },
      });
      setEditingOrg(null);
    } catch {
      // Toast handled in hook
    }
  };

  const handleConfirmOrgToggle = async () => {
    if (!pendingOrgToggle) return;
    try {
      await toggleOrgMutation.mutateAsync({
        id: pendingOrgToggle.org.id,
        isActive: pendingOrgToggle.isActive,
      });
      setPendingOrgToggle(null);
    } catch {
      // Toast handled in hook
    }
  };

  const handleConfirmOrgDelete = async () => {
    if (!pendingOrgDelete) return;
    try {
      await deleteOrgMutation.mutateAsync(pendingOrgDelete.id);
      if (inspectOrgId === pendingOrgDelete.id) {
        setInspectOrgId(null);
      }
      setPendingOrgDelete(null);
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
        registrationsClosed: pendingEventAction.registrationsClosed,
      });
      setPendingEventAction(null);
    } catch {
      // Toast handled in hook
    }
  };

  const handleConfirmEventDelete = async () => {
    if (!pendingEventDelete) return;
    try {
      await deleteEventMutation.mutateAsync(pendingEventDelete.id);
      setPendingEventDelete(null);
    } catch {
      // Toast handled in hook
    }
  };

  const orgs = orgData?.organizations ?? [];
  const orgPagination = orgData?.pagination ?? {
    page: 1,
    limit: orgLimit,
    total: 0,
    totalPages: 1,
  };

  const events = eventData?.events ?? [];
  const eventPagination = eventData?.pagination ?? {
    page: 1,
    limit: eventLimit,
    total: 0,
    totalPages: 1,
  };

  const registrations = regData?.registrations ?? [];
  const regPagination = regData?.pagination ?? {
    page: 1,
    limit: regLimit,
    total: 0,
    totalPages: 1,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Platform Oversight &amp; Directory
          </h2>
          <p className="text-sm text-slate-600">
            Inspect every registered organization, track their event counts,
            manage accounts, and moderate events across the platform.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            disabled={overviewFetching}
          >
            <RefreshCw
              className={`h-4 w-4 ${overviewFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setCreateForm(INITIAL_CREATE_FORM);
              setShowCreatePassword(false);
              setCreateModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Organization
          </Button>
        </div>
      </div>

      <section
        aria-label="Platform totals"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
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
                  <>
                    <p className="text-2xl font-semibold tabular-nums text-slate-900">
                      {item.value}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">{item.hint}</p>
                  </>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      <div className="flex flex-wrap gap-2 border-b pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("organizations")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "organizations"
              ? "bg-primary text-primary-foreground"
              : "border bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Registered Organizations ({overview?.totalOrganizations ?? 0})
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
        <button
          type="button"
          onClick={() => setActiveTab("registrations")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "registrations"
              ? "bg-primary text-primary-foreground"
              : "border bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Attendee Registrations ({overview?.totalRegistrations ?? 0})
        </button>
      </div>

      {activeTab === "organizations" && (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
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

              <select
                aria-label="Filter organizations by role"
                value={orgRoleFilter}
                onChange={(e) => {
                  setOrgRoleFilter(e.target.value as "all" | "org" | "admin");
                  setOrgPage(1);
                }}
                className="h-8 rounded-lg border border-input bg-white px-2.5 text-xs font-medium text-slate-700"
              >
                <option value="all">All roles</option>
                <option value="org">Organizers only</option>
                <option value="admin">Admins only</option>
              </select>
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={orgSearchInput}
                onChange={(e) => setOrgSearchInput(e.target.value)}
                placeholder="Search name, email, or phone..."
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
              <div className="min-h-[280px] w-full overflow-x-auto rounded-xl border bg-white">
                <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                  <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="min-w-[230px] px-4 py-3 font-medium">
                        Organization
                      </th>
                      <th className="min-w-[85px] whitespace-nowrap px-4 py-3 font-medium">
                        Role
                      </th>
                      <th className="min-w-[130px] whitespace-nowrap px-4 py-3 font-medium">
                        Events Created
                      </th>
                      <th className="min-w-[120px] whitespace-nowrap px-4 py-3 font-medium">
                        Registrations
                      </th>
                      <th className="min-w-[105px] whitespace-nowrap px-4 py-3 font-medium">
                        Status
                      </th>
                      <th className="min-w-[140px] whitespace-nowrap px-4 py-3 font-medium">
                        Registered On
                      </th>
                      <th className="min-w-[240px] whitespace-nowrap px-4 py-3 text-right font-medium">
                        Actions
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
                            <p className="text-[11px] text-slate-400">{org.phone}</p>
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant={org.role === "admin" ? "default" : "secondary"}
                              className="text-[11px] uppercase"
                            >
                              {org.role}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setInspectOrgId(org.id)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-semibold tabular-nums text-indigo-700 hover:bg-indigo-100"
                              title="Click to view events created by this organization"
                            >
                              <span>{org.eventsCount}</span>
                              <span className="font-normal text-indigo-600">
                                ({org.publishedEventsCount} live)
                              </span>
                            </button>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">
                            <span className="font-medium">{org.registrationsCount}</span>
                            <span className="block text-[11px] text-slate-400">
                              {org.contactsCount} CRM
                            </span>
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
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatIstDateTime(org.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setInspectOrgId(org.id)}
                                title="View org details & created events"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEditModal(org)}
                                title="Edit organization"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              {isSelf ? (
                                <Badge variant="outline" className="text-[11px] text-slate-500">
                                  You
                                </Badge>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setPendingOrgToggle({
                                        org,
                                        isActive: !org.isActive,
                                      })
                                    }
                                    title={org.isActive ? "Deactivate" : "Activate"}
                                  >
                                    {org.isActive ? (
                                      <Ban className="h-3.5 w-3.5 text-amber-600" />
                                    ) : (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    )}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-red-50 hover:text-destructive"
                                    onClick={() => setPendingOrgDelete(org)}
                                    title="Delete organization"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <PaginationControls
              page={orgPagination.page}
              limit={orgPagination.limit}
              total={orgPagination.total}
              totalPages={orgPagination.totalPages}
              itemLabel="organizations"
              pageSizeOptions={[10, 15, 30]}
              onPageChange={setOrgPage}
              onLimitChange={(nextLimit) => {
                setOrgLimit(nextLimit);
                setOrgPage(1);
              }}
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "events" && (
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

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={eventSearchInput}
                onChange={(e) => setEventSearchInput(e.target.value)}
                placeholder="Search event, category, or org..."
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
              <div className="min-h-[280px] w-full overflow-x-auto rounded-xl border bg-white">
                <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                  <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="min-w-[200px] px-4 py-3 font-medium">
                        Event
                      </th>
                      <th className="min-w-[170px] px-4 py-3 font-medium">
                        Organization
                      </th>
                      <th className="min-w-[150px] whitespace-nowrap px-4 py-3 font-medium">
                        Event Date
                      </th>
                      <th className="min-w-[110px] whitespace-nowrap px-4 py-3 font-medium">
                        Registrations
                      </th>
                      <th className="min-w-[120px] whitespace-nowrap px-4 py-3 font-medium">
                        Status
                      </th>
                      <th className="min-w-[220px] whitespace-nowrap px-4 py-3 text-right font-medium">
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
                            {evt.category} · {evt.mode}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setInspectOrgId(evt.orgId)}
                            className="text-left hover:underline"
                          >
                            <span className="block text-xs font-medium text-slate-800">
                              {evt.orgName}
                            </span>
                            {evt.orgEmail && (
                              <span className="block text-[11px] text-slate-400">
                                {evt.orgEmail}
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {evt.date ? formatIstDateTime(evt.date) : "TBD"}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-700">
                          {evt.registrationsCount}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge
                              variant="outline"
                              className={`capitalize ${
                                EVENT_STATUS_BADGE[evt.status] ?? ""
                              }`}
                            >
                              {evt.status}
                            </Badge>
                            {evt.registrationsClosed && (
                              <Badge
                                variant="outline"
                                className="border-amber-200 bg-amber-50 text-[10px] text-amber-700"
                              >
                                Closed
                              </Badge>
                            )}
                          </div>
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
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              title={
                                evt.registrationsClosed
                                  ? "Reopen registrations"
                                  : "Close registrations"
                              }
                              onClick={() =>
                                setPendingEventAction({
                                  event: evt,
                                  status: evt.status,
                                  registrationsClosed: !evt.registrationsClosed,
                                })
                              }
                            >
                              {evt.registrationsClosed ? (
                                <LockOpen className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Lock className="h-3.5 w-3.5 text-amber-600" />
                              )}
                            </Button>
                            {evt.status !== "cancelled" && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-amber-700 hover:bg-amber-50"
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
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-red-50 hover:text-destructive"
                              onClick={() => setPendingEventDelete(evt)}
                              title="Delete event permanently"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <PaginationControls
              page={eventPagination.page}
              limit={eventPagination.limit}
              total={eventPagination.total}
              totalPages={eventPagination.totalPages}
              itemLabel="events"
              pageSizeOptions={[10, 15, 30]}
              onPageChange={setEventPage}
              onLimitChange={(nextLimit) => {
                setEventLimit(nextLimit);
                setEventPage(1);
              }}
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "registrations" && (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Platform Attendee Registrations
              </h3>
              <p className="text-xs text-slate-500">
                View everyone who registered for events across all organizations.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={regSearchInput}
                onChange={(e) => setRegSearchInput(e.target.value)}
                placeholder="Search attendee, REG ID, or event..."
                className="bg-white pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {regsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : registrations.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No registrations found.
              </p>
            ) : (
              <div className="min-h-[260px] w-full overflow-x-auto rounded-xl border bg-white">
                <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                  <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Pass ID</th>
                      <th className="px-4 py-3 font-medium">Attendee</th>
                      <th className="px-4 py-3 font-medium">Event</th>
                      <th className="px-4 py-3 font-medium">Organization</th>
                      <th className="px-4 py-3 font-medium">Ticket</th>
                      <th className="px-4 py-3 font-medium">Registered At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-white">
                    {registrations.map((reg) => (
                      <tr key={reg.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">
                          {reg.registrationId}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{reg.name}</p>
                          <p className="text-xs text-slate-500">{reg.email}</p>
                          {reg.phone && (
                            <p className="text-[11px] text-slate-400">
                              {reg.phone}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-800">
                          {reg.eventName}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {reg.orgName}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {reg.ticketCategoryName} × {reg.quantity}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatIstDateTime(reg.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <PaginationControls
              page={regPagination.page}
              limit={regPagination.limit}
              total={regPagination.total}
              totalPages={regPagination.totalPages}
              itemLabel="registrations"
              pageSizeOptions={[10, 15, 30]}
              onPageChange={setRegPage}
              onLimitChange={(nextLimit) => {
                setRegLimit(nextLimit);
                setRegPage(1);
              }}
            />
          </CardContent>
        </Card>
      )}

      {/* Create Organization Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !createOrgMutation.isPending && setCreateModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Create Organization Account
                </h3>
                <p className="text-xs text-slate-500">
                  Add a new organizer account directly from Site Manager.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-org-name">Organization Name</Label>
                <Input
                  id="create-org-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, name: e.target.value })
                  }
                  placeholder="Acme Events Collective"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="create-org-email">Email</Label>
                  <Input
                    id="create-org-email"
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, email: e.target.value })
                    }
                    placeholder="team@acme.org"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="create-org-phone">Phone</Label>
                  <Input
                    id="create-org-phone"
                    required
                    value={createForm.phone}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, phone: e.target.value })
                    }
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-org-password">Temporary Password</Label>
                <div className="relative">
                  <Input
                    id="create-org-password"
                    type={showCreatePassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={createForm.password}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, password: e.target.value })
                    }
                    placeholder="Minimum 8 characters"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password"
                  >
                    {showCreatePassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={createForm.isActive}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        isActive: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Account active immediately
                </label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-org-desc">Description (optional)</Label>
                <Textarea
                  id="create-org-desc"
                  rows={2}
                  maxLength={500}
                  value={createForm.description}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Short organization summary..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateModalOpen(false)}
                  disabled={createOrgMutation.isPending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={createOrgMutation.isPending}>
                  {createOrgMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Create Organization
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Organization Modal */}
      {editingOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !updateOrgMutation.isPending && setEditingOrg(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Edit Organization
                </h3>
                <p className="text-xs text-slate-500">{editingOrg.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrg(null)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-org-name">Organization Name</Label>
                <Input
                  id="edit-org-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-org-phone">Phone</Label>
                <Input
                  id="edit-org-phone"
                  required
                  value={editForm.phone}
                  onChange={(e) =>
                    setEditForm({ ...editForm, phone: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-org-password">
                  Reset Password (optional)
                </Label>
                <div className="relative">
                  <Input
                    id="edit-org-password"
                    type={showEditPassword ? "text" : "password"}
                    minLength={8}
                    value={editForm.password}
                    onChange={(e) =>
                      setEditForm({ ...editForm, password: e.target.value })
                    }
                    placeholder="Leave blank to keep existing password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password"
                  >
                    {showEditPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    disabled={editingOrg.id === currentUser?.id}
                    checked={editForm.isActive}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        isActive: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Account active
                </label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-org-desc">Description</Label>
                <Textarea
                  id="edit-org-desc"
                  rows={2}
                  maxLength={500}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingOrg(null)}
                  disabled={updateOrgMutation.isPending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={updateOrgMutation.isPending}>
                  {updateOrgMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Organization & Created Events Modal */}
      {inspectOrgId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectOrgId(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {orgDetailLoading || !orgDetail ? (
              <div className="space-y-4">
                <Skeleton className="h-7 w-64" />
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-48 w-full rounded-lg" />
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-semibold text-slate-900">
                        {orgDetail.organization.name}
                      </h3>
                      <Badge
                        variant={
                          orgDetail.organization.role === "admin"
                            ? "default"
                            : "secondary"
                        }
                        className="text-[11px] uppercase"
                      >
                        {orgDetail.organization.role}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={
                          orgDetail.organization.isActive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-red-200 bg-red-50 text-red-700"
                        }
                      >
                        {orgDetail.organization.isActive ? "Active" : "Deactivated"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {orgDetail.organization.email} · {orgDetail.organization.phone}
                    </p>
                    {orgDetail.organization.description && (
                      <p className="mt-1 text-xs text-slate-500">
                        {orgDetail.organization.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectOrgId(null)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border bg-slate-50/70 p-3">
                    <p className="text-xs text-slate-500">Events Created</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                      {orgDetail.organization.eventsCount}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-slate-50/70 p-3">
                    <p className="text-xs text-slate-500">Published Live</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">
                      {orgDetail.organization.publishedEventsCount}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-slate-50/70 p-3">
                    <p className="text-xs text-slate-500">Total Registrations</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                      {orgDetail.organization.registrationsCount}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-slate-50/70 p-3">
                    <p className="text-xs text-slate-500">CRM Contacts</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                      {orgDetail.organization.contactsCount}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Events Created by {orgDetail.organization.name} (
                    {orgDetail.events.length})
                  </h4>
                  {orgDetail.events.length === 0 ? (
                    <p className="rounded-lg border bg-slate-50 p-4 text-sm text-slate-500">
                      This organization has not created any events yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead className="border-b bg-slate-50 uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">Event</th>
                            <th className="px-3 py-2.5">Date</th>
                            <th className="px-3 py-2.5">Registrations</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y bg-white">
                          {orgDetail.events.map((evt) => (
                            <tr key={evt.id} className="hover:bg-slate-50/60">
                              <td className="px-3 py-2.5">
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
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                    </Link>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-500">
                                  {evt.category} · {evt.mode}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {evt.date ? formatIstDateTime(evt.date) : "TBD"}
                              </td>
                              <td className="px-3 py-2.5 tabular-nums font-medium text-slate-800">
                                {evt.registrationsCount}
                              </td>
                              <td className="px-3 py-2.5">
                                <Badge
                                  variant="outline"
                                  className={`capitalize ${
                                    EVENT_STATUS_BADGE[evt.status] ?? ""
                                  }`}
                                >
                                  {evt.status}
                                </Badge>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2 text-[11px]"
                                    onClick={() =>
                                      setPendingEventAction({
                                        event: evt,
                                        status:
                                          evt.status === "published"
                                            ? "unpublished"
                                            : "published",
                                      })
                                    }
                                  >
                                    {evt.status === "published"
                                      ? "Unpublish"
                                      : "Publish"}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-destructive hover:bg-red-50"
                                    onClick={() => setPendingEventDelete(evt)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={Boolean(pendingOrgToggle)}
        title={
          pendingOrgToggle?.isActive
            ? "Activate organization?"
            : "Deactivate organization?"
        }
        description={
          pendingOrgToggle?.isActive
            ? `Allow "${pendingOrgToggle.org.name}" to sign in and manage events again.`
            : `Deactivating "${pendingOrgToggle?.org.name ?? ""}" immediately blocks dashboard login and API access for that organization.`
        }
        confirmLabel={
          pendingOrgToggle?.isActive ? "Activate" : "Deactivate Org"
        }
        destructive={!pendingOrgToggle?.isActive}
        isLoading={toggleOrgMutation.isPending}
        onConfirm={handleConfirmOrgToggle}
        onCancel={() => setPendingOrgToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingOrgDelete)}
        title={`Delete "${pendingOrgDelete?.name ?? ""}" permanently?`}
        description={`This removes "${pendingOrgDelete?.email ?? ""}" along with all ${pendingOrgDelete?.eventsCount ?? 0} event(s), ticket tiers, registrations, CRM contacts, email campaigns, and chatbot learning notes. This action cannot be undone.`}
        confirmLabel="Delete Organization"
        destructive
        isLoading={deleteOrgMutation.isPending}
        onConfirm={handleConfirmOrgDelete}
        onCancel={() => setPendingOrgDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingEventAction)}
        title={
          pendingEventAction?.registrationsClosed !== undefined &&
          pendingEventAction.status === pendingEventAction.event.status
            ? `${pendingEventAction.registrationsClosed ? "Close" : "Reopen"} registrations for "${pendingEventAction.event.name}"?`
            : `Set event status to "${pendingEventAction?.status ?? ""}"?`
        }
        description={`This updates "${pendingEventAction?.event.name ?? ""}" across the public site and organizer workspace.`}
        confirmLabel="Confirm"
        destructive={pendingEventAction?.status === "cancelled"}
        isLoading={moderateEventMutation.isPending}
        onConfirm={handleConfirmEventStatus}
        onCancel={() => setPendingEventAction(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingEventDelete)}
        title={`Delete event "${pendingEventDelete?.name ?? ""}"?`}
        description={`This permanently deletes "${pendingEventDelete?.name ?? ""}" (${pendingEventDelete?.registrationsCount ?? 0} registrations) and all its ticket tiers.`}
        confirmLabel="Delete Event"
        destructive
        isLoading={deleteEventMutation.isPending}
        onConfirm={handleConfirmEventDelete}
        onCancel={() => setPendingEventDelete(null)}
      />
    </div>
  );
}
