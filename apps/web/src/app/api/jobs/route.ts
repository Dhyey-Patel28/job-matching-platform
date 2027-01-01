import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { getSessionUser } from "@/server/auth";
import { notBlocked } from "@/server/people";
import { inReach } from "@/server/visit";
import { page, paginate, route } from "@/server/api";

export const GET = route(async (req) => {
  const user = await getSessionUser();
  const { cursor, limit } = page(req);
  // Swipe.targetId is polymorphic, so use an anti-join before limiting the deck.
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT j.id FROM "Job" j JOIN "User" owner ON owner.id = j."employerUserId"
    WHERE j.status = 'open' AND j."isPublic" AND owner."emailVerified"
      AND owner."profileMode" IN ('employer','both')
      AND ${inReach(user, Prisma.sql`owner`)}
      ${
        user
          ? Prisma.sql`AND j."employerUserId" <> ${user.id}
        AND ${notBlocked(user.id, Prisma.sql`j."employerUserId"`)}
        AND NOT EXISTS (SELECT 1 FROM "Swipe" s WHERE s."userId" = ${user.id}
          AND s."targetType" = 'job' AND s."targetId" = j.id)`
          : Prisma.empty
      }
      ${cursor ? Prisma.sql`AND (j."createdAt",j.id) < (SELECT "createdAt",id FROM "Job" WHERE id = ${cursor})` : Prisma.empty}
    ORDER BY j."createdAt" DESC, j.id DESC LIMIT ${limit + 1}`;
  const { items, nextCursor } = paginate(rows, limit);
  const jobs = await prisma.job.findMany({
    where: {
      id: { in: items.map((row) => row.id) },
      status: "open",
      isPublic: true,
    },
    include: { employer: {
        select: { companyName: true, location: true, user: { select: { isExample: true } } },
      } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return Response.json({
    jobs: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      // Who to block. Signed-out readers have no use for it.
      employerId: user ? j.employerUserId : undefined,
      company: j.employer.companyName || "Unnamed company",
      location: j.location || j.employer.location || "Location unspecified",
      tags: j.tags,
      summary: j.description,
      employmentType: j.employmentType,
      status: j.status,
      isPublic: j.isPublic,
      payMin: j.payMin,
      payMax: j.payMax,
      payPer: j.payPer,
      schedule: j.schedule || undefined,
      startDate: j.startDate || undefined,
      experience: j.experience || undefined,
      benefits: j.benefits || undefined,
      remoteType: j.remoteType || undefined,
      isExample: j.employer.user.isExample,
    })),
    nextCursor,
  });
});
