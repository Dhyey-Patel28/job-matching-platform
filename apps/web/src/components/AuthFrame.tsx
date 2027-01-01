import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import Evening, { type Side } from "./film/Evening";
import Logo from "./ui/Logo";

/** Signed-out screens: the form on white, and the street from the landing page beside it. */
export default function AuthFrame({ title, intro, side = "both", children }: { title: string; intro?: string; side?: Side; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,36rem)_1fr]">
      <main className="flex flex-col px-5 pb-12 pt-4 sm:px-12 max-lg:mx-auto max-lg:w-full max-lg:max-w-xl">
        <Link href="/" aria-label={`${APP_NAME} home`} className="w-fit rounded-control py-2"><Logo /></Link>
        <div className="my-auto pt-10">
          <h1 className="type-film text-[clamp(2.5rem,9vw,3.5rem)]">{title}</h1>
          {intro && <p className="mt-4 max-w-[44ch] text-pretty leading-relaxed text-ink-soft">{intro}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
      <Evening side={side} />
    </div>
  );
}

export const authLink = "inline-flex min-h-11 items-center font-semibold underline decoration-2 underline-offset-4 hover:decoration-lanyard-deep";
