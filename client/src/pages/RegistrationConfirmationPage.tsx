import { useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CalendarX2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Printer,
  Ticket,
  User,
  Video,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  getOptimizedImageUrl,
  type RegistrationConfirmationDto,
} from "@ems/shared";
import { QrTicketPass } from "@/components/tickets/QrTicketPass";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRegistrationConfirmation } from "@/hooks/usePublicEvent";
import { formatIstDateTime } from "@/lib/date";

function formatConfirmationEventDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function ConfirmationSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export default function RegistrationConfirmationPage() {
  const { slug, registrationId } = useParams<{
    slug: string;
    registrationId: string;
  }>();
  const location = useLocation();
  const state = location.state as {
    confirmation?: RegistrationConfirmationDto;
  } | null;

  const { data: registration, isLoading, isError } =
    useRegistrationConfirmation(slug, registrationId, state?.confirmation);

  const [copied, setCopied] = useState(false);

  if (isLoading) {
    return <ConfirmationSkeleton />;
  }

  if (isError || !registration) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200/70 text-slate-500">
          <CalendarX2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
          Registration not found
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          We could not find a confirmation matching that registration ID for this event.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to={slug ? `/event/${slug}` : "/"}>
            <ArrowLeft className="h-4 w-4" />
            {slug ? "Back to Event" : "Back to Home"}
          </Link>
        </Button>
      </div>
    );
  }

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(registration.registrationId);
      setCopied(true);
      toast.success("Registration ID copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Unable to copy ID");
    }
  };

  const { event } = registration;
  const eventTimeLabel = event.startTime
    ? `${event.startTime} - ${event.endTime} IST`
    : "Time TBD";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6 print:bg-white print:py-0">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Button asChild variant="ghost" size="sm">
            <Link to={`/event/${event.slug}`}>
              <ArrowLeft className="h-4 w-4" />
              Back to Event Page
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Print Ticket
          </Button>
        </div>

        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="border-b bg-gradient-to-br from-emerald-50 via-white to-indigo-50/40 px-6 py-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-100/70 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Registration Confirmed
              </div>
              <Badge variant="secondary">Free Pass</Badge>
            </div>

            <div className="mt-4 flex items-center gap-3.5">
              {event.logoUrl && (
                <img
                  src={getOptimizedImageUrl(event.logoUrl, 128)}
                  alt={event.name}
                  width={48}
                  height={48}
                  className="h-12 w-12 rounded-xl border bg-white object-cover"
                />
              )}
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {event.name}
                </h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  Hosted by {event.organizer.name || "Event Organizer"}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-6 p-6">
            <div className="flex flex-col gap-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Registration ID
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900">
                    {registration.registrationId}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyId}
                  className="print:hidden"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy ID
                    </>
                  )}
                </Button>
              </div>

              <QrTicketPass
                registrationId={registration.registrationId}
                eventSlug={event.slug}
                ticketCategoryName={registration.ticketCategoryName}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-3 rounded-xl border p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Attendee & Ticket
                </h2>
                <div className="space-y-2 text-sm text-slate-700">
                  <p className="flex items-center gap-2 font-medium text-slate-900">
                    <User className="h-4 w-4 text-slate-400" />
                    {registration.name}
                  </p>
                  <p className="flex items-center gap-2 break-all">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                    {registration.email}
                  </p>
                  {registration.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-slate-400" />
                      {registration.phone}
                    </p>
                  )}
                  <p className="flex items-center gap-2 pt-1 font-medium text-indigo-700">
                    <Ticket className="h-4 w-4" />
                    {registration.ticketCategoryName}
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Event Details
                </h2>
                <div className="space-y-2 text-sm text-slate-700">
                  <p className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                    {formatConfirmationEventDate(event.date)}
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                    {eventTimeLabel}
                  </p>
                  {event.mode === "online" ? (
                    <div className="space-y-2 pt-0.5">
                      <p className="flex items-center gap-2 font-medium text-slate-900">
                        <Video className="h-4 w-4 shrink-0 text-slate-400" />
                        Online Event
                      </p>
                      {event.onlineLink && (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="w-full"
                        >
                          <a
                            href={event.onlineLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open Meeting Link
                          </a>
                        </Button>
                      )}
                    </div>
                  ) : (
                    <p className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <span>{event.venue || "Offline Venue"}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <p>
                Registered on {formatIstDateTime(registration.createdAt)}. A
                confirmation copy has been sent to{" "}
                <span className="font-medium text-slate-900">
                  {registration.email}
                </span>
                .
              </p>
              {(event.organizer.email || event.organizer.phone) && (
                <p className="mt-1">
                  Questions? Reach out to {event.organizer.name || "the organizer"}{" "}
                  {event.organizer.email ? `at ${event.organizer.email}` : ""}
                  {event.organizer.phone ? ` (${event.organizer.phone})` : ""}.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
