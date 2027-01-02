// src/components/messages/conversation-list.tsx
"use client";

import { formatDistanceToNow } from "date-fns";
import { AlertCircle, MessageCircleMore, Search, Pin, PinOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useInboxPages, usePinConversation, useMessageRealtimeStatus } from "@/hooks/use-messages";
import { inboxRows } from "@/lib/inbox-view";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import type { ConversationStatus } from "@/lib/messages";
import { messageDisplayText } from "@/lib/messages";
import { AudienceFilter } from "@/components/customers/customer-labels";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import { Button } from "@/components/ui/button";
import { SlidersHorizontal, X } from "lucide-react";
import { useAudience } from "@/hooks/use-audience";

export function ConversationList({
  selectedCustomerId,
  onSelect,
}: {
  selectedCustomerId: string | null;
  onSelect: (customerId: string, messageId?: string) => void;
}) {
  const [status, setStatus] = useStatusFilter();
  const [search, setSearch] = useSearchFilter();
  const deferredSearch = useDebouncedValue(search.trim(), 300);
  const [searchScope, setSearchScope] = useState<"all" | "contacts" | "messages" | "files">("all");
  const pin = usePinConversation();
  const [conversationStatus, setConversationStatus] = useState<"all" | ConversationStatus>("all");
  const [assignment, setAssignment] = useState<"all" | "mine" | "unassigned">("all");
  const [audience, setAudience] = useState("");
  const audienceData = useAudience();
  const activeCount = Number(Boolean(audience)) + Number(conversationStatus !== "all") + Number(assignment !== "all");
  const audienceName = audience.startsWith("label:") ? audienceData.data?.labels.find((label) => label._id === audience.slice(6))?.name : audienceData.data?.segments.find((segment) => segment._id === audience.slice(8))?.name;
  const realtimeStatus = useMessageRealtimeStatus();
  const { data: pages, error, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInboxPages({
    status,
    conversationStatus,
    assignment,
    labelId: audience.startsWith("label:") ? audience.slice(6) : undefined,
    segmentId: audience.startsWith("segment:") ? audience.slice(8) : undefined,
    search: deferredSearch || undefined,
    searchScope,
  });

  const data = pages?.pages[0];
  const conversations = inboxRows(pages?.pages ?? []);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="space-y-4 border-b p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Inbox</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {data ? `${data.total} result${data.total === 1 ? "" : "s"} · ${data.pinnedCustomerIds.length}/3 pinned` : "Customer conversations"}
            </p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
            <span
              className={cn(
                "size-2 rounded-full",
                realtimeStatus === "connected"
                  ? "bg-emerald-500"
                  : realtimeStatus === "connecting"
                    ? "animate-pulse bg-amber-500"
                    : "bg-slate-400",
              )}
            />
            {realtimeStatus === "connected" ? "Live" : realtimeStatus === "connecting" ? "Connecting" : "Reconnecting"}
          </span>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Name, phone, message or filename"
            aria-label="Search inbox"
            maxLength={100}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <ChoiceMenu label="Search inbox in" className="w-full text-xs" value={searchScope} onChange={(value) => setSearchScope(value as typeof searchScope)} options={[{ value: "all", label: "Search everything" }, { value: "contacts", label: "Contacts & phone numbers" }, { value: "messages", label: "Message history" }, { value: "files", label: "Files & media" }]} />
        {pin.isError && <p role="alert" className="text-xs text-destructive">{pin.error.message}</p>}
        <Tabs
          value={status}
          onValueChange={(v) => setStatus(v as typeof status)}
        >
          <TabsList className="w-full">
            <TabsTrigger className="flex-1" value="all">
              All
            </TabsTrigger>
            <TabsTrigger className="flex-1" value="unread">
              Unread
            </TabsTrigger>
            <TabsTrigger className="flex-1" value="needs_human">
              Needs reply
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center justify-between"><Popover><PopoverTrigger asChild><Button variant="outline" size="sm" className="gap-2"><SlidersHorizontal className="size-3.5" />Filters{activeCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{activeCount}</span>}</Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 bg-white text-foreground shadow-xl"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Filter conversations</h2><button type="button" disabled={!activeCount} className="text-xs text-primary disabled:opacity-40" onClick={() => { setAudience(""); setConversationStatus("all"); setAssignment("all"); }}>Reset</button></div><div className="space-y-1.5"><p className="text-xs text-muted-foreground">Audience</p><AudienceFilter value={audience} onChange={setAudience} /></div><div className="space-y-1.5"><p className="text-xs text-muted-foreground">Status</p><ChoiceMenu label="Filter by conversation status" className="w-full text-xs" value={conversationStatus} onChange={(value) => setConversationStatus(value as typeof conversationStatus)} options={[{ value: "all", label: "All statuses" }, ...["open", "pending", "resolved"].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))]} /></div><div className="space-y-1.5"><p className="text-xs text-muted-foreground">Assignment</p><ChoiceMenu label="Filter by assignment" className="w-full text-xs" value={assignment} onChange={(value) => setAssignment(value as typeof assignment)} options={[{ value: "all", label: "All assignments" }, { value: "mine", label: "Assigned to me" }, { value: "unassigned", label: "Unassigned" }]} /></div></PopoverContent></Popover><span className="text-xs text-muted-foreground">{activeCount ? `${activeCount} active` : "All conversations"}</span></div>
        {activeCount > 0 && <div className="flex flex-wrap gap-1.5">{[{ value: audience, label: audienceName || "Audience", clear: () => setAudience("") }, { value: conversationStatus !== "all", label: conversationStatus, clear: () => setConversationStatus("all") }, { value: assignment !== "all", label: assignment === "mine" ? "Assigned to me" : "Unassigned", clear: () => setAssignment("all") }].filter((item) => item.value).map((item) => <button key={item.label} type="button" className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs capitalize" aria-label={`Remove ${item.label} filter`} onClick={item.clear}>{item.label}<X className="size-3" /></button>)}</div>}
      </div>

      <ScrollArea className="min-h-0 flex-1">
        {isLoading ? (
          <ConversationListSkeleton />
        ) : error ? (
          <div className="m-4 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
            Conversations could not be loaded. Check your connection and try again.
          </div>
        ) : conversations.length === 0 ? (
          <div className="grid min-h-72 place-items-center px-6 text-center">
            <div>
              <MessageCircleMore className="mx-auto size-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">No conversations found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {search ? "Try a different search." : "New WhatsApp conversations will appear here."}
              </p>
            </div>
          </div>
        ) : (
          conversations.map((conversation) => (
            <div key={conversation.customer._id} className="relative">
            <button
              type="button"
              onClick={() => onSelect(conversation.customer._id, conversation.searchMatch?._id)}
              aria-pressed={selectedCustomerId === conversation.customer._id}
              className={cn(
                "flex w-full flex-col gap-1.5 border-b px-4 py-3.5 pr-12 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                selectedCustomerId === conversation.customer._id && "bg-emerald-50/80",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold">
                  {conversation.customer.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(conversation.lastMessageAt), {
                    addSuffix: true,
                  })}
                </span>
              </div>
              {(deferredSearch || searchScope === "contacts") && <p className="truncate text-xs text-muted-foreground">{conversation.customer.whatsappNumber || conversation.customer.phone}</p>}
              <p className="truncate text-sm text-muted-foreground">
                {conversation.lastMessage?.direction === "out" && "You: "}
                {conversation.lastMessage ? messageDisplayText(conversation.lastMessage) : "No messages yet — open customer"}
              </p>
              {conversation.searchMatch && <p className="truncate text-xs text-primary">Match: {conversation.searchMatch.media?.filename || conversation.searchMatch.content || conversation.searchMatch.media?.type || "Message"}</p>}
              <div className="flex items-center gap-1.5">
                {conversation.isPinned && <Badge variant="secondary" className="gap-1 text-primary"><Pin className="size-3" />Pinned</Badge>}
                <Badge variant="secondary" className="capitalize">{conversation.conversation?.status ?? "open"}</Badge>
                {conversation.conversation?.assignedTo && <Badge variant="secondary">{conversation.conversation.assignedTo.name}</Badge>}
                {conversation.unreadCount > 0 && (
                  <Badge variant="warning">
                    {conversation.unreadCount} new
                  </Badge>
                )}
                {conversation.needsHuman && (
                  <Badge className="bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300 gap-1">
                    <AlertCircle className="size-3" />
                    Needs reply
                  </Badge>
                )}
                {!conversation.customer.whatsappOptIn && (
                  <Badge variant="secondary">Opted out</Badge>
                )}
              </div>
            </button>
            <Button type="button" size="icon" variant="ghost" className="absolute bottom-3 right-2 size-8" disabled={pin.isPending} aria-label={`${conversation.isPinned ? "Unpin" : "Pin"} ${conversation.customer.name}`} title={conversation.isPinned ? "Unpin chat" : "Pin chat (maximum 3)"} onClick={() => pin.mutate({ customerId: conversation.customer._id, pinned: !conversation.isPinned })}>{conversation.isPinned ? <PinOff className="size-4 text-primary" /> : <Pin className="size-4 text-muted-foreground" />}</Button>
            </div>
          ))
        )}
        {hasNextPage && <div className="p-3 text-center"><Button variant="outline" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>{isFetchingNextPage ? "Loading…" : "Load more results"}</Button></div>}
      </ScrollArea>
    </div>
  );
}

function ConversationListSkeleton() {
  return (
    <div className="divide-y" aria-label="Loading conversations">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="space-y-2 px-4 py-4">
          <div className="flex justify-between gap-4">
            <div className="h-4 w-32 animate-pulse rounded bg-muted" />
            <div className="h-3 w-14 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-3 w-4/5 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

// Small local hooks kept in-file to avoid over-engineering a shared filter store.
import { useState } from "react";
function useStatusFilter() {
  return useState<"all" | "unread" | "needs_human">("all");
}
function useSearchFilter() {
  return useState("");
}
