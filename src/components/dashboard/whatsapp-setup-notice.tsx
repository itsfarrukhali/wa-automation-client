"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { useWorkspaceStatus } from "@/hooks/use-workspace-status";

export function WhatsAppSetupNotice() {
  const { user } = useAuth();
  const { data } = useWorkspaceStatus();
  if (data?.whatsappConnected !== false) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border bg-white p-4">
      <MessageCircle className="size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">Your workspace is ready. WhatsApp can wait.</p>
        <p className="text-muted-foreground">Manage customers and bookings now. {user?.role === "owner" ? "Connect WhatsApp when you are ready to send and receive messages." : "Your workspace owner can connect WhatsApp to enable messaging."}</p>
      </div>
      {user?.role === "owner" && <Button asChild size="sm" variant="outline"><Link href="/dashboard/settings#whatsapp">Set up WhatsApp</Link></Button>}
    </div>
  );
}
