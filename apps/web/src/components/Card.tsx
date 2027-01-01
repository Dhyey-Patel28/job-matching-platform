import BadgeArt from "./ui/BadgeArt";

/** A name badge. The band color says who you are looking at. */
export default function Card({
  kind,
  seed,
  readable = false,
  children,
  className = "",
}: {
  kind: "job" | "candidate";
  /** Name the artwork is generated from, so each person or company keeps its own. */
  seed: string;
  /** Long details scroll inside the card, by keyboard too. */
  readable?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const job = kind === "job";
  return (
    <div
      className={`flex h-full flex-col overflow-hidden rounded-badge bg-white text-ink shadow-badge ${className}`}
    >
      <div
        className={`relative flex shrink-0 items-end px-5 pb-2 pt-8 text-sm font-semibold sm:px-6 ${
          job ? "bg-lanyard text-ink" : "bg-ink text-white"
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-2.5 h-2.5 w-14 -translate-x-1/2 rounded-full bg-mist shadow-[inset_0_1px_2px_rgb(20_33_61/0.45)]"
        />
        {job ? "Hiring" : "Open to work"}
      </div>
      <BadgeArt seed={seed} kind={kind} className="h-16 w-full shrink-0" />
      <div
        {...(readable ? { tabIndex: 0, role: "region", "aria-label": "Details" } : {})}
        className={`flex min-h-0 flex-1 flex-col overflow-y-auto p-5 *:shrink-0 sm:p-6 ${
          readable ? "-outline-offset-4 [mask-image:linear-gradient(#000_calc(100%-1.25rem),transparent)]" : ""
        }`}
      >
        {children}
      </div>
    </div>
  );
}

export function Facts({ items }: { items: [label: string, value?: string | null][] }) {
  const shown = items.filter(([, value]) => value);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm">
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Skills({ items, shared }: { items: string[]; shared?: Set<string> }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
      {items.map((skill) => {
        const common = shared?.has(skill.toLowerCase());
        return (
          <li
            key={skill}
            className={`max-w-full rounded-md px-2.5 py-1 text-sm [overflow-wrap:anywhere] ${
              common ? "bg-lanyard/35 font-semibold" : "bg-mist"
            }`}
          >
            {skill}
            {common && <span className="sr-only"> (you have this skill)</span>}
          </li>
        );
      })}
    </ul>
  );
}
