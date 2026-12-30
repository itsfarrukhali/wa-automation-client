"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import { useCampaignReport } from "@/hooks/use-campaigns";
import type { CampaignReportStatus } from "@/lib/campaigns";
import { CampaignOutcomeReport } from "@/components/campaigns/campaign-outcome-report";
import { CampaignRevenueReport } from "@/components/campaigns/campaign-revenue-report";

function displayDate(value?: string) {
  return value ? new Date(value).toLocaleString() : "—";
}

export function CampaignDeliveryReport({ campaignId }: { campaignId: string }) {
  const [status, setStatus] = useState<CampaignReportStatus>("all");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch, isFetching } = useCampaignReport(campaignId, { status, page });
  const metrics = data?.metrics;

  return <section className="space-y-3" aria-label="Campaign delivery report">
    <div className="flex items-center justify-between gap-3">
      <h3 className="font-semibold">Delivery report</h3>
      <span className="text-xs text-muted-foreground">{isFetching ? "Updating…" : "Updates automatically"}</span>
    </div>
    {isError ? <div className="rounded-md border p-3 text-sm"><p>Could not load delivery report.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button></div> : isLoading ? <div className="grid h-24 place-items-center"><Loader2 className="size-5 animate-spin" /></div> : data && <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        {([['Sent', metrics?.sent], ['Delivered', metrics?.delivered], ['Read', metrics?.read], ['Failed', metrics?.failed]] as const).map(([label, value]) => <div key={label} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className={`mt-1 text-xl font-semibold ${label === "Failed" && value ? "text-destructive" : ""}`}>{value ?? 0}</p></div>)}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{metrics?.attempted ?? 0} attempted · {metrics?.pending ?? 0} pending. Delivered {Math.round(metrics?.deliveryRate ?? 0)}% · Read {Math.round(metrics?.readRate ?? 0)}% of sent · Failed {Math.round(metrics?.failureRate ?? 0)}% of attempts. Sent means accepted by WhatsApp; delivered includes read messages.</p>
      <CampaignOutcomeReport key={campaignId} campaignId={campaignId} metrics={data.metrics} attributionDays={data.attributionDays} currency={data.finance.currency} />
      <CampaignRevenueReport campaignId={campaignId} finance={data.finance} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-medium">Recipient messages</label>
        <ChoiceMenu label="Filter recipient message status" value={status} onChange={(value) => { setStatus(value as CampaignReportStatus); setPage(1); }} options={[
          { value: "all", label: "All statuses" }, { value: "pending", label: "Pending" }, { value: "sent", label: "Sent · awaiting delivery" },
          { value: "delivered", label: "Delivered · awaiting read" }, { value: "read", label: "Read" }, { value: "failed", label: "Failed" },
        ]} />
      </div>
      <p className="text-xs text-muted-foreground">Filter shows each message’s current status. Summary counts show cumulative milestones.</p>
      {data.messages.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{status === "all" ? "No messages have been attempted for this campaign." : `No ${status} messages found.`}</p> : <div className="divide-y rounded-lg border">{data.messages.map((message) => <article key={message._id} className="space-y-2 p-3 text-sm">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-medium">{message.customerName}</p><p className="text-xs text-muted-foreground">{message.phone}</p></div><Badge variant={message.status === "failed" || message.status === "bounced" ? "destructive" : "secondary"}>{message.status}</Badge></div>
        <p className="text-xs text-muted-foreground">Attempted {displayDate(message.createdAt)}{message.readAt ? ` · Read ${displayDate(message.readAt)}` : message.deliveredAt ? ` · Delivered ${displayDate(message.deliveredAt)}` : ""}</p>
        {message.failureReason && <div className="rounded-md border border-destructive/20 bg-destructive/5 p-2.5"><p className="text-xs font-medium text-destructive">Delivery failed{message.errorCode ? ` · Code ${message.errorCode}` : ""}</p><p className="mt-1 whitespace-pre-wrap break-words text-xs">{message.failureReason}</p>{message.failedAt && <p className="mt-1 text-xs text-muted-foreground">{displayDate(message.failedAt)}</p>}</div>}
      </article>)}</div>}
      {data.pagination.pages > 1 && <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>Page {page} of {data.pagination.pages} · {data.pagination.total} messages</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
    </>}
  </section>;
}
