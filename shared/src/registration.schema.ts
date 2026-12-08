import { z } from "zod";
import type { EventMode, EventOrganizerDto } from "./event.schema.js";

export const publicRegisterBodySchema = z.object({
  ticketCategoryId: z.string().trim().min(1, "Please select a ticket category"),
  answers: z.record(z.unknown()).default({}),
});

export type PublicRegisterBodyInput = z.infer<typeof publicRegisterBodySchema>;

export interface RegistrationConfirmationDto {
  registrationId: string;
  name: string;
  email: string;
  phone: string;
  ticketCategoryName: string;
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
