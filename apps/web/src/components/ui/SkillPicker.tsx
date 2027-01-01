"use client";

import { useId, useState } from "react";

const common = ["Customer service", "Teamwork", "Scheduling", "Cash handling", "Inventory", "Driving", "Cooking", "Cleaning", "Excel", "Sales", "Writing", "Coding"];

/** Skills as chips: type one and press Enter, or tap a common one. */
export default function SkillPicker({ label, value, onChange, max = 25 }: { label: string; value: string[]; onChange: (skills: string[]) => void; max?: number }) {
  const id = useId();
  const [text, setText] = useState("");
  const has = (skill: string) => value.some((v) => v.toLowerCase() === skill.toLowerCase());
  const full = value.length >= max;

  const add = (raw: string) => {
    const next = [...value];
    for (const part of raw.split(",").map((p) => p.trim().slice(0, 60)).filter(Boolean)) {
      if (next.length < max && !next.some((v) => v.toLowerCase() === part.toLowerCase())) next.push(part);
    }
    if (next.length !== value.length) onChange(next);
    setText("");
  };
  const remove = (skill: string) => onChange(value.filter((v) => v !== skill));
  const chip = "inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border-2 px-4 text-[0.9375rem] font-semibold transition-[background-color,border-color,scale] active:scale-95";

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {value.map((skill) => (
            <li key={skill} className="max-w-full">
              <button type="button" onClick={() => remove(skill)} aria-label={`Remove ${skill}`} className={`${chip} chip-in border-ink bg-ink text-white hover:bg-[#22345c]`}>
                <span className="truncate">{skill}</span>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3 shrink-0" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m2 2 8 8M10 2l-8 8" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={text}
        disabled={full}
        maxLength={200}
        enterKeyHint="done"
        aria-describedby={`${id}-note`}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(text); }
          if (e.key === "Backspace" && !text && value.length) remove(value[value.length - 1]);
        }}
        onBlur={() => add(text)}
        className="mt-2 block min-h-12 w-full rounded-control border-2 border-ink/25 bg-white px-3.5 text-base font-medium hover:border-ink/50 focus:border-ink"
      />
      <p id={`${id}-note`} className="mt-1.5 text-sm text-ink-soft">
        {full ? `That’s the limit of ${max}. Remove one to add another.` : "Type a skill and press Enter"}
      </p>
      {!full && value.length < 6 && (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Common skills">
          {common.filter((skill) => !has(skill)).slice(0, 8).map((skill) => (
            <button key={skill} type="button" onClick={() => add(skill)} className={`${chip} border-ink/20 bg-white hover:border-ink`}>
              <span aria-hidden="true">+</span>{skill}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
