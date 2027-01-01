export type PayPer = "hour" | "year";
type Pay = { payMin?: number | null; payMax?: number | null; payPer?: PayPer | null };

const money = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });

/** "$19 to $23 an hour". Empty when no pay was given: nothing is guessed. */
export function payText({ payMin, payMax, payPer }: Pay, from = false) {
  if (!payMin || !payPer) return "";
  const range = payMax && payMax > payMin ? `${money(payMin)} to ${money(payMax)}` : money(payMin);
  return `${from ? "From " : ""}${range} ${payPer === "hour" ? "an hour" : "a year"}`;
}

const key = (text?: string | null) => (text ?? "").trim().toLowerCase();
const isRemote = (job: JobSide) => job.remoteType === "Remote" || key(job.location) === "remote";
const list = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

export type JobSide = Pay & { location?: string | null; remoteType?: string; tags?: string[] };
export type PersonSide = Pay & { location?: string | null; skills: string[] };

/** Plain facts both sides wrote that agree with each other. `viewer` decides who "you" is. */
export function reasons(job: JobSide, person: PersonSide, viewer: "person" | "employer") {
  const has = new Set(person.skills.map(key));
  const shared = [...new Set(job.tags ?? [])].filter((tag) => has.has(key(tag)));
  const mine = viewer === "person";
  const out: string[] = [];
  if (shared.length) out.push(`${mine ? "You have" : "Has"} ${list(shared.slice(0, 3))}${shared.length > 3 ? `, and ${shared.length - 3} more` : ""}`);
  if (person.payMin && person.payPer && person.payPer === job.payPer && (job.payMax ?? job.payMin ?? 0) >= person.payMin)
    out.push(mine ? "Can pay what you asked for" : "Asks for pay you can meet");
  if (isRemote(job)) out.push(mine ? "You can do it from home" : "Can do it from home");
  else if (job.location && key(job.location) === key(person.location)) out.push(`In ${job.location.split(",")[0]}, ${mine ? "like you" : "like the job"}`);
  return out;
}
