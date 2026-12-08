import { useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  Lock,
  Trash2,
  Unlock,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { getRegistrationAvailability, type EventDto } from "@ems/shared";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useDeleteEvent, useUpdateEventStatus } from "@/hooks/useEvents";
import { useTickets } from "@/hooks/useTickets";

interface WizardReviewPublishStepProps {
  event: EventDto;
  onBack: () => void;
}

export function WizardReviewPublishStep({
  event,
  onBack,
}: WizardReviewPublishStepProps) {
  const navigate = useNavigate();
  const { data: tickets = [] } = useTickets(event.id);
  const statusMutation = useUpdateEventStatus(event.id);
  const deleteMutation = useDeleteEvent();

  const [confirmAction, setConfirmAction] = useState<"cancel" | "delete" | null>(
    null
  );

  const publicUrl = `${window.location.origin}/event/${event.slug}`;
  const totalSeats = tickets.reduce((sum, t) => sum + t.quantity, 0);
  const availability = getRegistrationAvailability(event, tickets);
  const isPublished = event.status === "published";

  const copyPublicUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success("Public event link copied!");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleConfirmedDestructive = async () => {
    if (confirmAction === "cancel") {
      try {
        await statusMutation.mutateAsync("cancel");
        setConfirmAction(null);
      } catch {
        // Toast handled in hook
      }
      return;
    }

    if (confirmAction === "delete") {
      try {
        await deleteMutation.mutateAsync(event.id);
        setConfirmAction(null);
        navigate("/dashboard/events", { replace: true });
      } catch {
        // Toast handled in hook
      }
    }
  };

  const isBusy = statusMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">
                Step 6 · Review &amp; Publish Event
              </CardTitle>
              <CardDescription>
                Verify your setup before publishing your public registration link.
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="capitalize text-xs font-medium"
            >
              Status: {event.status}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border bg-slate-50/70 p-4">
              <p className="text-xs text-slate-500">Event Schedule</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {event.date
                  ? new Date(event.date).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "TBD"}
              </p>
              <p className="text-xs text-slate-500">
                {event.startTime} - {event.endTime} IST
              </p>
            </div>

            <div className="rounded-lg border bg-slate-50/70 p-4">
              <p className="text-xs text-slate-500">Ticket Categories</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {tickets.length} {tickets.length === 1 ? "tier" : "tiers"}
              </p>
              <p className="text-xs text-slate-500">{totalSeats} total seats</p>
            </div>

            <div className="rounded-lg border bg-slate-50/70 p-4">
              <p className="text-xs text-slate-500">Registration Form</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {event.formFields.length} fields
              </p>
              <p className="text-xs text-slate-500">
                {event.formFields.filter((f) => f.required).length} required
              </p>
            </div>

            <div className="rounded-lg border bg-slate-50/70 p-4">
              <p className="text-xs text-slate-500">Landing Template</p>
              <p className="mt-1 text-sm font-semibold capitalize text-slate-900">
                {event.landingPage.template}
              </p>
              <p className="text-xs text-slate-500">
                {event.landingPage.sections.filter((s) => s.visible).length} visible
                sections
              </p>
            </div>
          </div>

          {tickets.length === 0 && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Add a ticket category to publish</p>
                <p className="text-xs">
                  Go back to Step 3 (Tickets &amp; Dates) and create at least one free
                  ticket tier before publishing.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3 rounded-xl border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-slate-900">
                  Public Event URL
                </span>
              </div>
              <span className="text-xs text-slate-500">
                {availability.message}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 truncate rounded-md border bg-slate-50 px-3 py-2 text-xs text-slate-700">
                {publicUrl}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void copyPublicUrl()}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to={`/dashboard/events/${event.id}/preview`}>
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </Link>
              </Button>
              {isPublished && (
                <Button asChild size="sm" variant="outline">
                  <Link to={`/event/${event.slug}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Public Page
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {!isPublished ? (
                <Button
                  type="button"
                  disabled={isBusy || tickets.length === 0}
                  onClick={() => void statusMutation.mutateAsync("publish")}
                >
                  {statusMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Publish Event
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => void statusMutation.mutateAsync("unpublish")}
                >
                  {statusMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Unpublish
                </Button>
              )}

              {event.registrationsClosed ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() =>
                    void statusMutation.mutateAsync("reopen_registrations")
                  }
                >
                  <Unlock className="h-4 w-4" />
                  Reopen Registrations
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() =>
                    void statusMutation.mutateAsync("close_registrations")
                  }
                >
                  <Lock className="h-4 w-4" />
                  Close Registrations
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {event.status !== "cancelled" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => setConfirmAction("cancel")}
                  className="text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                >
                  <Ban className="h-4 w-4" />
                  Cancel Event
                </Button>
              )}
              <Button
                type="button"
                variant="destructive"
                disabled={isBusy}
                onClick={() => setConfirmAction("delete")}
              >
                <Trash2 className="h-4 w-4" />
                Delete Event
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
            <Button type="button" variant="outline" onClick={onBack}>
              Back to Landing Page
            </Button>
            <Button asChild variant="secondary">
              <Link to="/dashboard/events">Done · Back to Events</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === "delete" ? "Delete event?" : "Cancel this event?"}
        description={
          confirmAction === "delete"
            ? `This permanently deletes "${event.name}", all ticket categories, and all registrations.`
            : `Cancelling "${event.name}" removes its public page and blocks new registrations.`
        }
        confirmLabel={confirmAction === "delete" ? "Delete Event" : "Cancel Event"}
        destructive
        isLoading={isBusy}
        onConfirm={handleConfirmedDestructive}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
