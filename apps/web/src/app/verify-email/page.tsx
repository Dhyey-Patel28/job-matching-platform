import VerificationForm from "./VerificationForm";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <section className="w-full max-w-md rounded-3xl bg-white p-8 text-slate-950">
        <p className="mb-4 text-sm font-medium">Job Fair Match</p>
        <VerificationForm
          token={typeof token === "string" ? token : undefined}
        />
      </section>
    </main>
  );
}
