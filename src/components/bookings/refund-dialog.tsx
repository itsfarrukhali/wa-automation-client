"use client";

import { useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import { useRecordRefund } from "@/hooks/use-bookings";
import type { Booking, PaymentMethod } from "@/lib/bookings";

function RefundForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reason, setReason] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const save = useRecordRefund();
  const remaining = booking.netReceived ?? booking.amountPaid;
  async function submit(event: FormEvent) {
    event.preventDefault(); setError("");
    const value = Number(amount);
    if (!value || value < 0 || value > remaining || !reason.trim() || Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) { setError("Enter a valid refund amount within the remaining received payment and a reason."); return; }
    try { await save.mutateAsync({ id: booking._id, amount: value, method, reason: reason.trim(), requestId }); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not record refund."); }
  }
  return <form className="space-y-4" onSubmit={submit}>
    <p className="text-sm text-muted-foreground">Log an already issued refund against this booking. Remaining received amount: {remaining.toLocaleString()}.</p>
    <Field label="Refund amount"><Input aria-label="Refund amount" type="number" min="0.01" max={remaining} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
    <Field label="Refund method"><ChoiceMenu className="w-full" label="Refund method" value={method} onChange={(value) => setMethod(value as PaymentMethod)} options={["cash", "card", "jazzcash", "easypaisa", "bank_transfer"].map((value) => ({ value, label: value.replaceAll("_", " ") }))} /></Field>
    <Field label="Reason"><Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required placeholder="Reason for the issued refund" /></Field>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? "Recording…" : "Record refund"}</Button></DialogFooter>
  </form>;
}

export function RefundDialog({ booking, onOpenChange }: { booking: Booking | null; onOpenChange: (open: boolean) => void }) {
  return <Dialog open={Boolean(booking)} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Record issued refund</DialogTitle></DialogHeader>{booking && <RefundForm key={booking._id} booking={booking} onClose={() => onOpenChange(false)} />}</DialogContent></Dialog>;
}
