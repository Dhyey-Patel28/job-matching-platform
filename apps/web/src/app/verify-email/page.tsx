import VerificationForm from "./VerificationForm";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <VerificationForm token={typeof token === "string" ? token : undefined} />;
}
