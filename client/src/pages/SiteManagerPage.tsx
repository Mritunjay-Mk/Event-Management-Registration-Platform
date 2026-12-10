import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  CalendarDays,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { loginSchema, type LoginInput } from "@ems/shared";
import { SiteManagerConsole } from "@/components/admin/SiteManagerConsole";
import { PageLoader } from "@/components/common/PageLoader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminLogin } from "@/hooks/useAdmin";
import { useAuthMe, useLogout } from "@/hooks/useAuth";
import { useAuthStore } from "@/stores/authStore";

function SiteManagerLoginView() {
  const [showPassword, setShowPassword] = useState(false);
  const adminLogin = useAdminLogin();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginInput) => {
    try {
      await adminLogin.mutateAsync(values);
    } catch {
      // Toast handled in useAdminLogin
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-950 px-6 py-12 text-slate-100">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            EventCraft Home
          </Link>
          <Badge className="gap-1 bg-indigo-600 text-white">
            <ShieldCheck className="h-3.5 w-3.5" />
            Site Manager
          </Badge>
        </div>

        <Card className="border-slate-800 bg-slate-900 text-slate-100 shadow-2xl">
          <CardHeader className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <CardTitle className="pt-1 text-2xl font-semibold tracking-tight text-white">
              Site Manager Sign In
            </CardTitle>
            <CardDescription className="text-slate-400">
              Sign in with your administrator account to manage registered
              organizations, event counts, and platform moderation.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="admin-email" className="text-slate-200">
                  Admin Email
                </Label>
                <Input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@yourdomain.com"
                  className="border-slate-700 bg-slate-950 text-white placeholder:text-slate-500"
                  aria-invalid={Boolean(errors.email)}
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs text-rose-400">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password" className="text-slate-200">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter admin password"
                    className="border-slate-700 bg-slate-950 pr-10 text-white placeholder:text-slate-500"
                    aria-invalid={Boolean(errors.password)}
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-rose-400">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full bg-indigo-600 text-white hover:bg-indigo-500"
                disabled={adminLogin.isPending}
              >
                {adminLogin.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {adminLogin.isPending
                  ? "Verifying admin access..."
                  : "Sign in to Site Manager"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function SiteManagerPage() {
  const { data, isLoading } = useAuthMe();
  const storeUser = useAuthStore((state) => state.user);
  const isAuthChecked = useAuthStore((state) => state.isAuthChecked);
  const logoutMutation = useLogout();

  if (isLoading && !isAuthChecked) {
    return <PageLoader />;
  }

  const user = data ?? storeUser;

  if (!user) {
    return <SiteManagerLoginView />;
  }

  if (user.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
        <Card className="w-full max-w-md shadow-sm">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-destructive">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Admin Access Required</CardTitle>
            <CardDescription>
              You are signed in as <strong>{user.email}</strong> ({user.role}),
              which does not have Site Manager privileges.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Button asChild variant="outline">
              <Link to="/dashboard">
                <LayoutDashboard className="h-4 w-4" />
                Organizer Dashboard
              </Link>
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={logoutMutation.isPending}
              onClick={() => void logoutMutation.mutateAsync()}
            >
              <LogOut className="h-4 w-4" />
              Sign out &amp; switch
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70">
      <header className="sticky top-0 z-30 border-b bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight text-slate-900">
                  EventCraft Site Manager
                </span>
                <Badge variant="secondary" className="gap-1 text-[11px]">
                  <ShieldCheck className="h-3 w-3 text-indigo-600" />
                  Admin
                </Badge>
              </div>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/dashboard">
                <LayoutDashboard className="h-4 w-4" />
                <span className="hidden sm:inline">Organizer Workspace</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={logoutMutation.isPending}
              onClick={() => void logoutMutation.mutateAsync()}
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
        <SiteManagerConsole />
      </main>
    </div>
  );
}
