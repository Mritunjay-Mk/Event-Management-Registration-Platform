import { Router, type Request, type Response } from "express";
import type { ApiResponse, HealthStatus } from "@ems/shared";
import { env } from "../config/env.js";
import { getDbState } from "../config/db.js";

const router = Router();

router.get("/", (_req: Request, res: Response<ApiResponse<HealthStatus>>) => {
  res.status(200).json({
    success: true,
    data: {
      status: "ok",
      environment: env.NODE_ENV,
      database: getDbState(),
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
