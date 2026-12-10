import { z } from "zod";
import { otpCodeSchema } from "./auth.schema.js";
import type { EventMode, EventOrganizerDto } from "./event.schema.js";

export const publicSendRegistrationOtpBodySchema = z.object({
  ticketCategoryId: z.string().trim().min(1, "Please select a ticket category"),
  quantity: z.coerce.number().int().min(1).max(10).default(1),
  answers: z.record(z.unknown()).default({}),
});

export const publicRegisterBodySchema = publicSendRegistrationOtpBodySchema.extend({
  otp: otpCodeSchema,
  razorpayOrderId: z.string().optional(),
  razorpayPaymentId: z.string().optional(),
  razorpaySignature: z.string().optional(),
});

export const publicCreatePaymentOrderSchema = publicSendRegistrationOtpBodySchema.extend({
  otp: otpCodeSchema,
  idempotencyKey: z.string().uuid(),
});
export type PublicCreatePaymentOrderInput = z.infer<typeof publicCreatePaymentOrderSchema>;

export type PublicSendRegistrationOtpBodyInput = z.infer<
  typeof publicSendRegistrationOtpBodySchema
>;
export type PublicRegisterBodyInput = z.infer<typeof publicRegisterBodySchema>;

export interface RegistrationConfirmationDto {
  registrationId: string;
  name: string;
  email: string;
  phone: string;
  ticketCategoryName: string;
  quantity: number;
  createdAt: string;
  event: {
    id: string;
    name: string;
    slug: string;
    date: string | null;
    startTime: string;
    endTime: string;
    mode: EventMode;
    venue: string;
    onlineLink: string;
    bannerUrl: string;
    logoUrl: string;
    organizer: EventOrganizerDto;
  };
}

export const eventRegistrationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  ticketCategoryId: z.string().trim().optional().default(""),
});

export type EventRegistrationsQuery = z.infer<typeof eventRegistrationsQuerySchema>;

export interface EventRegistrationItemDto {
  id: string;
  registrationId: string;
  ticketCategoryId: string;
  ticketCategoryName: string;
  quantity: number;
  name: string;
  email: string;
  phone: string;
  contactId: string | null;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface EventRegistrationsResponse {
  registrations: EventRegistrationItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface EventTicketBreakdownItem {
  id: string;
  name: string;
  quantity: number;
  registeredCount: number;
  remainingSeats: number;
  fillPercent: number;
}

export interface EventDailyRegistrationPoint {
  date: string;
  count: number;
}

export interface EventAnalyticsDto {
  totalRegistrations: number;
  totalCapacity: number;
  remainingSeats: number;
  fillRatePercent: number;
  todayRegistrations: number;
  uniqueTicketTiers: number;
  ticketBreakdown: EventTicketBreakdownItem[];
  dailyTrend: EventDailyRegistrationPoint[];
}
