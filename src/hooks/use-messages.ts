// src/hooks/use-messages.ts
"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  InfiniteData,
  QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { API_BASE_URL } from "@/lib/api";
import {
  ConversationThread,
  Message,
  getConversationThread,
  getInbox,
  markMessageRead,
  sendTemplateMessage,
  sendTextMessage,
  markConversationRead,
  getConversationAssignees,
  updateConversation,
  type ConversationStatus,
  type InboxParams,
  type MessageCursor,
  type MessageSearchFilters,
  setConversationPin,
} from "@/lib/messages";

const KEY = "messages";
const FALLBACK_REFETCH_INTERVAL_MS = 5_000;
type RealtimeStatus = "connecting" | "connected" | "disconnected";
type MessageEvent = {
  action?: string;
  customerId?: string;
  messageId?: string;
  message?: Message;
};

let realtimeStatus: RealtimeStatus = "disconnected";
const realtimeListeners = new Set<() => void>();

const subscribeToRealtimeStatus = (listener: () => void) => {
  realtimeListeners.add(listener);
  return () => realtimeListeners.delete(listener);
};

const getRealtimeStatus = () => realtimeStatus;

const setRealtimeStatus = (status: RealtimeStatus) => {
  if (status === realtimeStatus) return;
  realtimeStatus = status;
  realtimeListeners.forEach((listener) => listener());
};

export function useMessageRealtimeStatus() {
  return useSyncExternalStore(
    subscribeToRealtimeStatus,
    getRealtimeStatus,
    getRealtimeStatus,
  );
}

export function useInbox(
  params: InboxParams = {},
) {
  const { token } = useAuth();
  return useQuery({
    queryKey: [KEY, "inbox", params],
    queryFn: () => getInbox({ limit: 50, ...params }, token as string),
    enabled: Boolean(token),
    // Events are process-local on the backend, so another server instance may
    // receive a webhook without notifying this connection.
    refetchInterval: FALLBACK_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useInboxPages(params: InboxParams) {
  const { token } = useAuth();
  return useInfiniteQuery({ queryKey: [KEY, "inbox", "pages", params], queryFn: ({ pageParam }) => getInbox({ ...params, limit: 50, page: pageParam }, token as string), initialPageParam: 1, getNextPageParam: (last) => last.pagination.hasMore ? last.pagination.page + 1 : undefined, enabled: Boolean(token), refetchInterval: FALLBACK_REFETCH_INTERVAL_MS, refetchIntervalInBackground: false, refetchOnWindowFocus: true });
}

export function usePinConversation() {
  const { token } = useAuth();
  const client = useQueryClient();
  return useMutation({ mutationFn: ({ customerId, pinned }: { customerId: string; pinned: boolean }) => setConversationPin(customerId, pinned, token as string), onSuccess: () => client.invalidateQueries({ queryKey: [KEY, "inbox"] }) });
}

export function useConversationSearch(customerId: string | null, filters: MessageSearchFilters, enabled: boolean) {
  const { token } = useAuth();
  return useInfiniteQuery({ queryKey: [KEY, "thread-search", customerId, filters], queryFn: ({ pageParam }) => getConversationThread(customerId as string, { ...filters, ...pageParam, limit: 50 }, token as string), initialPageParam: undefined as MessageCursor | undefined, getNextPageParam: (last) => last.hasMore && last.nextBefore && !filters.anchorId ? { before: last.nextBefore, beforeId: last.nextBeforeId ?? undefined } : undefined, enabled: Boolean(token && customerId && enabled), refetchInterval: FALLBACK_REFETCH_INTERVAL_MS, refetchIntervalInBackground: false });
}

export function useConversationThread(customerId: string | null) {
  const { token } = useAuth();
  return useInfiniteQuery({
    queryKey: [KEY, "thread", customerId],
    queryFn: ({ pageParam }) =>
      getConversationThread(
        customerId as string,
        { ...pageParam, limit: 50 },
        token as string,
      ),
    initialPageParam: undefined as MessageCursor | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextBefore
        ? { before: lastPage.nextBefore, beforeId: lastPage.nextBeforeId ?? undefined }
        : undefined,
    enabled: Boolean(token) && Boolean(customerId),
    refetchInterval: FALLBACK_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useConversationAssignees() {
  const { token, user } = useAuth();
  return useQuery({ queryKey: [KEY, "assignees"], queryFn: () => getConversationAssignees(token as string), enabled: Boolean(token && user && user.role !== "staff") });
}

export function useUpdateConversation() {
  const { token } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ customerId, ...data }: { customerId: string; status?: ConversationStatus; assignedTo?: string | null }) => updateConversation(customerId, data, token as string),
    onSuccess: (_data, variables) => {
      void client.invalidateQueries({ queryKey: [KEY, "thread", variables.customerId] });
      void client.invalidateQueries({ queryKey: [KEY, "inbox"] });
    },
  });
}

type ThreadHistory = InfiniteData<ConversationThread, MessageCursor | undefined>;

export function useMessageEvents() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!token) return;

    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 1_000;

    const connect = async () => {
      setRealtimeStatus("connecting");
      try {
        const response = await fetch(`${API_BASE_URL}/messages/events`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          throw new Error(`Message event stream failed (${response.status})`);
        }

        retryDelay = 1_000;
        setRealtimeStatus("connected");
        queryClient.invalidateQueries({ queryKey: [KEY] });
        queryClient.invalidateQueries({ queryKey: ["campaigns"] });
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          for (const block of events) {
            const eventLine = block
              .split("\n")
              .find((line) => line.startsWith("event:"));
            const dataLine = block
              .split("\n")
              .find((line) => line.startsWith("data:"));
            if (!dataLine || eventLine?.slice(6).trim() !== "message.updated") {
              continue;
            }
            try {
              const event = JSON.parse(dataLine.slice(5).trim()) as MessageEvent;
              applyMessageEvent(queryClient, event);
            } catch {
              // Ignore malformed events and keep the stream alive.
            }
          }
        }

        if (!controller.signal.aborted) throw new Error("Message stream closed");
      } catch {
        if (controller.signal.aborted) return;
        setRealtimeStatus("disconnected");
        const jitter = Math.floor(Math.random() * Math.min(retryDelay, 1_000));
        retryTimer = setTimeout(connect, retryDelay + jitter);
        retryDelay = Math.min(retryDelay * 2, 30_000);
      }
    };

    connect();
    return () => {
      controller.abort();
      if (retryTimer) clearTimeout(retryTimer);
      setRealtimeStatus("disconnected");
    };
  }, [queryClient, token]);
}

export function useSendTextMessage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { customerId: string; text: string }) =>
      sendTextMessage(body, token as string),
    onMutate: async (variables) => {
      return addOptimisticMessage(queryClient, variables.customerId, {
        content: variables.text,
        contentType: "text",
      });
    },
    onError: (_error, variables, context) => {
      restoreThread(queryClient, variables.customerId, context?.previous);
    },
    onSuccess: (message, variables, context) => {
      replaceOptimisticMessage(
        queryClient,
        variables.customerId,
        context?.optimisticId,
        message,
      );
      if (realtimeStatus !== "connected") {
        queryClient.invalidateQueries({ queryKey: [KEY, "inbox"] });
      }
    },
  });
}

export function useSendTemplateMessage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      customerId: string;
      templateName: string;
      language?: string;
      components?: unknown[];
    }) => sendTemplateMessage(body, token as string),
    onMutate: async (variables) => {
      return addOptimisticMessage(queryClient, variables.customerId, {
        content: variables.templateName,
        contentType: "template",
      });
    },
    onError: (_error, variables, context) => {
      restoreThread(queryClient, variables.customerId, context?.previous);
    },
    onSuccess: (message, variables, context) => {
      replaceOptimisticMessage(
        queryClient,
        variables.customerId,
        context?.optimisticId,
        message,
      );
      if (realtimeStatus !== "connected") {
        queryClient.invalidateQueries({ queryKey: [KEY, "inbox"] });
      }
      queryClient.invalidateQueries({ queryKey: ["templates", "list"] });
    },
  });
}

async function addOptimisticMessage(
  queryClient: ReturnType<typeof useQueryClient>,
  customerId: string,
  input: Pick<Message, "content" | "contentType">,
) {
  const queryKey = [KEY, "thread", customerId] as const;
  await queryClient.cancelQueries({ queryKey });
  const previous = queryClient.getQueryData<ThreadHistory>(queryKey);
  const now = new Date().toISOString();
  const optimisticId = `optimistic-${Date.now()}`;
  const optimisticMessage: Message = {
    _id: optimisticId,
    direction: "out",
    content: input.content,
    contentType: input.contentType,
    status: "pending",
    type: "manual",
    customerId,
    sentAt: now,
    createdAt: now,
  };

  queryClient.setQueryData<ThreadHistory>(queryKey, (current) => {
    if (!current?.pages[0]) return current;
    return {
      ...current,
      pages: [
        {
          ...current.pages[0],
          messages: [optimisticMessage, ...current.pages[0].messages],
        },
        ...current.pages.slice(1),
      ],
    };
  });
  return { previous, optimisticId };
}

function restoreThread(
  queryClient: ReturnType<typeof useQueryClient>,
  customerId: string,
  previous?: ThreadHistory,
) {
  if (previous) {
    queryClient.setQueryData([KEY, "thread", customerId], previous);
  }
}

function replaceOptimisticMessage(
  queryClient: ReturnType<typeof useQueryClient>,
  customerId: string,
  optimisticId: string | undefined,
  message: Message,
) {
  queryClient.setQueryData<ThreadHistory>(
    [KEY, "thread", customerId],
    (current) => {
      if (!current) return current;
      // A delivery webhook can arrive before the send request finishes. Keep
      // that newer status instead of replacing it with the original "sent".
      const liveMessage = current.pages
        .flatMap((page) => page.messages)
        .find((item) => item._id === message._id);
      const resolvedMessage = liveMessage ? { ...message, ...liveMessage } : message;
      return {
        ...current,
        pages: current.pages.map((page, pageIndex) => {
          const withoutServerDuplicate = page.messages.filter(
            (item) => item._id !== message._id,
          );
          const messages = withoutServerDuplicate.map((item) =>
            item._id === optimisticId ? resolvedMessage : item,
          );
          if (pageIndex === 0 && !messages.some((item) => item._id === message._id)) {
            const replacedOptimistic = page.messages.some(
              (item) => item._id === optimisticId,
            );
            if (!replacedOptimistic) messages.unshift(resolvedMessage);
          }
          return { ...page, messages };
        }),
      };
    },
  );
}

function applyMessageEvent(queryClient: QueryClient, event: MessageEvent) {
  const { customerId, message, messageId } = event;
  if (customerId) void queryClient.invalidateQueries({ queryKey: [KEY, "thread-search", customerId] });
  if (message?.campaignId || message?.direction === "in" || event.action === "created_inbound" || event.action === "updated_status") {
    queryClient.invalidateQueries({ queryKey: ["campaigns"] });
  }

  if (customerId && message?._id) {
    queryClient.setQueryData<ThreadHistory>(
      [KEY, "thread", customerId],
      (current) => {
        if (!current?.pages[0]) return current;
        const existing = current.pages
          .flatMap((page) => page.messages)
          .find((item) => item._id === message._id);
        const nextMessage = existing
          ? {
              ...existing,
              ...message,
              customerId:
                typeof message.customerId === "string" &&
                typeof existing.customerId === "object"
                  ? existing.customerId
                  : message.customerId,
            }
          : message;

        return {
          ...current,
          pages: current.pages.map((page, pageIndex) => ({
            ...page,
            messages: existing
              ? page.messages.map((item) =>
                  item._id === message._id ? nextMessage : item,
                )
              : pageIndex === 0
                ? [nextMessage, ...page.messages]
                : page.messages,
          })),
        };
      },
    );
  } else if (customerId && messageId) {
    queryClient.invalidateQueries({ queryKey: [KEY, "thread", customerId] });
  }

  if (
    customerId &&
    (message?.direction === "in" ||
      event.action === "conversation_updated" ||
      event.action === "customer_opted_out" ||
      event.action === "customer_opted_in")
  ) {
    queryClient.invalidateQueries({ queryKey: [KEY, "thread", customerId] });
  }

  queryClient.invalidateQueries({ queryKey: [KEY, "inbox"] });
}

export function useMarkMessageRead() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) =>
      markMessageRead(messageId, token as string),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [KEY, "inbox"] }),
  });
}

export function useMarkConversationRead() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (customerId: string) =>
      markConversationRead(customerId, token as string),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [KEY, "inbox"] });
    },
  });
}
