import { useEffect } from "react";
import {
  Building2,
  BrainCircuit,
  Calendar,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { getOptimizedImageUrl } from "@ems/shared";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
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
    label: "Campaigns",
    to: "/dashboard/campaigns",
    icon: Mail,
  },
  {
    label: "Chatbot Learning",
    to: "/dashboard/chatbot-learning",
    icon: BrainCircuit,
  },
];

function SidebarTooltip({ label, show }: { label: string; show: boolean }) {
  if (!show) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 lg:block"
    >
      <span className="invisible relative flex -translate-x-1 items-center whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium leading-none text-white opacity-0 shadow-lg shadow-slate-900/15 ring-1 ring-white/10 transition-all duration-150 ease-out group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
        <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900" />
        {label}
      </span>
    </span>
  );
}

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
        <div
          className={cn(
            "flex h-16 items-center justify-between border-b px-4",
            sidebarCollapsed && "lg:justify-center lg:px-2"
          )}
        >
          <NavLink
            to="/dashboard"
            className={cn(
              "flex items-center gap-2.5 overflow-hidden",
              sidebarCollapsed && "lg:hidden"
            )}
            onClick={() => setSidebarOpen(false)}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <CalendarDays className="h-4 w-4" />
            </div>
            <span className="truncate text-base font-semibold tracking-tight text-slate-900">
              EventCraft
            </span>
          </NavLink>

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
            className="group relative hidden rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 lg:inline-flex"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
            <SidebarTooltip label="Expand sidebar" show={sidebarCollapsed} />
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
                aria-label={sidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    sidebarCollapsed && "lg:justify-center lg:px-2"
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
                <SidebarTooltip label={item.label} show={sidebarCollapsed} />
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t p-3">
          <NavLink
            to="/dashboard/profile"
            onClick={() => setSidebarOpen(false)}
            aria-label="Organization Profile"
            className={({ isActive }) =>
              cn(
                "group relative flex items-center gap-3 rounded-lg p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                isActive
                  ? "bg-accent text-accent-foreground"
                  : "hover:bg-slate-100",
                sidebarCollapsed && "lg:justify-center"
              )
            }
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
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {user?.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                </div>
                <Settings className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-slate-700" />
              </>
            )}
            <SidebarTooltip label="Organization Profile" show={sidebarCollapsed} />
          </NavLink>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleLogout()}
            disabled={logoutMutation.isPending}
            className={cn(
              "group relative mt-1 w-full justify-start text-slate-600 hover:text-slate-900",
              sidebarCollapsed && "lg:justify-center lg:px-2"
            )}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && (
              <span>{logoutMutation.isPending ? "Signing out..." : "Sign out"}</span>
            )}
            <SidebarTooltip label="Sign out" show={sidebarCollapsed} />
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
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
