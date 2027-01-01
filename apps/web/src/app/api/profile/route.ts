// apps/web/src/app/api/profile/route.ts
import { body, route } from "@/server/api";
import { profile } from "@/server/validation";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";

type CandidateProfilePayload = {
  fullName: string;
  headline: string;
  location: string;
  interests: string;
  resumeUrl: string;
};

type EmployerProfilePayload = {
  companyName: string;
  roleTitle: string;
  location: string;
  website: string;
  hiringFor: string;
};

function normalizeCandidate(
  db:
    | {
        fullName: string | null;
        headline: string | null;
        location: string | null;
        interests: string | null;
        resumeUrl: string | null;
      }
    | null
    | undefined,
): CandidateProfilePayload | null {
  if (!db) return null;
  return {
    fullName: db.fullName ?? "",
    headline: db.headline ?? "",
    location: db.location ?? "",
    interests: db.interests ?? "",
    resumeUrl: db.resumeUrl ?? "",
  };
}

function normalizeEmployer(
  db:
    | {
        companyName: string | null;
        roleTitle: string | null;
        location: string | null;
        website: string | null;
        hiringFor: string | null;
      }
    | null
    | undefined,
): EmployerProfilePayload | null {
  if (!db) return null;
  return {
    companyName: db.companyName ?? "",
    roleTitle: db.roleTitle ?? "",
    location: db.location ?? "",
    website: db.website ?? "",
    hiringFor: db.hiringFor ?? "",
  };
}

const include = { candidateProfile: true, employerProfile: true } as const;

function format(
  user: import("@prisma/client").Prisma.UserGetPayload<{
    include: typeof include;
  }>,
) {
  return {
    profileMode: user.profileMode,
    candidate: normalizeCandidate(user.candidateProfile),
    employer: normalizeEmployer(user.employerProfile),
  };
}

export const GET = route(async () => {
  const { id } = await requireUser();
  const user = await prisma.user.findUniqueOrThrow({ where: { id }, include });
  return Response.json({ ok: true, profile: format(user) });
});

export const POST = route(async (req) => {
  const { id } = await requireUser();
  const { profileMode, candidate, employer } = await body(req, profile);
  const user = await prisma.user.update({
    where: { id },
    data: {
      profileMode,
      candidateProfile: candidate
        ? { upsert: { create: candidate, update: candidate } }
        : undefined,
      employerProfile: employer
        ? { upsert: { create: employer, update: employer } }
        : undefined,
    },
    include,
  });
  return Response.json({
    ok: true,
    profile: format(user),
    message: "Profile saved.",
  });
});
