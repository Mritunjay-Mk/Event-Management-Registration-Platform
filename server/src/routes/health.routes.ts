import { Router, type Request, type Response } from "express";
import type { ApiResponse, HealthStatus } from "@ems/shared";
import { getDbState } from "../config/db.js";

const router = Router();

router.get("/", (_req: Request, res: Response<ApiResponse<HealthStatus>>) => {
  const database = getDbState();
  const isReady = database === "connected";
  res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      status: isReady ? "ok" : "unavailable",
      database,
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
