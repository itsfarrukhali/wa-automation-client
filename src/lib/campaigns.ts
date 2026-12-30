// src/lib/campaigns.ts
import { apiRequest } from "@/lib/api";

export const CAMPAIGN_TYPES = [
  "winback",
  "birthday",
  "reminder",
  "promo",
  "review",
  "announcement",
  "seasonal",
  "follow_up",
] as const;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

export const CAMPAIGN_STATUSES = [
  "draft",
  "scheduled",
  "queued",
  "processing",
  "sending",
  "paused",
  "completed",
  "failed",
  "cancelled",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const TARGET_TAGS = [
  "vip",
  "new",
  "inactive",
  "regular",
  "at_risk",
  "lost",
  "all",
] as const;
export type TargetTag = (typeof TARGET_TAGS)[number];

export const CANCEL_REASONS_HINT = "Optional — shown in campaign history";

export type CampaignFilters = {
  minVisits?: number;
  maxVisits?: number;
  minSpent?: number;
  maxSpent?: number;
  lastVisitBefore?: string;
  lastVisitAfter?: string;
  gender?: "male" | "female" | "other" | "all";
  city?: string;
};

export type CampaignTarget = {
  labelId?: string | null;
  segmentId?: string | null;
  tags?: TargetTag[];
  specificCustomers?: string[];
  excludeCustomers?: string[];
  filters?: CampaignFilters;
  estimatedRecipients?: number;
};

export type CampaignMetrics = {
  recipientsReached: number;
  replyMessages: number;
  convertedCustomers: number;
  completedBookings: number;
  attempted?: number;
  pending?: number;
  failureRate?: number;
  totalTargeted: number;
  eligibleRecipients: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  bounced: number;
  optedOut: number;
  responded: number;
  appointmentsBooked: number;
  revenue: number;
  deliveryRate: number;
  readRate: number;
  responseRate: number;
  conversionRate: number;
  cost: number | null;
  roi: number | null;
};

export type CampaignFinance = {
  currency: string; bookedValue: number; grossReceived: number; refunds: number; revenue: number;
  outstanding: number; excludedReceipts: number; cost: number | null; recordedCost: number | null;
  recordedCurrency: string | null; costStatus: "missing" | "recorded" | "currency_mismatch" | "partial_period";
  costNotes: string; costUpdatedAt: string | null; netAfterCampaignCost: number | null; roi: number | null;
};
export function campaignMoney(value: number, currency: string) {
  try { return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(value); }
  catch { return `${currency} ${value.toLocaleString()}`; }
}

export type Campaign = {
  finance?: CampaignFinance;
  _id: string;
  name: string;
  description?: string;
  type: CampaignType;
  message: string;
  whatsappTemplate: {
    templateName: string;
    language: string;
    category: string;
  };
  target: CampaignTarget;
  status: CampaignStatus;
  scheduledAt?: string | null;
  metrics: CampaignMetrics;
  execution?: { startedAt?: string; completedAt?: string; sendMode?: "text" | "template" };
  tags?: string[];
  createdBy?: { _id: string; name: string; email: string };
  failureReason?: string;
  createdAt: string;
};

export type Pagination = {
  total: number;
  page: number;
  limit: number;
  pages: number;
};
type ApiEnvelope<T> = { success: boolean; message: string; data: T };

export type CampaignListParams = {
  page?: number;
  limit?: number;
  status?: CampaignStatus;
  type?: CampaignType;
  search?: string;
};

export async function listCampaigns(params: CampaignListParams, token: string) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const res = await apiRequest<
    ApiEnvelope<{ campaigns: Campaign[]; pagination: Pagination }>
  >(`/campaigns?${query.toString()}`, { token });
  return res.data;
}

export async function getCampaign(campaignId: string, token: string) {
  const res = await apiRequest<ApiEnvelope<Campaign>>(
    `/campaigns/${campaignId}`,
    { token },
  );
  return res.data;
}

export type CampaignFormInput = {
  name: string;
  description?: string;
  type: CampaignType;
  message: string;
  whatsappTemplate: {
    templateName: string;
    language?: string;
    category?: string;
  };
  scheduledAt?: string | null;
  tags?: string[];
  target: CampaignTarget;
};

export async function createCampaign(body: CampaignFormInput, token: string) {
  const res = await apiRequest<
    ApiEnvelope<{
      campaign: Campaign;
      preview: {
        estimatedRecipients: number;
        sampleRecipients: Array<{ id: string; name: string; phone: string }>;
      };
    }>
  >("/campaigns", { method: "POST", body: JSON.stringify(body), token });
  return res.data;
}

export async function updateCampaign(
  campaignId: string,
  body: Partial<CampaignFormInput>,
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<Campaign>>(
    `/campaigns/${campaignId}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
      token,
    },
  );
  return res.data;
}

export type PreviewRecipient = {
  id: string;
  name: string;
  phone: string;
  tags: string[];
  totalVisits: number;
  totalSpent: number;
};

export async function previewCampaignRecipients(
  body: { campaignId?: string; target?: CampaignTarget; limit?: number },
  token: string,
) {
  const res = await apiRequest<
    ApiEnvelope<{ total: number; recipients: PreviewRecipient[] }>
  >("/campaigns/preview", {
    method: "POST",
    body: JSON.stringify(body),
    token,
  });
  return res.data;
}

export type LaunchDryRunResult = {
  audienceHash: string;
  dryRun: true;
  totalEligible: number;
  sendable: number;
  skippedForLimit: number;
  preview: Array<{
    customerId: string;
    name: string;
    phone: string;
    message: string;
  }>;
};

export type LaunchResult = {
  dryRun: false;
  campaign: Campaign;
  totalEligible: number;
  processed: number;
  sent: number;
  failed: number;
  skippedForLimit: number;
  results: Array<{
    customerId: string;
    action: "sent" | "failed";
    reason?: string;
  }>;
};

export async function launchCampaign(
  campaignId: string,
  body: {
    audienceHash?: string;
    dryRun?: boolean;
    allowPartial?: boolean;
    sendMode?: "text" | "template";
    limit?: number;
  },
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<LaunchDryRunResult | LaunchResult>>(
    `/campaigns/${campaignId}/launch`,
    { method: "POST", body: JSON.stringify(body), token },
  );
  return res.data;
}

export async function pauseCampaign(campaignId: string, token: string) {
  const res = await apiRequest<ApiEnvelope<Campaign>>(
    `/campaigns/${campaignId}/pause`,
    { method: "POST", token },
  );
  return res.data;
}

export async function resumeCampaign(campaignId: string, token: string) {
  const res = await apiRequest<ApiEnvelope<Campaign>>(
    `/campaigns/${campaignId}/resume`,
    { method: "POST", token },
  );
  return res.data;
}

export async function cancelCampaign(
  campaignId: string,
  reason: string | undefined,
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<Campaign>>(
    `/campaigns/${campaignId}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
      token,
    },
  );
  return res.data;
}

export async function cloneCampaign(
  campaignId: string,
  name: string | undefined,
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<Campaign>>(
    `/campaigns/${campaignId}/clone`,
    {
      method: "POST",
      body: JSON.stringify({ name }),
      token,
    },
  );
  return res.data;
}

export type CampaignAnalytics = {
  currency: string;
  unavailableCostCampaigns: number;
  partialPeriodCostCampaigns: number;
  days: number;
  attributionDays: number;
  totals: {
    campaigns: number;
    targeted: number;
    attempted: number;
    pending: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    revenue: number;
    cost: number | null;
    knownCost: number;
    netAfterCampaignCost: number | null;
    bookedValue: number;
    grossReceived: number;
    refunds: number;
    outstanding: number;
    excludedReceipts: number;
    recipientsReached: number;
    responded: number;
    replyMessages: number;
    appointmentsBooked: number;
    convertedCustomers: number;
    completedBookings: number;
  };
  rates: { deliveryRate: number; readRate: number; failureRate: number; responseRate: number; conversionRate: number; roi: number | null };
  byStatus: Record<string, number>;
  bestPerforming: Campaign | null;
};

export type CampaignReportStatus = "all" | "pending" | "sent" | "delivered" | "read" | "failed";
export type CampaignReport = {
  finance: CampaignFinance;
  attributionDays: number;
  metrics: CampaignMetrics;
  messages: Array<{
    _id: string; customerId: string | null; customerName: string; phone: string;
    status: string; sentAt?: string; deliveredAt?: string; readAt?: string; failedAt?: string;
    createdAt: string; errorCode?: string; failureReason?: string;
  }>;
  pagination: Pagination;
};

export type CampaignOutcomeKind = "replies" | "bookings";
type CampaignOutcomeBase = { _id: string; customerId: string | null; customerName: string; sourceMessageId: string; campaignSentAt: string };
export type CampaignReply = CampaignOutcomeBase & { content: string; contentType: string; sentAt: string; attributionMethod: "direct_reply" | "last_touch" };
export type CampaignBooking = CampaignOutcomeBase & { scheduledAt: string; status: import("@/lib/bookings").BookingStatus; converted: boolean; serviceName: string; bookedAt: string; totalAmount: number; grossReceived: number; refunded: number; netReceived: number; revenue: number; paymentStatus: string };
export type CampaignOutcomes = { items: (CampaignReply | CampaignBooking)[]; pagination: Pagination };

export async function getCampaignOutcomes(campaignId: string, params: { kind: CampaignOutcomeKind; page: number }, token: string) {
  const query = new URLSearchParams({ kind: params.kind, page: String(params.page), limit: "10" });
  return (await apiRequest<ApiEnvelope<CampaignOutcomes>>(`/campaigns/${campaignId}/outcomes?${query}`, { token })).data;
}

export async function getCampaignReport(campaignId: string, params: { page: number; status: CampaignReportStatus }, token: string) {
  const query = new URLSearchParams({ page: String(params.page), status: params.status, limit: "10" });
  return (await apiRequest<ApiEnvelope<CampaignReport>>(`/campaigns/${campaignId}/report?${query}`, { token })).data;
}

export async function recordCampaignCost(campaignId: string, body: { amount: number | null; notes: string }, token: string) {
  return (await apiRequest<ApiEnvelope<Campaign>>(`/campaigns/${campaignId}/cost`, { method: "PATCH", body: JSON.stringify(body), token })).data;
}

export async function getCampaignAnalytics(days: number, token: string) {
  const res = await apiRequest<ApiEnvelope<CampaignAnalytics>>(
    `/campaigns/analytics?days=${days}`,
    { token },
  );
  return res.data;
}
