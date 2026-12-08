import { create } from "zustand";
import type { AuthOrganization } from "@ems/shared";

interface AuthState {
  user: AuthOrganization | null;
  isAuthChecked: boolean;
  setUser: (user: AuthOrganization | null) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthChecked: false,
  setUser: (user) => set({ user, isAuthChecked: true }),
  clearAuth: () => set({ user: null, isAuthChecked: true }),
}));
