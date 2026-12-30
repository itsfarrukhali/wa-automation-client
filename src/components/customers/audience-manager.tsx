"use client";
import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useAudience, useAudienceMutation, labelColors, type SegmentFilters } from "@/hooks/use-audience";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ChoiceMenu } from "@/components/ui/choice-menu";

const empty: SegmentFilters = { labelId: null, status: "", consent: "", minVisits: null, minSpent: null, inactiveDays: null };
export function AudienceManager({ initialKind = "labels", targetId, triggerLabel = "Manage audience" }: { initialKind?: "labels" | "segments"; targetId?: string; triggerLabel?: string }) {
  const { user } = useAuth();
  const audience = useAudience();
  const save = useAudienceMutation();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"labels" | "segments">("labels");
  const [id, setId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("blue");
  const [filters, setFilters] = useState(empty);
  const [notice, setNotice] = useState("");
  const reset = () => { setId(null); setName(""); setColor("blue"); setFilters(empty); save.reset(); };
  if (user?.role !== "owner") return null;
  return <><Button variant="outline" onClick={() => { reset(); setKind(initialKind); if (targetId) { const item = initialKind === "labels" ? audience.data?.labels.find((item) => item._id === targetId) : audience.data?.segments.find((item) => item._id === targetId); if (item) { setId(item._id); setName(item.name); if ("color" in item) setColor(item.color); if ("filters" in item) setFilters(item.filters); } } setOpen(true); }}>{triggerLabel}</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>Labels & segments</DialogTitle><DialogDescription>Labels describe a customer. Saved segments automatically find customers matching all their filters.</DialogDescription></DialogHeader>
    <div className="flex gap-2">{(["labels", "segments"] as const).map((item) => <Button key={item} variant={kind === item ? "default" : "outline"} onClick={() => { setKind(item); reset(); setNotice(""); }} className="capitalize">{item}</Button>)}</div>
    {audience.isError && <p role="alert">Could not load labels and segments.</p>}
    <form className="space-y-3 border-t pt-3" onSubmit={async (e) => { e.preventDefault(); setNotice(""); try { await save.mutateAsync({ path: `audience/${kind}${id ? `/${id}` : ""}`, method: id ? "PUT" : "POST", body: { name, ...(kind === "labels" ? { color } : { filters }) } }); reset(); setNotice("Saved successfully."); } catch { /* mutation renders the error */ } }}>
      <h3 className="font-medium">{id ? "Edit" : "Create"} {kind === "labels" ? "label" : "segment"}</h3>
      <label className="block text-sm">Name<input aria-label="Audience name" required maxLength={kind === "labels" ? 50 : 80} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-md border p-2" /></label>
      {kind === "labels" ? <div className="text-sm">Color<ChoiceMenu label="Label color" className="mt-1 w-full" value={color} onChange={setColor} options={Object.keys(labelColors).map((value) => ({ value, label: value }))} /></div> : <>
        <div className="text-sm">Label<ChoiceMenu label="Segment label" className="mt-1 w-full" value={filters.labelId || ""} onChange={(value) => setFilters({ ...filters, labelId: value || null })} options={[{ value: "", label: "Any label" }, ...(audience.data?.labels.map((label) => ({ value: label._id, label: label.name })) ?? [])]} /></div>
        <div className="grid grid-cols-2 gap-3"><div className="text-sm">Status<ChoiceMenu label="Segment status" className="mt-1 w-full" value={filters.status} onChange={(value) => setFilters({ ...filters, status: value })} options={[{ value: "", label: "Any status" }, ...["active", "inactive", "blocked"].map((value) => ({ value, label: value }))]} /></div><div className="text-sm">WhatsApp permission<ChoiceMenu label="Segment consent" className="mt-1 w-full" value={filters.consent} onChange={(value) => setFilters({ ...filters, consent: value })} options={[{ value: "", label: "Any permission" }, { value: "opted_in", label: "Opted in (not opted out)" }, { value: "opted_out", label: "Opted out" }]} /></div></div>
        {([['minVisits', 'Minimum visits'], ['minSpent', 'Minimum total spent'], ['inactiveDays', 'No visit for days']] as const).map(([key, title]) => <label key={key} className="block text-sm">{title}<input aria-label={title} type="number" min={key === "inactiveDays" ? 1 : 0} max={key === "inactiveDays" ? 3650 : 1e12} step={key === "minSpent" ? "0.01" : 1} value={filters[key] ?? ""} onChange={(e) => setFilters({ ...filters, [key]: e.target.value === "" ? null : Number(e.target.value) })} className="mt-1 w-full rounded-md border p-2" /></label>)}
        <p className="text-xs text-muted-foreground">All filters must match. “No visit for days” includes recorded past visits only; customers with no recorded visit are excluded.</p>
      </>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}{save.isError && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>{id && <Button type="button" variant="outline" onClick={reset}>Cancel edit</Button>}</div>
    </form>
  </DialogContent></Dialog></>;
}
