// src/app/dashboard/campaigns/page.tsx
"use client";

import { useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCampaignAnalytics, useCampaignList } from "@/hooks/use-campaigns";
import {
  CAMPAIGN_STATUSES,
  campaignMoney,
  type Campaign,
  type CampaignListParams,
  type CampaignStatus,
} from "@/lib/campaigns";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { CampaignFormDialog } from "@/components/campaigns/campaign-form-dialog";
import { CampaignDetailSheet } from "@/components/campaigns/campaign-detail-sheet";
import { LaunchCampaignDialog } from "@/components/campaigns/launch-campaign-dialog";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import { useMessageEvents } from "@/hooks/use-messages";

export default function CampaignsPage() {
  useMessageEvents();
  const [reportDays, setReportDays] = useState("30");
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | "">("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [launchingCampaign, setLaunchingCampaign] = useState<Campaign | null>(
    null,
  );

  const params: CampaignListParams = useMemo(
    () => ({ page, limit: 20, status: statusFilter || undefined }),
    [page, statusFilter],
  );
  const { data, isLoading, isFetching } = useCampaignList(params);
  const { data: analytics, isError: analyticsError, isLoading: analyticsLoading } = useCampaignAnalytics(Number(reportDays));

  const campaigns = data?.campaigns ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Campaigns</h1>
          <p className="text-sm text-muted-foreground">
            {data ? `${data.pagination.total} total` : "Loading..."}
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="size-4" />
          New campaign
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Message attempts in the selected period · statuses update automatically</p><ChoiceMenu label="Campaign reporting period" value={reportDays} onChange={setReportDays} options={[{ value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }]} /></div>
      {analyticsError && <p role="alert" className="text-sm text-destructive">Could not load campaign metrics. Retrying automatically.</p>}
      {analyticsLoading && <p className="text-sm text-muted-foreground">Loading delivery metrics…</p>}
      {analytics && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryStat label="Sent" value={analytics.totals.sent} />
          <SummaryStat
            label={`Delivered · ${Math.round(analytics.rates.deliveryRate)}% of sent`}
            value={analytics.totals.delivered}
          />
          <SummaryStat
            label={`Read · ${Math.round(analytics.rates.readRate)}% of sent`}
            value={analytics.totals.read}
          />
          <SummaryStat
            label={`Failed · ${Math.round(analytics.rates.failureRate)}% of attempts`}
            value={analytics.totals.failed}
          />
        </div>
      )}
      {analytics && <div className="space-y-2"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryStat label={`Replying customers · ${Math.round(analytics.rates.responseRate)}% response rate`} value={analytics.totals.responded} />
        <SummaryStat label="Attributed bookings" value={analytics.totals.appointmentsBooked} />
        <SummaryStat label="Booking conversion rate" value={`${Math.round(analytics.rates.conversionRate)}%`} />
        <SummaryStat label="Completed visits" value={analytics.totals.completedBookings} />
      </div><p className="text-xs text-muted-foreground">{analytics.attributionDays}-day attribution for sends in the selected period. Customer rates are counted once per campaign; cancelled/no-show bookings are excluded. Open a campaign to inspect linked replies and bookings.</p></div>}

      {analytics && <section className="space-y-2" aria-label="Campaign financial summary"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryStat label="Booking value" value={campaignMoney(analytics.totals.bookedValue, analytics.currency)} />
        <SummaryStat label="Received revenue · after refunds" value={campaignMoney(analytics.totals.revenue, analytics.currency)} />
        <SummaryStat label="Actual campaign cost" value={analytics.totals.cost === null ? "Incomplete" : campaignMoney(analytics.totals.cost, analytics.currency)} />
        <SummaryStat label="Campaign ROI" value={analytics.rates.roi === null ? "Unavailable" : `${analytics.rates.roi.toLocaleString()}%`} />
      </div><p className="text-xs text-muted-foreground">Financial totals follow sends in the selected period and include later payments/refunds. {analytics.unavailableCostCampaigns > 0 ? `${analytics.unavailableCostCampaigns} campaign(s) need a recorded cost in the current currency or a complete send period. Known cost subtotal: ${campaignMoney(analytics.totals.knownCost, analytics.currency)}.` : "ROI uses recorded payments after refunds and manually recorded campaign costs."} Open a campaign for payment and cost details.</p></section>}

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={statusFilter === "" ? "default" : "outline"}
          onClick={() => {
            setPage(1);
            setStatusFilter("");
          }}
        >
          All
        </Button>
        {CAMPAIGN_STATUSES.map((status) => (
          <Button
            key={status}
            size="sm"
            variant={statusFilter === status ? "default" : "outline"}
            onClick={() => {
              setPage(1);
              setStatusFilter(status);
            }}
          >
            {status === "scheduled" ? "Planned" : status}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="grid h-40 place-items-center">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : campaigns.length === 0 ? (
            <div className="grid h-40 place-items-center text-sm text-muted-foreground">
              No campaigns yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Targeted</TableHead>
                    <TableHead className="text-right">Sent</TableHead>
                    <TableHead className="text-right">Delivered</TableHead>
                    <TableHead className="text-right">Read</TableHead>
                    <TableHead className="text-right">Failed</TableHead>
                    <TableHead className="text-right" title="Unique customers who replied">Replied</TableHead>
                    <TableHead className="text-right">Bookings</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.map((campaign) => (
                    <TableRow
                      key={campaign._id}
                      className="cursor-pointer"
                      onClick={() => setViewingId(campaign._id)}
                    >
                      <TableCell className="font-medium">
                        {campaign.name}
                      </TableCell>
                      <TableCell>{campaign.type.replace("_", " ")}</TableCell>
                      <TableCell>
                        <CampaignStatusBadge status={campaign.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        {campaign.metrics.totalTargeted}
                      </TableCell>
                      <TableCell className="text-right">
                        {campaign.metrics.sent}
                      </TableCell>
                      <TableCell className="text-right">{campaign.metrics.delivered}</TableCell>
                      <TableCell className="text-right">{campaign.metrics.read}</TableCell>
                      <TableCell className="text-right">{campaign.metrics.failed}</TableCell>
                      <TableCell className="text-right">{campaign.metrics.responded}</TableCell>
                      <TableCell className="text-right">{campaign.metrics.appointmentsBooked}</TableCell>
                      <TableCell>
                        {new Date(campaign.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {data && data.pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
              <span>
                Page {data.pagination.page} of {data.pagination.pages}
                {isFetching && " · updating..."}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <CampaignFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        campaign={null}
      />

      <CampaignDetailSheet
        campaignId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
        onLaunch={() => {
          const campaign = campaigns.find((c) => c._id === viewingId);
          if (campaign) setLaunchingCampaign(campaign);
        }}
      />

      <LaunchCampaignDialog
        campaign={launchingCampaign}
        onOpenChange={(open) => !open && setLaunchingCampaign(null)}
      />
    </div>
  );
}

function SummaryStat({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-semibold">{value}</div>
      </CardContent>
    </Card>
  );
}
