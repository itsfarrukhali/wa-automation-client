"use client";

import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { StickyNote } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { apiRequest } from "@/lib/api";

type Note = { _id: string; text: string; createdAt: string; authorId: { name: string } | null };
type Page = { notes: Note[]; nextCursor: string | null };

export function ConversationNotes({ customerId }: { customerId: string }) {
  const { token } = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const key = ["conversation-notes", customerId];
  const url = `/messages/conversations/${customerId}/notes`;
  const notes = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => (await apiRequest<{ data: Page }>(url + (pageParam ? `?before=${encodeURIComponent(pageParam)}` : ""), { token: token as string })).data,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: Boolean(token && open),
    refetchInterval: open ? 15000 : false,
  });
  const add = useMutation({
    mutationFn: () => apiRequest(url, { token: token as string, method: "POST", body: JSON.stringify({ text: text.trim() }) }),
    onSuccess: () => { setText(""); void client.invalidateQueries({ queryKey: key }); },
  });
  return <>
    <Button type="button" variant="ghost" size="icon" aria-label="Internal notes" title="Internal team notes" onClick={() => setOpen(true)}><StickyNote className="size-5" /></Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>Internal team notes</DialogTitle><DialogDescription>Visible to your team only. Notes are never sent to the customer.</DialogDescription></DialogHeader>
      <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (text.trim() && !add.isPending) add.mutate(); }}>
        <textarea aria-label="Internal note" placeholder="Add context for your team…" value={text} onChange={(event) => setText(event.target.value)} disabled={add.isPending} maxLength={4096} rows={3} className="w-full rounded-md border p-3 text-sm" />
        <Button type="submit" disabled={!text.trim() || add.isPending}>{add.isPending ? "Saving…" : "Add note"}</Button>
        {add.isError && <p role="alert" className="text-sm text-destructive">{add.error.message}</p>}
      </form>
      <div className="space-y-3">
        {notes.isLoading && <p className="text-sm text-muted-foreground">Loading notes…</p>}
        {notes.isError && <div role="alert"><p className="text-sm text-destructive">Could not load notes.</p><Button variant="outline" size="sm" onClick={() => void notes.refetch()}>Try again</Button></div>}
        {!notes.isLoading && !notes.isError && !notes.data?.pages[0]?.notes.length && <p className="text-sm text-muted-foreground">No internal notes yet.</p>}
        {notes.data?.pages.flatMap((page) => page.notes).map((note) => <article key={note._id} className="rounded-md border border-amber-200 bg-amber-50 p-3"><p className="whitespace-pre-wrap break-words text-sm">{note.text}</p><p className="mt-2 text-xs text-muted-foreground">{note.authorId?.name || "Former team member"} · {new Date(note.createdAt).toLocaleString()}</p></article>)}
        {notes.hasNextPage && <Button variant="outline" size="sm" disabled={notes.isFetchingNextPage} onClick={() => void notes.fetchNextPage()}>Load older notes</Button>}
      </div>
    </DialogContent></Dialog>
  </>;
}
