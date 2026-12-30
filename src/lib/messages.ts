// src/lib/messages.ts
import { apiRequest } from "@/lib/api";

export type MessageDirection = "in" | "out";
export type ConversationStatus = "open" | "pending" | "resolved";
export type ConversationState = { status: ConversationStatus; assignedTo: { _id: string; name: string; role: string } | null };
export type MessageStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "bounced"
  | "deleted"
  | "expired";

export type MessageType =
  | "booking_confirmation"
  | "booking_reminder"
  | "booking_cancellation"
  | "booking_rescheduled"
  | "booking_followup"
  | "campaign_winback"
  | "campaign_promo"
  | "campaign_review"
  | "campaign_birthday"
  | "campaign_announcement"
  | "manual"
  | "quick_reply"
  | "ai_reply"
  | "inbound"
  | "inbound_reply";

export type Message = {
  _id: string;
  direction: MessageDirection;
  contentType:
    | "text"
    | "media"
    | "interactive"
    | "template"
    | "location"
    | "contact";
  content?: string;
  campaignId?: string;
  template?: { name?: string; language?: string; contentVerified?: boolean };
  status: MessageStatus;
  type: MessageType;
  waCustomerPhone?: string;
  customerId?:
    | string
    | {
        _id: string;
        name: string;
        phone: string;
        whatsappNumber?: string;
        optedOut?: boolean;
        whatsappOptIn?: boolean;
      };
  staffId?: { _id: string; name: string };
  sentAt: string;
  createdAt: string;
};

export function messageDisplayText(message: Message): string {
  // Older campaign logs incorrectly recorded the draft as template content.
  if (message.contentType === "template" && (message.campaignId || message.type.startsWith("campaign_")) && !message.template?.contentVerified) {
    return `WhatsApp template: ${message.template?.name || "approved template"}${message.template?.language ? ` (${message.template.language})` : ""}`;
  }
  return message.content ?? `[${message.contentType}]`;
}

export type ConversationThread = {
  customerId: string;
  customer: {
    _id: string;
    name: string;
    phone: string;
    whatsappNumber?: string;
    optedOut?: boolean;
    whatsappOptIn?: boolean;
    whatsappOptInAt?: string;
    whatsappOptInSource?: string;
  };
  customerServiceWindowOpen: boolean;
  conversation: ConversationState;
  messages: Message[];
  nextBefore: string | null;
};

export type Conversation = {
  conversation: ConversationState;
  customer: {
    _id: string;
    name: string;
    phone: string;
    whatsappNumber?: string;
    optedOut: boolean;
    whatsappOptIn: boolean;
  };
  lastMessage: Message;
  lastMessageAt: string;
  unreadCount: number;
  needsHuman: boolean;
};

type ApiEnvelope<T> = { success: boolean; message: string; data: T };

export async function getInbox(
  params: {
    limit?: number;
    status?: "all" | "unread" | "needs_human";
    conversationStatus?: "all" | ConversationStatus;
    assignment?: "all" | "mine" | "unassigned";
    search?: string;
    labelId?: string;
    segmentId?: string;
  },
  token: string,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const res = await apiRequest<
    ApiEnvelope<{ conversations: Conversation[]; total: number }>
  >(`/messages/inbox?${query.toString()}`, { token });
  return res.data;
}

export async function getConversationAssignees(token: string) {
  const res = await apiRequest<ApiEnvelope<{ assignees: NonNullable<ConversationState["assignedTo"]>[] }>>("/messages/conversations/assignees", { token });
  return res.data.assignees;
}

export async function updateConversation(customerId: string, data: { status?: ConversationStatus; assignedTo?: string | null }, token: string) {
  const res = await apiRequest<ApiEnvelope<{ conversation: ConversationState }>>(`/messages/conversations/${customerId}`, { method: "PATCH", token, body: JSON.stringify(data) });
  return res.data.conversation;
}

export async function getConversationThread(
  customerId: string,
  params: { before?: string; limit?: number },
  token: string,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const res = await apiRequest<
    ApiEnvelope<ConversationThread>
  >(`/messages/conversations/${customerId}?${query.toString()}`, { token });
  return res.data;
}

export async function sendTextMessage(
  body: { customerId: string; text: string; type?: MessageType },
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<{ message: Message }>>(
    "/messages/text",
    {
      method: "POST",
      body: JSON.stringify(body),
      token,
    },
  );
  return res.data.message;
}

export async function sendTemplateMessage(
  body: {
    customerId: string;
    templateName: string;
    language?: string;
    components?: unknown[];
    type?: MessageType;
  },
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<{ message: Message }>>(
    "/messages/template",
    {
      method: "POST",
      body: JSON.stringify(body),
      token,
    },
  );
  return res.data.message;
}

export async function markMessageRead(messageId: string, token: string) {
  const res = await apiRequest<ApiEnvelope<{ message: Message }>>(
    `/messages/${messageId}/read`,
    {
      method: "PATCH",
      token,
    },
  );
  return res.data.message;
}

export async function markConversationRead(
  customerId: string,
  token: string,
) {
  const res = await apiRequest<ApiEnvelope<{ updated: number }>>(
    `/messages/conversations/${customerId}/read`,
    {
      method: "PATCH",
      token,
    },
  );
  return res.data;
}
