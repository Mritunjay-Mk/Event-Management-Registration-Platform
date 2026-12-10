import { z } from "zod";
import type { EventStatus } from "./event.schema.js";

export interface TicketCategoryDto {
  id: string;
  eventId: string;
  name: string;
  description: string;
  price: number;
  quantity: number;
  registeredCount: number;
  remainingSeats: number;
  createdAt: string;
  updatedAt: string;
}

export const ticketCategoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ticket name must be at least 2 characters")
    .max(80, "Ticket name is too long"),
  description: z
    .string()
    .trim()
    .max(300, "Description must be 300 characters or less")
    .optional()
    .default(""),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(100000, "Quantity cannot exceed 100,000"),
  price: z.coerce.number().min(0).max(10000000).default(0),
});

export const updateTicketCategorySchema = ticketCategoryInputSchema.partial();

export const eventRegistrationSettingsSchema = z
  .object({
    registrationStart: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    registrationEnd: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    maxRegistrations: z
      .union([
        z.coerce.number().int("Must be a whole number").min(1, "Must be at least 1"),
        z.literal(""),
        z.null(),
      ])
      .optional()
      .transform((val) => (val === "" || val === undefined ? null : val)),
    registrationsClosed: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.registrationStart && Number.isNaN(Date.parse(data.registrationStart))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["registrationStart"],
        message: "Enter a valid start date and time",
      });
    }
    if (data.registrationEnd && Number.isNaN(Date.parse(data.registrationEnd))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["registrationEnd"],
        message: "Enter a valid end date and time",
      });
    }
    if (
      data.registrationStart &&
      data.registrationEnd &&
      !Number.isNaN(Date.parse(data.registrationStart)) &&
      !Number.isNaN(Date.parse(data.registrationEnd)) &&
      new Date(data.registrationEnd) <= new Date(data.registrationStart)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["registrationEnd"],
        message: "Registration end must be after registration start",
      });
    }
  });

export type TicketCategoryInput = z.infer<typeof ticketCategoryInputSchema>;
export type UpdateTicketCategoryInput = z.infer<typeof updateTicketCategorySchema>;
export type EventRegistrationSettingsInput = z.infer<
  typeof eventRegistrationSettingsSchema
>;

export type RegistrationBlockReason =
  | "cancelled"
  | "draft"
  | "unpublished"
  | "closed"
  | "not_started"
  | "ended"
  | "no_tickets"
  | "sold_out"
  | "max_reached";

export interface RegistrationAvailability {
  isOpen: boolean;
  reason: RegistrationBlockReason | null;
  message: string;
  totalRegistered: number;
  totalSeatsRemaining: number | null;
}

export interface PublicEventResponse<TEvent> {
  event: TEvent;
  tickets: TicketCategoryDto[];
  availability: RegistrationAvailability;
}

export const publicEventSearchQuerySchema = z.object({
  query: z.string().trim().max(100).optional().default(""),
});

export interface PublicEventSearchItemDto {
  slug: string;
  name: string;
  category: string;
  date: string | null;
  tickets: TicketCategoryDto[];
  availability: RegistrationAvailability;
}

export type PublicEventSearchQuery = z.infer<typeof publicEventSearchQuerySchema>;

export function getRegistrationAvailability(
  event: {
    status: EventStatus;
    registrationsClosed: boolean;
    registrationStart: string | Date | null;
    registrationEnd: string | Date | null;
    maxRegistrations: number | null;
  },
  tickets: Array<{ quantity: number; registeredCount: number }>,
  now = new Date()
): RegistrationAvailability {
  const totalRegistered = tickets.reduce((sum, t) => sum + t.registeredCount, 0);
  const categorySeatsRemaining = tickets.reduce(
    (sum, t) => sum + Math.max(0, t.quantity - t.registeredCount),
    0
  );

  const eventCapRemaining =
    event.maxRegistrations != null
      ? Math.max(0, event.maxRegistrations - totalRegistered)
      : null;

  const totalSeatsRemaining =
    eventCapRemaining !== null
      ? Math.min(categorySeatsRemaining, eventCapRemaining)
      : tickets.length > 0
        ? categorySeatsRemaining
        : null;

  if (event.status === "cancelled") {
    return {
      isOpen: false,
      reason: "cancelled",
      message: "This event has been cancelled.",
      totalRegistered,
      totalSeatsRemaining: 0,
    };
  }

  if (event.status !== "published") {
    return {
      isOpen: false,
      reason: event.status === "draft" ? "draft" : "unpublished",
      message: "Registrations are unavailable because this event is not published.",
      totalRegistered,
      totalSeatsRemaining,
    };
  }

  if (event.registrationsClosed) {
    return {
      isOpen: false,
      reason: "closed",
      message: "Registrations are currently closed by the organizer.",
      totalRegistered,
      totalSeatsRemaining,
    };
  }

  if (event.registrationStart && now < new Date(event.registrationStart)) {
    return {
      isOpen: false,
      reason: "not_started",
      message: "Registrations have not opened yet.",
      totalRegistered,
      totalSeatsRemaining,
    };
  }

  if (event.registrationEnd && now > new Date(event.registrationEnd)) {
    return {
      isOpen: false,
      reason: "ended",
      message: "Registrations for this event have ended.",
      totalRegistered,
      totalSeatsRemaining: 0,
    };
  }

  if (tickets.length === 0) {
    return {
      isOpen: false,
      reason: "no_tickets",
      message: "No ticket categories are configured yet.",
      totalRegistered,
      totalSeatsRemaining: 0,
    };
  }

  if (event.maxRegistrations != null && totalRegistered >= event.maxRegistrations) {
    return {
      isOpen: false,
      reason: "max_reached",
      message: "This event has reached its maximum registration capacity.",
      totalRegistered,
      totalSeatsRemaining: 0,
    };
  }

  if (categorySeatsRemaining <= 0) {
    return {
      isOpen: false,
      reason: "sold_out",
      message: "All ticket categories are sold out.",
      totalRegistered,
      totalSeatsRemaining: 0,
    };
  }

  return {
    isOpen: true,
    reason: null,
    message: "Registrations are open.",
    totalRegistered,
    totalSeatsRemaining,
  };
}
