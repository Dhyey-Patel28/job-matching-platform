// apps/web/src/app/api/profile/route.ts
import { ApiError, body, route } from "@/server/api";
import { profile } from "@/server/validation";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import { lockPeople } from "@/server/people";
import type { PayPer } from "@prisma/client";

type CandidateProfilePayload = {
  fullName: string;
  headline: string;
  location: string;
  interests: string;
  resumeUrl: string;
  about: string;
  pastWork: string;
  availability: string;
  payMin: number | null;
  payPer: PayPer | null;
  openToWork: boolean;
};

type EmployerProfilePayload = {
  companyName: string;
  roleTitle: string;
  location: string;
  website: string;
  hiringFor: string;
  isHiring: boolean;
};

function normalizeCandidate(
  db:
    | {
        fullName: string | null;
        headline: string | null;
        location: string | null;
        interests: string | null;
        resumeUrl: string | null;
        about: string | null;
        pastWork: string | null;
        availability: string | null;
        payMin: number | null;
        payPer: PayPer | null;
        openToWork: boolean;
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
    about: db.about ?? "",
    pastWork: db.pastWork ?? "",
    availability: db.availability ?? "",
    payMin: db.payMin,
    payPer: db.payPer,
    openToWork: db.openToWork,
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
        isHiring: boolean;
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
    isHiring: db.isHiring,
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
  const { id, visitKey } = await requireUser();
  const user = await prisma.user.findUniqueOrThrow({ where: { id }, include });
  return Response.json({
    ok: true,
    profile: format(user),
    // A visit has a made-up address that nobody can use.
    email: visitKey ? "" : user.email,
    visiting: visitKey ? (user.role === "recruiter" ? "employer" : "candidate") : null,
  });
});

export const POST = route(async (req) => {
  const { id } = await requireUser();
  const { profileMode, candidate, employer } = await body(req, profile);
  const user = await prisma.$transaction(async (tx) => {
    // A save that arrives while the account is being deleted must not restore it.
    if (!(await lockPeople(tx, [id], true)).length)
      throw new ApiError(401, "Please sign in again.");
    return tx.user.update({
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
  });
  return Response.json({
    ok: true,
    profile: format(user),
    message: "Profile saved.",
  });
});
