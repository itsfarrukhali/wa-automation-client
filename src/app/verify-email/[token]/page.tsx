import { EmailVerification } from "@/components/email-verification";

// Retain older path-based links alongside the query-based links sent by email.
export default async function VerifyEmailTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <EmailVerification key={token} verificationToken={token} />;
}
