// src/components/campaigns/campaign-detail-sheet.tsx
"use client";

import { Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CampaignDeliveryReport } from "@/components/campaigns/campaign-delivery-report";
import { useCampaign } from "@/hooks/use-campaigns";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { CampaignActions } from "@/components/campaigns/campaign-actions";
import { Button } from "@/components/ui/button";
import { useAudience } from "@/hooks/use-audience";

export function CampaignDetailSheet({
  campaignId,
  onOpenChange,
  onLaunch,
}: {
  campaignId: string | null;
  onOpenChange: (open: boolean) => void;
  onLaunch: () => void;
}) {
  const { data: campaign, isLoading, isError, refetch } = useCampaign(campaignId);
  const audience = useAudience();

  return (
    <Sheet open={Boolean(campaignId)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {isError ? <div className="p-5"><SheetHeader><SheetTitle>Campaign unavailable</SheetTitle></SheetHeader><p className="mt-3 text-sm text-muted-foreground">Could not load campaign details.</p><Button variant="outline" className="mt-3" onClick={() => void refetch()}>Try again</Button></div> : isLoading || !campaign ? (
          <div className="grid h-full place-items-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>{campaign.name}</SheetTitle>
            </SheetHeader>

            <div className="mt-4 space-y-4 px-4 pb-6">
              <div className="flex items-center gap-2">
                <CampaignStatusBadge status={campaign.status} />
                <span className="text-xs text-muted-foreground">
                  {campaign.type.replace("_", " ")}
                </span>
              </div>

              <CampaignActions campaign={campaign} onLaunch={onLaunch} />
              {campaign.status === "scheduled" && campaign.scheduledAt && (
                <p className="text-sm text-muted-foreground">
                  Planned for {new Date(campaign.scheduledAt).toLocaleString()}. Sending requires a manual launch.
                </p>
              )}
              <div className="space-y-1 rounded-md border p-3 text-sm"><p className="font-medium">Target audience</p><p className="text-muted-foreground">Label: {campaign.target.labelId ? audience.data?.labels.find((item) => item._id === campaign.target.labelId)?.name || "Unavailable label" : "Any"}</p><p className="text-muted-foreground">Segment: {campaign.target.segmentId ? audience.data?.segments.find((item) => item._id === campaign.target.segmentId)?.name || "Unavailable segment" : "Any"}</p><p className="text-xs text-muted-foreground">Active opted-in customers only. Audience is refreshed at launch.</p></div>

              <CampaignDeliveryReport key={campaign._id} campaignId={campaign._id} />

              <div className="rounded-md border p-3 text-sm">
                <div className="font-medium">Custom text</div>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                  {campaign.message}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">Approved template: {campaign.whatsappTemplate?.templateName} ({campaign.whatsappTemplate?.language}). Custom text and approved templates are separate send modes.</p>
                {campaign.execution?.sendMode && <p className="mt-2 text-xs font-medium">Launched using: {campaign.execution.sendMode === "text" ? "Custom text" : "Approved template"}</p>}
              </div>

              {campaign.failureReason && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {campaign.failureReason}
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
