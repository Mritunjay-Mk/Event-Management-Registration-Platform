import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  ApiResponse,
  EventDto,
  EventRegistrationSettingsInput,
  TicketCategoryDto,
  TicketCategoryInput,
  UpdateTicketCategoryInput,
} from "@ems/shared";
import { eventQueryKey } from "@/hooks/useEvents";
import { api, getErrorMessage } from "@/lib/api";

export function ticketsQueryKey(eventId: string) {
  return ["tickets", eventId] as const;
}

export function useTickets(eventId?: string) {
  return useQuery({
    queryKey: ["tickets", eventId],
    queryFn: async (): Promise<TicketCategoryDto[]> => {
      const { data } = await api.get<ApiResponse<{ tickets: TicketCategoryDto[] }>>(
        `/events/${eventId}/tickets`
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to fetch ticket categories");
      }
      return data.data.tickets;
    },
    enabled: Boolean(eventId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useCreateTicket(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: TicketCategoryInput): Promise<TicketCategoryDto> => {
      const { data } = await api.post<ApiResponse<{ ticket: TicketCategoryDto }>>(
        `/events/${eventId}/tickets`,
        values
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to add ticket category");
      }
      return data.data.ticket;
    },
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ticketsQueryKey(eventId) }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", eventId] }),
      ]);
      toast.success("Ticket category added");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not add ticket category"));
    },
  });
}

export function useUpdateTicket(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      ticketId,
      values,
    }: {
      ticketId: string;
      values: UpdateTicketCategoryInput;
    }): Promise<TicketCategoryDto> => {
      const { data } = await api.patch<ApiResponse<{ ticket: TicketCategoryDto }>>(
        `/events/${eventId}/tickets/${ticketId}`,
        values
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to update ticket category");
      }
      return data.data.ticket;
    },
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ticketsQueryKey(eventId) }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", eventId] }),
      ]);
      toast.success("Ticket category updated");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update ticket category"));
    },
  });
}

export function useDeleteTicket(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ticketId: string) => {
      const { data } = await api.delete<ApiResponse<{ message: string }>>(
        `/events/${eventId}/tickets/${ticketId}`
      );
      if (!data.success) {
        throw new Error(data.error || "Failed to delete ticket category");
      }
    },
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ticketsQueryKey(eventId) }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", eventId] }),
      ]);
      toast.success("Ticket category removed");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete ticket category"));
    },
  });
}

export function useUpdateRegistrationSettings(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      values: EventRegistrationSettingsInput
    ): Promise<EventDto> => {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(
        `/events/${eventId}/registration-settings`,
        values
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to save registration settings");
      }
      return data.data.event;
    },
    onSuccess: (event) => {
      queryClient.setQueryData(eventQueryKey(event.id), event);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", event.id] }),
      ]);
      toast.success("Registration settings saved");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update registration settings"));
    },
  });
}
