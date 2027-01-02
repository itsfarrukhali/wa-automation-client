// src/lib/messages.ts
import { apiRequest } from "@/lib/api";

export type MessageDirection = "in" | "out";
export type ConversationStatus = "open" | "pending" | "resolved";
export type ConversationState = { status: ConversationStatus; assignedTo: { _id: string; name: string; role: string } | null };
export type InboxParams = { limit?: number; page?: number; status?: "all" | "unread" | "needs_human"; conversationStatus?: "all" | ConversationStatus; assignment?: "all" | "mine" | "unassigned"; search?: string; searchScope?: "all" | "contacts" | "messages" | "files"; labelId?: string; segmentId?: string };
export type MessageCursor = { before?: string; beforeId?: string };
export type MessageSearchFilters = { search?: string; dateFrom?: string; dateTo?: string; anchorId?: string };
export type InboxResult = { conversations: Conversation[]; total: number; pinnedCustomerIds: string[]; pinLimit: number; pagination: { page: number; hasMore: boolean } };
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
  media?: { type?: string; filename?: string; mimeType?: string };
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
  return message.content || message.media?.filename || `[${message.media?.type || message.contentType}]`;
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
  nextBeforeId: string | null;
  hasMore: boolean;
  totalMatched: number;
  searchTimezone: string;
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
  lastMessage: Message | null;
  isPinned: boolean;
  searchMatch: Pick<Message, "_id" | "content" | "contentType" | "sentAt" | "media"> | null;
  lastMessageAt: string;
  unreadCount: number;
  needsHuman: boolean;
};

type ApiEnvelope<T> = { success: boolean; message: string; data: T };

export async function getInbox(
  params: InboxParams,
  token: string,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const res = await apiRequest<
    ApiEnvelope<InboxResult>
  >(`/messages/inbox?${query.toString()}`, { token });
  return res.data;
}

export async function getConversationAssignees(token: string) {
  const res = await apiRequest<ApiEnvelope<{ assignees: NonNullable<ConversationState["assignedTo"]>[] }>>("/messages/conversations/assignees", { token });
  return res.data.assignees;
}

export async function setConversationPin(customerId: string, pinned: boolean, token: string) {
  const res = await apiRequest<ApiEnvelope<{ pinnedCustomerIds: string[]; pinLimit: number }>>(`/messages/conversations/${customerId}/pin`, { method: "PATCH", token, body: JSON.stringify({ pinned }) });
  return res.data;
}

export async function updateConversation(customerId: string, data: { status?: ConversationStatus; assignedTo?: string | null }, token: string) {
  const res = await apiRequest<ApiEnvelope<{ conversation: ConversationState }>>(`/messages/conversations/${customerId}`, { method: "PATCH", token, body: JSON.stringify(data) });
  return res.data.conversation;
}

export async function getConversationThread(
  customerId: string,
  params: MessageCursor & MessageSearchFilters & { limit?: number },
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
