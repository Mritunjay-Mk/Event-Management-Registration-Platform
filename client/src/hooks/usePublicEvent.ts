import { useQuery } from "@tanstack/react-query";
import type { ApiResponse, EventDto, PublicEventResponse } from "@ems/shared";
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
