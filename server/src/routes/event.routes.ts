import { Router } from "express";
import {
  eventBasicDetailsSchema,
  eventRegistrationSettingsSchema,
  eventRegistrationsQuerySchema,
  eventsQuerySchema,
  eventStatusActionSchema,
  ticketCategoryInputSchema,
  updateEventSchema,
  updateFormFieldsSchema,
  updateLandingPageSchema,
  updateTicketCategorySchema,
} from "@ems/shared";
import {
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent,
  updateEventFormFields,
  updateEventLandingPage,
  updateEventStatus,
  uploadEventMedia,
} from "../controllers/event.controller.js";
import {
  createTicket,
  deleteTicket,
  listTickets,
  updateRegistrationSettings,
  updateTicket,
} from "../controllers/ticket.controller.js";
import {
  exportEventRegistrationsCsv,
  getEventAnalytics,
  listEventRegistrations,
} from "../controllers/registration.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { uploadSingleImage } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.use(requireAuth);

router.get("/", validate(eventsQuerySchema, "query"), listEvents);
router.post("/", validate(eventBasicDetailsSchema), createEvent);
router.get("/:id", getEventById);
router.patch("/:id", validate(updateEventSchema), updateEvent);
router.post("/:id/media", uploadSingleImage("image"), uploadEventMedia);
router.delete("/:id", deleteEvent);

router.get("/:id/tickets", listTickets);
router.post("/:id/tickets", validate(ticketCategoryInputSchema), createTicket);
router.patch(
  "/:id/tickets/:ticketId",
  validate(updateTicketCategorySchema),
  updateTicket
);
router.delete("/:id/tickets/:ticketId", deleteTicket);
router.patch(
  "/:id/registration-settings",
  validate(eventRegistrationSettingsSchema),
  updateRegistrationSettings
);
router.patch(
  "/:id/form-fields",
  validate(updateFormFieldsSchema),
  updateEventFormFields
);
router.patch(
  "/:id/landing-page",
  validate(updateLandingPageSchema),
  updateEventLandingPage
);
router.patch(
  "/:id/status",
  validate(eventStatusActionSchema),
  updateEventStatus
);

router.get("/:id/analytics", getEventAnalytics);
router.get(
  "/:id/registrations",
  validate(eventRegistrationsQuerySchema, "query"),
  listEventRegistrations
);
router.get(
  "/:id/registrations/export",
  validate(eventRegistrationsQuerySchema, "query"),
  exportEventRegistrationsCsv
);

export default router;
