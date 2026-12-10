import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { z } from "zod";
import {
  buildDynamicRegistrationSchema,
  type FormFieldDto,
  type TicketCategoryDto,
} from "@ems/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface DynamicRegistrationFormProps {
  fields: FormFieldDto[];
  ticketCategories?: TicketCategoryDto[];
  mode?: "preview" | "public";
  submitLabel?: string;
  isSubmitting?: boolean;
  onSubmitValues?: (payload: {
    ticketCategoryId?: string;
    quantity: number;
    answers: Record<string, unknown>;
  }) => void | Promise<void>;
}

function buildDefaultValues(
  fields: FormFieldDto[],
  ticketCategories?: TicketCategoryDto[]
): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  if (ticketCategories && ticketCategories.length > 0) {
    const firstAvailable = ticketCategories.find((t) => t.remainingSeats > 0);
    defaults.ticketCategoryId = firstAvailable?.id ?? "";
    defaults.quantity = 1;
  }
  for (const field of fields) {
    defaults[field.id] = field.type === "checkbox" ? [] : "";
  }
  return defaults;
}

export function DynamicRegistrationForm({
  fields,
  ticketCategories,
  mode = "public",
  submitLabel,
  isSubmitting = false,
  onSubmitValues,
}: DynamicRegistrationFormProps) {
  const sortedFields = useMemo(
    () => [...fields].sort((a, b) => a.order - b.order),
    [fields]
  );

  const schema = useMemo(() => {
    const dynamicSchema = buildDynamicRegistrationSchema(sortedFields);
    if (ticketCategories && ticketCategories.length > 0) {
      return dynamicSchema.extend({
        ticketCategoryId: z.string().min(1, "Please select a ticket category"),
        quantity: z.coerce.number().int().min(1).max(10),
      });
    }
    return dynamicSchema;
  }, [sortedFields, ticketCategories]);

  const defaultValues = useMemo(
    () => buildDefaultValues(sortedFields, ticketCategories),
    [sortedFields, ticketCategories]
  );

  const {
    register,
    watch,
    setValue,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const handleFormSubmit = async (values: Record<string, unknown>) => {
    const { ticketCategoryId, quantity, ...answers } = values;
    if (mode === "preview" && !onSubmitValues) {
      toast.success(
        "Preview mode: all form inputs are valid (no registration submitted)."
      );
      return;
    }
    if (onSubmitValues) {
      await onSubmitValues({
        ticketCategoryId:
          typeof ticketCategoryId === "string" ? ticketCategoryId : undefined,
        quantity: typeof quantity === "number" ? quantity : 1,
        answers,
      });
    }
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="space-y-5"
      noValidate
    >
      {ticketCategories && ticketCategories.length > 0 && (
        <div className="space-y-2">
          <Label>
            Ticket Category <span className="text-destructive">*</span>
          </Label>
          <div className="grid gap-2.5">
            {ticketCategories.map((ticket) => {
              const soldOut = ticket.remainingSeats <= 0;
              const selected = watch("ticketCategoryId") === ticket.id;

              return (
                <label
                  key={ticket.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3.5 transition-colors ${
                    soldOut
                      ? "cursor-not-allowed bg-slate-50 opacity-60"
                      : selected
                        ? "border-primary bg-accent/50"
                        : "bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      value={ticket.id}
                      disabled={soldOut}
                      className="mt-1 h-4 w-4 text-primary focus:ring-primary"
                      {...register("ticketCategoryId", {
                        onChange: () => {
                          if (ticket.price <= 0) setValue("quantity", 1);
                        },
                      })}
                    />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {ticket.name}{" "}
                        <span className="ml-1 text-xs font-normal text-slate-500">
                          ({(ticket.price ?? 0) === 0
                            ? "Free"
                            : `₹${ticket.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`})
                        </span>
                      </p>
                      {ticket.description && (
                        <p className="text-xs text-slate-500">
                          {ticket.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium ${
                      soldOut ? "text-destructive" : "text-emerald-700"
                    }`}
                  >
                    {soldOut ? "Sold out" : `${ticket.remainingSeats} left`}
                  </span>
                </label>
              );
            })}
          </div>
          {errors.ticketCategoryId && (
            <p className="text-xs text-destructive">
              {String(errors.ticketCategoryId.message)}
            </p>
          )}
        </div>
      )}

      {ticketCategories?.some((ticket) => ticket.id === watch("ticketCategoryId") && ticket.price > 0) && (() => {
        const selectedTicket = ticketCategories.find((ticket) => ticket.id === watch("ticketCategoryId"))!;
        const maxSeats = Math.min(10, selectedTicket.remainingSeats);
        return (
          <div className="space-y-1.5">
            <Label htmlFor="registration-quantity">Number of seats</Label>
            <select
              id="registration-quantity"
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
              {...register("quantity", { valueAsNumber: true })}
            >
              {Array.from({ length: maxSeats }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>{count} {count === 1 ? "seat" : "seats"} · ₹{(selectedTicket.price * count).toLocaleString("en-IN")}</option>
              ))}
            </select>
            <p className="text-xs text-slate-500">Maximum 10 seats per paid registration.</p>
          </div>
        );
      })()}

      {sortedFields.map((field) => {
        const fieldError = errors[field.id];
        const errorMessage = fieldError?.message
          ? String(fieldError.message)
          : null;

        return (
          <div key={field.id} className="space-y-1.5">
            <Label htmlFor={`reg-field-${field.id}`}>
              {field.label}
              {field.required && <span className="ml-0.5 text-destructive">*</span>}
            </Label>

            {field.type === "textarea" ? (
              <Textarea
                id={`reg-field-${field.id}`}
                rows={3}
                placeholder={field.placeholder}
                aria-invalid={Boolean(errorMessage)}
                {...register(field.id)}
              />
            ) : field.type === "dropdown" ? (
              <select
                id={`reg-field-${field.id}`}
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-invalid={Boolean(errorMessage)}
                {...register(field.id)}
              >
                <option value="">
                  {field.placeholder || `Select ${field.label}`}
                </option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : field.type === "radio" ? (
              <div className="space-y-2 pt-1">
                {field.options.map((opt) => (
                  <label
                    key={opt}
                    className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700"
                  >
                    <input
                      type="radio"
                      value={opt}
                      className="h-4 w-4 text-primary focus:ring-primary"
                      {...register(field.id)}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : field.type === "checkbox" ? (
              <div className="space-y-2 pt-1">
                {field.options.map((opt) => {
                  const currentValues = Array.isArray(watch(field.id))
                    ? (watch(field.id) as string[])
                    : [];
                  const checked = currentValues.includes(opt);

                  return (
                    <label
                      key={opt}
                      className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...currentValues, opt]
                            : currentValues.filter((item) => item !== opt);
                          setValue(field.id, next, { shouldValidate: true });
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <Input
                id={`reg-field-${field.id}`}
                type={
                  field.type === "phone"
                    ? "tel"
                    : field.type === "number"
                      ? "number"
                      : field.type
                }
                placeholder={field.placeholder}
                aria-invalid={Boolean(errorMessage)}
                {...register(field.id)}
              />
            )}

            {errorMessage && (
              <p className="text-xs text-destructive">{errorMessage}</p>
            )}
          </div>
        );
      })}

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitLabel ?? "Complete Registration"}
      </Button>
    </form>
  );
}
