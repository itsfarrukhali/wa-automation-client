"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookingDetailSheet } from "@/components/bookings/booking-detail-sheet";
import { useCampaignOutcomes } from "@/hooks/use-campaigns";
import { STATUS_LABELS } from "@/lib/bookings";
import type { CampaignMetrics, CampaignOutcomeKind } from "@/lib/campaigns";
import { campaignMoney } from "@/lib/campaigns";

const date = (value: string) => new Date(value).toLocaleString();

export function CampaignOutcomeReport({ campaignId, metrics, attributionDays, currency }: { campaignId: string; metrics: CampaignMetrics; attributionDays: number; currency: string }) {
  const [kind, setKind] = useState<CampaignOutcomeKind>("replies");
  const [page, setPage] = useState(1);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const { data, isLoading, isError, isFetching, refetch } = useCampaignOutcomes(campaignId, { kind, page });

  return <section className="space-y-3 border-t pt-5" aria-label="Campaign replies and bookings">
    <h3 className="font-semibold">Replies & booking conversions</h3>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
      {([
        ["Replying customers", metrics.responded, `${metrics.replyMessages} replies · ${Math.round(metrics.responseRate)}% response rate`],
        ["Bookings", metrics.appointmentsBooked, `${metrics.convertedCustomers} converted customers`],
        ["Conversion rate", `${Math.round(metrics.conversionRate)}%`, `${metrics.recipientsReached} customers messaged`],
        ["Completed visits", metrics.completedBookings, "Attributed bookings completed"],
      ] as const).map(([label, value, hint]) => <div key={label} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{hint}</p></div>)}
    </div>
    <details className="rounded-lg bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
      <summary className="cursor-pointer font-medium text-foreground">How {attributionDays}-day attribution works</summary>
      <p className="mt-2">A quoted campaign reply is linked to that message. Other replies and bookings are linked to the customer’s latest successful campaign send in the preceding {attributionDays} days. STOP/START messages are excluded. Rates use unique customers with successful sends per campaign, so repeated replies or bookings do not inflate them.</p>
      <p className="mt-2">Booking creation time determines attribution, even when the appointment is later. Rescheduling keeps the original booking time and counts once. Cancelled, no-show, archived and replaced bookings are excluded from conversions. Attribution shows an association with the campaign.</p>
    </details>
    <div className="flex items-center justify-between gap-2"><div className="flex gap-2" aria-label="Campaign activity type">{(["replies", "bookings"] as const).map((value) => <Button key={value} size="sm" variant={kind === value ? "default" : "outline"} aria-pressed={kind === value} onClick={() => { setKind(value); setPage(1); }}>{value === "replies" ? "Customer replies" : "Linked bookings"}</Button>)}</div>{isFetching && <Loader2 className="size-4 animate-spin text-muted-foreground" />}</div>
    {isError ? <div className="rounded-lg border p-3 text-sm"><p>Could not load campaign activity.</p><Button size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>Try again</Button></div> : isLoading ? <p className="p-4 text-center text-sm text-muted-foreground">Loading campaign activity…</p> : data && <>
      {data.items.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{kind === "replies" ? "No customer replies attributed to this campaign yet." : "No bookings attributed to this campaign yet."}</p> : <div className="divide-y rounded-lg border">{data.items.map((item) => <article key={item._id} className="space-y-2 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{item.customerName}</p>{item.customerId && <Button asChild size="sm" variant="outline"><Link href={`/dashboard/inbox?customerId=${encodeURIComponent(item.customerId)}`}>Open chat</Link></Button>}</div>
        {"attributionMethod" in item ? <><p className="whitespace-pre-wrap break-words">{item.content || `[${item.contentType}]`}</p><div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Badge variant="secondary">{item.attributionMethod === "direct_reply" ? "Direct reply" : "Latest campaign"}</Badge><span>{date(item.sentAt)}</span></div></> : <>
          <div className="flex flex-wrap items-center gap-2"><p>{item.serviceName}</p><Badge variant={item.converted ? "success" : "secondary"}>{STATUS_LABELS[item.status]}</Badge></div>
          <p className="text-xs text-muted-foreground">Booked {date(item.bookedAt)} · Appointment {date(item.scheduledAt)}</p>
          <p className="text-xs text-muted-foreground">Received {campaignMoney(item.grossReceived, currency)} · Refunded {campaignMoney(item.refunded, currency)} · Attributed revenue {campaignMoney(item.revenue, currency)}</p>
          <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{item.converted ? "Counted as a conversion" : "Excluded from conversion count"}</span><Button size="sm" variant="outline" onClick={() => setBookingId(item._id)}>View booking</Button></div>
        </>}
        <p className="text-xs text-muted-foreground">Campaign sent {date(item.campaignSentAt)}</p>
      </article>)}</div>}
      {data.pagination.pages > 1 && <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Page {page} of {data.pagination.pages} · {data.pagination.total} {kind}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
    </>}
    <BookingDetailSheet bookingId={bookingId} onOpenChange={(open) => !open && setBookingId(null)} />
  </section>;
}
