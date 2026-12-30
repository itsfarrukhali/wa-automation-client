"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { getOnboardingStatus } from "@/lib/business";

export function useWorkspaceStatus() {
  const { token, user } = useAuth();
  return useQuery({
    queryKey: ["workspace-status", user?.businessId],
    queryFn: () => getOnboardingStatus(token as string),
    enabled: Boolean(token && user?.businessId),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
