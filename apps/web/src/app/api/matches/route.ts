import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/auth";
import { DELETED_NAME, notBlocked } from "@/server/people";
import { inReach } from "@/server/visit";
import { route } from "@/server/api";

type Summary = {
  id: string;
  status: string;
  jobId: string;
  title: string;
  otherId: string;
  hiring: boolean;
  name: string;
  deleted: boolean;
  conversationId: string | null;
  unread: number;
  messageId: string | null;
  body: string | null;
  createdAt: Date | null;
  senderId: string | null;
};

export const GET = route(async () => {
  const me = await requireUser();
  const { id } = me;
  // LIMIT inside the lateral join bounds each conversation in PostgreSQL.
  const rows = await prisma.$queryRaw<Summary[]>`
    SELECT m.id, m.status::text, j.id AS "jobId", j.title,
      other.id AS "otherId", m."candidateId" = ${id} AS hiring, other."deletedAt" IS NOT NULL AS deleted,
      CASE WHEN other."deletedAt" IS NOT NULL THEN ${DELETED_NAME}
        WHEN m."candidateId" = ${id} THEN COALESCE(NULLIF(e."companyName", ''), 'Employer')
        ELSE COALESCE(NULLIF(c."fullName", ''), 'Candidate') END AS name,
      t.id AS "conversationId", last.id AS "messageId", last.body, last."createdAt", last."senderId",
      (SELECT COUNT(*)::int FROM "Message" msg WHERE msg."conversationId" = t.id
        AND msg."readAt" IS NULL AND msg."senderId" <> ${id}) AS unread
    FROM "Match" m JOIN "Job" j ON j.id = m."jobId"
    JOIN "User" other ON other.id =
      CASE WHEN m."candidateId" = ${id} THEN m."employerId" ELSE m."candidateId" END
    LEFT JOIN "CandidateProfile" c ON c."userId" = m."candidateId"
    LEFT JOIN "EmployerProfile" e ON e."userId" = m."employerId"
    LEFT JOIN "Conversation" t ON t."matchId" = m.id
    LEFT JOIN LATERAL (
      SELECT id, body, "createdAt", "senderId" FROM "Message"
      WHERE "conversationId" = t.id ORDER BY "createdAt" DESC, id DESC LIMIT 1
    ) last ON true
    WHERE (m."candidateId" = ${id} OR m."employerId" = ${id})
      AND ${inReach(me, Prisma.sql`other`)}
      AND ${notBlocked(id, Prisma.sql`other.id`)}
    ORDER BY m."createdAt" DESC, m.id DESC`;
  const matches = rows.map((m) => ({
    id: m.id,
    status: m.status,
    job: { id: m.jobId, title: m.title },
    otherUser: { id: m.otherId, name: m.name, hiring: m.hiring, deleted: m.deleted },
    canMessage: !m.deleted,
    conversationId: m.conversationId,
    unreadCount: m.unread,
    lastMessage: m.messageId
      ? {
          id: m.messageId,
          body: m.body,
          createdAt: m.createdAt,
          senderId: m.senderId,
        }
      : null,
  }));
  const summary = {
    total: matches.length,
    totalUnread: rows.reduce((n, m) => n + m.unread, 0),
  };
  return Response.json({ ok: true, matches, summary });
});
