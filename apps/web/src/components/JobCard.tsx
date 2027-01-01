import { payText, reasons, type PayPer, type PersonSide } from "@/lib/fit";
import Card, { Facts, Fit, Head, Skills, Text } from "./Card";

export type Job = {
  id: string;
  employerId?: string;
  title: string;
  company: string;
  location: string;
  remoteType?: string;
  payMin?: number | null;
  payMax?: number | null;
  payPer?: PayPer | null;
  schedule?: string;
  startDate?: string;
  experience?: string;
  benefits?: string;
  tags?: string[];
  summary?: string;
  employmentType?: string;
  status?: "draft" | "open" | "closed";
  isPublic?: boolean;
  isExample?: boolean;
};

export default function JobCard({ job, me, readable }: {
  job: Job;
  /** The signed-in person's own details. Leave out when unknown: nothing is guessed. */
  me?: PersonSide;
  readable?: boolean;
}) {
  // On-site is what a place already says, so only the other two are spelled out.
  const setting = job.remoteType === "Hybrid" ? "partly from home" : job.remoteType === "Remote" && job.location?.toLowerCase() !== "remote" ? "remote" : "";
  const place = [job.location, setting].filter(Boolean).join(", ");
  const pay = payText(job);
  return (
    <Card kind="job" seed={job.company} about={`${job.title} ${job.company}`} sign={job.company} example={job.isExample} readable={readable}>
      <Head title={job.title} line={`${job.company}${place ? `, ${place}` : ""}`} />
      {pay && <p className="text-xl font-bold">{pay}</p>}
      <Facts items={[["Hours", [job.employmentType, job.schedule].filter(Boolean).join(". ")], ["Starts", job.startDate], ["Experience", job.experience]]} />
      {me && <Fit title="Why it could suit you" items={reasons(job, me, "person")} />}
      <Text>{job.summary}</Text>
      <Text title="Benefits">{job.benefits}</Text>
      <Skills items={[...new Set(job.tags ?? [])]} shared={new Set(me?.skills.map((skill) => skill.toLowerCase()))} />
    </Card>
  );
}
