import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { toast } from "react-toastify";
import type {
  ApiResponse,
  AuthOrganization,
  LoginInput,
  SignupInput,
  UpdateOrganizationProfileInput,
} from "@ems/shared";
import { api, getErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

async function fetchCurrentOrganization(): Promise<AuthOrganization | null> {
  try {
    const { data } = await api.get<ApiResponse<{ organization: AuthOrganization }>>(
      "/auth/me"
    );
    const org = data.success && data.data ? data.data.organization : null;
    useAuthStore.getState().setUser(org);
    return org;
  } catch (error) {
    if (axios.isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403)) {
      useAuthStore.getState().clearAuth();
      return null;
    }
    throw error;
  }
}

export function useAuthMe() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentOrganization,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: async (credentials: LoginInput): Promise<AuthOrganization> => {
      const { data } = await api.post<ApiResponse<{ organization: AuthOrganization }>>(
        "/auth/login",
        credentials
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Login failed");
      }
      return data.data.organization;
    },
    onSuccess: (organization) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, organization);
      setUser(organization);
      toast.success(`Welcome back, ${organization.name}`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Invalid email or password"));
    },
  });
}

export interface SignupPayload {
  values: SignupInput;
  logoFile?: File | null;
}

export function useSignup() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: async ({ values, logoFile }: SignupPayload): Promise<AuthOrganization> => {
      const formData = new FormData();
      formData.append("name", values.name);
      formData.append("email", values.email);
      formData.append("phone", values.phone);
      formData.append("password", values.password);
      formData.append("description", values.description ?? "");
      if (logoFile) {
        formData.append("logo", logoFile);
      }

      const { data } = await api.post<ApiResponse<{ organization: AuthOrganization }>>(
        "/auth/signup",
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Sign up failed");
      }
      return data.data.organization;
    },
    onSuccess: (organization) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, organization);
      setUser(organization);
      toast.success("Organization account created");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not create organization account"));
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const clearAuth = useAuthStore((state) => state.clearAuth);

  return useMutation({
    mutationFn: async () => {
      await api.post("/auth/logout");
    },
    onSuccess: () => {
      clearAuth();
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== "health",
      });
      toast.info("Signed out");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to log out"));
    },
  });
}

export interface UpdateProfilePayload {
  values: UpdateOrganizationProfileInput;
  logoFile?: File | null;
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: async ({
      values,
      logoFile,
    }: UpdateProfilePayload): Promise<AuthOrganization> => {
      const formData = new FormData();
      formData.append("name", values.name);
      formData.append("phone", values.phone);
      formData.append("description", values.description ?? "");
      if (logoFile) {
        formData.append("logo", logoFile);
      }

      const { data } = await api.patch<
        ApiResponse<{ organization: AuthOrganization }>
      >("/auth/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (!data.success || !data.data?.organization) {
        throw new Error(data.error || "Failed to update organization profile");
      }

      return data.data.organization;
    },
    onSuccess: (organization) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, organization);
      setUser(organization);
      toast.success("Organization profile saved");
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "Could not update organization profile")
      );
    },
  });
}
