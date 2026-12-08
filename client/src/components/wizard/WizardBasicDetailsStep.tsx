import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import {
  EVENT_CATEGORIES,
  eventBasicDetailsSchema,
  type EventBasicDetailsInput,
  type EventDto,
} from "@ems/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/stores/authStore";
import { useWizardStore } from "@/stores/wizardStore";

interface WizardBasicDetailsStepProps {
  event?: EventDto;
  isSubmitting: boolean;
  onSubmitValues: (values: EventBasicDetailsInput) => Promise<void>;
}

function formatDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

export function WizardBasicDetailsStep({
  event,
  isSubmitting,
  onSubmitValues,
}: WizardBasicDetailsStepProps) {
  const user = useAuthStore((state) => state.user);
  const { basicDraft, setBasicDraft } = useWizardStore();

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EventBasicDetailsInput>({
    resolver: zodResolver(eventBasicDetailsSchema),
    defaultValues: {
      name: event?.name ?? basicDraft?.name ?? "",
      description: event?.description ?? basicDraft?.description ?? "",
      category: event?.category ?? basicDraft?.category ?? EVENT_CATEGORIES[0],
      date: event?.date
        ? formatDateInputValue(event.date)
        : (basicDraft?.date ?? ""),
      startTime: event?.startTime ?? basicDraft?.startTime ?? "10:00",
      endTime: event?.endTime ?? basicDraft?.endTime ?? "17:00",
      mode: event?.mode ?? basicDraft?.mode ?? "offline",
      venue: event?.venue ?? basicDraft?.venue ?? "",
      onlineLink: event?.onlineLink ?? basicDraft?.onlineLink ?? "",
      organizer: {
        name:
          event?.organizer?.name ??
          basicDraft?.organizer?.name ??
          user?.name ??
          "",
        email:
          event?.organizer?.email ??
          basicDraft?.organizer?.email ??
          user?.email ??
          "",
        phone:
          event?.organizer?.phone ??
          basicDraft?.organizer?.phone ??
          user?.phone ??
          "",
      },
      contactInfo: event?.contactInfo ?? basicDraft?.contactInfo ?? "",
    },
  });

  useEffect(() => {
    if (!event) return;
    reset({
      name: event.name,
      description: event.description,
      category: event.category || EVENT_CATEGORIES[0],
      date: formatDateInputValue(event.date),
      startTime: event.startTime || "10:00",
      endTime: event.endTime || "17:00",
      mode: event.mode,
      venue: event.venue,
      onlineLink: event.onlineLink,
      organizer: {
        name: event.organizer?.name || user?.name || "",
        email: event.organizer?.email || user?.email || "",
        phone: event.organizer?.phone || user?.phone || "",
      },
      contactInfo: event.contactInfo,
    });
  }, [event, reset, user]);

  useEffect(() => {
    if (event) return;
    const subscription = watch((values) => {
      setBasicDraft(values as Partial<EventBasicDetailsInput>);
    });
    return () => subscription.unsubscribe();
  }, [event, watch, setBasicDraft]);

  const mode = watch("mode");

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg">Step 1 · Basic Event Details</CardTitle>
        <CardDescription>
          Enter core information about your event. Saving creates a draft so you can
          resume anytime.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmitValues)} className="space-y-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="event-name">Event Name</Label>
              <Input
                id="event-name"
                placeholder="Annual Developer Summit 2026"
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="event-category">Category</Label>
              <select
                id="event-category"
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                {...register("category")}
              >
                {EVENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="text-xs text-destructive">{errors.category.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Event Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["offline", "online"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setValue("mode", option, { shouldValidate: true })}
                    className={`h-9 rounded-md border text-sm font-medium capitalize transition-colors ${
                      mode === option
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-input bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="event-date">Event Date (IST)</Label>
              <Input
                id="event-date"
                type="date"
                aria-invalid={Boolean(errors.date)}
                {...register("date")}
              />
              {errors.date && (
                <p className="text-xs text-destructive">{errors.date.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="start-time">Start Time</Label>
              <Input
                id="start-time"
                type="time"
                aria-invalid={Boolean(errors.startTime)}
                {...register("startTime")}
              />
              {errors.startTime && (
                <p className="text-xs text-destructive">{errors.startTime.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="end-time">End Time</Label>
              <Input
                id="end-time"
                type="time"
                aria-invalid={Boolean(errors.endTime)}
                {...register("endTime")}
              />
              {errors.endTime && (
                <p className="text-xs text-destructive">{errors.endTime.message}</p>
              )}
            </div>
          </div>

          {mode === "offline" ? (
            <div className="space-y-1.5">
              <Label htmlFor="event-venue">Venue Address</Label>
              <Input
                id="event-venue"
                placeholder="Auditorium Hall A, Bengaluru"
                aria-invalid={Boolean(errors.venue)}
                {...register("venue")}
              />
              {errors.venue && (
                <p className="text-xs text-destructive">{errors.venue.message}</p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="online-link">Meeting / Stream Link (optional)</Label>
              <Input
                id="online-link"
                type="url"
                placeholder="https://meet.google.com/abc-defg-hij"
                aria-invalid={Boolean(errors.onlineLink)}
                {...register("onlineLink")}
              />
              {errors.onlineLink && (
                <p className="text-xs text-destructive">{errors.onlineLink.message}</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="event-description">Event Description</Label>
            <Textarea
              id="event-description"
              rows={4}
              placeholder="Describe what attendees can expect, key takeaways, and schedule overview..."
              aria-invalid={Boolean(errors.description)}
              {...register("description")}
            />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          <div className="space-y-4 rounded-lg border bg-slate-50/70 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Organizer Contact Details
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="org-name">Organizer Name</Label>
                <Input
                  id="org-name"
                  aria-invalid={Boolean(errors.organizer?.name)}
                  {...register("organizer.name")}
                />
                {errors.organizer?.name && (
                  <p className="text-xs text-destructive">
                    {errors.organizer.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-email">Organizer Email</Label>
                <Input
                  id="org-email"
                  type="email"
                  aria-invalid={Boolean(errors.organizer?.email)}
                  {...register("organizer.email")}
                />
                {errors.organizer?.email && (
                  <p className="text-xs text-destructive">
                    {errors.organizer.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-phone">Organizer Phone</Label>
                <Input
                  id="org-phone"
                  type="tel"
                  aria-invalid={Boolean(errors.organizer?.phone)}
                  {...register("organizer.phone")}
                />
                {errors.organizer?.phone && (
                  <p className="text-xs text-destructive">
                    {errors.organizer.phone.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contact-info">Additional Contact Info (optional)</Label>
              <Input
                id="contact-info"
                placeholder="Support desk hours, Discord link, or alternate contact..."
                aria-invalid={Boolean(errors.contactInfo)}
                {...register("contactInfo")}
              />
              {errors.contactInfo && (
                <p className="text-xs text-destructive">{errors.contactInfo.message}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {event ? "Save & Continue to Media" : "Save Draft & Continue"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
