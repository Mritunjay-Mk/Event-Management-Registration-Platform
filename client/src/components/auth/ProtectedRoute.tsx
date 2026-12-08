import { Navigate, Outlet, useLocation } from "react-router-dom";
import { PageLoader } from "@/components/common/PageLoader";
import { useAuthMe } from "@/hooks/useAuth";
import { useAuthStore } from "@/stores/authStore";

export function ProtectedRoute() {
  const location = useLocation();
  const { data, isLoading } = useAuthMe();
  const storeUser = useAuthStore((state) => state.user);
  const isAuthChecked = useAuthStore((state) => state.isAuthChecked);

  if (isLoading && !isAuthChecked) {
    return <PageLoader />;
  }

  const authenticatedUser = data ?? storeUser;
  if (!authenticatedUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
