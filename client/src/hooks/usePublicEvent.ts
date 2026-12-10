import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ApiResponse,
  EventDto,
  OtpIssuedResponse,
  PublicEventResponse,
  PublicRegisterBodyInput,
  PublicSendRegistrationOtpBodyInput,
  RegistrationConfirmationDto,
} from "@ems/shared";
import { DASHBOARD_STATS_KEY } from "@/hooks/useDashboard";
import { api } from "@/lib/api";

export function publicEventQueryKey(slug: string) {
  return ["publicEvent", slug] as const;
}

export function usePublicEvent(slug?: string) {
  return useQuery({
    queryKey: ["publicEvent", slug],
    queryFn: async (): Promise<PublicEventResponse<EventDto>> => {
      const { data } = await api.get<ApiResponse<PublicEventResponse<EventDto>>>(
        `/public/events/${slug}`
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Event not found");
      }
      return data.data;
    },
    enabled: Boolean(slug),
    staleTime: 30 * 1000,
    retry: false,
  });
}

export function useSendRegistrationOtp(slug: string) {
  return useMutation({
    mutationFn: async (
      payload: PublicSendRegistrationOtpBodyInput
    ): Promise<OtpIssuedResponse> => {
      const { data } = await api.post<ApiResponse<OtpIssuedResponse>>(
        `/public/events/${slug}/send-otp`,
        payload
      );

      if (!data.success || !data.data) {
        throw new Error(data.error || "Could not send verification OTP");
      }

      return data.data;
    },
  });
}

export function useRegisterForEvent(slug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      payload: PublicRegisterBodyInput
    ): Promise<RegistrationConfirmationDto> => {
      const { data } = await api.post<
        ApiResponse<{ registration: RegistrationConfirmationDto }>
      >(`/public/events/${slug}/register`, payload);

      if (!data.success || !data.data?.registration) {
        throw new Error(data.error || "Registration failed");
      }

      return data.data.registration;
    },
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: publicEventQueryKey(slug) }),
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
    },
  });
}

export function createPublicPaymentOrder(slug: string, payload: PublicRegisterBodyInput & { idempotencyKey: string }) {
  return api.post<ApiResponse<{ orderId: string; amount: number; currency: string; keyId: string }>>(
    `/public/events/${slug}/payment-order`, payload
  );
}

export function useRegistrationConfirmation(
  slug?: string,
  registrationId?: string,
  initialData?: RegistrationConfirmationDto
) {
  return useQuery({
    queryKey: ["registrationConfirmation", slug, registrationId],
    queryFn: async (): Promise<RegistrationConfirmationDto> => {
      const { data } = await api.get<
        ApiResponse<{ registration: RegistrationConfirmationDto }>
      >(`/public/events/${slug}/registrations/${registrationId}`);

      if (!data.success || !data.data?.registration) {
        throw new Error(data.error || "Registration not found");
      }

      return data.data.registration;
    },
    enabled: Boolean(slug && registrationId),
    initialData,
    staleTime: 60 * 1000,
    retry: false,
  });
}
