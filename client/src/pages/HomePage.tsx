import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  Database,
  Layers,
  PanelLeft,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthMe } from "@/hooks/useAuth";
import { useHealth } from "@/hooks/useHealth";
import { useUiStore } from "@/stores/uiStore";

export default function HomePage() {
  const { data, isLoading, isError, refetch, isFetching } = useHealth();
  const { data: currentOrg } = useAuthMe();
  const { sidebarCollapsed, toggleSidebarCollapsed } = useUiStore();

  const handleTestToast = () => {
    toast.success("Notifications and client providers are configured cleanly.");
  };

  return (
    <div className="min-h-screen bg-slate-50/70">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                EventCraft
              </span>
              <p className="text-xs text-slate-500">
                Event Management &amp; Registration Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isLoading ? (
              <Skeleton className="h-6 w-24 rounded-full" />
            ) : isError ? (
              <Badge variant="destructive">API Offline</Badge>
            ) : (
              <Badge
                variant="secondary"
                className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                API Online
              </Badge>
            )}

            {currentOrg ? (
              <Button asChild size="sm">
                <Link to="/dashboard">
                  Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/signup">Get started</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
        <section className="space-y-3">
          <Badge
            variant="outline"
            className="border-primary/30 bg-accent font-medium text-primary"
          >
            Phase 1 · Models &amp; Authentication
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Build, publish, and manage event registrations in one place.
          </h1>
          <p className="max-w-2xl text-base text-slate-600">
            Organizations can sign up with logo uploads, authenticate via httpOnly JWT
            cookies, and manage events inside a protected workspace.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button asChild>
              <Link to={currentOrg ? "/dashboard" : "/signup"}>
                {currentOrg ? "Open Dashboard" : "Create Organization"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <Activity className="h-4 w-4" />
              {isFetching ? "Checking API..." : "Verify API Health"}
            </Button>
            <Button variant="outline" onClick={handleTestToast}>
              <Bell className="h-4 w-4" />
              Test Notification
            </Button>
            <Button variant="ghost" onClick={toggleSidebarCollapsed}>
              <PanelLeft className="h-4 w-4" />
              Sidebar State: {sidebarCollapsed ? "Collapsed" : "Expanded"}
            </Button>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-primary" />
                Backend Proxy
              </CardDescription>
              <CardTitle className="text-lg">
                {isLoading ? (
                  <Skeleton className="h-6 w-24" />
                ) : isError ? (
                  "Unreachable"
                ) : (
                  `Healthy (${data?.environment ?? "dev"})`
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Requests to{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">/api/*</code>{" "}
              proxy directly to Express on port 5000.
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Database className="h-4 w-4 text-primary" />
                Database Status
              </CardDescription>
              <CardTitle className="text-lg capitalize">
                {isLoading ? (
                  <Skeleton className="h-6 w-28" />
                ) : isError ? (
                  "Unknown"
                ) : (
                  data?.database ?? "disconnected"
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Cached Mongoose connector ready for MongoDB Atlas via{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                MONGODB_URI
              </code>
              .
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-primary" />
                Shared Types &amp; Validation
              </CardDescription>
              <CardTitle className="text-lg">@ems/shared</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Shared Zod schemas and API response contracts imported by both client and
              server.
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
