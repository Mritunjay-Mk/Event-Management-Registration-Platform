import { Router } from "express";
import {
  addContactNoteSchema,
  contactsQuerySchema,
  createContactSchema,
  updateContactSchema,
} from "@ems/shared";
import {
  addContactNote,
  createContact,
  deleteContact,
  deleteContactNote,
  exportContactsCsv,
  getContactById,
  listContacts,
  updateContact,
} from "../controllers/contact.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.use(requireAuth);

router.get("/", validate(contactsQuerySchema, "query"), listContacts);
router.get(
  "/export",
  validate(contactsQuerySchema, "query"),
  exportContactsCsv
);
router.post("/", validate(createContactSchema), createContact);
router.get("/:id", getContactById);
router.patch("/:id", validate(updateContactSchema), updateContact);
router.delete("/:id", deleteContact);
router.post("/:id/notes", validate(addContactNoteSchema), addContactNote);
router.delete("/:id/notes/:noteId", deleteContactNote);

export default router;
