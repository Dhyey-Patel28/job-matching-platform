"use client";

import Button from "@/components/ui/Button";
import Logo from "@/components/ui/Logo";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-start dusk dusk-deep text-white px-5 py-5 sm:px-10">
      <Logo />
      <div className="my-auto">
        <h1 className="type-poster text-[clamp(2.75rem,11vw,7rem)]">This page didn’t load</h1>
        <p className="mt-6 max-w-[42ch] text-lg font-medium">Something broke on our side. Try again, and if it keeps happening, come back in a few minutes.</p>
        <Button size="lg" variant="accent" className="mt-6" onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
