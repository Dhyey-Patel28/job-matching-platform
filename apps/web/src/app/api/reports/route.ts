import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, body, route } from "@/server/api";
import { limit } from "@/server/limits";
import { findPerson } from "@/server/people";
import { reachable } from "@/server/visit";
import { report } from "@/server/validation";

// Find what is being reported, only if this person could have seen it.
// Blocking someone first does not stop you from reporting them.
async function find(me: string, type: "user" | "job" | "message", id: string) {
  if (type === "user") {
    const found = await findPerson(me, id);
    return { owner: id, content: [found.name, ...found.about] };
  }
  if (type === "job") {
    const job = await prisma.job.findFirst({
      where: {
        id,
        employer: { user: reachable(null) },
        OR: [
          { status: "open", isPublic: true },
          { matches: { some: { candidateId: me } } },
        ],
      },
      select: { employerUserId: true, title: true, description: true },
    });
    if (!job) throw new ApiError(404, "Job not found.");
    return {
      owner: job.employerUserId,
      content: [job.title, job.description],
    };
  }
  const message = await prisma.message.findFirst({
    where: {
      id,
      conversation: {
        match: { OR: [{ candidateId: me }, { employerId: me }] },
      },
    },
    select: { senderId: true, body: true },
  });
  if (!message) throw new ApiError(404, "Message not found.");
  return { owner: message.senderId, content: [message.body] };
}

export const POST = route(async (req) => {
  const { id, visitKey } = await requireUser();
  // Everyone in a visit is made up, so there is nobody to report.
  if (visitKey) throw new ApiError(403, "Create an account to report someone.");
  const { targetType, targetId, reason, note } = await body(req, report);
  await limit("report", id, 10, 3600);
  const { owner, content } = await find(id, targetType, targetId);
  if (owner === id)
    throw new ApiError(400, "You cannot report something of your own.");
  const { count } = await prisma.report.createMany({
    data: [
      {
        reporterId: id,
        reportedUserId: owner,
        targetType,
        targetId,
        reason,
        note: note || null,
        content: content.filter(Boolean).join("\n"),
      },
    ],
    skipDuplicates: true,
  });
  return Response.json(
    { ok: true, alreadyReported: count === 0 },
    { status: count ? 201 : 200 },
  );
});
