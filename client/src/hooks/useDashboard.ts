import { useQuery } from "@tanstack/react-query";
import type { ApiResponse, DashboardStatsResponse } from "@ems/shared";
import { api } from "@/lib/api";

export const DASHBOARD_STATS_KEY = ["dashboard", "stats"] as const;

async function fetchDashboardStats(): Promise<DashboardStatsResponse> {
  const { data } = await api.get<ApiResponse<DashboardStatsResponse>>(
    "/dashboard/stats"
  );
  if (!data.success || !data.data) {
    throw new Error(data.error || "Failed to load dashboard stats");
  }
  return data.data;
}

export function useDashboardStats() {
  return useQuery({
    queryKey: DASHBOARD_STATS_KEY,
    queryFn: fetchDashboardStats,
    staleTime: 60 * 1000,
  });
}
