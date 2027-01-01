import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import home from "./film/home.webp";
import shop from "./film/shop.webp";
import Logo from "./ui/Logo";

/** Signed-out screens: the form on white, and a still from the landing page film beside it. */
export default function AuthFrame({ title, intro, hiring = false, children }: { title: string; intro?: string; hiring?: boolean; children: React.ReactNode }) {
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
      <div aria-hidden="true" className="relative hidden bg-[#0a1230] lg:block">
        {[home, shop].map((still, i) => (
          <Image key={still.src} src={still} alt="" fill sizes="60vw" className={`object-cover transition-opacity duration-500 ${(i === 1) === hiring ? "" : "opacity-0"}`} />
        ))}
      </div>
    </div>
  );
}

export const authLink = "inline-flex min-h-11 items-center font-semibold underline decoration-2 underline-offset-4 hover:decoration-lanyard-deep";
