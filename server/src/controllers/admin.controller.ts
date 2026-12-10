import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import type {
  AdminCreateOrganizationInput,
  AdminEventsQuery,
  AdminEventsResponse,
  AdminOrganizationDetailResponse,
  AdminOrganizationItemDto,
  AdminOrganizationsQuery,
  AdminOrganizationsResponse,
  AdminOverviewResponse,
  AdminRegistrationsQuery,
  AdminRegistrationsResponse,
  AdminToggleOrgStatusInput,
  AdminUpdateEventStatusInput,
  AdminUpdateOrganizationInput,
  ApiResponse,
  AuthOrganization,
  LoginInput,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Organization } from "../models/Organization.js";
import { serializeOrganization } from "./auth.controller.js";
import {
  createOrganizationByAdmin,
  deleteEventByAdmin,
  deleteOrganizationByAdmin,
  getOrganizationDetailsForAdmin,
  getPlatformOverview,
  listPlatformEvents,
  listPlatformOrganizations,
  listPlatformRegistrations,
  moderateEventByAdmin,
  updateOrganizationByAdmin,
} from "../services/admin.service.js";
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  signAuthToken,
} from "../utils/jwt.js";

export async function adminLogin(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization; token: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body as LoginInput;

    const org = await Organization.findOne({ email }).select("+passwordHash");
    if (!org) {
      throw new AppError("Invalid email or password", 401);
    }

    const isMatch = await bcrypt.compare(password, org.passwordHash);
    if (!isMatch) {
      throw new AppError("Invalid email or password", 401);
    }

    if (!org.isActive) {
      throw new AppError("Your account has been deactivated", 403);
    }

    if (org.role !== "admin") {
      throw new AppError("Admin access required for Site Manager", 403);
    }

    const token = signAuthToken({
      orgId: org._id.toString(),
      role: org.role,
    });

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    res.status(200).json({
      success: true,
      data: {
        organization: serializeOrganization(org),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminOverview(
  req: Request,
  res: Response<ApiResponse<{ overview: AdminOverviewResponse }>>,
  next: NextFunction
): Promise<void> {
  try {
    const overview = await getPlatformOverview(req.org);
    res.status(200).json({
      success: true,
      data: { overview },
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminOrganizations(
  req: Request,
  res: Response<ApiResponse<AdminOrganizationsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as AdminOrganizationsQuery;
    const data = await listPlatformOrganizations(req.org, query);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminOrganizationDetail(
  req: Request,
  res: Response<ApiResponse<AdminOrganizationDetailResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getOrganizationDetailsForAdmin(req.org, req.params.id);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function createAdminOrganization(
  req: Request,
  res: Response<ApiResponse<{ organization: AdminOrganizationItemDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as AdminCreateOrganizationInput;
    const organization = await createOrganizationByAdmin(req.org, input);
    res.status(201).json({
      success: true,
      data: { organization },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminOrganization(
  req: Request,
  res: Response<ApiResponse<{ organization: AdminOrganizationItemDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    const updates = req.body as AdminUpdateOrganizationInput;
    const organization = await updateOrganizationByAdmin(
      req.org,
      req.params.id,
      updates
    );
    res.status(200).json({
      success: true,
      data: { organization },
    });
  } catch (error) {
    next(error);
  }
}

export async function toggleOrganizationStatus(
  req: Request,
  res: Response<
    ApiResponse<{ organization: { id: string; isActive: boolean } }>
  >,
  next: NextFunction
): Promise<void> {
  try {
    const { isActive } = req.body as AdminToggleOrgStatusInput;
    const updated = await updateOrganizationByAdmin(req.org, req.params.id, {
      isActive,
    });
    res.status(200).json({
      success: true,
      data: {
        organization: {
          id: updated.id,
          isActive: updated.isActive,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteAdminOrganization(
  req: Request,
  res: Response<
    ApiResponse<{
      deleted: {
        id: string;
        name: string;
        email: string;
        deletedEventsCount: number;
      };
    }>
  >,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await deleteOrganizationByAdmin(req.org, req.params.id);
    res.status(200).json({
      success: true,
      data: { deleted },
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminEvents(
  req: Request,
  res: Response<ApiResponse<AdminEventsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as AdminEventsQuery;
    const data = await listPlatformEvents(req.org, query);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function moderateAdminEventStatus(
  req: Request,
  res: Response<
    ApiResponse<{
      event: {
        id: string;
        name: string;
        status: string;
        registrationsClosed: boolean;
      };
    }>
  >,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as AdminUpdateEventStatusInput;
    const event = await moderateEventByAdmin(req.org, req.params.id, input);
    res.status(200).json({
      success: true,
      data: { event },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteAdminEvent(
  req: Request,
  res: Response<ApiResponse<{ deleted: { id: string; name: string } }>>,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await deleteEventByAdmin(req.org, req.params.id);
    res.status(200).json({
      success: true,
      data: { deleted },
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminRegistrations(
  req: Request,
  res: Response<ApiResponse<AdminRegistrationsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as AdminRegistrationsQuery;
    const data = await listPlatformRegistrations(req.org, query);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}
