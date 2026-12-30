"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { resendVerification, verifyEmail } from "@/lib/auth";

export function EmailVerification({ verificationToken = "" }: { verificationToken?: string }) {
  const { token, user, isReady, logout, refreshUser } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const [sessionUpdated, setSessionUpdated] = useState(false);
  const destination = user?.role === "admin" || user?.role === "superadmin" ? "/platform-admin" : "/dashboard";

  useEffect(() => {
    if (!verificationToken && isReady && token && user?.isEmailVerified) router.replace(destination);
  }, [verificationToken, isReady, token, user?.isEmailVerified, destination, router]);

  useEffect(() => {
    if (verificationToken || !token || user?.isEmailVerified) return;
    const interval = setInterval(async () => {
      const fresh = await refreshUser();
      if (fresh?.isEmailVerified) router.replace(destination);
    }, 5000);
    return () => clearInterval(interval);
  }, [verificationToken, token, user?.isEmailVerified, refreshUser, router, destination]);

  async function confirmEmail() {
    if (!verificationToken || status === "verifying") return;
    setStatus("verifying");
    setError("");
    try {
      const result = await verifyEmail(verificationToken);
      if (token && user?.id === result.data.user.id) {
        const fresh = await refreshUser();
        setSessionUpdated(fresh?.isEmailVerified === true);
      }
      setStatus("verified");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not verify your email.");
    }
  }

  async function resend() {
    if (!token) return;
    setStatus("sending");
    setError("");
    try {
      await resendVerification(token);
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not resend verification.");
    }
  }

  async function signOut() {
    try {
      await logout();
      router.replace("/login");
    } catch { setError("Could not sign out. Check your connection and try again."); }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[linear-gradient(180deg,#faf8f1_0%,#ffffff_100%)] px-4 py-10">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <MailCheck className="mx-auto size-8 text-primary" />
          <CardTitle>{status === "verified" ? "Email verified" : "Verify your email"}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {status === "verified"
              ? "Your email is verified. Continue to your workspace or sign in to finish setup."
              : verificationToken
                ? "Confirm your email address to activate your Zario account."
                : <>Check your inbox{user?.email ? <> at <strong>{user.email}</strong></> : ""} for the verification link. Open the link and confirm your email, then return here.</>}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          {status === "sent" && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">Verification email resent. Check your inbox and spam folder.</p>}
          {status === "verified" ? (
            <Button className="w-full" onClick={() => sessionUpdated ? router.replace(destination) : void signOut()}>
              {sessionUpdated ? "Continue to workspace" : "Continue to sign in"}
            </Button>
          ) : (
            <>
              {verificationToken && <Button className="w-full" onClick={confirmEmail} disabled={status === "verifying" || status === "sending"}>{status === "verifying" ? "Verifying…" : "Confirm email"}</Button>}
              {isReady && token && user && !user.isEmailVerified ? (
                <>
                  <Button className="w-full" variant={verificationToken ? "outline" : "default"} onClick={resend} disabled={status === "sending" || status === "verifying"}>{status === "sending" ? "Sending…" : "Resend verification email"}</Button>
                  <Button className="w-full" variant="ghost" onClick={signOut}>Log out</Button>
                </>
              ) : <Button asChild className="w-full" variant="outline"><Link href="/login">Back to sign in</Link></Button>}
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
