import { useEffect } from "react";
import { ArrowLeft, Check, CheckCircle2 } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { EventBasicDetailsInput } from "@ems/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { WizardBasicDetailsStep } from "@/components/wizard/WizardBasicDetailsStep";
import { WizardFormStep } from "@/components/wizard/WizardFormStep";
import { WizardLandingStep } from "@/components/wizard/WizardLandingStep";
import { WizardMediaStep } from "@/components/wizard/WizardMediaStep";
import { WizardTicketsStep } from "@/components/wizard/WizardTicketsStep";
import { useCreateEvent, useEvent, useUpdateEvent } from "@/hooks/useEvents";
import { cn } from "@/lib/utils";
import { useWizardStore } from "@/stores/wizardStore";

const WIZARD_STEPS = [
  { step: 1, label: "Basic Details" },
  { step: 2, label: "Media" },
  { step: 3, label: "Tickets & Dates" },
  { step: 4, label: "Form" },
  { step: 5, label: "Landing Page" },
  { step: 6, label: "Review & Publish" },
] as const;

export default function EventWizardPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const isExisting = Boolean(id);
  const { currentStep, setCurrentStep, setBasicDraft } = useWizardStore();

  const requestedStep = Number(searchParams.get("step") || "1");
  const activeStep =
    Number.isInteger(requestedStep) && requestedStep >= 1 && requestedStep <= 6
      ? requestedStep
      : currentStep;

  useEffect(() => {
    setCurrentStep(isExisting ? activeStep : 1);
  }, [activeStep, isExisting, setCurrentStep]);

  const { data: event, isLoading, isError, error } = useEvent(id);
  const createMutation = useCreateEvent();
  const updateMutation = useUpdateEvent(id ?? "");

  const goToStep = (step: number) => {
    setCurrentStep(step);
    if (isExisting) {
      setSearchParams({ step: String(step) });
    }
  };

  const handleBasicSubmit = async (values: EventBasicDetailsInput) => {
    if (!isExisting) {
      const created = await createMutation.mutateAsync(values);
      setBasicDraft(null);
      navigate(`/dashboard/events/${created.id}/wizard?step=2`, { replace: true });
      return;
    }

    await updateMutation.mutateAsync(values);
    goToStep(2);
  };

  if (isExisting && isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (isExisting && (isError || !event)) {
    return (
      <Card className="mx-auto max-w-lg shadow-sm">
        <CardHeader>
          <CardTitle>Event not found</CardTitle>
          <CardDescription>
            {error instanceof Error
              ? error.message
              : "This event does not exist or belongs to another organization."}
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/dashboard/events"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Events
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {event ? event.name : "Create New Event"}
            </h2>
            {event && (
              <Badge variant="outline" className="capitalize">
                {event.status}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <nav
        aria-label="Event creation progress"
        className="grid grid-cols-2 gap-2 rounded-xl border bg-white p-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        {WIZARD_STEPS.map((item) => {
          const isCurrent = activeStep === item.step;
          const isCompleted = isExisting && item.step < activeStep;
          const canJump = isExisting && item.step <= 6;

          return (
            <button
              key={item.step}
              type="button"
              disabled={!canJump && item.step !== 1}
              onClick={() => {
                if (canJump || item.step === 1) goToStep(item.step);
              }}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors",
                isCurrent
                  ? "bg-accent text-accent-foreground"
                  : isCompleted
                    ? "text-slate-700 hover:bg-slate-50"
                    : canJump
                      ? "text-slate-600 hover:bg-slate-50"
                      : "cursor-not-allowed text-slate-400"
              )}
            >
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]",
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground"
                    : isCompleted
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : "border-slate-300 bg-white text-slate-500"
                )}
              >
                {isCompleted ? <Check className="h-3 w-3" /> : item.step}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {activeStep === 1 && (
        <WizardBasicDetailsStep
          event={event}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          onSubmitValues={handleBasicSubmit}
        />
      )}

      {activeStep === 2 && event && (
        <WizardMediaStep
          event={event}
          onBack={() => goToStep(1)}
          onNext={() => goToStep(3)}
        />
      )}

      {activeStep === 3 && event && (
        <WizardTicketsStep
          event={event}
          onBack={() => goToStep(2)}
          onNext={() => goToStep(4)}
        />
      )}

      {activeStep === 4 && event && (
        <WizardFormStep
          event={event}
          onBack={() => goToStep(3)}
          onNext={() => goToStep(5)}
        />
      )}

      {activeStep === 5 && event && (
        <WizardLandingStep
          event={event}
          onBack={() => goToStep(4)}
          onNext={() => goToStep(6)}
        />
      )}

      {activeStep >= 6 && event && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Draft Event Saved
            </CardTitle>
            <CardDescription>
              Basic details and media for <span className="font-medium text-slate-900">{event.name}</span>{" "}
              are saved under slug{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                /event/{event.slug}
              </code>
              .
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 rounded-lg border bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Category &amp; Mode</p>
                <p className="font-medium capitalize text-slate-900">
                  {event.category} · {event.mode}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Schedule</p>
                <p className="font-medium text-slate-900">
                  {event.date
                    ? new Date(event.date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "TBD"}{" "}
                  ({event.startTime} - {event.endTime} IST)
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className="font-medium capitalize text-slate-900">{event.status}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Default Form Fields</p>
                <p className="font-medium text-slate-900">
                  {event.formFields.length} fields initialized
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="outline" onClick={() => goToStep(5)}>
                Back to Landing Page
              </Button>
              <Button asChild>
                <Link to="/dashboard/events">Back to Events List</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
