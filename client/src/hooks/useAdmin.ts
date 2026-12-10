import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  AdminCreateOrganizationInput,
  AdminEventsResponse,
  AdminOrganizationDetailResponse,
  AdminOrganizationItemDto,
  AdminOrganizationsResponse,
  AdminOverviewResponse,
  AdminRegistrationsResponse,
  AdminUpdateOrganizationInput,
  ApiResponse,
  AuthOrganization,
  LoginInput,
} from "@ems/shared";
import { AUTH_QUERY_KEY } from "@/hooks/useAuth";
import { api, getErrorMessage, setStoredAuthToken } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

export interface AdminOrgFilters {
  page: number;
  limit: number;
  search?: string;
  status?: "all" | "active" | "inactive";
  role?: "all" | "org" | "admin";
}

export interface AdminEventFilters {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  orgId?: string;
}

export interface AdminRegistrationFilters {
  page: number;
  limit: number;
  search?: string;
  orgId?: string;
  eventId?: string;
}

export function useAdminLogin() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: async (credentials: LoginInput): Promise<AuthOrganization> => {
      const { data } = await api.post<
        ApiResponse<{ organization: AuthOrganization; token?: string }>
      >("/admin/login", credentials);
      if (!data.success || !data.data?.organization) {
        throw new Error(data.error || "Admin login failed");
      }
      setStoredAuthToken(data.data.token);
      return data.data.organization;
    },
    onSuccess: (organization) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, organization);
      setUser(organization);
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(`Signed in to Site Manager as ${organization.name}`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Invalid admin credentials"));
    },
  });
}

export function useAdminOverview(enabled = true) {
  return useQuery({
    queryKey: ["admin", "overview"],
    enabled,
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

export function useAdminOrganizations(filters: AdminOrgFilters, enabled = true) {
  return useQuery({
    queryKey: ["admin", "organizations", filters],
    enabled,
    queryFn: async (): Promise<AdminOrganizationsResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.status && filters.status !== "all") {
        params.status = filters.status;
      }
      if (filters.role && filters.role !== "all") {
        params.role = filters.role;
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

export function useAdminOrganizationDetail(id: string | null) {
  return useQuery({
    queryKey: ["admin", "organization", id],
    enabled: Boolean(id),
    queryFn: async (): Promise<AdminOrganizationDetailResponse> => {
      const { data } = await api.get<ApiResponse<AdminOrganizationDetailResponse>>(
        `/admin/organizations/${id}`
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load organization details");
      }
      return data.data;
    },
  });
}

export function useCreateAdminOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: AdminCreateOrganizationInput
    ): Promise<AdminOrganizationItemDto> => {
      const { data } = await api.post<
        ApiResponse<{ organization: AdminOrganizationItemDto }>
      >("/admin/organizations", input);
      if (!data.success || !data.data?.organization) {
        throw new Error(data.error || "Failed to create organization");
      }
      return data.data.organization;
    },
    onSuccess: (org) => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(`Created organization "${org.name}"`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not create organization"));
    },
  });
}

export function useUpdateAdminOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: string;
      updates: AdminUpdateOrganizationInput;
    }): Promise<AdminOrganizationItemDto> => {
      const { data } = await api.patch<
        ApiResponse<{ organization: AdminOrganizationItemDto }>
      >(`/admin/organizations/${id}`, updates);
      if (!data.success || !data.data?.organization) {
        throw new Error(data.error || "Failed to update organization");
      }
      return data.data.organization;
    },
    onSuccess: (org) => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(`Updated "${org.name}"`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update organization"));
    },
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
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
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

export function useDeleteAdminOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      id: string
    ): Promise<{ id: string; name: string; email: string; deletedEventsCount: number }> => {
      const { data } = await api.delete<
        ApiResponse<{
          deleted: {
            id: string;
            name: string;
            email: string;
            deletedEventsCount: number;
          };
        }>
      >(`/admin/organizations/${id}`);
      if (!data.success || !data.data?.deleted) {
        throw new Error(data.error || "Failed to delete organization");
      }
      return data.data.deleted;
    },
    onSuccess: (deleted) => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(
        `Deleted "${deleted.name}" (${deleted.deletedEventsCount} event${deleted.deletedEventsCount === 1 ? "" : "s"} removed)`
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete organization"));
    },
  });
}

export function useAdminEvents(filters: AdminEventFilters, enabled = true) {
  return useQuery({
    queryKey: ["admin", "events", filters],
    enabled,
    queryFn: async (): Promise<AdminEventsResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.status && filters.status !== "all") {
        params.status = filters.status;
      }
      if (filters.orgId?.trim()) {
        params.orgId = filters.orgId.trim();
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
      registrationsClosed,
    }: {
      id: string;
      status: "draft" | "published" | "unpublished" | "cancelled";
      registrationsClosed?: boolean;
    }): Promise<{ id: string; name: string; status: string; registrationsClosed: boolean }> => {
      const { data } = await api.patch<
        ApiResponse<{
          event: {
            id: string;
            name: string;
            status: string;
            registrationsClosed: boolean;
          };
        }>
      >(`/admin/events/${id}/status`, { status, registrationsClosed });
      if (!data.success || !data.data?.event) {
        throw new Error(data.error || "Failed to update event status");
      }
      return data.data.event;
    },
    onSuccess: (evt) => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(`Event "${evt.name}" updated to "${evt.status}"`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update event status"));
    },
  });
}

export function useDeleteAdminEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<{ id: string; name: string }> => {
      const { data } = await api.delete<
        ApiResponse<{ deleted: { id: string; name: string } }>
      >(`/admin/events/${id}`);
      if (!data.success || !data.data?.deleted) {
        throw new Error(data.error || "Failed to delete event");
      }
      return data.data.deleted;
    },
    onSuccess: (deleted) => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(`Deleted event "${deleted.name}"`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete event"));
    },
  });
}

export function useAdminRegistrations(
  filters: AdminRegistrationFilters,
  enabled = true
) {
  return useQuery({
    queryKey: ["admin", "registrations", filters],
    enabled,
    queryFn: async (): Promise<AdminRegistrationsResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.orgId?.trim()) params.orgId = filters.orgId.trim();
      if (filters.eventId?.trim()) params.eventId = filters.eventId.trim();

      const { data } = await api.get<ApiResponse<AdminRegistrationsResponse>>(
        "/admin/registrations",
        { params }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load registrations");
      }
      return data.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  });
}
