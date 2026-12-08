import {
  keepPreviousData,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  ApiResponse,
  EventAnalyticsDto,
  EventRegistrationsResponse,
} from "@ems/shared";
import { api, getErrorMessage } from "@/lib/api";

export interface EventRegistrationFilters {
  page: number;
  limit: number;
  search?: string;
  ticketCategoryId?: string;
}

export function eventAnalyticsQueryKey(eventId: string) {
  return ["event", eventId, "analytics"] as const;
}

export function eventRegistrationsQueryKey(
  eventId: string,
  filters: EventRegistrationFilters
) {
  return ["event", eventId, "registrations", filters] as const;
}

export function useEventAnalytics(eventId?: string) {
  return useQuery({
    queryKey: ["event", eventId, "analytics"],
    queryFn: async (): Promise<EventAnalyticsDto> => {
      const { data } = await api.get<
        ApiResponse<{ analytics: EventAnalyticsDto }>
      >(`/events/${eventId}/analytics`);
      if (!data.success || !data.data?.analytics) {
        throw new Error(data.error || "Failed to load event analytics");
      }
      return data.data.analytics;
    },
    enabled: Boolean(eventId),
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useEventRegistrations(
  eventId: string | undefined,
  filters: EventRegistrationFilters
) {
  return useQuery({
    queryKey: ["event", eventId, "registrations", filters],
    queryFn: async (): Promise<EventRegistrationsResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) {
        params.search = filters.search.trim();
      }
      if (filters.ticketCategoryId?.trim()) {
        params.ticketCategoryId = filters.ticketCategoryId.trim();
      }

      const { data } = await api.get<ApiResponse<EventRegistrationsResponse>>(
        `/events/${eventId}/registrations`,
        { params }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load registrations");
      }
      return data.data;
    },
    enabled: Boolean(eventId),
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useExportRegistrationsCsv(eventId: string, slug: string) {
  return useMutation({
    mutationFn: async (filters: {
      search?: string;
      ticketCategoryId?: string;
    }): Promise<void> => {
      const params: Record<string, string> = {};
      if (filters.search?.trim()) {
        params.search = filters.search.trim();
      }
      if (filters.ticketCategoryId?.trim()) {
        params.ticketCategoryId = filters.ticketCategoryId.trim();
      }

      const response = await api.get<Blob>(
        `/events/${eventId}/registrations/export`,
        {
          params,
          responseType: "blob",
        }
      );

      const blob = new Blob([response.data], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slug || "event"}-registrations.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      toast.success("Registrations CSV downloaded");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not export registrations CSV"));
    },
  });
}
