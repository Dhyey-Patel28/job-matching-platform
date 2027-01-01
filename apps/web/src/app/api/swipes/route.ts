import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, body, route } from "@/server/api";
import { isBlocked, lockPeople } from "@/server/people";
import { reachable } from "@/server/visit";
import { swipe } from "@/server/validation";

export const POST = route(async (req) => {
  const input = await body(req, swipe);
  const { targetType, targetId, direction } = input;
  const onJob = targetType === "job";
  const me = await requireUser(onJob ? "candidate" : "employer");
  const userId = me.id;

  async function record(tx: Prisma.TransactionClient) {
    const job = onJob
      ? await tx.job.findFirst({
          where: { id: targetId, isPublic: true, status: "open" },
          select: { employerUserId: true },
        })
      : null;
    if (onJob && !job)
      throw new ApiError(409, "This job is no longer available.");
    const employerId = job?.employerUserId ?? userId;
    const candidateId = onJob ? userId : targetId;
    if (employerId === candidateId)
      throw new ApiError(400, "You cannot swipe on yourself.");
    const active = await lockPeople(tx, [employerId, candidateId]);
    const otherId = onJob ? employerId : candidateId;
    const met = await tx.user.count({ where: { id: otherId, AND: reachable(me) } });
    // Being blocked, or out of reach of a visit, reads like any other unavailable job or person.
    if (!met || active.length < 2 || (await isBlocked(tx, employerId, candidateId)))
      throw new ApiError(
        409,
        onJob
          ? "This job is no longer available."
          : "This candidate is no longer available.",
      );
    // Both directions lock the same candidate before saving. Under READ COMMITTED
    // the second transaction then sees the first like, even on separate instances.
    const [candidate] = await tx.$queryRaw<{ userId: string }[]>`
      SELECT c."userId" FROM "CandidateProfile" c JOIN "User" u ON u.id = c."userId"
      WHERE u.id = ${candidateId} AND c."openToWork" AND u."emailVerified"
        AND u."profileMode" IN ('candidate','both') FOR UPDATE OF c`;
    if (!candidate)
      throw new ApiError(
        409,
        onJob
          ? "Save a candidate profile open to work first."
          : "This candidate is no longer available.",
      );
    const employer = await tx.user.findFirst({
      where: {
        id: employerId,
        profileMode: { in: ["employer", "both"] },
        emailVerified: true,
      },
      select: { id: true },
    });
    if (!employer) throw new ApiError(409, "Employer unavailable.");

    await tx.swipe.upsert({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      create: { userId, ...input },
      update: { direction },
    });
    const none = { matchCreated: false, matchId: null, conversationId: null };
    if (direction === "left") return none;
    const liked = await tx.swipe.findFirst({
      where: {
        userId: employerId,
        targetType: "candidate",
        targetId: candidateId,
        direction: "right",
      },
      select: { id: true },
    });
    if (!liked) return none;
    // On an employer like, retain the most recently liked eligible job.
    const [mutual] = await tx.$queryRaw<{ id: string }[]>`
      SELECT j.id FROM "Job" j JOIN "Swipe" s ON s."targetId" = j.id
      WHERE j."employerUserId" = ${employerId} AND j.status = 'open' AND j."isPublic"
        AND s."userId" = ${candidateId} AND s."targetType" = 'job' AND s.direction = 'right'
        ${onJob ? Prisma.sql`AND j.id = ${targetId}` : Prisma.empty}
      ORDER BY s."createdAt" DESC, s.id DESC LIMIT 1 FOR SHARE OF j`;
    if (!mutual) return none;
    const key = { candidateId, employerId, jobId: mutual.id };
    const inserted = await tx.match.createMany({
      data: [key],
      skipDuplicates: true,
    });
    const match = await tx.match.findUniqueOrThrow({
      where: { candidateId_employerId_jobId: key },
    });
    const conversation = await tx.conversation.upsert({
      where: { matchId: match.id },
      update: {},
      create: { matchId: match.id },
    });
    return {
      matchCreated: inserted.count === 1,
      matchId: match.id,
      conversationId: conversation.id,
    };
  }

  const result = await prisma.$transaction(record, {
    isolationLevel: "ReadCommitted",
  });
  return Response.json({ ok: true, ...result });
});
