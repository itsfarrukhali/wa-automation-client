// src/components/campaigns/campaign-form-dialog.tsx
"use client";

import { FormEvent, useState } from "react";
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
import { TargetBuilder } from "@/components/campaigns/target-builder";
import { PreviewRecipientsPanel } from "@/components/campaigns/preview-recipients-panel";
import { useCreateCampaign, useUpdateCampaign } from "@/hooks/use-campaigns";
import { useTemplateList } from "@/hooks/use-templates";
import { ApiError } from "@/lib/api";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import {
  CAMPAIGN_TYPES,
  type Campaign,
  type CampaignTarget,
} from "@/lib/campaigns";

const TEMPLATE_VARIABLE_HINT =
  "Use {{name}}, {{business}}, {{date}}, {{time}} as placeholders.";

function localDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

type CampaignFormProps = { open: boolean; onOpenChange: (open: boolean) => void; campaign: Campaign | null };
export function CampaignFormDialog(props: CampaignFormProps) {
  return props.open ? <CampaignFormContent key={props.campaign?._id ?? "new"} {...props} /> : null;
}
function CampaignFormContent({
  open,
  onOpenChange,
  campaign,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaign: Campaign | null;
}) {
  const isEdit = Boolean(campaign);
  const createCampaign = useCreateCampaign();
  const updateCampaign = useUpdateCampaign();
  const { data: templateData } = useTemplateList();
  const approvedTemplates = (templateData?.templates ?? []).filter(
    (t) => t.status === "APPROVED",
  );

  const [target, setTarget] = useState<CampaignTarget>(campaign?.target ?? {});
  const [campaignType, setCampaignType] = useState<string>(campaign?.type ?? "promo");
  const [selectedTemplateName, setSelectedTemplateName] = useState(campaign?.whatsappTemplate?.templateName ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const selectedTemplate = approvedTemplates.find(
    (template) => template.name === selectedTemplateName,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError("");

    const form = new FormData(event.currentTarget);
    const plannedTime = String(form.get("scheduledAt") ?? "");
    const plannedDate = plannedTime ? new Date(plannedTime) : null;
    if (plannedDate && !Number.isFinite(plannedDate.getTime())) {
      setErrors({ scheduledAt: "Choose a valid planned launch time." });
      return;
    }
    const templateName = selectedTemplateName;
    if (!templateName) { setFormError("Select an approved WhatsApp template."); return; }
    const template = approvedTemplates.find(
      (item) => item.name === templateName,
    );
    const body = {
      name: String(form.get("name") ?? "").trim(),
      description: String(form.get("description") ?? "").trim() || undefined,
      type: String(form.get("type") ?? "promo") as Campaign["type"],
      message: String(form.get("message") ?? "").trim(),
      whatsappTemplate: {
        templateName,
        language:
          template?.language ??
          campaign?.whatsappTemplate?.language ??
          "en_US",
        category:
          template?.category ??
          campaign?.whatsappTemplate?.category ??
          "MARKETING",
      },
      scheduledAt: plannedDate?.toISOString() ?? (isEdit ? null : undefined),
      target,
    };

    try {
      if (isEdit && campaign) {
        await updateCampaign.mutateAsync({ id: campaign._id, body });
      } else {
        await createCampaign.mutateAsync(body as never);
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setErrors(
          Object.fromEntries(err.details.map((d) => [d.field, d.message])),
        );
      }
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  const isSubmitting = createCampaign.isPending || updateCampaign.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit campaign" : "New campaign"}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Campaign name" error={errors.name}>
              <Input
                name="name"
                defaultValue={campaign?.name}
                required
                maxLength={150}
                placeholder="July win-back"
              />
            </Field>
            <Field label="Type" error={errors.type}>
              <input type="hidden" name="type" value={campaignType} /><ChoiceMenu label="Campaign type" className="w-full" value={campaignType} onChange={setCampaignType} options={CAMPAIGN_TYPES.map((type) => ({ value: type, label: type.replaceAll("_", " ") }))} />
            </Field>
          </div>

          <Field label="Description (optional)" error={errors.description}>
            <Input
              name="description"
              defaultValue={campaign?.description}
              maxLength={500}
            />
          </Field>

          <Field
            label="Custom text"
            error={errors.message}
            hint={`${TEMPLATE_VARIABLE_HINT} Choose Custom text at launch to send this message within the 24-hour reply window. Template mode sends the approved template instead.`}
          >
            <textarea
              name="message"
              defaultValue={campaign?.message}
              required
              maxLength={1024}
              rows={4}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
              placeholder="Hi {{name}}! We miss you at {{business}}. Come back this week for 20% off."
            />
          </Field>

          <div className="space-y-2">
            <Field
              label="WhatsApp template"
              error={errors["whatsappTemplate.templateName"]}
            >
              <ChoiceMenu label="Campaign WhatsApp template" className="w-full" value={selectedTemplateName} onChange={setSelectedTemplateName} options={[{ value: "", label: "Select approved template" }, ...approvedTemplates.map((template) => ({ value: template.name, label: `${template.name} (${template.language})` }))]} />
              {approvedTemplates.length === 0 && (
                <span className="text-xs text-amber-700">
                  No approved templates yet — sync/approve one first.
                </span>
              )}
            </Field>
            {selectedTemplate && (
              <p className="text-xs text-muted-foreground">
                Meta language: {selectedTemplate.language} · Category: {selectedTemplate.category}
              </p>
            )}
          </div>

          <Field
            label="Planned launch time (optional)"
            error={errors.scheduledAt}
            hint="Uses your browser’s local time. Open the campaign and select Launch to send it."
          >
            <Input
              name="scheduledAt"
              type="datetime-local"
              defaultValue={localDateTime(campaign?.scheduledAt)}
            />
          </Field>

          <TargetBuilder target={target} onChange={setTarget} />
          <PreviewRecipientsPanel target={target} />

          {formError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {formError}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : isEdit
                  ? "Save changes"
                  : "Create campaign"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
