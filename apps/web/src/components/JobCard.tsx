import Card, { Facts, Skills } from "./Card";

export type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  salary?: string;
  tags?: string[];
  postedAt?: string;
  summary?: string;
  experienceLevel?: "Intern" | "Junior" | "Mid" | "Senior" | "Lead";
  employmentType?: string;
  status?: "draft" | "open" | "closed";
  isPublic?: boolean;
};

export default function JobCard({
  job,
  mySkills,
  readable,
}: {
  job: Job;
  /** The signed-in person's real skills. Leave out when unknown: nothing is guessed. */
  mySkills?: string[];
  readable?: boolean;
}) {
  const mine = new Set(mySkills?.map((skill) => skill.toLowerCase()));
  const tags = [...new Set(job.tags ?? [])];
  const common = tags.filter((tag) => mine.has(tag.toLowerCase())).length;

  return (
    <Card kind="job" seed={job.company} readable={readable}>
      <h3 className={`type-badge [overflow-wrap:anywhere] ${job.title.length > 40 ? "text-xl" : "text-2xl sm:text-[1.75rem]"}`}>{job.title}</h3>
      <p className="mt-1.5 text-base font-medium text-ink-soft [overflow-wrap:anywhere]">{job.company}</p>

      {job.summary && (
        <p className="mt-4 whitespace-pre-line text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere]">
          {job.summary}
        </p>
      )}

      <div className="mt-auto space-y-4 pt-5">
        <Skills items={tags} shared={mine} />
        {common > 0 && (
          <p className="text-sm font-medium">
            {common} {common === 1 ? "skill" : "skills"} in common
          </p>
        )}
        <div className="border-t border-line pt-4">
          <Facts
            items={[
              ["Location", job.location],
              ["Pay", job.salary],
              ["Type", job.employmentType],
              ["Level", job.experienceLevel],
              ["Posted", job.postedAt],
            ]}
          />
        </div>
      </div>
    </Card>
  );
}
