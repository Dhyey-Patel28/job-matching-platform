import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { reachable } from "./visit";

export const DELETED_NAME = "Deleted account";

/** SQL condition: neither person has blocked the other. `other` is a column or an id. */
export const notBlocked = (me: string, other: Prisma.Sql) => Prisma.sql`NOT EXISTS (
  SELECT 1 FROM "Block" b WHERE (b."blockerId" = ${me} AND b."blockedId" = ${other})
    OR (b."blockerId" = ${other} AND b."blockedId" = ${me}))`;

export async function isBlocked(
  tx: Prisma.TransactionClient,
  a: string,
  b: string,
) {
  const block = await tx.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });
  return Boolean(block);
}

/**
 * Lock accounts, always in id order. Contact between two people takes a shared lock;
 * blocking and deleting take an exclusive one, so nothing slips in while they run.
 * Returns the ids that are still active.
 */
export async function lockPeople(
  tx: Prisma.TransactionClient,
  ids: string[],
  exclusive = false,
) {
  const rows = await tx.$queryRaw<{ id: string; deletedAt: Date | null }[]>`
    SELECT id, "deletedAt" FROM "User" WHERE id IN (${Prisma.join(ids)})
    ORDER BY id ${exclusive ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`}`;
  return rows.filter((row) => !row.deletedAt).map((row) => row.id);
}

/**
 * Someone the signed-in person could have come across: a match, an employer,
 * or a candidate when they are hiring. The name is the one they would have seen.
 */
export async function findPerson(me: string, id: string) {
  if (me === id) throw new ApiError(400, "Choose someone other than yourself.");
  const viewer = await prisma.user.findUnique({ where: { id: me }, select: { profileMode: true, visitKey: true } });
  const [person, match] = await Promise.all([
    prisma.user.findFirst({
      where: { id, deletedAt: null, AND: reachable(viewer) },
      select: {
        id: true,
        profileMode: true,
        candidateProfile: { select: { fullName: true, headline: true, interests: true } },
        employerProfile: { select: { companyName: true, hiringFor: true } },
      },
    }),
    prisma.match.findFirst({
      where: {
        OR: [
          { candidateId: me, employerId: id },
          { candidateId: id, employerId: me },
        ],
      },
      select: { employerId: true },
    }),
  ]);
  const hires = person?.profileMode !== "candidate";
  if (!person || !(match || hires || viewer?.profileMode !== "candidate"))
    throw new ApiError(404, "Person not found.");
  const asEmployer = match ? match.employerId === id : hires;
  return {
    id,
    name: asEmployer
      ? person.employerProfile?.companyName || "Employer"
      : person.candidateProfile?.fullName || "Candidate",
    about: asEmployer
      ? [person.employerProfile?.hiringFor]
      : [person.candidateProfile?.headline, person.candidateProfile?.interests],
  };
}
