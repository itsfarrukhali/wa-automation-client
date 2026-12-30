"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { deleteReply, listSavedReplies, saveReply, type SavedReply } from "@/lib/saved-replies";

export function SavedRepliesDialog({ onSelect, disabled }: { onSelect: (text: string) => void; disabled: boolean }) {
  const { token, user } = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SavedReply | null>(null);
  const [shortcut, setShortcut] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const canManage = Boolean(user && ["owner", "admin", "superadmin"].includes(user.role));
  const query = useQuery({ queryKey: ["saved-replies"], queryFn: () => listSavedReplies(token as string), enabled: Boolean(token) && open });
  const refresh = () => client.invalidateQueries({ queryKey: ["saved-replies"] });
  const save = useMutation({ mutationFn: () => saveReply(token as string, { shortcut, text }, editing?._id), onSuccess: () => { setEditing(null); setShortcut(""); setText(""); setError(""); void refresh(); }, onError: (err) => setError(err.message) });
  const remove = useMutation({ mutationFn: (id: string) => deleteReply(token as string, id), onSuccess: () => { setError(""); void refresh(); }, onError: (err) => setError(err.message) });

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button type="button" size="sm" variant="ghost">Saved replies</Button></DialogTrigger>
    <DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Saved replies</DialogTitle><DialogDescription>Choose a reply to edit before sending. Saved replies use the normal WhatsApp conversation window.</DialogDescription></DialogHeader>
      {disabled && <p className="text-sm text-muted-foreground">Replies can be inserted when this customer can receive normal text messages.</p>}
      {query.isLoading && <p className="text-sm text-muted-foreground">Loading replies…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">Could not load saved replies. Please try again.</p>}
      {query.data?.length === 0 && <p className="text-sm text-muted-foreground">No saved replies yet.</p>}
      <div className="space-y-2">{query.data?.map((reply) => <div key={reply._id} className="rounded-md border p-3">
        <button type="button" disabled={disabled} className="w-full text-left disabled:opacity-60" onClick={() => { onSelect(reply.text); setOpen(false); }}><span className="font-medium">/{reply.shortcut}</span><span className="mt-1 block whitespace-pre-wrap text-sm text-muted-foreground">{reply.text}</span></button>
        {canManage && <div className="mt-2 flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => { setEditing(reply); setShortcut(reply.shortcut); setText(reply.text); setError(""); }}>Edit</Button><Button type="button" size="sm" variant="ghost" disabled={remove.isPending} onClick={() => { if (window.confirm(`Delete /${reply.shortcut}?`)) remove.mutate(reply._id); }}>Delete</Button></div>}
      </div>)}</div>
      {canManage && <div className="space-y-2 border-t pt-4"><h3 className="font-medium">{editing ? "Edit reply" : "Create reply"}</h3>
        <label className="block text-sm">Shortcut<Input value={shortcut} onChange={(event) => setShortcut(event.target.value.toLowerCase())} placeholder="timing" maxLength={30} /></label>
        <label className="block text-sm">Reply text<textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={4096} rows={3} className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm" placeholder="Hello! We are open from 10 AM to 8 PM." /></label>
        <p className="text-xs text-muted-foreground">Use {"{{customer.name}}"} to insert the customer’s name.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2"><Button type="button" size="sm" disabled={save.isPending || !/^[a-z0-9_-]{1,30}$/.test(shortcut) || !text.trim()} onClick={() => save.mutate()}>{editing ? "Save changes" : "Add reply"}</Button>{editing && <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(null); setShortcut(""); setText(""); }}>Cancel</Button>}</div>
      </div>}
    </DialogContent>
  </Dialog>;
}
