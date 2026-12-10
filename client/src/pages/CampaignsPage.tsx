import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  Clock3,
  Mail,
  MailPlus,
  Megaphone,
  Save,
  Send,
} from "lucide-react";
import { CONTACT_STATUSES } from "@ems/shared";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { useCampaignAudience, useCampaigns, useCreateCampaign, useSendCampaign } from "@/hooks/useCampaigns";
import { formatIstDateTime } from "@/lib/date";

export default function CampaignsPage() {
  const { data, isLoading, isError, error, refetch } = useCampaigns();
  const createCampaign = useCreateCampaign();
  const sendCampaign = useSendCampaign();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audienceStatus, setAudienceStatus] = useState("all");
  const [audienceTag, setAudienceTag] = useState("");
  const [campaignToSend, setCampaignToSend] = useState<string | null>(null);
  const audience = useCampaignAudience(audienceStatus, audienceTag);
  const campaigns = data?.campaigns ?? [];

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createCampaign.mutate(
      { subject, body, audienceStatus: audienceStatus as "all" | typeof CONTACT_STATUSES[number], audienceTag },
      {
        onSuccess: () => {
          setSubject("");
          setBody("");
          setAudienceStatus("all");
          setAudienceTag("");
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Email Campaigns
          </h2>
          <p className="text-sm text-slate-600">
            Prepare clear, branded updates for your event community.
          </p>
        </div>
        <Badge
          variant="outline"
          className="w-fit gap-1.5 border-primary/30 bg-accent text-primary"
        >
          <Send className="h-3.5 w-3.5" /> Opt-in campaigns
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-primary">
              <MailPlus className="h-4 w-4" />
            </div>
            <CardTitle className="pt-2 text-base">Create a campaign draft</CardTitle>
            <CardDescription>
              Write and save an email draft for your organization.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSave}>
              <div className="space-y-2">
                <label htmlFor="campaign-subject" className="text-sm font-medium text-slate-700">
                  Subject
                </label>
                <Input
                  id="campaign-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={120}
                  required
                  placeholder="A quick update about your upcoming event"
                />
                <p className="text-right text-xs text-slate-400">{subject.length}/120</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="campaign-status" className="text-sm font-medium text-slate-700">Contact group</label>
                  <select id="campaign-status" value={audienceStatus} onChange={(event) => setAudienceStatus(event.target.value)} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
                    <option value="all">All opted-in contacts</option>
                    {CONTACT_STATUSES.map((status) => <option key={status} value={status}>{status === "vip" ? "VIP" : status}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="campaign-tag" className="text-sm font-medium text-slate-700">Tag (optional)</label>
                  <select id="campaign-tag" value={audienceTag} onChange={(event) => setAudienceTag(event.target.value)} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
                    <option value="">All tags</option>
                    {(audience.data?.availableTags ?? []).map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                  </select>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                Audience: <strong>{audience.isLoading ? "…" : audience.data?.consentedContacts ?? 0}</strong> contacts with recorded marketing consent.
              </p>
              <div className="space-y-2">
                <label htmlFor="campaign-body" className="text-sm font-medium text-slate-700">
                  Message
                </label>
                <Textarea
                  id="campaign-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={10000}
                  required
                  rows={9}
                  placeholder="Write your update..."
                  className="resize-y bg-white"
                />
                <p className="text-right text-xs text-slate-400">{body.length}/10,000</p>
              </div>
              <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3 sm:flex-row sm:items-start">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <p className="text-xs leading-relaxed text-amber-900">
                  Only opted-in contacts receive campaigns. Every email includes an unsubscribe link. Registration alone does not count as consent.
                </p>
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={createCampaign.isPending || !subject.trim() || !body.trim()}
                >
                  <Save className="h-4 w-4" />
                  {createCampaign.isPending ? "Saving..." : "Save draft"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="h-fit shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-primary" />
              Campaign overview
            </CardTitle>
              <CardDescription>Campaigns and sends for your organization.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between rounded-lg border bg-slate-50/70 p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Campaigns</p>
                {isLoading ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                    {data?.total ?? 0}
                  </p>
                )}
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-primary shadow-sm">
                <Mail className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Only contacts who opted in appear in campaign audiences. A send is limited to 100 recipients at a time.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Recent campaigns</CardTitle>
          <CardDescription>Drafts and delivery results for your organization.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-lg" />
            ))
          ) : isError ? (
            <div className="rounded-xl border border-destructive/30 bg-red-50 p-6 text-center">
              <p className="text-sm font-semibold text-destructive">Failed to load drafts</p>
              <p className="mt-1 text-xs text-slate-600">
                {error instanceof Error ? error.message : "Something went wrong"}
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
                Retry
              </Button>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed bg-slate-50/70 px-6 py-10 text-center">
              <Mail className="h-6 w-6 text-primary" />
              <p className="mt-3 text-sm font-medium text-slate-900">No saved drafts yet</p>
              <p className="mt-1 text-xs text-slate-500">Your campaign drafts will appear here.</p>
            </div>
          ) : (
            campaigns.map((campaign) => (
              <article key={campaign.id} className="rounded-xl border bg-white p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {campaign.subject}
                    </h3>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">
                      {campaign.body}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">Audience: {campaign.audienceStatus}{campaign.audienceTag ? ` · ${campaign.audienceTag}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2 text-xs text-slate-500">
                    <Badge variant="outline" className="capitalize">{campaign.status}</Badge>
                    <Clock3 className="h-3.5 w-3.5" />
                    {formatIstDateTime(campaign.createdAt)}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-slate-500">
                  <span>{campaign.sentCount} sent · {campaign.failedCount} failed · {campaign.recipientCount} recipients</span>
                  {campaign.status === "draft" && <Button type="button" size="sm" onClick={() => setCampaignToSend(campaign.id)} disabled={sendCampaign.isPending}><Send className="h-3.5 w-3.5" />Send campaign</Button>}
                </div>
              </article>
            ))
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={Boolean(campaignToSend)}
        title="Send this campaign?"
        description="This will email up to 100 opted-in contacts matching the saved audience filter. Sent messages cannot be recalled."
        confirmLabel={sendCampaign.isPending ? "Sending..." : "Send campaign"}
        isLoading={sendCampaign.isPending}
        onCancel={() => setCampaignToSend(null)}
        onConfirm={async () => {
          if (!campaignToSend) return;
          try {
            await sendCampaign.mutateAsync(campaignToSend);
            setCampaignToSend(null);
          } catch { /* Error toast handled by hook. */ }
        }}
      />
    </div>
  );
}
