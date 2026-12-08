import { useEffect } from "react";
import {
  Building2,
  Calendar,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { getOptimizedImageUrl } from "@ems/shared";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const navItems: NavItem[] = [
  {
    label: "Overview",
    to: "/dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "Events",
    to: "/dashboard/events",
    icon: Calendar,
  },
  {
    label: "Contacts CRM",
    to: "/dashboard/contacts",
    icon: Users,
  },
  {
    label: "Profile",
    to: "/dashboard/profile",
    icon: Building2,
  },
];

export function DashboardLayout() {
  const user = useAuthStore((state) => state.user);
  const {
    sidebarOpen,
    sidebarCollapsed,
    setSidebarOpen,
    toggleSidebarCollapsed,
  } = useUiStore();
  const logoutMutation = useLogout();
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen, setSidebarOpen]);

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      navigate("/login", { replace: true });
    } catch {
      // Error toast handled in useLogout
    }
  };

  const handleQuickCreate = () => {
    navigate("/dashboard/events/new");
  };

  return (
    <div className="flex min-h-screen bg-slate-50/70">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Dashboard Navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r bg-white transition-all duration-200 lg:static",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          sidebarCollapsed ? "lg:w-[72px]" : "w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b px-4">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 overflow-hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <CalendarDays className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <span className="truncate text-base font-semibold tracking-tight text-slate-900">
                EventCraft
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation drawer"
          >
            <X className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:inline-flex"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {(user?.role === "admin"
            ? [
                ...navItems,
                {
                  label: "Admin Panel",
                  to: "/dashboard/admin",
                  icon: ShieldCheck,
                },
              ]
            : navItems
          ).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    sidebarCollapsed && "lg:justify-center lg:px-2"
                  )
                }
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t p-3">
          <Link
            to="/dashboard/profile"
            onClick={() => setSidebarOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-slate-50",
              sidebarCollapsed && "lg:justify-center"
            )}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-slate-50 text-slate-500">
              {user?.logoUrl ? (
                <img
                  src={getOptimizedImageUrl(user.logoUrl, 96)}
                  alt={user.name}
                  width={36}
                  height={36}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-4 w-4 text-primary" />
              )}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {user?.name}
                </p>
                <p className="truncate text-xs text-slate-500">{user?.email}</p>
              </div>
            )}
          </Link>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleLogout()}
            disabled={logoutMutation.isPending}
            className={cn(
              "mt-1 w-full justify-start text-slate-600 hover:text-slate-900",
              sidebarCollapsed && "lg:justify-center lg:px-2"
            )}
            aria-label="Sign out"
            title={sidebarCollapsed ? "Sign out" : undefined}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && (
              <span>{logoutMutation.isPending ? "Signing out..." : "Sign out"}</span>
            )}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                Organizer Workspace
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleQuickCreate}>
              <Plus className="h-4 w-4" />
              Create Event
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
