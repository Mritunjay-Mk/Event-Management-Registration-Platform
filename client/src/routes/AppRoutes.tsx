import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AdminRoute } from "@/components/auth/AdminRoute";
import { GuestOnlyRoute } from "@/components/auth/GuestOnlyRoute";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { PageLoader } from "@/components/common/PageLoader";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";

const HomePage = lazy(() => import("@/pages/HomePage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const SignupPage = lazy(() => import("@/pages/SignupPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const EventsPage = lazy(() => import("@/pages/EventsPage"));
const EventDetailPage = lazy(() => import("@/pages/EventDetailPage"));
const EventWizardPage = lazy(() => import("@/pages/EventWizardPage"));
const EventPreviewPage = lazy(() => import("@/pages/EventPreviewPage"));
const ContactsPage = lazy(() => import("@/pages/ContactsPage"));
const CampaignsPage = lazy(() => import("@/pages/CampaignsPage"));
const ChatbotLearningPage = lazy(() => import("@/pages/ChatbotLearningPage"));
const OrganizationProfilePage = lazy(
  () => import("@/pages/OrganizationProfilePage")
);
const AdminDashboardPage = lazy(() => import("@/pages/AdminDashboardPage"));
const SiteManagerPage = lazy(() => import("@/pages/SiteManagerPage"));
const PublicEventPage = lazy(() => import("@/pages/PublicEventPage"));
const RegistrationConfirmationPage = lazy(
  () => import("@/pages/RegistrationConfirmationPage")
);
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));
const UnsubscribePage = lazy(() => import("@/pages/UnsubscribePage"));

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/site-manager" element={<SiteManagerPage />} />
        <Route path="/unsubscribe" element={<UnsubscribePage />} />
        <Route path="/event/:slug" element={<PublicEventPage />} />
        <Route
          path="/event/:slug/confirmation/:registrationId"
          element={<RegistrationConfirmationPage />}
        />

        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route element={<GuestOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route
            path="/dashboard/events/:id/preview"
            element={<EventPreviewPage />}
          />
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/dashboard/events" element={<EventsPage />} />
            <Route path="/dashboard/events/new" element={<EventWizardPage />} />
            <Route path="/dashboard/events/:id" element={<EventDetailPage />} />
            <Route
              path="/dashboard/events/:id/wizard"
              element={<EventWizardPage />}
            />
            <Route path="/dashboard/contacts" element={<ContactsPage />} />
            <Route path="/dashboard/campaigns" element={<CampaignsPage />} />
            <Route path="/dashboard/chatbot-learning" element={<ChatbotLearningPage />} />
            <Route
              path="/dashboard/profile"
              element={<OrganizationProfilePage />}
            />
            <Route element={<AdminRoute />}>
              <Route
                path="/dashboard/admin"
                element={<AdminDashboardPage />}
              />
            </Route>
            <Route path="/dashboard/*" element={<NotFoundPage embedded />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
