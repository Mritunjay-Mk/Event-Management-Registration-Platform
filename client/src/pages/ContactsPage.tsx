import { useEffect, useState } from "react";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Search,
  Sparkles,
  Tag,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CONTACT_STATUSES, type ContactStatus } from "@ems/shared";
import { AddContactModal } from "@/components/crm/AddContactModal";
import {
  CONTACT_STATUS_BADGE_CLASS,
  ContactDetailDrawer,
} from "@/components/crm/ContactDetailDrawer";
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
import { useContacts, useExportContactsCsv } from "@/hooks/useContacts";
import { formatIstDateTime } from "@/lib/date";

const STATUS_TABS: Array<{ value: "all" | ContactStatus; label: string }> = [
  { value: "all", label: "All" },
  { value: "registered", label: "Registered" },
  { value: "attended", label: "Attended" },
  { value: "vip", label: "VIP" },
  { value: "lead", label: "Lead" },
  { value: "inactive", label: "Inactive" },
];

export default function ContactsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialContactId = searchParams.get("contactId");

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    initialContactId
  );

  useEffect(() => {
    const paramId = searchParams.get("contactId");
    if (paramId) {
      setSelectedContactId(paramId);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isError, error, refetch } = useContacts({
    page,
    limit: 20,
    search: debouncedSearch,
    status: statusFilter,
    tag: tagFilter,
  });

  const exportMutation = useExportContactsCsv();

  const contacts = data?.contacts ?? [];
  const stats = data?.stats ?? {
    totalContacts: 0,
    leadCount: 0,
    registeredCount: 0,
    attendedCount: 0,
    vipCount: 0,
  };
  const availableTags = data?.availableTags ?? [];
  const pagination = data?.pagination ?? {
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

  const handleCloseDrawer = () => {
    setSelectedContactId(null);
    if (searchParams.has("contactId")) {
      searchParams.delete("contactId");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const statCards = [
    { label: "Total Contacts", value: stats.totalContacts, icon: Users },
    { label: "Registered", value: stats.registeredCount, icon: CalendarCheck },
    { label: "Attended", value: stats.attendedCount, icon: UserCheck },
    { label: "VIP", value: stats.vipCount, icon: Crown },
    { label: "Leads", value: stats.leadCount, icon: Sparkles },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Contacts CRM
          </h2>
          <p className="text-sm text-slate-600">
            Manage attendees across all events with tags, notes, pipeline statuses,
            and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              exportMutation.mutate({
                search: debouncedSearch,
                status: statusFilter,
                tag: tagFilter,
              })
            }
            disabled={exportMutation.isPending || pagination.total === 0}
          >
            <Download className="h-4 w-4" />
            {exportMutation.isPending ? "Exporting..." : "Export CSV"}
          </Button>
          <Button type="button" onClick={() => setAddModalOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Add Contact
          </Button>
        </div>
      </div>

      <section
        aria-label="CRM contact counts"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium text-slate-600">
                  {stat.label}
                </CardDescription>
                <Icon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-14" />
                ) : (
                  <p className="text-2xl font-semibold tabular-nums text-slate-900">
                    {stat.value}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      <Card className="shadow-sm">
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search name, email, phone, tag..."
                  className="bg-white pl-9"
                  aria-label="Search CRM contacts"
                />
              </div>

              <div className="relative flex items-center">
                <Tag className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={tagFilter}
                  onChange={(e) => {
                    setTagFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter contacts by tag"
                  className="h-9 w-full rounded-md border border-input bg-white pl-8 pr-3 text-sm text-slate-700 shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-44"
                >
                  <option value="">All Tags</option>
                  {availableTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-xl border border-destructive/30 bg-red-50 p-6 text-center">
              <CardTitle className="text-base text-destructive">
                Failed to load contacts
              </CardTitle>
              <CardDescription className="mt-1">
                {error instanceof Error ? error.message : "Something went wrong"}
              </CardDescription>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            </div>
          ) : contacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-slate-50/70 px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
                <Users className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                {debouncedSearch || statusFilter !== "all" || tagFilter
                  ? "No matching contacts"
                  : "Your organization CRM is empty"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {debouncedSearch || statusFilter !== "all" || tagFilter
                  ? "Try clearing filters or searching with another keyword."
                  : "Contacts are automatically created whenever someone registers for an event, or you can add leads manually."}
              </p>
              {!debouncedSearch && statusFilter === "all" && !tagFilter && (
                <Button
                  size="sm"
                  className="mt-4"
                  onClick={() => setAddModalOpen(true)}
                >
                  <UserPlus className="h-4 w-4" />
                  Add First Contact
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead className="border-b bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Contact</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Tags</th>
                    <th className="px-4 py-3 font-medium">Events</th>
                    <th className="px-4 py-3 font-medium">Last Activity</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-white">
                  {contacts.map((contact) => (
                    <tr
                      key={contact.id}
                      onClick={() => setSelectedContactId(contact.id)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {contact.name}
                        </p>
                        <p className="text-xs text-slate-500">{contact.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {contact.phone || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant="outline"
                          className={`capitalize text-xs ${
                            CONTACT_STATUS_BADGE_CLASS[
                              CONTACT_STATUSES.includes(contact.status)
                                ? contact.status
                                : "registered"
                            ]
                          }`}
                        >
                          {contact.status === "vip" ? "VIP" : contact.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {contact.tags.length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <>
                              {contact.tags.slice(0, 3).map((tag) => (
                                <Badge
                                  key={tag}
                                  variant="secondary"
                                  className="text-[11px]"
                                >
                                  {tag}
                                </Badge>
                              ))}
                              {contact.tags.length > 3 && (
                                <Badge variant="outline" className="text-[11px]">
                                  +{contact.tags.length - 3}
                                </Badge>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold tabular-nums text-slate-900">
                          {contact.eventsCount}
                        </p>
                        {contact.firstSourceEventName && (
                          <p className="max-w-[160px] truncate text-[11px] text-slate-500">
                            {contact.firstSourceEventName}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatIstDateTime(
                          contact.lastRegisteredAt ?? contact.updatedAt
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedContactId(contact.id)}
                        >
                          Manage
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
                Showing {rangeStart}–{rangeEnd} of {pagination.total} contacts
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

      <AddContactModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
      />

      <ContactDetailDrawer
        contactId={selectedContactId}
        onClose={handleCloseDrawer}
      />
    </div>
  );
}
