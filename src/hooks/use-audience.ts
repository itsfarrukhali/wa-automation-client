"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/api";

export type Label = { _id: string; name: string; color: string };
export type SegmentFilters = { labelId: string | null; status: string; consent: string; minVisits: number | null; minSpent: number | null; inactiveDays: number | null };
export type Segment = { _id: string; name: string; filters: SegmentFilters };
export function useAudience() {
  const { token } = useAuth();
  return useQuery({ queryKey: ["customer-audience"], queryFn: async () => (await apiRequest<{ data: { labels: Label[]; segments: Segment[] } }>("/customers/audience", { token: token as string })).data, enabled: Boolean(token) });
}
export function useAudienceMutation() {
  const { token } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body: unknown }) => apiRequest(`/customers/${path}`, { token: token as string, method, body: JSON.stringify(body) }),
    onSuccess: () => { for (const key of ["customer-audience", "customers", "messages"]) void client.invalidateQueries({ queryKey: [key] }); },
  });
}
export const labelColors: Record<string, string> = { blue: "bg-blue-50 text-blue-700 border-blue-200", green: "bg-emerald-50 text-emerald-700 border-emerald-200", amber: "bg-amber-50 text-amber-800 border-amber-200", purple: "bg-purple-50 text-purple-700 border-purple-200", slate: "bg-slate-100 text-slate-700 border-slate-200" };
