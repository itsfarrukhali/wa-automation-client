"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Zap } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useConversationAssignees } from "@/hooks/use-messages";
import { apiRequest } from "@/lib/api";
import { ChoiceMenu } from "@/components/ui/choice-menu";

type Macro = { _id: string; name: string; note: string; status: string; assignment: string; assignedTo: { _id: string; name: string } | null };
const empty = { name: "", note: "", status: "", assignment: "unchanged", assignedTo: "" };

export function ConversationMacros({ customerId }: { customerId: string }) {
  const { token, user } = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState("");
  const canManage = user?.role !== "staff";
  const assignees = useConversationAssignees();
  const macros = useQuery({ queryKey: ["macros"], queryFn: async () => (await apiRequest<{ data: { macros: Macro[] } }>("/messages/macros", { token: token as string })).data.macros, enabled: Boolean(open && token) });
  const action = useMutation({
    mutationFn: async ({ path, method, body }: { path: string; method: string; body?: unknown }) => apiRequest(`/messages/macros${path}`, { token: token as string, method, ...(body ? { body: JSON.stringify(body) } : {}) }),
    onSuccess: (_data, args) => {
      void client.invalidateQueries({ queryKey: ["macros"] });
      if (args.path.endsWith("/apply")) {
        void client.invalidateQueries({ queryKey: ["messages"] });
        void client.invalidateQueries({ queryKey: ["conversation-notes", customerId] });
        setNotice("Macro applied to this conversation.");
      } else { setEditing(null); setForm(empty); setNotice(args.method === "DELETE" ? "Macro deleted." : "Macro saved."); }
    },
  });
  function run(path: string, method: string, body?: unknown) { setNotice(""); action.mutate({ path, method, body }); }
  return <>
    <Button type="button" size="icon" variant="ghost" aria-label="Macros" title="Conversation macros" onClick={() => setOpen(true)}><Zap className="size-5" /></Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>Conversation macros</DialogTitle><DialogDescription>Apply a saved set of team actions to this conversation. Review the actions before applying.</DialogDescription></DialogHeader>
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {action.isError && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {macros.isLoading && <p className="text-sm">Loading macros…</p>}
      {macros.isError && <Button variant="outline" onClick={() => void macros.refetch()}>Retry loading macros</Button>}
      {macros.data?.length === 0 && <p className="text-sm text-muted-foreground">No macros yet.</p>}
      <div className="space-y-3">{macros.data?.map((macro) => <article key={macro._id} className="space-y-2 rounded-md border p-3">
        <h3 className="font-medium">{macro.name}</h3>
        <div className="space-y-1 text-sm text-muted-foreground">{macro.status && <p>Status → {macro.status}</p>}{macro.assignment !== "unchanged" && <p>Assignment → {macro.assignment === "unassigned" ? "Unassigned" : macro.assignedTo?.name || "Unavailable team member"}</p>}{macro.note && <p className="whitespace-pre-wrap break-words">Internal note: {macro.note}</p>}</div>
        <div className="flex gap-2"><Button size="sm" disabled={action.isPending || (!canManage && macro.assignment !== "unchanged")} onClick={() => run(`/${macro._id}/apply`, "POST", { customerId })}>Apply</Button>
          {canManage && <><Button size="sm" variant="outline" disabled={action.isPending} onClick={() => { setEditing(macro._id); setForm({ name: macro.name, note: macro.note, status: macro.status, assignment: macro.assignment, assignedTo: macro.assignedTo?._id || "" }); }}>Edit</Button><Button size="sm" variant="ghost" disabled={action.isPending} onClick={() => run(`/${macro._id}`, "DELETE")}>Delete</Button></>}
        </div>{!canManage && macro.assignment !== "unchanged" && <p className="text-xs text-muted-foreground">Only the owner can apply assignment actions.</p>}
      </article>)}</div>
      {canManage && <form className="space-y-3 border-t pt-4" onSubmit={(event) => { event.preventDefault(); run(editing ? `/${editing}` : "", editing ? "PUT" : "POST", form); }}>
        <h3 className="font-medium">{editing ? "Edit macro" : "Create macro"}</h3>
        <label className="block text-sm">Name<input aria-label="Macro name" required maxLength={80} className="mt-1 w-full rounded-md border p-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <div className="text-sm">Conversation status<ChoiceMenu label="Macro status" className="mt-1 w-full" value={form.status} onChange={(value) => setForm({ ...form, status: value })} options={[{ value: "", label: "Leave unchanged" }, ...["open", "pending", "resolved"].map((value) => ({ value, label: value }))]} /></div>
        <div className="text-sm">Assignment<ChoiceMenu label="Macro assignment" className="mt-1 w-full" value={form.assignment} onChange={(value) => setForm({ ...form, assignment: value })} options={[{ value: "unchanged", label: "Leave unchanged" }, { value: "unassigned", label: "Unassign" }, { value: "member", label: "Assign to team member" }]} /></div>
        {form.assignment === "member" && <div className="text-sm">Team member<ChoiceMenu label="Macro team member" className="mt-1 w-full" value={form.assignedTo} onChange={(value) => setForm({ ...form, assignedTo: value })} options={[{ value: "", label: "Select team member" }, ...(assignees.data?.map((member) => ({ value: member._id, label: member.name })) ?? [])]} />{assignees.isError && <span className="text-destructive">Could not load team members.</span>}</div>}
        <label className="block text-sm">Internal note (optional)<textarea aria-label="Macro internal note" maxLength={4096} rows={3} className="mt-1 w-full rounded-md border p-2" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        <div className="flex gap-2"><Button type="submit" disabled={action.isPending || !form.name.trim() || (!form.note.trim() && !form.status && form.assignment === "unchanged")}>Save macro</Button>{editing && <Button type="button" variant="outline" onClick={() => { setEditing(null); setForm(empty); }}>Cancel edit</Button>}</div>
      </form>}
    </DialogContent></Dialog>
  </>;
}
