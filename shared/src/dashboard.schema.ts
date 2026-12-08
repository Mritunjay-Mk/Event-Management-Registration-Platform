export interface DashboardEventSummary {
  id: string;
  name: string;
  slug: string;
  date: string | null;
  startTime: string;
  mode: "online" | "offline";
  venue: string;
  status: "draft" | "published" | "unpublished" | "cancelled";
  registrationsCount: number;
}

export interface DashboardRecentRegistration {
  id: string;
  registrationId: string;
  name: string;
  email: string;
  phone: string;
  eventId: string;
  eventName: string;
  ticketCategoryName: string;
  createdAt: string;
}

export interface DashboardStatsResponse {
  counts: {
    totalEvents: number;
    activeEvents: number;
    totalRegistrations: number;
    upcomingEvents: number;
    pastEvents: number;
  };
  upcomingEvents: DashboardEventSummary[];
  recentRegistrations: DashboardRecentRegistration[];
}
