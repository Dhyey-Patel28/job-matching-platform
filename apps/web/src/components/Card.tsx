import WindowArt from "./ui/WindowArt";

/** A lit window with the details under it: a shop front for a job, a home for a person. */
export default function Card({ kind, seed, about, sign, example, readable = false, children, className = "" }: {
  kind: "job" | "candidate";
  seed: string;
  about: string;
  /** Painted on the board above a shop. */
  sign?: string;
  /** Made up to show the app, and says so. */
  example?: boolean;
  /** Long details scroll inside the card, by keyboard too. */
  readable?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex h-full flex-col overflow-hidden rounded-card bg-white text-ink shadow-card ${className}`}>
      <div className="relative h-40 shrink-0 overflow-hidden bg-[#171736] sm:h-44 [@media(max-height:53rem)]:h-32">
        <WindowArt kind={kind} seed={seed} about={about} whole className="absolute inset-0 h-full w-full" />
        {example && <p className="absolute bottom-3 right-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-ink">Example</p>}
        {sign && (
          <p aria-hidden="true" className="absolute inset-x-6 top-0 flex h-[17%] items-center justify-center truncate text-sm font-semibold tracking-wide text-[#ffe9bd] [text-shadow:0_0_0.75rem_rgb(255_190_100/0.8)]">
            <span className="truncate">{sign}</span>
          </p>
        )}
      </div>
      <div
        {...(readable ? { tabIndex: 0, role: "region", "aria-label": "Details" } : {})}
        className={`flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 [@media(max-height:53rem)]:gap-3 [@media(max-height:53rem)]:pt-4 *:shrink-0 sm:px-6 ${readable ? "-outline-offset-4 pb-8 [mask-image:linear-gradient(#000_calc(100%-1.75rem),transparent)]" : ""}`}
      >
        {children}
        {example && <p className="text-sm text-ink-soft">Example {kind === "job" ? "job" : "person"}, made up to show how {kind === "job" ? "listings" : "profiles"} look.</p>}
      </div>
    </div>
  );
}

export function Head({ title, line }: { title: string; line: string }) {
  return (
    <div>
      <h3 className={`type-title [overflow-wrap:anywhere] ${title.length > 34 ? "text-2xl" : "text-[1.75rem]"}`}>{title}</h3>
      <p className="mt-1 font-medium text-ink-soft [overflow-wrap:anywhere]">{line}</p>
    </div>
  );
}

export function Facts({ items }: { items: [label: string, value?: string | null][] }) {
  const shown = items.filter(([, value]) => value);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[0.9375rem]">
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Why the two could suit each other. Only facts both sides wrote. */
export function Fit({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-control bg-lamp/25 px-4 py-3">
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-1.5 space-y-1 text-[0.9375rem]">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5">
            <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-like" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8.500 3.500 3.500L13 4.500" /></svg>
            <span className="min-w-0 [overflow-wrap:anywhere]">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Text({ title, children }: { title?: string; children?: string }) {
  if (!children) return null;
  return (
    <div className="text-[0.9375rem] leading-relaxed">
      {title && <h4 className="font-semibold">{title}</h4>}
      <p className="whitespace-pre-line [overflow-wrap:anywhere]">{children}</p>
    </div>
  );
}

export function Skills({ items, shared }: { items: string[]; shared?: Set<string> }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
      {items.map((skill) => {
        const common = shared?.has(skill.toLowerCase());
        return (
          <li key={skill} className={`max-w-full rounded-md px-2.5 py-1 text-sm [overflow-wrap:anywhere] ${common ? "bg-lamp/40 font-semibold" : "bg-mist"}`}>
            {skill}
            {common && <span className="sr-only"> (in common)</span>}
          </li>
        );
      })}
    </ul>
  );
}
