import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Check,
  Edit3,
  Info,
  Loader2,
  Plus,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import {
  eventRegistrationSettingsSchema,
  getRegistrationAvailability,
  ticketCategoryInputSchema,
  type EventDto,
  type TicketCategoryDto,
  type TicketCategoryInput,
} from "@ems/shared";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCreateTicket,
  useDeleteTicket,
  useTickets,
  useUpdateRegistrationSettings,
  useUpdateTicket,
} from "@/hooks/useTickets";
import {
  fromIstDateTimeLocalValue,
  toIstDateTimeLocalValue,
} from "@/lib/date";

interface WizardTicketsStepProps {
  event: EventDto;
  onBack: () => void;
  onNext: () => void;
}

interface SettingsFormValues {
  registrationStart: string;
  registrationEnd: string;
  maxRegistrations: string;
  registrationsClosed: boolean;
}

export function WizardTicketsStep({
  event,
  onBack,
  onNext,
}: WizardTicketsStepProps) {
  const { data: tickets = [], isLoading: ticketsLoading } = useTickets(event.id);
  const createTicketMutation = useCreateTicket(event.id);
  const updateTicketMutation = useUpdateTicket(event.id);
  const deleteTicketMutation = useDeleteTicket(event.id);
  const updateSettingsMutation = useUpdateRegistrationSettings(event.id);

  const [editingTicket, setEditingTicket] = useState<TicketCategoryDto | null>(null);
  const [ticketToDelete, setTicketToDelete] = useState<TicketCategoryDto | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const {
    register: registerTicket,
    handleSubmit: handleCreateSubmit,
    reset: resetTicketForm,
    formState: { errors: ticketErrors },
  } = useForm<TicketCategoryInput>({
    resolver: zodResolver(ticketCategoryInputSchema),
    defaultValues: {
      name: "",
      description: "",
      quantity: 100,
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEditForm,
    formState: { errors: editErrors },
  } = useForm<TicketCategoryInput>({
    resolver: zodResolver(ticketCategoryInputSchema),
  });

  const {
    register: registerSettings,
    handleSubmit: handleSettingsSubmit,
    reset: resetSettingsForm,
  } = useForm<SettingsFormValues>({
    defaultValues: {
      registrationStart: toIstDateTimeLocalValue(event.registrationStart),
      registrationEnd: toIstDateTimeLocalValue(event.registrationEnd),
      maxRegistrations:
        event.maxRegistrations != null ? String(event.maxRegistrations) : "",
      registrationsClosed: event.registrationsClosed,
    },
  });

  useEffect(() => {
    resetSettingsForm({
      registrationStart: toIstDateTimeLocalValue(event.registrationStart),
      registrationEnd: toIstDateTimeLocalValue(event.registrationEnd),
      maxRegistrations:
        event.maxRegistrations != null ? String(event.maxRegistrations) : "",
      registrationsClosed: event.registrationsClosed,
    });
  }, [event, resetSettingsForm]);

  const startEditingTicket = (ticket: TicketCategoryDto) => {
    setEditingTicket(ticket);
    resetEditForm({
      name: ticket.name,
      description: ticket.description,
      quantity: ticket.quantity,
      price: ticket.price ?? 0,
    });
  };

  const onCreateTicket = async (values: TicketCategoryInput) => {
    try {
      await createTicketMutation.mutateAsync(values);
      resetTicketForm({ name: "", description: "", quantity: 100, price: 0 });
    } catch {
      // Error toast handled in hook
    }
  };

  const onUpdateTicket = async (values: TicketCategoryInput) => {
    if (!editingTicket) return;
    try {
      await updateTicketMutation.mutateAsync({
        ticketId: editingTicket.id,
        values,
      });
      setEditingTicket(null);
    } catch {
      // Error toast handled in hook
    }
  };

  const onConfirmDeleteTicket = async () => {
    if (!ticketToDelete) return;
    try {
      await deleteTicketMutation.mutateAsync(ticketToDelete.id);
      setTicketToDelete(null);
    } catch {
      // Error toast handled in hook
    }
  };

  const onSaveSettings = async (rawValues: SettingsFormValues) => {
    setSettingsError(null);

    const payload = {
      registrationStart: rawValues.registrationStart
        ? fromIstDateTimeLocalValue(rawValues.registrationStart)
        : null,
      registrationEnd: rawValues.registrationEnd
        ? fromIstDateTimeLocalValue(rawValues.registrationEnd)
        : null,
      maxRegistrations: rawValues.maxRegistrations.trim()
        ? Number(rawValues.maxRegistrations)
        : null,
      registrationsClosed: rawValues.registrationsClosed,
    };

    const parsed = eventRegistrationSettingsSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setSettingsError(firstIssue?.message || "Invalid registration settings");
      return;
    }

    try {
      await updateSettingsMutation.mutateAsync(parsed.data);
    } catch {
      // Error toast handled in hook
    }
  };

  const availability = getRegistrationAvailability(event, tickets);
  const totalCategoryCapacity = tickets.reduce((sum, t) => sum + t.quantity, 0);

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">
                Step 3 · Tickets & Dates
              </CardTitle>
              <CardDescription>
                Create one or more free ticket tiers with capacity limits. At least one
                ticket category is required before accepting registrations.
              </CardDescription>
            </div>
            {tickets.length > 0 && (
              <Badge variant="secondary" className="tabular-nums">
                {totalCategoryCapacity} total seats
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {ticketsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-slate-50/70 px-6 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-primary">
                <Ticket className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900">
                No ticket categories yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Add a free ticket category below (for example: General Pass, Student
                Pass, or VIP Invite).
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {tickets.map((ticket) => {
                const isEditing = editingTicket?.id === ticket.id;
                const fillPct = Math.min(
                  100,
                  Math.round((ticket.registeredCount / ticket.quantity) * 100)
                );

                if (isEditing) {
                  return (
                    <li
                      key={ticket.id}
                      className="rounded-lg border border-primary/40 bg-accent/30 p-4"
                    >
                      <form
                        onSubmit={handleEditSubmit(onUpdateTicket)}
                        className="space-y-3"
                        noValidate
                      >
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor={`edit-name-${ticket.id}`}>Ticket Name</Label>
                            <Input
                              id={`edit-name-${ticket.id}`}
                              {...registerEdit("name")}
                            />
                            {editErrors.name && (
                              <p className="text-xs text-destructive">
                                {editErrors.name.message}
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`edit-qty-${ticket.id}`}>Quantity</Label>
                            <Input
                              id={`edit-qty-${ticket.id}`}
                              type="number"
                              min={Math.max(1, ticket.registeredCount)}
                              {...registerEdit("quantity")}
                            />
                            {editErrors.quantity && (
                              <p className="text-xs text-destructive">
                                {editErrors.quantity.message}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor={`edit-desc-${ticket.id}`}>
                            Description (optional)
                          </Label>
                          <Input
                            id={`edit-desc-${ticket.id}`}
                            {...registerEdit("description")}
                          />
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor={`edit-price-${ticket.id}`}>Price (INR, 0 = Free)</Label>
                          <Input id={`edit-price-${ticket.id}`} type="number" min={0} max={10000000} step="0.01" {...registerEdit("price")} />
                          {editErrors.price && <p className="text-xs text-destructive">{editErrors.price.message}</p>}
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingTicket(null)}
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={updateTicketMutation.isPending}
                          >
                            {updateTicketMutation.isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            Save
                          </Button>
                        </div>
                      </form>
                    </li>
                  );
                }

                return (
                  <li
                    key={ticket.id}
                    className="flex flex-col gap-3 rounded-lg border bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {ticket.name}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            ticket.remainingSeats === 0
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }
                        >
                          {ticket.remainingSeats === 0
                            ? "Sold Out"
                            : `${ticket.remainingSeats} left`}
                        </Badge>
                        <Badge variant="secondary" className="text-[11px]">
                          {(ticket.price ?? 0) === 0 ? "Free" : `₹${ticket.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}
                        </Badge>
                      </div>
                      {ticket.description && (
                        <p className="text-xs text-slate-500">{ticket.description}</p>
                      )}
                      <div className="flex items-center gap-3 pt-1">
                        <div className="h-1.5 w-36 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-slate-500">
                          {ticket.registeredCount} / {ticket.quantity} claimed
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => startEditingTicket(ticket)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={ticket.registeredCount > 0}
                        onClick={() => setTicketToDelete(ticket)}
                        className="text-destructive hover:bg-red-50 hover:text-destructive"
                        title={
                          ticket.registeredCount > 0
                            ? "Cannot delete a category with registrations"
                            : "Delete ticket category"
                        }
                        aria-label={`Delete ${ticket.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <form
            onSubmit={handleCreateSubmit(onCreateTicket)}
            className="space-y-4 rounded-lg border bg-slate-50/70 p-4"
            noValidate
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Add Ticket Category
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ticket-name">Category Name</Label>
                <Input
                  id="ticket-name"
                  placeholder="General Admission"
                  aria-invalid={Boolean(ticketErrors.name)}
                  {...registerTicket("name")}
                />
                {ticketErrors.name && (
                  <p className="text-xs text-destructive">{ticketErrors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ticket-qty">Seat Quantity</Label>
                <Input
                  id="ticket-qty"
                  type="number"
                  min={1}
                  aria-invalid={Boolean(ticketErrors.quantity)}
                  {...registerTicket("quantity")}
                />
                {ticketErrors.quantity && (
                  <p className="text-xs text-destructive">
                    {ticketErrors.quantity.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ticket-price">Price (INR, 0 = Free)</Label>
                <Input id="ticket-price" type="number" min={0} max={10000000} step="0.01" placeholder="0" {...registerTicket("price")} />
                {ticketErrors.price && <p className="text-xs text-destructive">{ticketErrors.price.message}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="ticket-desc">Description (optional)</Label>
                <Input
                  id="ticket-desc"
                  placeholder="Includes entry to all sessions and lunch."
                  {...registerTicket("description")}
                />
                {ticketErrors.description && (
                  <p className="text-xs text-destructive">
                    {ticketErrors.description.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="outline"
                disabled={createTicketMutation.isPending}
              >
                {createTicketMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add Category
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">Registration Window &amp; Limits</CardTitle>
          <CardDescription>
            Control when registrations open and close (IST) and optionally cap total
            event capacity across all ticket tiers.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <form
            onSubmit={handleSettingsSubmit(onSaveSettings)}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="reg-start">Registration Opens (IST)</Label>
                <Input
                  id="reg-start"
                  type="datetime-local"
                  {...registerSettings("registrationStart")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-end">Registration Closes (IST)</Label>
                <Input
                  id="reg-end"
                  type="datetime-local"
                  {...registerSettings("registrationEnd")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="max-reg">Overall Event Capacity (optional)</Label>
                <Input
                  id="max-reg"
                  type="number"
                  min={1}
                  placeholder="Unlimited (uses ticket totals)"
                  {...registerSettings("maxRegistrations")}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border bg-slate-50/70 px-3.5 py-2.5 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                {...registerSettings("registrationsClosed")}
              />
              <span className="font-medium text-slate-800">
                Manually close registrations
              </span>
              <span className="text-xs text-slate-500">
                (Blocks new public submissions until re-opened)
              </span>
            </label>

            {settingsError && (
              <p className="text-xs font-medium text-destructive">{settingsError}</p>
            )}

            <div className="flex items-start gap-2.5 rounded-lg border bg-slate-50 p-3 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-slate-800">Current Registration Gate</p>
                <p className="mt-0.5">{availability.message}</p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={updateSettingsMutation.isPending}>
                {updateSettingsMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Save Window &amp; Limits
              </Button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
            <Button type="button" variant="outline" onClick={onBack}>
              Back to Media
            </Button>
            <Button type="button" onClick={onNext}>
              Continue to Form
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(ticketToDelete)}
        title="Delete ticket category?"
        description={`Remove "${ticketToDelete?.name ?? ""}" from this event?`}
        confirmLabel="Delete Ticket"
        destructive
        isLoading={deleteTicketMutation.isPending}
        onConfirm={onConfirmDeleteTicket}
        onCancel={() => setTicketToDelete(null)}
      />
    </div>
  );
}
