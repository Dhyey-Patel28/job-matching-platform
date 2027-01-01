"use client";

import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiFailure, messageOf } from "@/lib/api";
import type { PayPer } from "@/lib/fit";
import Button from "./ui/Button";
import Logo from "./ui/Logo";

export type ProfileMode = "candidate" | "employer" | "both";
export type CandidateProfile = { fullName: string; headline: string; location: string; interests: string; resumeUrl: string; about: string; pastWork: string; availability: string; payMin: number | null; payPer: PayPer | null };
export type EmployerProfile = { companyName: string; roleTitle: string; location: string; website: string; hiringFor: string };
export type Profile = { profileMode: ProfileMode; candidate: CandidateProfile | null; employer: EmployerProfile | null };

type Side = "candidate" | "employer";

export type Match = {
  id: string;
  job: { id: string; title: string };
  otherUser: { id: string; name: string; hiring: boolean };
  /** False once the other person has deleted their account. */
  canMessage: boolean;
  conversationId: string | null;
  lastMessage: { id: string; body: string; createdAt: string; senderId: string } | null;
  unreadCount: number;
};

type Session = {
  profile: Profile;
  /** The side being tried without an account, or null for a real account. */
  visiting: Side | null;
  /** Empty while visiting. */
  email: string;
  setProfile: (profile: Profile) => void;
  matches: Match[] | null;
  matchesError: string;
  refreshMatches: () => Promise<void>;
  /** Shows an error, or sends the person to sign in when their session has ended. */
  explain: (error: unknown) => string;
};

const SessionContext = createContext<Session | null>(null);
export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession needs AppShell");
  return session;
}

export const isHiring = (p: Profile) => p.profileMode !== "candidate";
export const isLooking = (p: Profile) => p.profileMode !== "employer";
export const needsProfile = (p: Profile) =>
  (isLooking(p) && !p.candidate?.fullName) || (isHiring(p) && !p.employer?.companyName);

const icons: Record<string, string> = {
  Discover: "M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM10 7.5h4M8.5 16h7M8.5 13h7",
  Matches: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H6a2 2 0 0 1-2-2Z",
  Jobs: "M4 9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 13h16",
  Profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c.6-3.4 3.4-5 7-5s6.4 1.6 7 5",
};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [matchesError, setMatchesError] = useState("");
  const [visiting, setVisiting] = useState<Side | null>(null);
  const [email, setEmail] = useState("");
  const [switching, setSwitching] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const explain = useCallback((failure: unknown) => {
    if (failure instanceof ApiFailure && failure.status === 401) router.replace("/login");
    return messageOf(failure);
  }, [router]);

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await api<{ profile: Profile; visiting: Side | null; email: string }>("/api/profile");
      setVisiting(data.visiting);
      setEmail(data.email);
      setProfile(data.profile);
    } catch (failure) {
      setError(explain(failure));
    }
  }, [explain]);

  const refreshMatches = useCallback(async () => {
    try {
      setMatches((await api<{ matches: Match[] }>("/api/matches")).matches);
      setMatchesError("");
    } catch (failure) {
      setMatchesError(explain(failure));
    }
  }, [explain]);

  useEffect(() => void load(), [load]);

  const ready = profile !== null;
  useEffect(() => {
    if (!ready) return;
    void refreshMatches();
    const timer = window.setInterval(() => { if (!document.hidden) void refreshMatches(); }, 20000);
    return () => window.clearInterval(timer);
  }, [ready, refreshMatches]);

  // The first stop is the profile: nothing else works without one.
  const incomplete = profile !== null && needsProfile(profile);
  useEffect(() => {
    if (incomplete && path === "/discover") router.replace("/profile");
  }, [incomplete, path, router]);

  // The other side of a visit is another account, so everything on screen is loaded again.
  const switchSides = async () => {
    setSwitching(true);
    setError("");
    try {
      await api("/api/auth/visit", { body: { as: visiting === "employer" ? "candidate" : "employer" } });
      setMatches(null);
      await Promise.all([load(), refreshMatches()]);
      router.push("/discover");
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setSwitching(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      router.replace("/");
    } catch (failure) {
      setError(explain(failure));
      setSigningOut(false);
    }
  };

  if (!profile) {
    return (
      <div className="grid min-h-dvh place-content-center justify-items-center gap-5 bg-mist p-6 text-center">
        <Logo />
        {error ? (
          <>
            <p role="alert" className="max-w-[40ch] font-medium">{error}</p>
            <Button onClick={load}>Try again</Button>
          </>
        ) : (
          <p role="status" className="font-medium">Opening your account…</p>
        )}
      </div>
    );
  }

  const unread = matches?.reduce((sum, match) => sum + match.unreadCount, 0) ?? 0;
  const tabs = [
    ["Discover", "/discover"],
    ["Matches", "/matches"],
    ...(isHiring(profile) ? [["Jobs", "/jobs"]] : []),
    ["Profile", "/profile"],
  ];

  return (
    <SessionContext.Provider value={{ profile, visiting, email, setProfile, matches, matchesError, refreshMatches, explain }}>
      <div className={`flex min-h-dvh flex-col ${visiting ? "[--visit:3.25rem]" : ""}`}>
        <header className="sticky top-0 z-30 border-b border-line bg-white">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-8">
            <Link href="/discover" aria-label={`${APP_NAME}, discover`} className="mr-auto rounded-control"><Logo /></Link>
            <nav
              aria-label="Main"
              className="z-30 flex max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:border-line max-md:bg-white max-md:pb-[env(safe-area-inset-bottom)] md:h-full"
            >
              {tabs.map(([label, href]) => {
                const here = path === href || (href === "/profile" && path === "/settings");
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={path === href ? "page" : here ? "true" : undefined}
                    className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 px-4 text-xs font-semibold md:min-h-0 md:flex-row md:gap-2 md:text-[0.9375rem] ${here ? "" : "text-ink-soft hover:text-ink"}`}
                  >
                    {here && <span aria-hidden="true" className="absolute inset-x-3 top-0 h-1.5 bg-lamp max-md:rounded-b md:bottom-0 md:top-auto md:rounded-t" />}
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 md:h-5 md:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={icons[label]} />
                    </svg>
                    {label}
                    {label === "Matches" && unread > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1.5 text-xs font-bold text-ink max-md:absolute max-md:left-1/2 max-md:top-2 max-md:ml-1.5">
                        {unread > 9 ? "9+" : unread}<span className="sr-only"> unread</span>
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <Button variant="quiet" onClick={signOut} disabled={signingOut}>{visiting ? "Leave" : "Sign out"}</Button>
          </div>
          {visiting && (
            <div className="bg-ink text-white">
              <div className="mx-auto flex h-13 max-w-6xl items-center gap-4 px-4 text-sm sm:px-8">
                <p className="mr-auto min-w-0 leading-tight">
                  <strong>{visiting === "employer" ? `You’re ${profile.employer?.companyName || "a shop"}, hiring.` : `You’re ${profile.candidate?.fullName || "a candidate"}, looking for work.`}</strong>
                  <span className="text-white/80 max-lg:hidden"> {visiting === "employer" ? "Like someone, then switch sides to see it from theirs." : "Like the Store Supervisor job, then switch sides and answer."}</span>
                </p>
                <button type="button" onClick={switchSides} disabled={switching} className="min-h-9 shrink-0 cursor-pointer rounded-full bg-lamp px-4 font-semibold text-ink hover:bg-white focus-visible:outline-white disabled:cursor-wait">
                  {switching ? "Switching…" : visiting === "employer" ? "Switch to candidate" : "Switch to hiring"}
                </button>
                <Link href="/register" className="inline-flex min-h-11 shrink-0 items-center font-semibold underline underline-offset-4 focus-visible:outline-white max-md:hidden">Create an account</Link>
              </div>
            </div>
          )}
        </header>
        {error && <p role="alert" className="bg-pass px-4 py-2 text-center font-medium text-white">{error}</p>}
        <main key={visiting ?? "account"} className="arrive flex flex-1 flex-col max-md:pb-[calc(4rem+2px+env(safe-area-inset-bottom))]">{children}</main>
      </div>
    </SessionContext.Provider>
  );
}
