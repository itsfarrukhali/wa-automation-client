import { InboxWorkspace } from "@/components/messages/inbox-workspace";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string | string[]; messageId?: string | string[] }>;
}) {
  const params = await searchParams;
  const customerId = Array.isArray(params.customerId)
    ? params.customerId[0]
    : params.customerId;

  const messageId = Array.isArray(params.messageId) ? params.messageId[0] : params.messageId;
  return <InboxWorkspace initialCustomerId={customerId ?? null} initialMessageId={messageId ?? null} />;
}
