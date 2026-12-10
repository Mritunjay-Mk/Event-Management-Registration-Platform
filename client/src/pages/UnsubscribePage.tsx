import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, getErrorMessage } from "@/lib/api";
import type { ApiResponse } from "@ems/shared";
import { Button } from "@/components/ui/button";

export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [message, setMessage] = useState("Updating your email preferences...");

  useEffect(() => {
    let active = true;
    if (!token) {
      setStatus("error");
      setMessage("This unsubscribe link is invalid.");
      return;
    }
    void api.post<ApiResponse<{ unsubscribed: boolean }>>(
      "/public/campaigns/unsubscribe",
      { token }
    ).then(({ data }) => {
      if (!data.success) throw new Error(data.error || "Could not update preferences");
      if (active) {
        setStatus("done");
        setMessage("You have been unsubscribed from this organization’s marketing emails.");
      }
    }).catch((error: unknown) => {
      if (active) {
        setStatus("error");
        setMessage(getErrorMessage(error, "Could not update your email preferences."));
      }
    });
    return () => { active = false; };
  }, [token]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <section className="w-full max-w-lg space-y-4 rounded-2xl border bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">{status === "done" ? "Unsubscribed" : status === "error" ? "Unable to unsubscribe" : "Please wait"}</h1>
        <p className="text-sm text-slate-600">{message}</p>
        <Button asChild variant="outline"><Link to="/">Back to EventCraft</Link></Button>
      </section>
    </main>
  );
}
