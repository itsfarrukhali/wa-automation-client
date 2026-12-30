"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { useAddPayment } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import type { Booking, PaymentMethod } from "@/lib/bookings";
import { ChoiceMenu } from "@/components/ui/choice-menu";

const PAYMENT_METHODS: PaymentMethod[] = [
  "cash",
  "card",
  "jazzcash",
  "easypaisa",
  "bank_transfer",
];

export function PaymentDialog({
  booking,
  onOpenChange,
}: {
  booking: Booking | null;
  onOpenChange: (open: boolean) => void;
}) {
  const addPayment = useAddPayment();
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [formError, setFormError] = useState("");

  async function handleSubmit() {
    if (!booking) return;
    setFormError("");
    if (!Number.isFinite(amount) || amount <= 0 || amount > booking.amountDue || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) { setFormError("Enter a valid payment within the outstanding balance, with at most two decimal places."); return; }
    try {
      await addPayment.mutateAsync({
        id: booking._id,
        amount,
        method,
        reference: reference.trim() || undefined,
      });
      onOpenChange(false);
      setAmount(0);
      setReference("");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.details?.map((d) => d.message).join(", ") || err.message
          : "Something went wrong",
      );
    }
  }

  return (
    <Dialog open={Boolean(booking)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
        </DialogHeader>
        {booking && (
          <p className="text-sm text-muted-foreground">
            Outstanding:{" "}
            <span className="font-medium text-foreground">
              Rs {booking.amountDue.toLocaleString()}
            </span>
          </p>
        )}
        <Field label="Amount (Rs)">
          <Input
            type="number"
            min={0.01}
            step={0.01}
            max={booking?.amountDue}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
        </Field>
        <Field label="Method">
          <ChoiceMenu className="w-full" label="Payment method" value={method} onChange={(value) => setMethod(value as PaymentMethod)} options={PAYMENT_METHODS.map((value) => ({ value, label: value.replaceAll("_", " ") }))} />
        </Field>
        <Field label="Reference (optional)">
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Transaction ID"
          />
        </Field>
        {formError && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={addPayment.isPending} onClick={handleSubmit}>
            {addPayment.isPending ? "Saving..." : "Record payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
