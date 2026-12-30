import { apiRequest } from "@/lib/api";

export type SavedReply = { _id: string; shortcut: string; text: string };
type Envelope<T> = { data: T };
export async function listSavedReplies(token: string) {
  return (await apiRequest<Envelope<{ replies: SavedReply[] }>>("/saved-replies", { token })).data.replies;
}
export async function saveReply(token: string, data: { shortcut: string; text: string }, id?: string) {
  return (await apiRequest<Envelope<{ reply: SavedReply }>>(id ? `/saved-replies/${id}` : "/saved-replies", {
    token, method: id ? "PUT" : "POST", body: JSON.stringify(data),
  })).data.reply;
}
export async function deleteReply(token: string, id: string) {
  await apiRequest(`/saved-replies/${id}`, { token, method: "DELETE" });
}
