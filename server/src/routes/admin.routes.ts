import { Router } from "express";
import {
  adminEventsQuerySchema,
  adminOrganizationsQuerySchema,
  adminToggleOrgStatusSchema,
  adminUpdateEventStatusSchema,
} from "@ems/shared";
import {
  getAdminOverview,
  listAdminEvents,
  listAdminOrganizations,
  moderateAdminEventStatus,
  toggleOrganizationStatus,
} from "../controllers/admin.controller.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/overview", getAdminOverview);
router.get(
  "/organizations",
  validate(adminOrganizationsQuerySchema, "query"),
  listAdminOrganizations
);
router.patch(
  "/organizations/:id/status",
  validate(adminToggleOrgStatusSchema),
  toggleOrganizationStatus
);
router.get(
  "/events",
  validate(adminEventsQuerySchema, "query"),
  listAdminEvents
);
router.patch(
  "/events/:id/status",
  validate(adminUpdateEventStatusSchema),
  moderateAdminEventStatus
);

export default router;
