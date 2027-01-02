import type { Conversation, InboxResult } from "./messages";

export function inboxRows(pages: InboxResult[]): Conversation[] {
  const unique = new Map<string, Conversation>();
  for (const page of pages) for (const row of page.conversations) if (!unique.has(row.customer._id)) unique.set(row.customer._id, row);
  const pins = pages[0]?.pinnedCustomerIds || [];
  return [...unique.values()].sort((a, b) => {
    const left = pins.indexOf(a.customer._id), right = pins.indexOf(b.customer._id);
    if (left >= 0 || right >= 0) return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
    return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime() || b.customer._id.localeCompare(a.customer._id);
  });
}
