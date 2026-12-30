"use client";
import Link from "next/link";
import { Tags, Plus, Check } from "lucide-react";
import { useAudience, useAudienceMutation, labelColors } from "@/hooks/use-audience";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChoiceMenu } from "@/components/ui/choice-menu";

export function CustomerLabels({ customerId, labelIds = [] }: { customerId: string; labelIds?: string[] }) {
  const audience = useAudience();
  const update = useAudienceMutation();
  const selected = audience.data?.labels.filter((label) => labelIds.includes(label._id)) ?? [];
  return <section className="space-y-3 rounded-lg border bg-slate-50/50 p-3"><div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-semibold"><Tags className="size-4 text-muted-foreground" />Labels</h3><Popover><PopoverTrigger asChild><Button size="sm" variant="outline" aria-label="Manage customer labels" className="h-7 gap-1 text-xs"><Plus className="size-3" />Manage</Button></PopoverTrigger><PopoverContent align="end" className="w-72 bg-white p-2 text-foreground shadow-xl"><p className="px-2 py-2 text-sm font-semibold">Customer labels</p><p className="px-2 pb-2 text-xs text-muted-foreground">Select to add or remove a label.</p><div className="max-h-64 space-y-1 overflow-y-auto">{audience.data?.labels.map((label) => <button key={label._id} type="button" aria-pressed={labelIds.includes(label._id)} disabled={update.isPending} onClick={() => update.mutate({ path: `${customerId}/labels/${label._id}`, method: "PATCH", body: { add: !labelIds.includes(label._id) } })} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left hover:bg-muted disabled:opacity-50"><span className={`rounded-full border px-2 py-1 text-xs ${labelColors[label.color]}`}>{label.name}</span>{labelIds.includes(label._id) && <Check className="size-4 text-emerald-700" />}</button>)}</div>{audience.data?.labels.length === 0 && <p className="p-2 text-xs text-muted-foreground">No labels created yet.</p>}<Link href="/dashboard/audience" className="mt-2 block border-t px-2 py-2 text-xs font-medium text-primary">Manage labels in Audience →</Link></PopoverContent></Popover></div>
    {audience.isLoading ? <p className="text-xs text-muted-foreground">Loading labels…</p> : audience.isError ? <p role="alert" className="text-xs text-destructive">Could not load labels.</p> : <div className="flex min-h-6 flex-wrap gap-1.5">{selected.length ? selected.map((label) => <span key={label._id} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${labelColors[label.color]}`}>{label.name}</span>) : <p className="text-xs text-muted-foreground">No labels assigned</p>}</div>}
    {update.isError && <p role="alert" className="text-xs text-destructive">{update.error.message}</p>}
  </section>;
}
export function AudienceFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data, isError } = useAudience();
  return <ChoiceMenu label="Filter by label or saved segment" className="w-full text-xs" value={value} onChange={onChange} options={[{ value: "", label: isError ? "Audience unavailable" : "All labels & segments" }, ...(data?.labels.map((label) => ({ value: `label:${label._id}`, label: `Label · ${label.name}` })) ?? []), ...(data?.segments.map((segment) => ({ value: `segment:${segment._id}`, label: `Segment · ${segment.name}` })) ?? [])]} />;
}
