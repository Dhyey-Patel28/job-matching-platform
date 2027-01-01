import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import {
  ApiError,
  body,
  paginate,
  pagination,
  route,
  windowFor,
} from "@/server/api";
import { hasThread, sendMessage, thread } from "@/server/validation";
import { limit } from "@/server/limits";
import { isBlocked, lockPeople } from "@/server/people";

async function conversation(
  id: string,
  ref: { conversationId?: string; matchId?: string },
) {
  const match = await prisma.match.findFirst({
    where: {
      id: ref.matchId,
      ...(ref.conversationId && {
        conversations: { some: { id: ref.conversationId } },
      }),
      OR: [{ candidateId: id }, { employerId: id }],
    },
    select: { id: true, candidateId: true, employerId: true },
  });
  const otherId =
    match?.candidateId === id ? match.employerId : match?.candidateId;
  // A blocked chat looks the same as one that never existed.
  if (!match || !otherId || (await isBlocked(prisma, id, otherId)))
    throw new ApiError(404, "Conversation not found.");
  const { id: conversationId } = await prisma.conversation.upsert({
    where: { matchId: match.id },
    create: { matchId: match.id },
    update: {},
  });
  return { conversationId, matchId: match.id, otherId };
}

const query = thread
  .extend(pagination)
  .refine(hasThread, "Provide a conversation or match ID.");

export const GET = route(async (req) => {
  const { id } = await requireUser();
  const params = query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const { conversationId, matchId, otherId } = await conversation(id, params);
  const rows = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...windowFor(params),
  });
  const { items, nextCursor } = paginate(rows, params.limit);
  await prisma.message.updateMany({
    where: {
      conversationId,
      id: { in: items.map((m) => m.id) },
      readAt: null,
      senderId: { not: id },
    },
    data: { readAt: new Date() },
  });
  const other = await prisma.user.findUniqueOrThrow({
    where: { id: otherId },
    select: { deletedAt: true },
  });
  return Response.json({
    ok: true,
    conversationId,
    matchId,
    canMessage: !other.deletedAt,
    messages: items.reverse(),
    nextCursor,
  });
});

export const POST = route(async (req) => {
  const { id } = await requireUser();
  const data = await body(req, sendMessage);
  await limit("message", id, 30);
  const { conversationId, matchId, otherId } = await conversation(id, data);
  const content = data.invite
    ? "Interview invite: " +
      data.invite.when +
      (data.invite.link ? "\nMeeting link: " + data.invite.link : "")
    : data.message!;
  const message = await prisma.$transaction(async (tx) => {
    const active = await lockPeople(tx, [id, otherId]);
    if (!active.includes(id)) throw new ApiError(401, "Please sign in again.");
    if (await isBlocked(tx, id, otherId))
      throw new ApiError(404, "Conversation not found.");
    if (!active.includes(otherId))
      throw new ApiError(409, "This person deleted their account.");
    return tx.message.create({
      data: { conversationId, senderId: id, body: content },
    });
  });
  return Response.json({ ok: true, conversationId, matchId, message });
});
