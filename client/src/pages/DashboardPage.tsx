import { Building2, CalendarDays, LogOut, Mail, Phone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getOptimizedImageUrl } from "@ems/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLogout } from "@/hooks/useAuth";
import { useAuthStore } from "@/stores/authStore";

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const logoutMutation = useLogout();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      navigate("/login", { replace: true });
    } catch {
      // Error toast handled in useLogout
    }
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
                EventCraft Dashboard
              </span>
              <p className="text-xs text-slate-500">Protected Organization Area</p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleLogout()}
            disabled={logoutMutation.isPending}
          >
            <LogOut className="h-4 w-4" />
            {logoutMutation.isPending ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-slate-50 text-slate-400">
              {user?.logoUrl ? (
                <img
                  src={getOptimizedImageUrl(user.logoUrl, 160)}
                  alt={`${user.name} logo`}
                  width={56}
                  height={56}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-6 w-6 text-primary" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CardTitle className="text-xl">{user?.name}</CardTitle>
                <Badge variant="secondary" className="capitalize">
                  {user?.role}
                </Badge>
              </div>
              <CardDescription>
                {user?.description || "Organization profile verified via httpOnly JWT cookie."}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-slate-400" />
              <span>{user?.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" />
              <span>{user?.phone}</span>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
