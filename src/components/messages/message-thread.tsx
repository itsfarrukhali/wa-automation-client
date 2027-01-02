"use client";

import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  FileText,
  Loader2,
  MessageCircleMore,
  MessageSquare,
  PanelRight,
  Send,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SavedRepliesDialog } from "@/components/messages/saved-replies-dialog";
import { ConversationNotes } from "@/components/messages/conversation-notes";
import { ConversationMacros } from "@/components/messages/conversation-macros";
import { ChoiceMenu } from "@/components/ui/choice-menu";
import {
  useConversationThread,
  useMarkConversationRead,
  useSendTemplateMessage,
  useSendTextMessage,
  useConversationAssignees,
  useUpdateConversation,
  useConversationSearch,
} from "@/hooks/use-messages";
import { useTemplateList } from "@/hooks/use-templates";
import { ApiError } from "@/lib/api";
import type { ConversationStatus, Message, MessageSearchFilters } from "@/lib/messages";
import { Input } from "@/components/ui/input";
import { getDateKeyInTimezone } from "@/lib/timezone";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { messageDisplayText } from "@/lib/messages";
import { listSavedReplies } from "@/lib/saved-replies";
import { cn } from "@/lib/utils";
import { useWorkspaceStatus } from "@/hooks/use-workspace-status";

const HISTORY_TRIGGER_PX = 96;
const NEAR_BOTTOM_PX = 120;

export function MessageThread({
  customerId,
  onBack,
  onShowCustomer,
  initialMessageId = null,
}: {
  customerId: string | null;
  onBack?: () => void;
  onShowCustomer?: () => void;
  initialMessageId?: string | null;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<MessageSearchFilters>(initialMessageId ? { anchorId: initialMessageId } : {});
  const [searchOpen, setSearchOpen] = useState(Boolean(initialMessageId));
  const normalizedFilters = useMemo(() => ({ ...filters, search: filters.search?.trim() || undefined }), [filters]);
  const searchFilters = useDebouncedValue(normalizedFilters, 300);
  const invalidDateRange = Boolean(searchFilters.dateFrom && searchFilters.dateTo && searchFilters.dateFrom > searchFilters.dateTo);
  const searchActive = Boolean(searchFilters.search || searchFilters.dateFrom || searchFilters.dateTo || searchFilters.anchorId);
  const thread = useConversationThread(customerId);
  const matches = useConversationSearch(customerId, searchFilters, searchActive && !invalidDateRange);
  const history = searchActive ? matches : thread;
  const {
    data: historyData,
    error: threadError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    refetch,
  } = history;
  const data = thread.data;
  const timezone = historyData?.pages[0]?.searchTimezone || data?.pages[0]?.searchTimezone || "Asia/Karachi";
  const filterKey = JSON.stringify(searchFilters);
  const previousFilterRef = useRef("");
  function clearSearch() {
    setFilters({});
    setSearchOpen(false);
    if (customerId) router.replace(`/dashboard/inbox?customerId=${encodeURIComponent(customerId)}`, { scroll: false });
  }
  const sendMessage = useSendTextMessage();
  const workspace = useWorkspaceStatus();
  const messagingUnavailable = workspace.data?.whatsappConnected !== true;
  const sendTemplate = useSendTemplateMessage();
  const { mutate: markConversationRead } = useMarkConversationRead();
  const { data: templateData } = useTemplateList();
  const [draft, setDraft] = useState("");
  const { token } = useAuth();
  const { user } = useAuth();
  const assignees = useConversationAssignees();
  const updateConversation = useUpdateConversation();
  const shortcutQuery = useQuery({
    queryKey: ["saved-replies"],
    queryFn: () => listSavedReplies(token as string),
    enabled: Boolean(token) && /^\/[a-z0-9_-]*$/i.test(draft),
  });
  const [mode, setMode] = useState<"text" | "template">("text");
  const [templateId, setTemplateId] = useState("");
  const [sendError, setSendError] = useState("");
  const [showNewMessageJump, setShowNewMessageJump] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const previousCustomerRef = useRef<string | null>(null);
  const previousNewestMessageRef = useRef<string | null>(null);
  const loadingOlderRef = useRef(false);

  const messages = useMemo(() => {
    const unique = new Map<string, Message>();
    historyData?.pages.forEach((page) => {
      page.messages.forEach((message) => unique.set(message._id, message));
    });
    return Array.from(unique.values()).sort((left, right) => {
      const timeDifference =
        new Date(left.sentAt).getTime() - new Date(right.sentAt).getTime();
      return timeDifference || left._id.localeCompare(right._id);
    });
  }, [historyData]);

  const threadCustomer = data?.pages[0]?.customer;
  const populatedCustomer =
    messages
    .map((message) => message.customerId)
    .find(
      (customer): customer is Exclude<typeof customer, string | undefined> =>
        Boolean(customer) && typeof customer !== "string",
    ) ?? threadCustomer;
  const customerServiceWindowOpen =
    data?.pages[0]?.customerServiceWindowOpen ?? false;
  const isOptedOut =
    populatedCustomer?.whatsappOptIn === false || populatedCustomer?.optedOut;
  const effectiveMode = customerServiceWindowOpen ? mode : "template";
  const approvedTemplates = (templateData?.templates ?? []).filter(
    (template) => template.status === "APPROVED",
  );
  const newestMessage = messages.at(-1);
  const shortcutMatches = /^\/[a-z0-9_-]*$/i.test(draft)
    ? (shortcutQuery.data ?? []).filter((reply) => reply.shortcut.startsWith(draft.slice(1).toLowerCase())).slice(0, 6)
    : [];
  const insertSavedReply = (text: string) => {
    setMode("text");
    setDraft(text.replace(/\{\{customer\.name\}\}/g, populatedCustomer?.name || ""));
  };

  useEffect(() => {
    if (customerId) markConversationRead(customerId);
  }, [customerId, markConversationRead]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || messages.length === 0) return;

    const customerChanged = previousCustomerRef.current !== customerId;
    const filterChanged = previousFilterRef.current !== filterKey;
    const newestChanged =
      previousNewestMessageRef.current !== null &&
      previousNewestMessageRef.current !== newestMessage?._id;

    if (
      customerChanged || filterChanged ||
      previousNewestMessageRef.current === null ||
      (newestChanged &&
        (isNearBottom(container) || newestMessage?.direction === "out"))
    ) {
      requestAnimationFrame(() => {
        scrollToLatest("auto");
      });
      setShowNewMessageJump(false);
    } else if (newestChanged) {
      setShowNewMessageJump(true);
    }

    previousCustomerRef.current = customerId;
    previousFilterRef.current = filterKey;
    previousNewestMessageRef.current = newestMessage?._id ?? null;
  }, [customerId, messages.length, newestMessage?._id, newestMessage?.direction, filterKey]);

  function scrollToLatest(behavior: ScrollBehavior = "smooth") {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior });
    setShowNewMessageJump(false);
  }

  async function loadOlderMessages() {
    const container = scrollRef.current;
    if (
      !container ||
      !hasNextPage ||
      isFetchingNextPage ||
      loadingOlderRef.current
    ) {
      return;
    }

    loadingOlderRef.current = true;
    const previousHeight = container.scrollHeight;
    const previousTop = container.scrollTop;

    try {
      await fetchNextPage();
      requestAnimationFrame(() => {
        const activeContainer = scrollRef.current;
        if (!activeContainer) return;
        activeContainer.scrollTop =
          activeContainer.scrollHeight - previousHeight + previousTop;
      });
    } finally {
      loadingOlderRef.current = false;
    }
  }

  function handleScroll() {
    const container = scrollRef.current;
    if (!container) return;
    if (container.scrollTop <= HISTORY_TRIGGER_PX) {
      void loadOlderMessages();
    }
    if (isNearBottom(container)) setShowNewMessageJump(false);
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerId) return;
    setSendError("");
    if (messagingUnavailable) { setSendError("Connect WhatsApp in Settings before sending messages."); return; }

    try {
      if (effectiveMode === "template") {
        const template = approvedTemplates.find(
          (item) => item.id === templateId,
        );
        if (!template) return;
        await sendTemplate.mutateAsync({
          customerId,
          templateName: template.name,
          language: template.language,
        });
        setTemplateId("");
      } else {
        if (!draft.trim()) return;
        const text = draft.trim();
        setDraft("");
        try {
          await sendMessage.mutateAsync({ customerId, text });
        } catch (error) {
          setDraft(text);
          throw error;
        }
      }
      if (searchActive) clearSearch();
      requestAnimationFrame(() => scrollToLatest());
    } catch (err) {
      setSendError(
        err instanceof ApiError && err.statusCode === 403
          ? "Message blocked because this customer opted out. Ask them to send START on WhatsApp, then try again."
          : err instanceof ApiError
            ? err.message
            : "The message could not be sent. Please try again.",
      );
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (shortcutMatches.length) {
        insertSavedReply(shortcutMatches[0].text);
        return;
      }
      event.currentTarget.form?.requestSubmit();
    }
  }

  if (!customerId) {
    return (
      <div className="grid h-full w-full place-items-center bg-slate-50/60 px-6 text-center">
        <div>
          <MessageCircleMore className="mx-auto size-10 text-muted-foreground/50" />
          <h2 className="mt-4 text-base font-semibold">Select a conversation</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a customer from the inbox to view messages and reply.
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="relative flex h-full min-h-0 w-full flex-col bg-white">
      <header className="flex min-h-16 shrink-0 items-center gap-1.5 border-b px-3 sm:gap-3 sm:px-4">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="md:hidden"
          aria-label="Back to conversations"
          onClick={onBack}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-800">
          {(populatedCustomer?.name || "C").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">
            {populatedCustomer?.name || "Customer conversation"}
          </h2>
          <p className="truncate text-xs text-muted-foreground">
            {populatedCustomer?.whatsappNumber ||
              populatedCustomer?.phone ||
              "WhatsApp conversation"}
          </p>
        </div>
        <span
          className={cn(
            "ml-auto hidden rounded-full px-2.5 py-1 text-xs font-medium xl:inline-flex",
            isOptedOut
              ? "bg-slate-100 text-slate-600"
              : "bg-emerald-50 text-emerald-700",
          )}
        >
          {isOptedOut ? "Opted out" : "Can receive messages"}
        </span>
        <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label="Customer details" title="Customer details & bookings" onClick={onShowCustomer}>
          <PanelRight className="size-5" />
        </Button>
        <Button type="button" size="icon" variant={searchOpen ? "secondary" : "ghost"} className="shrink-0" aria-label="Search this conversation" title="Search messages or dates" onClick={() => searchOpen ? clearSearch() : setSearchOpen(true)}><Search className="size-4" /></Button>
        <ConversationNotes customerId={customerId} />
        <ConversationMacros customerId={customerId} />
      </header>

      <div className="flex flex-wrap items-center gap-3 border-b px-3 py-2 text-xs sm:px-4">
        <label className="flex items-center gap-2">Status
          <ChoiceMenu label="Conversation status" value={data?.pages[0]?.conversation?.status ?? "open"} disabled={!data || updateConversation.isPending} onChange={(value) => updateConversation.mutate({ customerId, status: value as ConversationStatus })} options={[{ value: "open", label: "Open" }, { value: "pending", label: "Pending" }, { value: "resolved", label: "Resolved" }]} />
        </label>
        {user?.role !== "staff" ? <label className="flex items-center gap-2">Assigned to
          <ChoiceMenu label="Assign conversation" className="max-w-48" value={data?.pages[0]?.conversation?.assignedTo?._id ?? ""} disabled={!data || assignees.isLoading || assignees.isError || updateConversation.isPending} onChange={(value) => updateConversation.mutate({ customerId, assignedTo: value || null })} options={[{ value: "", label: "Unassigned" }, ...(data?.pages[0]?.conversation?.assignedTo && !assignees.data?.some((item) => item._id === data.pages[0].conversation.assignedTo?._id) ? [{ value: data.pages[0].conversation.assignedTo._id, label: `${data.pages[0].conversation.assignedTo.name} (inactive)`, disabled: true }] : []), ...(assignees.data?.map((item) => ({ value: item._id, label: `${item.name}${item.role === "owner" ? " (owner)" : ""}` })) ?? [])]} />
        </label> : <span>Assigned to: {data?.pages[0]?.conversation?.assignedTo?.name ?? "Unassigned"}</span>}
        {(updateConversation.isError || assignees.isError) && <span role="alert" className="text-destructive">{updateConversation.error?.message || "Could not load team members."}</span>}
      </div>

      {searchOpen && <div role="search" aria-label="Search conversation messages" className="shrink-0 space-y-2 border-b bg-muted/20 px-3 py-3 sm:px-4">
        <div className="flex items-center gap-2"><Input autoFocus aria-label="Search message text or filename" placeholder="Search messages or filenames" maxLength={100} value={filters.search || ""} onChange={(event) => setFilters(current => ({ ...current, anchorId: undefined, search: event.target.value }))} /><Button type="button" size="icon" variant="ghost" aria-label="Close message search" onClick={clearSearch}><X className="size-4" /></Button></div>
        <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs text-muted-foreground">From<Input type="date" aria-label="Messages from date" value={filters.dateFrom || ""} max={filters.dateTo || undefined} onChange={(event) => setFilters(current => ({ ...current, anchorId: undefined, dateFrom: event.target.value || undefined }))} /></label><label className="min-w-0 flex-1 text-xs text-muted-foreground">To<Input type="date" aria-label="Messages to date" value={filters.dateTo || ""} min={filters.dateFrom || undefined} onChange={(event) => setFilters(current => ({ ...current, anchorId: undefined, dateTo: event.target.value || undefined }))} /></label><Button type="button" size="sm" variant="outline" onClick={clearSearch}>Back to latest</Button></div>
        {invalidDateRange ? <p role="alert" className="text-xs text-destructive">From date must be before or equal to To date.</p> : <p aria-live="polite" className="text-xs text-muted-foreground">{history.isFetching ? "Searching…" : searchActive ? `${historyData?.pages[0]?.totalMatched ?? 0} matching messages` : "Enter text or choose a date range"} · Dates and times: {timezone}</p>}
      </div>}

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50/50 px-3 py-4 sm:px-5"
      >
        {isFetchingNextPage && (
          <div className="mb-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            Loading earlier messages
          </div>
        )}
        {!isFetchingNextPage && hasNextPage && messages.length > 0 && (
          <div className="mb-3 text-center">
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => void loadOlderMessages()}
            >
              Load earlier messages
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="grid h-full min-h-72 place-items-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : threadError ? (
          <div className="grid h-full min-h-72 place-items-center px-4 text-center">
            <div>
              <AlertCircle className="mx-auto size-8 text-destructive/70" />
              <p className="mt-3 text-sm font-medium">
                This conversation could not be loaded.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => void refetch()}
              >
                Try again
              </Button>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="grid h-full min-h-72 place-items-center px-4 text-center">
            <div>
              <MessageSquare className="mx-auto size-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">{searchActive ? "No matching messages" : "No messages yet"}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {searchActive ? "Try another search term or date range." : "Select an approved template below to start the conversation."}
              </p>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-4xl space-y-2">
            {messages.map((message, index) => {
              const previousMessage = messages[index - 1];
              const showDate =
                !previousMessage ||
                getDateKeyInTimezone(new Date(previousMessage.sentAt), timezone) !==
                  getDateKeyInTimezone(new Date(message.sentAt), timezone);

              return (
                <div key={message._id} id={`message-${message._id}`}>
                  {showDate && <DateDivider date={message.sentAt} timezone={timezone} />}
                  <div
                    className={cn(
                      "flex",
                      message.direction === "out"
                        ? "justify-end"
                        : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[88%] break-words rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[72%]",
                        message.direction === "out"
                          ? "rounded-br-sm bg-primary text-primary-foreground"
                          : "rounded-bl-sm border bg-white",
                        message._id === searchFilters.anchorId && "ring-2 ring-amber-400",
                      )}
                    >
                      <p className="whitespace-pre-wrap">
                        <SearchHighlight text={messageDisplayText(message)} query={searchFilters.search} />
                      </p>
                      <div
                        className={cn(
                          "mt-1.5 flex items-center justify-end gap-1 text-[11px] opacity-70",
                          message.direction === "out"
                            ? "text-primary-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        <span>
                          {new Date(message.sentAt).toLocaleTimeString([], {
                            timeZone: timezone,
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {message.direction === "out" && (
                          <span>· {friendlyStatus(message.status)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {showNewMessageJump && (
              <div className="sticky bottom-2 flex justify-center pt-2">
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full shadow-lg"
                  onClick={() => scrollToLatest()}
                >
                  <ChevronDown className="size-4" />
                  New messages
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="shrink-0 space-y-2 border-t bg-white p-3 sm:p-4"
      >
        {workspace.data?.whatsappConnected === false && <p className="text-xs text-muted-foreground">WhatsApp is not connected. Messages can be sent after your workspace owner connects it in Settings.</p>}
        {(isOptedOut || sendError) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>
              {sendError ||
                "This customer opted out. They must send START on WhatsApp before you can message them."}
            </span>
          </div>
        )}

        {!isOptedOut && !customerServiceWindowOpen && (
          <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            <FileText className="mt-0.5 size-4 shrink-0" />
            <span>
              Start this conversation with an approved WhatsApp template.
              Normal replies become available after the customer responds.
            </span>
          </div>
        )}

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={effectiveMode === "text" ? "default" : "ghost"}
            onClick={() => setMode("text")}
            disabled={isOptedOut || !customerServiceWindowOpen}
          >
            <MessageSquare className="size-4" />
            Text
          </Button>
          <Button
            type="button"
            size="sm"
            variant={effectiveMode === "template" ? "default" : "ghost"}
            onClick={() => setMode("template")}
            disabled={isOptedOut}
          >
            <FileText className="size-4" />
            Template
          </Button>
          <SavedRepliesDialog disabled={isOptedOut || !customerServiceWindowOpen} onSelect={insertSavedReply} />
        </div>

        {effectiveMode === "text" && shortcutMatches.length > 0 && <div className="max-h-36 overflow-auto rounded-md border bg-white shadow-sm" aria-label="Matching saved replies">
          {shortcutMatches.map((reply) => <button key={reply._id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => insertSavedReply(reply.text)}><span className="font-medium">/{reply.shortcut}</span><span className="ml-2 text-muted-foreground">{reply.text.slice(0, 80)}</span></button>)}
        </div>}

        <div className="flex items-end gap-2">
          {effectiveMode === "template" ? (
            <div className="min-w-0 flex-1">
              <ChoiceMenu label="Approved WhatsApp template" className="h-10 w-full" value={templateId} onChange={setTemplateId} disabled={sendTemplate.isPending || isOptedOut} options={[{ value: "", label: "Select an approved template" }, ...approvedTemplates.map((template) => ({ value: template.id, label: `${template.name} (${template.language})` }))]} />
              {approvedTemplates.length === 0 && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  No approved templates are available. Sync one from Meta on
                  the{" "}
                  <Link
                    href="/dashboard/templates"
                    className="font-medium text-primary hover:underline"
                  >
                    Templates page
                  </Link>
                  .
                </p>
              )}
            </div>
          ) : (
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder="Type a message"
              rows={1}
              maxLength={4096}
              disabled={sendMessage.isPending || isOptedOut}
              className="min-h-10 max-h-32 min-w-0 flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          )}
          <Button
            type="submit"
            size="icon"
            className="size-10 shrink-0"
            aria-label={
              effectiveMode === "template" ? "Send template" : "Send message"
            }
            disabled={
              sendMessage.isPending ||
              sendTemplate.isPending ||
              messagingUnavailable ||
              isOptedOut ||
              (effectiveMode === "text" ? !draft.trim() : !templateId)
            }
          >
            {sendMessage.isPending || sendTemplate.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </div>
        {effectiveMode === "text" && (
          <p className="hidden text-xs text-muted-foreground sm:block">
            Press Enter to send · Shift + Enter for a new line
          </p>
        )}
      </form>
    </section>
  );
}
function isNearBottom(container: HTMLDivElement) {
  return (
    container.scrollHeight - container.scrollTop - container.clientHeight <=
    NEAR_BOTTOM_PX
  );
}
function friendlyStatus(status: Message["status"]) {
  if (status === "pending") return "Sending";
  if (status === "failed" || status === "bounced" || status === "expired") {
    return "Not delivered";
  }
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function DateDivider({ date, timezone }: { date: string; timezone: string }) {
  const value = new Date(date);
  const today = new Date();
  const todayKey = getDateKeyInTimezone(today, timezone);
  const valueKey = getDateKeyInTimezone(value, timezone);
  const yesterday = new Date(`${todayKey}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  const label =
    valueKey === todayKey
      ? "Today"
      : valueKey === yesterday.toISOString().slice(0, 10)
        ? "Yesterday"
        : value.toLocaleDateString([], {
            timeZone: timezone,
            day: "numeric",
            month: "short",
            year:
              value.getFullYear() === today.getFullYear()
                ? undefined
                : "numeric",
          });

  return (
    <div className="flex items-center gap-3 py-4" aria-label={label}>
      <span className="h-px flex-1 bg-border" />
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

function SearchHighlight({ text, query }: { text: string; query?: string }) {
  if (!query) return <>{text}</>;
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index < 0) return <>{text}</>;
  return <>{text.slice(0, index)}<mark className="rounded bg-amber-200 px-0.5 text-slate-950">{text.slice(index, index + query.length)}</mark>{text.slice(index + query.length)}</>;
}

