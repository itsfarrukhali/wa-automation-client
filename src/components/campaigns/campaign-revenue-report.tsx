"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";
import { useRecordCampaignCost } from "@/hooks/use-campaigns";
import { campaignMoney, type CampaignFinance } from "@/lib/campaigns";

function CostForm({ campaignId, finance, onClose }: { campaignId: string; finance: CampaignFinance; onClose: () => void }) {
  const [amount, setAmount] = useState(finance.costStatus === "currency_mismatch" ? "" : finance.recordedCost?.toString() ?? "");
  const [notes, setNotes] = useState(finance.costNotes);
  const [error, setError] = useState("");
  const save = useRecordCampaignCost();
  async function submit(clear = false) {
    setError("");
    const number = Number(amount);
    if (!clear && (!amount.trim() || !Number.isFinite(number) || number < 0 || Math.abs(number * 100 - Math.round(number * 100)) > 0.00001)) { setError("Enter a valid cost with at most two decimal places."); return; }
    try { await save.mutateAsync({ id: campaignId, amount: clear ? null : number, notes: clear ? "" : notes.trim() }); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save campaign cost."); }
  }
  return <form className="space-y-4" onSubmit={(event: FormEvent) => { event.preventDefault(); void submit(); }}>
    <p className="text-sm text-muted-foreground">Record total actual campaign spend, including messaging charges and other campaign expenses.</p>
    {finance.costStatus === "currency_mismatch" && <p className="text-sm text-amber-700">Previous cost was recorded in {finance.recordedCurrency}. Enter the actual cost in {finance.currency}.</p>}
    <Field label={`Actual campaign cost (${finance.currency})`}><Input aria-label="Actual campaign cost" type="number" min="0" max="1000000000" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
    <Field label="Cost notes (optional)"><Input value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} placeholder="Messaging fees, creative costs…" /></Field>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <DialogFooter className="flex-wrap gap-2"><Button type="button" variant="ghost" disabled={save.isPending || finance.recordedCost === null} onClick={() => void submit(true)}>Mark cost unknown</Button><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save cost"}</Button></DialogFooter>
  </form>;
}

export function CampaignRevenueReport({ campaignId, finance }: { campaignId: string; finance: CampaignFinance }) {
  const [open, setOpen] = useState(false);
  const money = (value: number | null) => value === null ? "Not recorded" : campaignMoney(value, finance.currency);
  return <section className="space-y-3 border-t pt-5" aria-label="Campaign revenue and ROI">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Revenue & ROI</h3><Button size="sm" variant="outline" onClick={() => setOpen(true)}>{finance.recordedCost === null ? "Record campaign cost" : "Edit campaign cost"}</Button></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">{([
      ["Booking value", money(finance.bookedValue)], ["Received revenue", money(finance.revenue)],
      ["Campaign cost", money(finance.cost)], ["Campaign ROI", finance.roi === null ? "Unavailable" : `${finance.roi.toLocaleString()}%`],
    ] as const).map(([label, value]) => <div key={label} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-lg font-semibold">{value}</p></div>)}</div>
    <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs">{([
      ["Gross received", finance.grossReceived], ["Refunds deducted", finance.refunds], ["Outstanding booking balance", finance.outstanding], ["Net after campaign cost", finance.netAfterCampaignCost],
    ] as const).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{money(value)}</dd></div>)}</dl>
    <p className="text-xs leading-relaxed text-muted-foreground">Revenue uses recorded payments on attributed active/completed bookings, including deposits, minus refunds. Cancelled, no-show, archived and waived bookings are excluded. Booking value includes unpaid amounts. Net after campaign cost excludes service delivery expenses.</p>
    {finance.excludedReceipts > 0 && <p className="text-xs text-muted-foreground">{money(finance.excludedReceipts)} received on excluded bookings is outside this campaign revenue.</p>}
    <p className="text-xs text-muted-foreground">{finance.costStatus === "currency_mismatch" ? "ROI unavailable: recorded cost uses a different currency." : finance.cost === null ? "ROI unavailable: actual campaign cost has not been recorded." : finance.cost === 0 ? "ROI unavailable: a zero campaign cost has no percentage return." : "ROI = (received revenue − campaign cost) ÷ campaign cost × 100. Cost is manually recorded."}</p>
    {finance.costNotes && <p className="text-xs text-muted-foreground">Cost notes: {finance.costNotes}</p>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Record campaign cost</DialogTitle></DialogHeader>{open && <CostForm campaignId={campaignId} finance={finance} onClose={() => setOpen(false)} />}</DialogContent></Dialog>
  </section>;
}
