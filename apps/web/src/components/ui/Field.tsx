import { useId, type ComponentProps, type ReactNode } from "react";

const control =
  "mt-1.5 block w-full rounded-control border-2 border-ink/25 bg-white px-3.5 text-base font-medium text-ink placeholder:font-normal placeholder:text-ink-soft/80 hover:border-ink/50 focus:border-ink aria-invalid:border-pass";

function Wrap({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "font-medium text-pass" : "text-ink-soft"}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

type Extra = { label: string; hint?: ReactNode; error?: string };

export function Field({ label, hint, error, ...props }: Extra & ComponentProps<"input">) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined} className={`${control} min-h-12`} {...props} />
    </Wrap>
  );
}

export function TextArea({ label, hint, error, ...props }: Extra & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <textarea id={id} rows={6} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined} className={`${control} py-3 leading-relaxed`} {...props} />
    </Wrap>
  );
}

/** One choice from a few, as large tappable options. */
export function Choice<T extends string>({ legend, hideLegend = false, name, value, options, onChange }: {
  legend: string;
  hideLegend?: boolean;
  name: string;
  value: T;
  options: [value: T, label: string][];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "text-sm font-semibold"}>{legend}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {options.map(([option, label]) => (
          <label
            key={option}
            className="flex min-h-12 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-control border-2 border-ink/25 bg-white px-4 text-center text-[0.9375rem] font-semibold hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Notice({ tone = "error", children }: { tone?: "error" | "good"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-control border-2 px-4 py-3 text-[0.9375rem] font-medium ${tone === "error" ? "border-pass bg-pass/5" : "border-like bg-like/5"}`}
    >
      {children}
    </div>
  );
}

export type PayDraft = { min: string; max: string; per: "hour" | "year" };
export const toAmount = (text: string) => (text.trim() ? Number(text) : null);

/** Pay in dollars, by the hour or by the year. Leave `max` out to ask for one figure. */
export function PayFields({ name, value, required, labels, onChange }: { name: string; value: PayDraft; required?: boolean; labels: [min: string, max?: string]; onChange: (value: PayDraft) => void }) {
  const amount = { type: "number", inputMode: "decimal", min: 1, max: 10_000_000, step: "0.01" } as const;
  return (
    <div className="grid items-end gap-x-3 gap-y-5 sm:grid-cols-[1fr_1fr_1.3fr]">
      <div className={labels[1] ? "" : "sm:col-span-2"}><Field {...amount} label={labels[0]} required={required} value={value.min} onChange={(e) => onChange({ ...value, min: e.target.value })} /></div>
      {labels[1] && <Field {...amount} label={labels[1]} min={toAmount(value.min) ?? 1} value={value.max} onChange={(e) => onChange({ ...value, max: e.target.value })} />}
      <Choice hideLegend legend="Paid by" name={name} value={value.per} onChange={(per) => onChange({ ...value, per })} options={[["hour", "An hour"], ["year", "A year"]]} />
    </div>
  );
}
