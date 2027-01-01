import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import Film from "./film/Film";
import Logo from "./ui/Logo";

export default function LandingHero() {
  return (
    <div className="overflow-x-clip bg-[#0a1230] text-white">
      <header className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-5 py-4 sm:px-8">
        <Logo className="mr-auto" />
        <Link href="/browse" className="hidden min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10 sm:flex">Browse jobs</Link>
        <Link href="/login" className="flex min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10">Sign in</Link>
      </header>
      <main>
        <Film />
      </main>
      <footer className="flex flex-wrap items-center gap-x-6 px-5 py-4 text-sm text-white/75 sm:px-8">
        <p className="mr-auto py-3">{APP_NAME}</p>
        <Link href="/browse" className="py-3 hover:text-white">Browse jobs</Link>
        <Link href="/login" className="py-3 hover:text-white">Sign in</Link>
      </footer>
    </div>
  );
}
