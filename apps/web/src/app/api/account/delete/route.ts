import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { ApiError, body, route } from "@/server/api";
import { confirmPassword, endSession, requireUser } from "@/server/auth";
import { lockPeople } from "@/server/people";
import { deleteAccount } from "@/server/validation";

/*
 * Removes the person and keeps the other side's record of the conversation.
 * People they matched with still see the chat and the job title, with the name
 * "Deleted account" and this person's messages blanked, and cannot reply.
 * Reports about this person keep what was reported, for safety reviews.
 */
export const POST = route(async (req) => {
  const { id } = await requireUser();
  const { password } = await body(req, deleteAccount);
  await confirmPassword(id, password);

  await prisma.$transaction(
    async (tx) => {
      if (!(await lockPeople(tx, [id], true)).length)
        throw new ApiError(401, "Please sign in again.");
      const mine = { userId: id };

      const jobs = await tx.job.findMany({
        where: { employerUserId: id },
        select: { id: true },
      });
      await tx.swipe.deleteMany({
        where: {
          OR: [mine, { targetId: { in: [id, ...jobs.map((job) => job.id)] } }],
        },
      });
      // Jobs hold matches, and matches hold chats: keep only what a chat needs.
      await tx.job.deleteMany({
        where: { employerUserId: id, matches: { none: {} } },
      });
      const kept = await tx.job.updateMany({
        where: { employerUserId: id },
        data: {
          description: "",
          payMin: null,
          payMax: null,
          payPer: null,
          schedule: null,
          startDate: null,
          experience: null,
          benefits: null,
          location: null,
          tags: [],
          status: "closed",
          isPublic: false,
        },
      });
      if (kept.count) {
        await tx.employerProfile.update({
          where: mine,
          data: {
            companyName: null,
            roleTitle: null,
            location: null,
            website: null,
            hiringFor: null,
            isHiring: false,
          },
        });
      } else await tx.employerProfile.deleteMany({ where: mine });

      await tx.candidateProfile.deleteMany({ where: mine });
      await tx.message.updateMany({
        where: { senderId: id },
        data: { body: "This message was deleted." },
      });
      await tx.block.deleteMany({
        where: { OR: [{ blockerId: id }, { blockedId: id }] },
      });
      await tx.report.updateMany({
        where: { reporterId: id },
        data: { reporterId: null },
      });
      await tx.passwordResetToken.deleteMany({ where: mine });
      await tx.emailVerificationToken.deleteMany({ where: mine });
      await tx.user.update({
        where: { id },
        data: {
          // Frees the address for a new account and leaves nothing to sign in with.
          email: `${id}@deleted.invalid`,
          passwordHash: randomBytes(32).toString("hex"),
          emailVerified: false,
          sessionVersion: { increment: 1 },
          deletedAt: new Date(),
        },
      });
    },
    { timeout: 20000 },
  );

  const response = NextResponse.json({
    ok: true,
    message: "Your account has been deleted.",
  });
  endSession(response);
  response.cookies.delete("device");
  return response;
});
