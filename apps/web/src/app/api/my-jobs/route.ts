// apps/web/src/app/api/my-jobs/route.ts
import { ApiError, body, route, page, paginate, windowFor } from "@/server/api";
import { createJob, editJob } from "@/server/validation";
import { prisma } from "@/server/db";
import type { Job as JobRow, EmployerProfile } from "@prisma/client";
import type { Job as JobCard } from "@/components/JobCard";
import { requireUser } from "@/server/auth";
import { limit, limitVisitWrites } from "@/server/limits";

// An unset location is null, so the edit form never shows made-up text.
type OwnJob = Omit<JobCard, "location"> & { location: string | null };

// Map Prisma Job + EmployerProfile -> JobCard used by the frontend
function mapJobToCard(
  row: JobRow & { employer: EmployerProfile | null },
): OwnJob {
  const employer = row.employer;

  // Make sure employmentType matches JobCard union
  const allowedEmploymentTypes: JobCard["employmentType"][] = [
    "Full-time",
    "Part-time",
    "Contract",
    "Internship",
  ];
  const employmentType = allowedEmploymentTypes.find(
    (t) => t === row.employmentType,
  );

  return {
    id: row.id,
    title: row.title,
    company: employer?.companyName || "Unknown company",
    location: row.location || null,
    tags: row.tags ?? [],
    summary: row.description || undefined,
    employmentType,
    status: row.status,
    isPublic: row.isPublic,
    payMin: row.payMin,
    payMax: row.payMax,
    payPer: row.payPer,
    schedule: row.schedule || undefined,
    startDate: row.startDate || undefined,
    experience: row.experience || undefined,
    benefits: row.benefits || undefined,
    remoteType: row.remoteType || undefined,
  };
}

export const GET = route(async (req) => {
  const { id } = await requireUser("employer");
  const paging = page(req);
  const rows = await prisma.job.findMany({
    where: { employerUserId: id },
    include: { employer: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...windowFor(paging),
  });
  const { items, nextCursor } = paginate(rows, paging.limit);
  return Response.json({ ok: true, jobs: items.map(mapJobToCard), nextCursor });
});

export const POST = route(async (req) => {
  const { id, visitKey } = await requireUser("employer");
  const data = await body(req, createJob);
  await limit("post-job", id, 30, 3600);
  await limitVisitWrites(visitKey);
  if (!(await prisma.employerProfile.findUnique({ where: { userId: id } }))) {
    throw new ApiError(400, "Save your employer profile before posting jobs.");
  }
  const job = await prisma.job.create({
    data: { ...data, employerUserId: id },
    include: { employer: true },
  });
  return Response.json({ ok: true, job: mapJobToCard(job) }, { status: 201 });
});

export const PATCH = route(async (req) => {
  const { id } = await requireUser("employer");
  const { jobId, ...data } = await body(req, editJob);
  const where = { id: jobId, employerUserId: id };
  const updated = await prisma.job.updateMany({ where, data });
  if (!updated.count) throw new ApiError(404, "Job not found.");
  const job = await prisma.job.findFirstOrThrow({
    where,
    include: { employer: true },
  });
  return Response.json({ ok: true, job: mapJobToCard(job) });
});
