import { payText, reasons, type PayPer } from "@/lib/fit";
import { toSkills } from "@/lib/api";
import Card, { Facts, Fit, Head, Skills, Text } from "./Card";
import type { Job } from "./JobCard";

export type Candidate = {
  id: string;
  name: string;
  headline?: string;
  location?: string;
  interests?: string;
  resumeUrl?: string;
  about?: string;
  pastWork?: string;
  availability?: string;
  payMin?: number | null;
  payPer?: PayPer | null;
  isExample?: boolean;
};

export default function CandidateCard({ candidate, jobs = [], readable }: {
  candidate: Candidate;
  /** The employer's own open jobs. The one that agrees most with this person is named on the card. */
  jobs?: Job[];
  readable?: boolean;
}) {
  const parts = toSkills(candidate.interests);
  // Older profiles hold free text here. Treat it as skills only when it reads like a list.
  const isList = parts.every((part) => part.length <= 40);
  const skills = isList ? parts : [];
  const resume = /^https?:\/\//i.test(candidate.resumeUrl ?? "") ? candidate.resumeUrl : null;
  const best = jobs
    .map((job) => ({ job, why: reasons(job, { ...candidate, skills }, "employer") }))
    .sort((a, b) => b.why.length - a.why.length)[0];
  const shared = new Set(best?.job.tags?.map((tag) => tag.toLowerCase()));

  return (
    <Card kind="candidate" seed={candidate.name} about={candidate.headline ?? ""} example={candidate.isExample} readable={readable}>
      <Head title={candidate.name || "Candidate"} line={[candidate.headline, candidate.location].filter(Boolean).join(", ")} />
      {candidate.about && <p className="text-lg font-medium leading-snug [overflow-wrap:anywhere]">{candidate.about}</p>}
      <Facts items={[["Free", candidate.availability], ["Pay", payText(candidate, true)]]} />
      {best && <Fit title={`Why they could suit ${best.job.title}`} items={best.why} />}
      <Text title="Work so far">{candidate.pastWork}</Text>
      {isList ? <Skills items={parts} shared={shared} /> : <Text>{candidate.interests}</Text>}
      {!candidate.headline && !candidate.interests && !candidate.about && <p className="text-ink-soft">This person hasn’t added details yet.</p>}
      {resume && <a href={resume} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center self-start font-semibold underline underline-offset-4">Open résumé</a>}
    </Card>
  );
}
