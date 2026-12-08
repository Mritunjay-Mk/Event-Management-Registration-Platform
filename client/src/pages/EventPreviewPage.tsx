import { useState } from "react";
import { ArrowLeft, Eye } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import type { EventDto, LandingTemplate } from "@ems/shared";
import { PageLoader } from "@/components/common/PageLoader";
import { EventLandingPage } from "@/components/landing/EventLandingPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useEvent } from "@/hooks/useEvents";
import { useTickets } from "@/hooks/useTickets";
import { useLandingBuilderStore } from "@/stores/landingBuilderStore";

export default function EventPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { data: event, isLoading, isError, error } = useEvent(id);
  const { data: tickets = [] } = useTickets(id);
  const { eventId: draftEventId, draft, isDirty } = useLandingBuilderStore();
  const [templateOverride, setTemplateOverride] = useState<LandingTemplate | null>(
    null
  );

  if (isLoading) {
    return <PageLoader />;
  }

  if (isError || !event) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Preview Unavailable</CardTitle>
            <CardDescription>
              {error instanceof Error
                ? error.message
                : "This event could not be loaded."}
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
      </div>
    );
  }

  const previewEvent: EventDto =
    draft && isDirty && draftEventId === event.id
      ? {
          ...event,
          landingPage: draft.landingPage,
          description: draft.description,
        }
      : event;

  const activeTemplate =
    templateOverride ?? previewEvent.landingPage.template ?? "classic";

  return (
    <div className="min-h-screen">
      <div className="sticky top-0 z-40 border-b bg-slate-900 px-4 py-2.5 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Eye className="h-4 w-4 text-indigo-400" />
            <span className="font-medium">Landing Page Preview</span>
            <Badge
              variant="secondary"
              className="capitalize bg-slate-800 text-slate-200 border-slate-700"
            >
              {previewEvent.status}
            </Badge>
            {isDirty && draftEventId === event.id && (
              <Badge
                variant="outline"
                className="border-amber-500/40 text-amber-300"
              >
                Unsaved draft edits shown
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-slate-700 bg-slate-800 p-0.5 text-xs">
              {(["classic", "modern"] as const).map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setTemplateOverride(tpl)}
                  className={`rounded px-2.5 py-1 font-medium capitalize transition-colors ${
                    activeTemplate === tpl
                      ? "bg-primary text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {tpl}
                </button>
              ))}
            </div>

            <Button asChild size="sm" variant="secondary">
              <Link to={`/dashboard/events/${event.id}/wizard?step=5`}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Builder
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <EventLandingPage
        event={previewEvent}
        tickets={tickets}
        mode="preview"
        template={activeTemplate}
      />
    </div>
  );
}
