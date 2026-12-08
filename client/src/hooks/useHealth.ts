import { useQuery } from "@tanstack/react-query";
import type { ApiResponse, HealthStatus } from "@ems/shared";
import { api } from "@/lib/api";

async function fetchHealth(): Promise<HealthStatus> {
  const { data } = await api.get<ApiResponse<HealthStatus>>("/health");
  if (!data.success || !data.data) {
    throw new Error(data.error || "Health check failed");
  }
  return data.data;
}

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    staleTime: 60 * 1000,
  });
}
