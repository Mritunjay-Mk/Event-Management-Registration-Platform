import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  ApiResponse,
  EventBasicDetailsInput,
  EventDto,
  EventsListResponse,
  EventStatusAction,
  FormFieldDto,
  TicketCategoryDto,
  UpdateEventInput,
  UpdateLandingPageInput,
} from "@ems/shared";
import { DASHBOARD_STATS_KEY } from "@/hooks/useDashboard";
import { api, getErrorMessage } from "@/lib/api";

export interface EventFilters {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}

export function eventQueryKey(id: string) {
  return ["event", id] as const;
}

export function useEvents(filters: EventFilters = {}) {
  return useQuery({
    queryKey: ["events", filters],
    queryFn: async (): Promise<EventsListResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page ?? 1,
        limit: filters.limit ?? 9,
      };
      if (filters.status && filters.status !== "all") params.status = filters.status;
      if (filters.search?.trim()) params.search = filters.search.trim();

      const { data } = await api.get<ApiResponse<EventsListResponse>>(
        "/events",
        { params }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to fetch events");
      }
      return data.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useEvent(id?: string) {
  return useQuery({
    queryKey: ["event", id],
    queryFn: async (): Promise<EventDto> => {
      const { data } = await api.get<ApiResponse<{ event: EventDto }>>(
        `/events/${id}`
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to fetch event");
      }
      return data.data.event;
    },
    enabled: Boolean(id),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useEventWithTickets(id?: string) {
  return useQuery({
    queryKey: ["eventPreview", id],
    queryFn: async (): Promise<{
      event: EventDto;
      tickets: TicketCategoryDto[];
    }> => {
      const [eventRes, ticketsRes] = await api.all([
        api.get<ApiResponse<{ event: EventDto }>>(`/events/${id}`),
        api.get<ApiResponse<{ tickets: TicketCategoryDto[] }>>(
          `/events/${id}/tickets`
        ),
      ]);

      if (!eventRes.data.success || !eventRes.data.data?.event) {
        throw new Error(eventRes.data.error || "Failed to fetch event");
      }

      if (!ticketsRes.data.success || !ticketsRes.data.data) {
        throw new Error(
          ticketsRes.data.error || "Failed to fetch ticket categories"
        );
      }

      return {
        event: eventRes.data.data.event,
        tickets: ticketsRes.data.data.tickets,
      };
    },
    enabled: Boolean(id),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useCreateEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: EventBasicDetailsInput): Promise<EventDto> => {
      const { data } = await api.post<ApiResponse<{ event: EventDto }>>(
        "/events",
        values
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to create event");
      }
      return data.data.event;
    },
    onSuccess: (event) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
      toast.success("Draft event saved");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not create event"));
    },
  });
}

export function useUpdateEvent(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: UpdateEventInput): Promise<EventDto> => {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(
        `/events/${id}`,
        values
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to update event");
      }
      return data.data.event;
    },
    onSuccess: (event) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", event.id] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
      toast.success("Event details saved");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update event"));
    },
  });
}

export function useUploadEventMedia(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      file,
      type,
    }: {
      file: File;
      type: "banner" | "logo";
    }): Promise<EventDto> => {
      const formData = new FormData();
      formData.append("type", type);
      formData.append("image", file);

      const { data } = await api.post<ApiResponse<{ event: EventDto; url: string }>>(
        `/events/${id}/media`,
        formData
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to upload image");
      }
      return data.data.event;
    },
    onSuccess: (event, variables) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", event.id] }),
      ]);
      toast.success(
        variables.type === "banner" ? "Banner uploaded" : "Event logo uploaded"
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not upload media"));
    },
  });
}

export function useUpdateFormFields(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (formFields: FormFieldDto[]): Promise<EventDto> => {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(
        `/events/${id}/form-fields`,
        { formFields }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to save form fields");
      }
      return data.data.event;
    },
    onSuccess: (event) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", event.id] }),
      ]);
      toast.success("Registration form saved");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not save registration form"));
    },
  });
}

export function useUploadSectionImage(id: string) {
  return useMutation({
    mutationFn: async (file: File): Promise<string> => {
      const formData = new FormData();
      formData.append("type", "section");
      formData.append("image", file);

      const { data } = await api.post<ApiResponse<{ event: EventDto; url: string }>>(
        `/events/${id}/media`,
        formData
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to upload section image");
      }
      return data.data.url;
    },
    onSuccess: () => {
      toast.success("Image uploaded");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not upload image"));
    },
  });
}

export function useUpdateLandingPage(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: UpdateLandingPageInput): Promise<EventDto> => {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(
        `/events/${id}/landing-page`,
        payload
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to save landing page");
      }
      return data.data.event;
    },
    onSuccess: (event) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", event.id] }),
      ]);
      toast.success("Landing page saved");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not save landing page"));
    },
  });
}

const STATUS_ACTION_MESSAGES: Record<EventStatusAction, string> = {
  publish: "Event is now published and live!",
  unpublish: "Event moved to unpublished",
  cancel: "Event has been cancelled",
  close_registrations: "Registrations closed",
  reopen_registrations: "Registrations reopened",
};

export function useUpdateEventStatus(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (action: EventStatusAction): Promise<EventDto> => {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(
        `/events/${id}/status`,
        { action }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to update event status");
      }
      return data.data.event;
    },
    onSuccess: (event, action) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", event.id] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
        queryClient.invalidateQueries({ queryKey: ["publicEvent", event.slug] }),
      ]);
      toast.success(STATUS_ACTION_MESSAGES[action]);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update event status"));
    },
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete<ApiResponse<{ message: string }>>(
        `/events/${id}`
      );
      if (!data.success) {
        throw new Error(data.error || "Failed to delete event");
      }
    },
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: eventQueryKey(id) });
      queryClient.removeQueries({ queryKey: ["eventPreview", id] });
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
      toast.success("Event deleted");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete event"));
    },
  });
}
