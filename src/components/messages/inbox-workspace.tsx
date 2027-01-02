"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConversationList } from "@/components/messages/conversation-list";
import { MessageThread } from "@/components/messages/message-thread";
import { CustomerContextPanel } from "@/components/messages/customer-context-panel";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Card } from "@/components/ui/card";
import { useMessageEvents } from "@/hooks/use-messages";
import { cn } from "@/lib/utils";

export function InboxWorkspace({
  initialCustomerId,
  initialMessageId = null,
}: {
  initialCustomerId: string | null;
  initialMessageId?: string | null;
}) {
  const router = useRouter();
  const [selectedCustomerId, setSelectedCustomerId] = useState(initialCustomerId);
  const [selectedMessageId, setSelectedMessageId] = useState(initialMessageId);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useMessageEvents();

  function selectConversation(customerId: string, messageId?: string) {
    setDetailsOpen(false);
    setSelectedCustomerId(customerId);
    setSelectedMessageId(messageId ?? null);
    router.replace(
      `/dashboard/inbox?customerId=${encodeURIComponent(customerId)}${messageId ? `&messageId=${encodeURIComponent(messageId)}` : ""}`,
      { scroll: false },
    );
  }

  function closeConversation() {
    setDetailsOpen(false);
    setSelectedCustomerId(null);
    setSelectedMessageId(null);
    router.replace("/dashboard/inbox", { scroll: false });
  }

  return (
    <div className="h-[calc(100dvh-9rem)] min-h-[32rem] lg:h-[calc(100dvh-6.5rem)]">
      <Card className="grid h-full min-h-0 grid-cols-1 overflow-hidden md:grid-cols-[22rem_minmax(0,1fr)]">
        <div
          className={cn(
            "min-h-0 border-r-0 md:block md:border-r",
            selectedCustomerId ? "hidden" : "block",
          )}
        >
          <ConversationList
            selectedCustomerId={selectedCustomerId}
            onSelect={selectConversation}
          />
        </div>
        <div
          className={cn(
            "min-h-0 min-w-0 md:flex",
            selectedCustomerId ? "flex" : "hidden",
          )}
        >
          <MessageThread
            key={`${selectedCustomerId ?? "empty"}:${selectedMessageId ?? "latest"}`}
            customerId={selectedCustomerId}
            initialMessageId={selectedMessageId}
            onBack={closeConversation}
            onShowCustomer={() => setDetailsOpen(true)}
          />
        </div>
      </Card>
      <Sheet open={detailsOpen && Boolean(selectedCustomerId)} onOpenChange={setDetailsOpen}>
        <SheetContent className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-sm [&>button]:right-4 [&>button]:top-4 [&>button]:grid [&>button]:size-8 [&>button]:place-items-center [&>button]:rounded-md [&>button]:hover:bg-muted">
          <SheetHeader className="flex h-16 shrink-0 justify-center border-b px-5 pr-16 text-left"><SheetTitle className="text-base">Customer details</SheetTitle></SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">{selectedCustomerId && detailsOpen && <CustomerContextPanel key={selectedCustomerId} customerId={selectedCustomerId} />}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
