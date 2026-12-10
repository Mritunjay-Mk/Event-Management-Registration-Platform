import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  ApiResponse,
  CampaignDto,
  CampaignsListResponse,
  CampaignAudienceDto,
  CreateCampaignInput,
} from "@ems/shared";
import { api, getErrorMessage } from "@/lib/api";

export function useCampaigns() {
  return useQuery({
    queryKey: ["campaigns"],
    queryFn: async (): Promise<CampaignsListResponse> => {
      const { data } = await api.get<ApiResponse<CampaignsListResponse>>(
        "/campaigns"
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load campaigns");
      }
      return data.data;
    },
    staleTime: 20_000,
  });
}

export function useCampaignAudience(status: string, tag: string) {
  return useQuery({
    queryKey: ["campaignAudience", status, tag],
    queryFn: async (): Promise<CampaignAudienceDto> => {
      const { data } = await api.get<ApiResponse<CampaignAudienceDto>>("/campaigns/audience", { params: { status, tag } });
      if (!data.success || !data.data) throw new Error(data.error || "Failed to load opted-in audience");
      return data.data;
    },
  });
}

export function useSendCampaign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (campaignId: string): Promise<CampaignDto> => {
      const { data } = await api.post<ApiResponse<{ campaign: CampaignDto }>>(`/campaigns/${campaignId}/send`);
      if (!data.success || !data.data?.campaign) throw new Error(data.error || "Campaign send failed");
      return data.data.campaign;
    },
    onSuccess: (campaign) => {
      void queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success(`Campaign sent to ${campaign.sentCount} opted-in contacts`);
    },
    onError: (error) => toast.error(getErrorMessage(error, "Campaign could not be sent")),
  });
}

export function useCreateCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateCampaignInput): Promise<CampaignDto> => {
      const { data } = await api.post<
        ApiResponse<{ campaign: CampaignDto }>
      >("/campaigns", input);
      if (!data.success || !data.data?.campaign) {
        throw new Error(data.error || "Failed to save campaign draft");
      }
      return data.data.campaign;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("Campaign draft saved");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not save campaign draft"));
    },
  });
}
