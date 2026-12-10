import { z } from "zod";

export * from "./admin.schema.js";
export * from "./auth.schema.js";
export * from "./crm.schema.js";
export * from "./campaign.schema.js";
export * from "./chatbot.schema.js";
export * from "./dashboard.schema.js";
export * from "./event.schema.js";
export * from "./form.schema.js";
export * from "./landing.schema.js";
export * from "./registration.schema.js";
export * from "./ticket.schema.js";

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  details?: unknown;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface HealthStatus {
  status: "ok";
  environment: string;
  database: "connected" | "disconnected" | "connecting" | "disconnecting";
  timestamp: string;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export function getOptimizedImageUrl(url: string, width = 800): string {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  const marker = "/upload/";
  const idx = url.indexOf(marker);
  if (idx === -1) return url;
  const prefix = url.slice(0, idx + marker.length);
  const rest = url.slice(idx + marker.length);
  if (rest.startsWith("f_auto")) return url;
  return `${prefix}f_auto,q_auto,w_${width}/${rest}`;
}
