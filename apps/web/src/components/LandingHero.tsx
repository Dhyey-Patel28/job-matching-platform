import Link from "next/link";
import Film from "./film/Film";
import TryIt from "./TryIt";
import Logo from "./ui/Logo";

export default function LandingHero() {
  return (
    <div className="relative overflow-x-clip bg-[#0a1230] text-white">
      <header className="absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-end gap-x-2 px-5 py-4 max-sm:gap-x-0 sm:px-8">
        <Logo className="mr-auto" />
        <Link href="/browse" className="hidden min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10 sm:flex">Browse jobs</Link>
        <TryIt className="flex min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10">Try it</TryIt>
        <Link href="/login" className="flex min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10">Sign in</Link>
      </header>
      <main>
        <Film />
      </main>
      {/* Lies on the wet road at the end of the film, as the header lies on the sky at the start. */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 bg-linear-to-t from-[#070c24] from-25% to-transparent px-5 pt-12 pb-4 *:pointer-events-auto sm:px-8 [@media(max-height:30rem)]:pt-2 [@media(max-height:30rem)]:pb-2">
        <Logo className="mr-auto" />
        <Link href="/browse" className="flex min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10">Browse jobs</Link>
        <Link href="/login" className="flex min-h-11 items-center rounded-full px-4 font-semibold hover:bg-white/10">Sign in</Link>
      </footer>
    </div>
  );
}
