import { Prisma, type CandidateProfile } from "@prisma/client";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import { page, paginate, route } from "@/server/api";
import { inReach } from "@/server/visit";
import { notBlocked } from "@/server/people";
import { limit as rateLimit } from "@/server/limits";

type Card = Pick<
  CandidateProfile,
  | "fullName"
  | "headline"
  | "location"
  | "interests"
  | "about"
  | "pastWork"
  | "availability"
  | "payMin"
  | "payPer"
> & { id: string; isExample: boolean };

export const GET = route(async (req) => {
  const me = await requireUser("employer");
  const { id } = me;
  const { cursor, limit } = page(req);
  await rateLimit("candidate-browse", id, 30);
  const rows = await prisma.$queryRaw<Card[]>`
    SELECT u.id, c."fullName", c.headline, c.location, c.interests,
      c.about, c."pastWork", c.availability, c."payMin", c."payPer"::text, u."isExample"
    FROM "CandidateProfile" c JOIN "User" u ON u.id = c."userId"
    WHERE c."openToWork" AND u."profileMode" IN ('candidate','both')
      AND u.id <> ${id} AND u."emailVerified"
      AND ${inReach(me, Prisma.sql`u`)}
      AND ${notBlocked(id, Prisma.sql`u.id`)}
      AND NOT EXISTS (SELECT 1 FROM "Swipe" s WHERE s."userId" = ${id}
        AND s."targetType" = 'candidate' AND s."targetId" = u.id)
      ${cursor ? Prisma.sql`AND (u."createdAt",u.id) < (SELECT "createdAt",id FROM "User" WHERE id = ${cursor})` : Prisma.empty}
    ORDER BY u."createdAt" DESC, u.id DESC LIMIT ${limit + 1}`;
  const { items, nextCursor } = paginate(rows, limit);
  return Response.json({
    candidates: items.map((c) => ({
      id: c.id,
      name: c.fullName || "Candidate",
      headline: c.headline || "",
      location: c.location || "Location unspecified",
      interests: c.interests || undefined,
      about: c.about || undefined,
      pastWork: c.pastWork || undefined,
      availability: c.availability || undefined,
      payMin: c.payMin,
      payPer: c.payPer,
      isExample: c.isExample,
    })),
    nextCursor,
  });
});
