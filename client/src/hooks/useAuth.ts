import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  ApiResponse,
  AuthOrganization,
  ForgotPasswordRequestInput,
  LoginInput,
  OtpIssuedResponse,
  ResetPasswordWithOtpInput,
  SignupSendOtpInput,
  SignupWithOtpInput,
  UpdateOrganizationProfileInput,
  VerifyResetOtpInput,
} from "@ems/shared";
import {
  api,
  clearStoredAuthToken,
  getErrorMessage,
  isApiError,
  registerUnauthorizedSessionHandler,
  setStoredAuthToken,
} from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/stores/authStore";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

registerUnauthorizedSessionHandler(() => {
  useAuthStore.getState().clearAuth();
  queryClient.setQueryData(AUTH_QUERY_KEY, null);
});

async function fetchCurrentOrganization(): Promise<AuthOrganization | null> {
  try {
    const { data } = await api.get<ApiResponse<{ organization: AuthOrganization }>>(
      "/auth/me"
    );
    const org = data.success && data.data ? data.data.organization : null;
    useAuthStore.getState().setUser(org);
    return org;
  } catch (error) {
    if (isApiError(error) && (error.status === 401 || error.status === 403)) {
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
      const { data } = await api.post<
        ApiResponse<{ organization: AuthOrganization; token?: string }>
      >("/auth/login", credentials);
      if (!data.success || !data.data) {
        throw new Error(data.error || "Login failed");
      }
      setStoredAuthToken(data.data.token);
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
  values: SignupWithOtpInput;
  logoFile?: File | null;
}

export function useSendSignupOtp() {
  return useMutation({
    mutationFn: async (
      payload: SignupSendOtpInput
    ): Promise<OtpIssuedResponse> => {
      const { data } = await api.post<ApiResponse<OtpIssuedResponse>>(
        "/auth/signup/send-otp",
        payload
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Could not send verification OTP");
      }
      return data.data;
    },
    onSuccess: (res) => {
      toast.success(`Verification OTP sent to ${res.email}`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not send verification OTP"));
    },
  });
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
      formData.append("otp", values.otp);
      if (logoFile) {
        formData.append("logo", logoFile);
      }

      const { data } = await api.post<
        ApiResponse<{ organization: AuthOrganization; token?: string }>
      >("/auth/signup", formData);
      if (!data.success || !data.data) {
        throw new Error(data.error || "Sign up failed");
      }
      setStoredAuthToken(data.data.token);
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

export function useForgotPassword() {
  return useMutation({
    mutationFn: async (
      payload: ForgotPasswordRequestInput
    ): Promise<OtpIssuedResponse> => {
      const { data } = await api.post<ApiResponse<OtpIssuedResponse>>(
        "/auth/forgot-password",
        payload
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Could not process reset request");
      }
      return data.data;
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not send reset OTP"));
    },
  });
}

export function useVerifyResetOtp() {
  return useMutation({
    mutationFn: async (payload: VerifyResetOtpInput): Promise<void> => {
      const { data } = await api.post<ApiResponse<{ verified: boolean }>>(
        "/auth/verify-reset-otp",
        payload
      );
      if (!data.success || !data.data?.verified) {
        throw new Error(data.error || "Invalid or expired OTP");
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Invalid or expired OTP"));
    },
  });
}

export function useResetPassword() {
  const queryClient = useQueryClient();
  const clearAuth = useAuthStore((state) => state.clearAuth);

  return useMutation({
    mutationFn: async (
      payload: ResetPasswordWithOtpInput
    ): Promise<string> => {
      const { data } = await api.post<ApiResponse<{ message: string }>>(
        "/auth/reset-password",
        payload
      );
      if (!data.success) {
        throw new Error(data.error || "Could not reset password");
      }
      return data.data?.message || "Password reset successfully";
    },
    onSuccess: (message) => {
      clearStoredAuthToken();
      clearAuth();
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      toast.success(message);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not reset password"));
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const clearAuth = useAuthStore((state) => state.clearAuth);

  return useMutation({
    mutationFn: async () => {
      try {
        await api.post("/auth/logout");
      } finally {
        clearStoredAuthToken();
      }
    },
    onSettled: () => {
      clearStoredAuthToken();
      clearAuth();
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== "health",
      });
    },
    onSuccess: () => {
      toast.info("Signed out");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Signed out locally"));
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
      >("/auth/profile", formData);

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
