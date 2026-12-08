import { Router } from "express";
import { eventBasicDetailsSchema, updateEventSchema } from "@ems/shared";
import {
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent,
  uploadEventMedia,
} from "../controllers/event.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { uploadSingleImage } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.use(requireAuth);

router.get("/", listEvents);
router.post("/", validate(eventBasicDetailsSchema), createEvent);
router.get("/:id", getEventById);
router.patch("/:id", validate(updateEventSchema), updateEvent);
router.post("/:id/media", uploadSingleImage("image"), uploadEventMedia);
router.delete("/:id", deleteEvent);

export default router;
