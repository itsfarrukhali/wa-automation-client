"use client";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Users } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { previewCampaignRecipients, type CampaignTarget } from "@/lib/campaigns";

export function PreviewRecipientsPanel({ target }: { target: CampaignTarget }) {
  const { token } = useAuth();
  const preview = useQuery({ queryKey: ["campaign-audience-preview", target], queryFn: () => previewCampaignRecipients({ target, limit: 5 }, token as string), enabled: Boolean(token), retry: 1 });
  return <div className="rounded-lg border bg-muted/30 p-4"><div className="flex items-center gap-2 text-sm font-medium"><Users className="size-4" />Eligible audience</div>
    {preview.isPending ? <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />Calculating…</p> : preview.isError ? <div role="alert" className="mt-2 text-sm text-destructive"><p>{preview.error.message}</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void preview.refetch()}>Retry preview</Button></div> : <><p className="mt-1 text-2xl font-semibold">{preview.data.total}</p><p className="text-xs text-muted-foreground">Unique WhatsApp numbers, after consent and targeting filters.</p><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{preview.data.recipients.map((recipient) => <li key={recipient.id}>{recipient.name} · {recipient.phone}</li>)}{preview.data.total > preview.data.recipients.length && <li>+ {preview.data.total - preview.data.recipients.length} more</li>}</ul></>}
  </div>;
}
