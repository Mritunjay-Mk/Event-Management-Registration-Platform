import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  AdminEventsResponse,
  AdminOrganizationsResponse,
  AdminOverviewResponse,
  ApiResponse,
} from "@ems/shared";
import { api, getErrorMessage } from "@/lib/api";

export interface AdminOrgFilters {
  page: number;
  limit: number;
  search?: string;
  status?: "all" | "active" | "inactive";
}

export interface AdminEventFilters {
  page: number;
  limit: number;
  search?: string;
  status?: string;
}

export function useAdminOverview() {
  return useQuery({
    queryKey: ["admin", "overview"],
    queryFn: async (): Promise<AdminOverviewResponse> => {
      const { data } = await api.get<
        ApiResponse<{ overview: AdminOverviewResponse }>
      >("/admin/overview");
      if (!data.success || !data.data?.overview) {
        throw new Error(data.error || "Failed to load admin overview");
      }
      return data.data.overview;
    },
    staleTime: 20 * 1000,
  });
}

export function useAdminOrganizations(filters: AdminOrgFilters) {
  return useQuery({
    queryKey: ["admin", "organizations", filters],
    queryFn: async (): Promise<AdminOrganizationsResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.status && filters.status !== "all") {
        params.status = filters.status;
      }

      const { data } = await api.get<ApiResponse<AdminOrganizationsResponse>>(
        "/admin/organizations",
        { params }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load organizations");
      }
      return data.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  });
}

export function useToggleOrganizationStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      isActive,
    }: {
      id: string;
      isActive: boolean;
    }): Promise<{ id: string; isActive: boolean }> => {
      const { data } = await api.patch<
        ApiResponse<{ organization: { id: string; isActive: boolean } }>
      >(`/admin/organizations/${id}/status`, { isActive });
      if (!data.success || !data.data?.organization) {
        throw new Error(data.error || "Failed to update organization status");
      }
      return data.data.organization;
    },
    onSuccess: (org) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "overview"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] }),
      ]);
      toast.success(
        org.isActive
          ? "Organization activated"
          : "Organization deactivated cleanly"
      );
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "Could not update organization status")
      );
    },
  });
}

export function useAdminEvents(filters: AdminEventFilters) {
  return useQuery({
    queryKey: ["admin", "events", filters],
    queryFn: async (): Promise<AdminEventsResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.status && filters.status !== "all") {
        params.status = filters.status;
      }

      const { data } = await api.get<ApiResponse<AdminEventsResponse>>(
        "/admin/events",
        { params }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load platform events");
      }
      return data.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  });
}

export function useModerateAdminEventStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: "published" | "unpublished" | "cancelled";
    }): Promise<{ id: string; status: string }> => {
      const { data } = await api.patch<
        ApiResponse<{ event: { id: string; status: string } }>
      >(`/admin/events/${id}/status`, { status });
      if (!data.success || !data.data?.event) {
        throw new Error(data.error || "Failed to update event status");
      }
      return data.data.event;
    },
    onSuccess: (evt) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "overview"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "events"] }),
      ]);
      toast.success(`Event status updated to "${evt.status}"`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update event status"));
    },
  });
}
