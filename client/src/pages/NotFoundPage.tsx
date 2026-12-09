import { ArrowLeft, Compass, Home, LayoutDashboard } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/authStore";

interface NotFoundPageProps {
  embedded?: boolean;
}

export default function NotFoundPage({ embedded = false }: NotFoundPageProps) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(user ? "/dashboard" : "/", { replace: true });
  };

  return (
    <div
      className={`flex flex-col items-center justify-center px-6 py-12 text-center ${
        embedded ? "min-h-[65vh]" : "min-h-screen bg-slate-50/70"
      }`}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary shadow-sm">
        <Compass className="h-7 w-7" />
      </div>
      <span className="mt-4 inline-flex items-center rounded-full border border-primary/20 bg-accent px-3 py-0.5 text-xs font-semibold text-primary">
        404 · Page Not Found
      </span>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The page you requested does not exist, may have been removed, or the link
        address is incorrect.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button type="button" onClick={handleGoBack}>
          <ArrowLeft className="h-4 w-4" />
          Return Back
        </Button>

        {user ? (
          <Button asChild variant="outline">
            <Link to="/dashboard">
              <LayoutDashboard className="h-4 w-4" />
              Go to Dashboard
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link to="/">
              <Home className="h-4 w-4" />
              Back to Home
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
