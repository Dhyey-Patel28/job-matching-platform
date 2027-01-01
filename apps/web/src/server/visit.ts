import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";

/**
 * A visit lets someone try the app without an account. It gets two made-up accounts of its own,
 * one looking for work and one hiring, so both sides of a match can be tried. Nobody outside
 * the visit ever sees them, and inside it only the shared examples show up.
 */
const HOURS = 24;
const MOST_ACCOUNTS = 2000;

type World = { visitKey: string | null };

/** SQL condition: this person may see that one. `other` is the alias of a "User" row. */
export const inReach = (me: World | null, other: Prisma.Sql) =>
  me?.visitKey
    ? Prisma.sql`(${other}."visitKey" = ${me.visitKey} OR (${other}."isExample" AND ${other}."visitKey" IS NULL))`
    : Prisma.sql`${other}."visitKey" IS NULL`;

/** The same rule as a Prisma filter. */
export const reachable = (me: World | null): Prisma.UserWhereInput =>
  me?.visitKey
    ? { OR: [{ visitKey: me.visitKey }, { isExample: true, visitKey: null }] }
    : { visitKey: null };

const person = {
  fullName: "Alex Morgan",
  headline: "Stockroom lead",
  location: "Newark, NJ",
  interests: "Inventory, Customer care, Scheduling",
  about: "I like a place that runs on time, and I get on with almost anyone.",
  pastWork: "Stockroom lead, home goods store, 3 years\nCashier, grocery store, 2 years",
  availability: "Weekdays, two weeks’ notice",
  payMin: 22,
  payPer: "hour",
} as const;
const company = {
  companyName: "Corner Street Market",
  roleTitle: "Owner",
  location: "Newark, NJ",
  hiringFor: "Neighborhood grocery store",
};
const job = {
  title: "Store Supervisor",
  location: "Newark, NJ",
  remoteType: "On-site",
  employmentType: "Full-time",
  payMin: 23,
  payMax: 27,
  payPer: "hour" as const,
  schedule: "Mon to Fri, 7am to 3:30pm",
  startDate: "In two weeks",
  experience: "2 years in a shop or stockroom",
  benefits: "Health insurance, 15 days off, staff discount",
  tags: ["Inventory", "Customer care", "Scheduling"],
  description:
    "Open the store, plan the week for a team of six and keep the shelves full. You will know the regulars by name and have a real say in what we stock.",
};

const account = (visitKey: string, visitUntil: Date) => ({
  email: `${randomUUID()}@visit.invalid`,
  passwordHash: "disabled", // Not a valid hash, so there is no password to guess.
  emailVerified: true,
  isExample: true,
  visitKey,
  visitUntil,
});

export async function startVisit() {
  const now = Date.now();
  // Clears visits that have ended and, when there are too many, the ones closest to ending:
  // turning people away instead would let one person use up every place for a day.
  await prisma.$executeRaw`DELETE FROM "User" WHERE id IN (
    SELECT id FROM "User" WHERE "visitKey" IS NOT NULL AND (
      "visitUntil" <= NOW() AT TIME ZONE 'UTC' OR "visitUntil" <= (
        SELECT "visitUntil" FROM "User" WHERE "visitKey" IS NOT NULL
        ORDER BY "visitUntil" DESC OFFSET ${MOST_ACCOUNTS - 2} LIMIT 1))
    ORDER BY "visitUntil", "visitKey" LIMIT 100 FOR UPDATE SKIP LOCKED)`;

  const shared = { isExample: true, visitKey: null };
  const [jobs, people] = await Promise.all([
    prisma.job.findMany({
      where: { status: "open", isPublic: true, employer: { user: shared } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, title: true, employerUserId: true, createdAt: true },
      take: 12,
    }),
    prisma.user.findMany({
      where: { ...shared, candidateProfile: { openToWork: true } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, candidateProfile: { select: { fullName: true } } },
      take: 12,
    }),
  ]);

  const visitKey = randomUUID();
  const until = new Date(now + HOURS * 3_600_000);
  return prisma.$transaction(async (tx) => {
    const looking = await tx.user.create({
      data: { ...account(visitKey, until), role: "candidate", profileMode: "candidate", candidateProfile: { create: person } },
    });
    const hiring = await tx.user.create({
      data: { ...account(visitKey, until), role: "recruiter", profileMode: "employer", employerProfile: { create: company } },
    });
    // Second in line: the first card is an example that says yes at once.
    const post = await tx.job.create({
      data: { ...job, employerUserId: hiring.id, createdAt: new Date((jobs[0]?.createdAt.getTime() ?? now) - 1) },
    });

    // Every third example has already said yes, so some likes become matches and some do not.
    const yes = { targetType: "candidate", targetId: looking.id, direction: "right" } as const;
    const employers = new Set(jobs.filter((_, i) => i % 3 === 0).map((j) => j.employerUserId));
    const keen = people.filter((_, i) => i % 3 === 0);
    await tx.swipe.createMany({
      data: [
        ...[...employers].map((userId) => ({ userId, ...yes })),
        ...keen.map(({ id }) => ({ userId: id, targetType: "job" as const, targetId: post.id, direction: "right" as const })),
      ],
    });

    // One chat on each side that is already going.
    const chat = async (candidateId: string, employerId: string, jobId: string, lines: [from: string, body: string, minutes: number][]) => {
      await tx.swipe.createMany({
        data: [
          { userId: candidateId, targetType: "job", targetId: jobId, direction: "right" },
          { userId: employerId, targetType: "candidate", targetId: candidateId, direction: "right" },
        ],
        skipDuplicates: true,
      });
      const match = await tx.match.create({
        data: { candidateId, employerId, jobId, conversations: { create: {} } },
        include: { conversations: true },
      });
      await tx.message.createMany({
        data: lines.map(([senderId, body, minutes], i) => ({
          conversationId: match.conversations[0].id,
          senderId,
          body,
          createdAt: new Date(now - minutes * 60_000),
          readAt: i < lines.length - 1 ? new Date(now) : null,
        })),
      });
    };
    const warehouse = jobs.find((j) => j.title === "Warehouse Shift Lead");
    if (warehouse)
      await chat(looking.id, warehouse.employerUserId, warehouse.id, [
        [warehouse.employerUserId, "Hi Alex, three years leading a stockroom is what we need. How big was your team?", 95],
        [looking.id, "Five people on weekdays, eight in December. I planned the shifts and did the weekly count.", 70],
        [warehouse.employerUserId, "That fits. Can you come and see the floor this week?", 12],
      ]);
    const ana = people.find((p) => p.candidateProfile?.fullName === "Ana Duarte");
    if (ana)
      await chat(ana.id, hiring.id, post.id, [
        [hiring.id, "Hi Ana, the hours you want are close to ours. Have you led a team before?", 80],
        [ana.id, "Yes, I was shift lead at a coffee shop for four years. Could I start at 8 instead of 7?", 9],
      ]);
    return { looking, hiring };
  });
}

/** Examples cannot read, so they say so: once after a message and once after an invitation. */
export async function exampleReply(
  tx: Prisma.TransactionClient,
  message: { conversationId: string; createdAt: Date },
  senderId: string,
  invite: boolean,
) {
  const reply = {
    conversationId: message.conversationId,
    senderId,
    body: invite
      ? "That time works for me. With a real person, this is where the two of you would meet."
      : "Thanks for writing! I’m an example, so I can’t really answer, but this is where your chat would carry on. You can also invite me to an interview.",
  };
  if (await tx.message.findFirst({ where: reply, select: { id: true } })) return;
  await tx.message.create({
    data: { ...reply, createdAt: new Date(message.createdAt.getTime() + 1500) },
  });
}
