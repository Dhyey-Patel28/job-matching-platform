import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/ui/Logo";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start dusk dusk-deep text-white px-5 py-5 sm:px-10">
      <Logo />
      <div className="my-auto">
        <h1 className="type-poster text-[clamp(3rem,13vw,8rem)]">No one lives here</h1>
        <p className="mt-6 text-lg font-medium">There’s nothing at this address.</p>
        <Link href="/" className="mt-6 inline-flex min-h-13 items-center rounded-control bg-lamp px-6 font-semibold text-ink">Back to the start</Link>
      </div>
    </main>
  );
}
