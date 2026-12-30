// src/app/onboarding/step-5/page.tsx
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import { useStepGuard } from "@/components/onboarding/use-step-guard";
import { finishWorkspaceSetup, patchOnboardingStep } from "@/lib/business";
import { ApiError } from "@/lib/api";

export default function OnboardingStep5Page() {
  useStepGuard(5);
  const { token } = useOnboarding();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function continueWithoutWhatsApp() {
    setFormError("");
    setIsFinishing(true);
    try {
      await finishWorkspaceSetup(token);
      await queryClient.invalidateQueries({ queryKey: ["workspace-status"] });
      router.replace("/dashboard");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not finish workspace setup.");
    } finally {
      setIsFinishing(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError("");
    setIsSubmitting(true);

    const form = new FormData(event.currentTarget);
    const body = {
      phoneNumberId: String(form.get("phoneNumberId") ?? "").trim(),
      wabaId: String(form.get("wabaId") ?? "").trim() || undefined,
      accessToken: String(form.get("accessToken") ?? "").trim(),
    };

    try {
      // Completing step 5 flips onboardingComplete=true on the backend.
      await patchOnboardingStep(5, body, token);
      await queryClient.invalidateQueries({ queryKey: ["workspace-status"] });
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setErrors(
          Object.fromEntries(err.details.map((d) => [d.field, d.message])),
        );
      }
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your workspace is ready</CardTitle>
        <p className="text-sm text-muted-foreground">
          WhatsApp is optional at this stage. Start managing customers, bookings
          and reports now, then connect WhatsApp from Settings when you are ready.
        </p>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <p className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">WhatsApp sending and receiving stay unavailable until a verified connection is ready. Continuing now will not connect a number or send any messages.</p>
          {formError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
          <Button className="w-full" onClick={continueWithoutWhatsApp} disabled={isFinishing || isSubmitting}>{isFinishing ? "Opening your workspace…" : "Set up WhatsApp later — open dashboard"}</Button>
          <Button className="w-full" variant="outline" aria-expanded={showAdvanced} aria-controls="manual-whatsapp-setup" onClick={() => setShowAdvanced((value) => !value)} disabled={isFinishing || isSubmitting}>{showAdvanced ? "Hide advanced setup" : "Connect manually (advanced)"}</Button>
          {!showAdvanced && <Button className="w-full" variant="ghost" onClick={() => router.push("/onboarding/step-4")} disabled={isFinishing}>Back</Button>}
        </div>
        {showAdvanced && <form id="manual-whatsapp-setup" className="mt-5 space-y-4 rounded-lg border p-4" onSubmit={handleSubmit}>
          <p className="text-sm text-muted-foreground">For businesses that already have their Cloud API setup details. Zario verifies these with Meta before enabling messaging.</p>
          <Field label="Phone Number ID" error={errors.phoneNumberId}>
            <Input name="phoneNumberId" required placeholder="1029384756" />
          </Field>
          <Field label="WhatsApp Business Account ID" error={errors.wabaId}>
            <Input name="wabaId" required placeholder="9876543210" />
          </Field>
          <Field
            label="Access token"
            error={errors.accessToken}
          >
            <Input name="accessToken" type="password" required autoComplete="off" placeholder="Paste your Meta access token" />
          </Field>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => router.push("/onboarding/step-4")}
            >
              <ArrowLeft className="size-4" />
              Back
            </Button>
            <Button className="flex-1" disabled={isSubmitting} type="submit">
              <MessageCircle className="size-4" />
              {isSubmitting ? "Connecting..." : "Verify and connect"}
            </Button>
          </div>
        </form>}
      </CardContent>
    </Card>
  );
}
