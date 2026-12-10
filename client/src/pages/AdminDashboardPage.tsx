import { ExternalLink, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { SiteManagerConsole } from "@/components/admin/SiteManagerConsole";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function AdminDashboardPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="gap-1 text-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Site Manager Admin
          </Badge>
          <span className="text-xs text-slate-500">
            Standalone admin console is also available at{" "}
            <code className="font-mono text-slate-700">/site-manager</code>
          </span>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/site-manager">
            Open Site Manager
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <SiteManagerConsole />
    </div>
  );
}
