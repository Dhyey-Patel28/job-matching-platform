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

async function conversation(
  id: string,
  ref: { conversationId?: string; matchId?: string },
) {
  const member = { OR: [{ candidateId: id }, { employerId: id }] };
  if (ref.conversationId) {
    const row = await prisma.conversation.findFirst({
      where: { id: ref.conversationId, matchId: ref.matchId, match: member },
    });
    if (!row) throw new ApiError(404, "Conversation not found.");
    return row;
  }
  const match = await prisma.match.findFirst({
    where: { id: ref.matchId, ...member },
    select: { id: true },
  });
  if (!match) throw new ApiError(404, "Match not found.");
  return prisma.conversation.upsert({
    where: { matchId: match.id },
    create: { matchId: match.id },
    update: {},
  });
}

const query = thread
  .extend(pagination)
  .refine(hasThread, "Provide a conversation or match ID.");

export const GET = route(async (req) => {
  const { id } = await requireUser();
  const params = query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const { id: conversationId, matchId } = await conversation(id, params);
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
  return Response.json({
    ok: true,
    conversationId,
    matchId,
    messages: items.reverse(),
    nextCursor,
  });
});

export const POST = route(async (req) => {
  const { id } = await requireUser();
  const data = await body(req, sendMessage);
  await limit("message", id, 30);
  const { id: conversationId, matchId } = await conversation(id, data);
  const content = data.invite
    ? "Interview invite: " +
      data.invite.when +
      (data.invite.link ? "\nMeeting link: " + data.invite.link : "")
    : data.message!;
  const message = await prisma.message.create({
    data: { conversationId, senderId: id, body: content },
  });
  return Response.json({ ok: true, conversationId, matchId, message });
});
