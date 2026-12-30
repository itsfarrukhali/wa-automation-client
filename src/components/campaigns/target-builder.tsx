// src/components/campaigns/target-builder.tsx
"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { CustomerCombobox } from "@/components/bookings/customer-combobox";
import { useAudience } from "@/hooks/use-audience";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import {
  TARGET_TAGS,
  type CampaignTarget,
  type TargetTag,
} from "@/lib/campaigns";

export function TargetBuilder({
  target,
  onChange,
}: {
  target: CampaignTarget;
  onChange: (target: CampaignTarget) => void;
}) {
  const audience = useAudience();
  const [pendingCustomer, setPendingCustomer] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const selectedTags = target.tags ?? [];
  const specificCustomers = target.specificCustomers ?? [];

  function toggleTag(tag: TargetTag) {
    const next = selectedTags.includes(tag)
      ? selectedTags.filter((t) => t !== tag)
      : [...selectedTags, tag];
    onChange({ ...target, tags: next });
  }

  function addSpecificCustomer() {
    if (!pendingCustomer || specificCustomers.includes(pendingCustomer.id))
      return;
    onChange({
      ...target,
      specificCustomers: [...specificCustomers, pendingCustomer.id],
    });
    setPendingCustomer(null);
  }

  function removeSpecificCustomer(id: string) {
    onChange({
      ...target,
      specificCustomers: specificCustomers.filter((c) => c !== id),
    });
  }

  function updateFilter<K extends keyof NonNullable<CampaignTarget["filters"]>>(
    key: K,
    value: NonNullable<CampaignTarget["filters"]>[K] | undefined,
  ) {
    onChange({ ...target, filters: { ...target.filters, [key]: value } });
  }

  return (
    <div className="space-y-4 rounded-md border p-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Users className="size-4" />
        Who should receive this?
      </div>

      <div className="grid gap-3 sm:grid-cols-2"><Field label="Customer label"><ChoiceMenu label="Campaign audience label" className="w-full" value={target.labelId || ""} onChange={(value) => onChange({ ...target, labelId: value || undefined })} options={[{ value: "", label: "Any label" }, ...(audience.data?.labels.map((label) => ({ value: label._id, label: label.name })) ?? [])]} /></Field><Field label="Saved segment"><ChoiceMenu label="Campaign saved segment" className="w-full" value={target.segmentId || ""} onChange={(value) => onChange({ ...target, segmentId: value || undefined })} options={[{ value: "", label: "Any segment" }, ...(audience.data?.segments.map((segment) => ({ value: segment._id, label: segment.name })) ?? [])]} /></Field></div>
      {audience.isError && <p role="alert" className="text-xs text-destructive">Could not load labels and segments. Retry before selecting an audience.</p>}
      <p className="text-xs text-muted-foreground">All selected conditions must match. Only active, opted-in customers who have not opted out are included. Shared WhatsApp numbers receive one message. Saved segments are evaluated again at launch.</p>
      <div>
        <span className="text-sm font-medium">Automatic customer tags</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {TARGET_TAGS.map((tag) => (
            <button
              type="button"
              key={tag}
              onClick={() => toggleTag(tag)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                selectedTags.includes(tag)
                  ? "border-primary bg-primary text-white"
                  : "border-input text-muted-foreground hover:bg-muted"
              }`}
            >
              {tag === "all" ? "All customers" : tag.replace("_", " ")}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Any selected tag can match. Labels, segments, additional filters and specific customer selections narrow the audience further. With no filters, all eligible customers are included.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Min visits">
          <Input
            type="number"
            min={0}
            value={target.filters?.minVisits ?? ""}
            onChange={(e) =>
              updateFilter(
                "minVisits",
                e.target.value ? Number(e.target.value) : undefined,
              )
            }
          />
        </Field>
        <Field label="Max visits">
          <Input
            type="number"
            min={0}
            value={target.filters?.maxVisits ?? ""}
            onChange={(e) =>
              updateFilter(
                "maxVisits",
                e.target.value ? Number(e.target.value) : undefined,
              )
            }
          />
        </Field>
        <Field label="Min spent (Rs)">
          <Input
            type="number"
            min={0}
            value={target.filters?.minSpent ?? ""}
            onChange={(e) =>
              updateFilter(
                "minSpent",
                e.target.value ? Number(e.target.value) : undefined,
              )
            }
          />
        </Field>
        <Field label="Max spent (Rs)">
          <Input
            type="number"
            min={0}
            value={target.filters?.maxSpent ?? ""}
            onChange={(e) =>
              updateFilter(
                "maxSpent",
                e.target.value ? Number(e.target.value) : undefined,
              )
            }
          />
        </Field>
        <Field label="Last visit after">
          <Input
            type="date"
            value={target.filters?.lastVisitAfter?.slice(0, 10) ?? ""}
            onChange={(e) =>
              updateFilter("lastVisitAfter", e.target.value || undefined)
            }
          />
        </Field>
        <Field label="Last visit before">
          <Input
            type="date"
            value={target.filters?.lastVisitBefore?.slice(0, 10) ?? ""}
            onChange={(e) =>
              updateFilter("lastVisitBefore", e.target.value || undefined)
            }
          />
        </Field>
        <Field label="City">
          <Input
            value={target.filters?.city ?? ""}
            onChange={(e) => updateFilter("city", e.target.value || undefined)}
            placeholder="Karachi"
          />
        </Field>
        <Field label="Gender"><ChoiceMenu label="Campaign gender filter" className="w-full" value={target.filters?.gender ?? ""} onChange={(value) => updateFilter("gender", (value || undefined) as NonNullable<CampaignTarget["filters"]>["gender"])} options={[{ value: "", label: "Any" }, { value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }]} /></Field>
      </div>

      <div>
        <span className="text-sm font-medium">
          Add specific customers (optional)
        </span>
        <div className="mt-2 flex gap-2">
          <div className="flex-1">
            <CustomerCombobox
              value={pendingCustomer}
              onChange={setPendingCustomer}
            />
          </div>
          <button
            type="button"
            onClick={addSpecificCustomer}
            className="shrink-0 rounded-md border px-3 text-sm hover:bg-muted"
          >
            Add
          </button>
        </div>
        {specificCustomers.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {specificCustomers.map((id) => (
              <span
                key={id}
                className="flex items-center gap-1.5 rounded-full border bg-muted px-2.5 py-1 text-xs"
              >
                Customer {id.slice(-6)}
                <button
                  type="button"
                  onClick={() => removeSpecificCustomer(id)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
