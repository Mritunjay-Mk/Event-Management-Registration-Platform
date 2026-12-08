import { ArrowLeft, CalendarX2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { EventLandingPage } from "@/components/landing/EventLandingPage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicEvent } from "@/hooks/usePublicEvent";

function PublicEventSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-10">
      <Skeleton className="h-64 w-full rounded-2xl" />
      <div className="space-y-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-5 w-1/3" />
      </div>
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export default function PublicEventPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, isError } = usePublicEvent(slug);

  if (isLoading) {
    return <PublicEventSkeleton />;
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200/70 text-slate-500">
          <CalendarX2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
          Event not found
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          This event may be unpublished, cancelled, or the link may be incorrect.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </Button>
      </div>
    );
  }

  const handleRegisterSubmit = async () => {
    toast.info("Public registration submission activates in Phase 8.");
  };

  return (
    <EventLandingPage
      event={data.event}
      tickets={data.tickets}
      mode="public"
      onRegisterSubmit={handleRegisterSubmit}
    />
  );
}
