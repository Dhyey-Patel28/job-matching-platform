import Card, { Facts, Skills } from "./Card";

export type Candidate = {
  id: string;
  name: string;
  headline?: string;
  location?: string;
  interests?: string;
  resumeUrl?: string;
};

export default function CandidateCard({ candidate, readable }: { candidate: Candidate; readable?: boolean }) {
  // Interests is free text. Treat it as a skill list only when it reads like one.
  const parts = (candidate.interests ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  const isList = parts.length > 0 && parts.every((part) => part.length <= 40);
  const resume = /^https?:\/\//i.test(candidate.resumeUrl ?? "") ? candidate.resumeUrl : null;

  return (
    <Card kind="candidate" seed={candidate.name} readable={readable}>
      <h3 className="type-badge text-2xl [overflow-wrap:anywhere] sm:text-[1.75rem]">
        {candidate.name || "Candidate"}
      </h3>
      {candidate.headline && (
        <p className="mt-1.5 text-base font-medium text-ink-soft [overflow-wrap:anywhere]">
          {candidate.headline}
        </p>
      )}

      {candidate.interests && !isList && (
        <p className="mt-4 whitespace-pre-line text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere]">
          {candidate.interests}
        </p>
      )}
      {!candidate.headline && !candidate.interests && (
        <p className="mt-4 text-[0.9375rem] text-ink-soft">This person hasn’t added details yet.</p>
      )}

      <div className="mt-auto space-y-4 pt-5">
        {isList && <Skills items={[...new Set(parts)]} />}
        <div className="border-t border-line pt-4">
          <Facts items={[["Location", candidate.location]]} />
          {resume && (
            <a
              href={resume}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            >
              Open résumé
            </a>
          )}
        </div>
      </div>
    </Card>
  );
}
