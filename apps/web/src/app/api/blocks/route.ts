import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, body, page, paginate, route, windowFor } from "@/server/api";
import { limit } from "@/server/limits";
import { findPerson, lockPeople } from "@/server/people";
import { person } from "@/server/validation";

/** People you have blocked, newest first. Nobody is told they were blocked. */
export const GET = route(async (req) => {
  const { id } = await requireUser();
  const paging = page(req);
  const rows = await prisma.block.findMany({
    where: { blockerId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...windowFor(paging),
  });
  const { items, nextCursor } = paginate(rows, paging.limit);
  const blocks = await Promise.all(
    items.map(async (row) => ({
      userId: row.blockedId,
      name: await findPerson(id, row.blockedId).then(
        (found) => found.name,
        () => "Someone",
      ),
      blockedAt: row.createdAt,
    })),
  );
  return Response.json({ ok: true, blocks, nextCursor });
});

export const POST = route(async (req) => {
  const { id } = await requireUser();
  const { userId } = await body(req, person);
  await limit("block", id, 30);
  await findPerson(id, userId);
  await prisma.$transaction(async (tx) => {
    // Waits for any like or message already on its way between these two.
    const active = await lockPeople(tx, [id, userId], true);
    if (!active.includes(id)) throw new ApiError(401, "Please sign in again.");
    if (!active.includes(userId)) throw new ApiError(404, "Person not found.");
    const key = { blockerId: id, blockedId: userId };
    await tx.block.createMany({ data: [key], skipDuplicates: true });
  });
  return Response.json({ ok: true, userId, blocked: true });
});

/** Undo your own block. Existing matches and chats come back. */
export const DELETE = route(async (req) => {
  const { id } = await requireUser();
  const { userId } = await body(req, person);
  await prisma.block.deleteMany({ where: { blockerId: id, blockedId: userId } });
  return Response.json({ ok: true, userId, blocked: false });
});
