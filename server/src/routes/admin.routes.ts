import { Router } from "express";
import {
  adminCreateOrganizationSchema,
  adminEventsQuerySchema,
  adminOrganizationsQuerySchema,
  adminRegistrationsQuerySchema,
  adminToggleOrgStatusSchema,
  adminUpdateEventStatusSchema,
  adminUpdateOrganizationSchema,
  loginSchema,
} from "@ems/shared";
import {
  adminLogin,
  createAdminOrganization,
  deleteAdminEvent,
  deleteAdminOrganization,
  getAdminOrganizationDetail,
  getAdminOverview,
  listAdminEvents,
  listAdminOrganizations,
  listAdminRegistrations,
  moderateAdminEventStatus,
  toggleOrganizationStatus,
  updateAdminOrganization,
} from "../controllers/admin.controller.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.post("/login", authRateLimiter, validate(loginSchema), adminLogin);

router.use(requireAuth, requireAdmin);

router.get("/overview", getAdminOverview);
router.get(
  "/organizations",
  validate(adminOrganizationsQuerySchema, "query"),
  listAdminOrganizations
);
router.get("/organizations/:id", getAdminOrganizationDetail);
router.post(
  "/organizations",
  validate(adminCreateOrganizationSchema),
  createAdminOrganization
);
router.patch(
  "/organizations/:id",
  validate(adminUpdateOrganizationSchema),
  updateAdminOrganization
);
router.patch(
  "/organizations/:id/status",
  validate(adminToggleOrgStatusSchema),
  toggleOrganizationStatus
);
router.delete("/organizations/:id", deleteAdminOrganization);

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
router.delete("/events/:id", deleteAdminEvent);

router.get(
  "/registrations",
  validate(adminRegistrationsQuerySchema, "query"),
  listAdminRegistrations
);

export default router;
