import { EmailVerification } from "@/components/email-verification";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const verificationToken = typeof params.token === "string" ? params.token : "";
  return <EmailVerification key={verificationToken} verificationToken={verificationToken} />;
}
