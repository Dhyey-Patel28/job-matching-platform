import type { Metadata } from "next";
import VerificationForm from "./VerificationForm";

export const metadata: Metadata = { title: "Check your email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <VerificationForm token={typeof token === "string" ? token : undefined} />;
}
