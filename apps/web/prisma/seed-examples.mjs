// Fills a local database with example jobs and people. Running it again starts the examples over.
// Only accounts marked as examples are ever removed. Set EXAMPLE_PASSWORD to be able to sign in as
// candidate@example.test, employer@example.test and both@example.test.
// A database on another computer is refused unless EXAMPLES_HOST repeats its exact host name.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { both, jobs, people } from "./examples.mjs";

const url = new URL(process.env.DATABASE_URL || "about:blank");
if (
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  !["localhost", "127.0.0.1", process.env.EXAMPLES_HOST].includes(url.hostname) ||
  url.searchParams.has("host")
) {
  throw new Error("The examples need a local Postgres URL, or EXAMPLES_HOST set to the host they may be loaded into.");
}

const db = new PrismaClient({ datasourceUrl: url.href });
// Not a valid hash, so nobody can sign in without EXAMPLE_PASSWORD.
const passwordHash = process.env.EXAMPLE_PASSWORD ? await bcrypt.hash(process.env.EXAMPLE_PASSWORD, 10) : "disabled";
const ago = (minutes) => new Date(Date.now() - minutes * 60_000);
const slug = (text) => text.toLowerCase().replace(/[^a-z]+/g, "-");

const account = (email, profileMode, minutes) => ({
  email, passwordHash, profileMode,
  role: profileMode === "candidate" ? "candidate" : "recruiter",
  emailVerified: true, isExample: true, createdAt: ago(minutes),
});
const asPerson = ([fullName, , headline, location, skills, about, pastWork, availability, [payMin, payPer]]) =>
  ({ fullName, headline, location, interests: skills.join(", "), about, pastWork, availability, payMin, payPer });
const asCompany = ([companyName, location, hiringFor]) => ({ companyName, location, hiringFor });
const asJob = ([, location, , title, remoteType, [payMin, payMax, payPer], employmentType, schedule, startDate, experience, tags, description, benefits]) =>
  ({ location, title, remoteType, payMin, payMax, payPer, employmentType, schedule, startDate, experience, tags, description, benefits });

try {
  const old = { user: { isExample: true } };
  await db.match.deleteMany({ where: { OR: [{ candidate: { isExample: true } }, { employer: { isExample: true } }] } });
  await db.job.deleteMany({ where: { employer: old } });
  await db.user.deleteMany({ where: { isExample: true } });

  const id = {};
  const add = async (key, data) => { id[key] = (await db.user.create({ data })).id; };
  for (const [i, person] of people.entries())
    await add(person[0], { ...account(person[1] ?? `${slug(person[0])}@example.invalid`, "candidate", i + 1), candidateProfile: { create: asPerson(person) } });
  await add("Riley Park", { ...account(both.person[1], "both", 0), candidateProfile: { create: asPerson(both.person) }, employerProfile: { create: asCompany(both.job) } });
  id[both.job[0]] = id["Riley Park"];

  const post = {};
  for (const [i, job] of [...jobs, both.job].entries()) {
    const [company] = job;
    if (!id[company])
      await add(company, { ...account(company === "Marlow Pharmacy" ? "employer@example.test" : `${slug(company)}@example.invalid`, "employer", 60), employerProfile: { create: asCompany(job) } });
    post[job[3]] = await db.job.create({ data: { ...asJob(job), employerUserId: id[company], createdAt: ago((job === both.job ? 2.5 : i) * 90) } });
  }

  // Likes that are waiting for an answer, so a like from a signed-in example account becomes a match.
  const like = (from, targetType, targetId) => ({ userId: id[from], targetType, targetId, direction: "right" });
  await db.swipe.createMany({
    data: [
      ...["Marlow Pharmacy", "Fern & Thistle", "Park Street Flowers", "Ironbound Cycles", "Orchard Family Clinic", "Lantern Books"].map((c) => like(c, "candidate", id["Sam Rivera"])),
      ...["Marlow Pharmacy", "Fern & Thistle", "Lantern Books"].map((c) => like(c, "candidate", id["Riley Park"])),
      ...["Noor Haddad", "Grace Okafor", "Lee Donovan"].map((p) => like(p, "job", post["Pharmacy Technician"].id)),
      ...["Mei Lin", "Winston Clarke"].map((p) => like(p, "job", post["Florist Assistant"].id)),
    ],
  });

  // Chats that are already going, oldest message first.
  const chat = async (person, title, lines) => {
    const job = post[title];
    const candidateId = id[person];
    const employerId = job.employerUserId;
    await db.swipe.createMany({
      data: [like(person, "job", job.id), { userId: employerId, targetType: "candidate", targetId: candidateId, direction: "right" }],
      skipDuplicates: true,
    });
    const match = await db.match.create({ data: { candidateId, employerId, jobId: job.id, conversations: { create: {} } }, include: { conversations: true } });
    await db.message.createMany({
      data: lines.map(([who, body, minutes], i) => ({
        conversationId: match.conversations[0].id, senderId: who === "person" ? candidateId : employerId, body, createdAt: ago(minutes),
        readAt: i < lines.length - 1 ? ago(minutes - 1) : null,
      })),
    });
  };
  await chat("Sam Rivera", "Warehouse Shift Lead", [
    ["employer", "Hi Sam, three years leading a stockroom is what we need. How big was your team?", 1500],
    ["person", "Five people on weekdays, eight in December. I did the rota and the weekly count.", 1440],
    ["employer", "That fits. Can you come and see the floor this week?", 180],
  ]);
  await chat("Ana Duarte", "Pharmacy Technician", [
    ["employer", "Hi Ana, the hours you want match ours almost exactly. Have you worked with prescriptions before?", 2900],
    ["person", "Not yet, but I ran the till and stock for four years. Is the certification course during work hours?", 95],
  ]);
  await chat("Riley Park", "Bookseller", [
    ["person", "Hello! Would weekday mornings work for you? My stand is only open on weekends.", 400],
    ["employer", "Weekday mornings are when we unpack, so yes. Which days suit you best?", 60],
  ]);
  console.log(`${jobs.length + 1} example jobs and ${people.length + 1} example people are ready.`);
} finally {
  await db.$disconnect();
}
