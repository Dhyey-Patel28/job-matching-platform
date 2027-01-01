// Runs against a started app and its throwaway database:
//   DATABASE_URL=postgresql://...@127.0.0.1/... TEST_URL=http://localhost:3400 npm test
// Start the app with the same DATABASE_URL, VERCEL=1 (to read test IPs) and no mail settings.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const base = process.env.TEST_URL ?? "http://localhost:3400";
for (const url of [process.env.DATABASE_URL, base])
  assert.ok(
    ["127.0.0.1", "localhost"].includes(new URL(url).hostname),
    "Only run these tests on this computer.",
  );

const db = new PrismaClient();
const password = "Local-test-1234";
let hash;
before(async () => {
  hash = await bcrypt.hash(password, 4);
});
after(() => db.$disconnect());

/** A browser: keeps cookies and has its own address. */
function browser(ip = `10.${[1, 2, 3].map(() => randomBytes(1)[0]).join(".")}`) {
  const jar = new Map();
  const call = async (method, path, data) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        "x-vercel-forwarded-for": ip,
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(data && { "content-type": "application/json" }),
      },
      body: data && JSON.stringify(data),
    });
    const set = res.headers.getSetCookie();
    for (const line of set) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    return { status: res.status, set, body: await res.json().catch(() => null) };
  };
  return {
    jar,
    get: (path) => call("GET", path),
    post: (path, data) => call("POST", path, data),
    del: (path, data) => call("DELETE", path, data),
  };
}

const signIn = (client, email, extra) =>
  client.post("/api/auth/login", { email, password, ...extra });

async function person(mode, name) {
  const email = `${randomUUID()}@example.test`;
  const user = await db.user.create({
    data: {
      email,
      passwordHash: hash,
      emailVerified: true,
      profileMode: mode,
      role: mode === "candidate" ? "candidate" : "recruiter",
      ...(mode !== "employer" && {
        candidateProfile: { create: { fullName: name, headline: "Cook" } },
      }),
      ...(mode !== "candidate" && {
        employerProfile: { create: { companyName: name, hiringFor: "Food" } },
      }),
    },
  });
  const client = browser();
  assert.equal((await signIn(client, email)).status, 200);
  return { ...client, id: user.id, email, name };
}

const newJob = (employer, title = "Line cook") =>
  db.job.create({
    data: {
      employerUserId: employer.id,
      title,
      description: "Private kitchen details",
      location: "Newark",
      tags: ["Cooking"],
    },
  });
const likeJob = (who, job, direction = "right") =>
  who.post("/api/swipes", { targetType: "job", targetId: job.id, direction });
const likePerson = (who, whom) =>
  who.post("/api/swipes", { targetType: "candidate", targetId: whom.id, direction: "right" });

async function pair() {
  const candidate = await person("candidate", "Casey Lopez");
  const employer = await person("employer", "Test Kitchen");
  const job = await newJob(employer);
  await likeJob(candidate, job);
  const { body } = await likePerson(employer, candidate);
  assert.ok(body.matchCreated);
  return { candidate, employer, job, matchId: body.matchId };
}

const claims = (client) =>
  JSON.parse(Buffer.from(client.jar.get("session").split(".")[1], "base64url"));
const sessionCookie = (res) => res.set.find((c) => c.startsWith("session="));

test("remember me: short by default, long when chosen", async () => {
  const user = await person("candidate", "A");
  const short = browser();
  const a = await signIn(short, user.email);
  assert.doesNotMatch(sessionCookie(a), /max-age|expires/i);
  assert.equal(claims(short).exp - claims(short).iat, 86400);
  const long = browser();
  const b = await signIn(long, user.email, { remember: true });
  assert.match(sessionCookie(b), /max-age=2592000/i);
  assert.match(sessionCookie(b), /httponly/i);
  assert.equal(claims(long).exp - claims(long).iat, 2592000);
});

test("change password: needs the current one and ends other sessions", async () => {
  const user = await person("candidate", "A");
  const other = browser();
  await signIn(other, user.email, { remember: true });
  const raw = randomBytes(32).toString("hex");
  await db.passwordResetToken.create({
    data: {
      userId: user.id,
      token: createHash("sha256").update(raw).digest("hex"),
      expiresAt: new Date(Date.now() + 6e5),
    },
  });
  const change = (client, currentPassword, newPassword) =>
    client.post("/api/account/password", { currentPassword, newPassword });
  assert.equal((await change(browser(), password, "Another-1234")).status, 401);
  assert.equal((await change(user, "wrong", "Another-1234")).status, 400);
  assert.equal((await change(user, password, "short")).status, 400);
  assert.equal((await change(user, password, password)).status, 400);
  const done = await change(other, password, "Another-1234");
  assert.equal(done.status, 200);
  assert.match(sessionCookie(done), /max-age=2592000/i, "keeps remember me");
  assert.equal((await other.get("/api/profile")).status, 200);
  assert.equal((await user.get("/api/profile")).status, 401);
  assert.equal((await signIn(browser(), user.email)).status, 401);
  const reset = await browser().post("/api/auth/reset-password", { token: raw, password: "Stolen-1234" });
  assert.equal(reset.status, 400, "old reset links stop working");
});

test("two password changes at once: only one wins", async () => {
  const user = await person("candidate", "A");
  const results = await Promise.all(
    ["First-12345", "Second-12345"].map((newPassword) =>
      user.post("/api/account/password", { currentPassword: password, newPassword }),
    ),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 1);
});

test("password checks inside the account are limited", async () => {
  const user = await person("candidate", "A");
  const seen = [];
  for (let i = 0; i < 8; i++)
    seen.push((await user.post("/api/account/delete", { password: "wrong" })).status);
  assert.deepEqual(seen, [400, 400, 400, 400, 400, 400, 429, 429]);
  assert.ok((await db.user.findUnique({ where: { id: user.id } })).deletedAt === null);
});

test("delete account (candidate): data gone, employer keeps a read-only chat", async () => {
  const { candidate, employer, matchId } = await pair();
  await candidate.post("/api/messages", { matchId, message: "My phone is 555-0100" });
  await employer.post("/api/messages", { matchId, message: "See you Thursday" });
  await likeJob(candidate, await newJob(employer, "Second"));
  const gone = await candidate.post("/api/account/delete", { password });
  assert.equal(gone.status, 200);
  assert.equal(candidate.jar.has("session"), false);
  assert.equal((await signIn(browser(), candidate.email)).status, 401);

  const row = await db.user.findUnique({
    where: { id: candidate.id },
    include: { candidateProfile: true, swipes: true, passwordResetTokens: true },
  });
  assert.doesNotMatch(JSON.stringify(row), /Casey|example\.test/);
  assert.equal(row.candidateProfile, null);
  assert.equal(row.swipes.length, 0);

  const { body } = await employer.get("/api/matches");
  assert.deepEqual(body.matches[0].otherUser, { id: candidate.id, name: "Deleted account", hiring: false, deleted: true });
  assert.equal(body.matches[0].canMessage, false);
  const chat = (await employer.get("/api/messages?matchId=" + matchId)).body;
  assert.equal(chat.canMessage, false);
  assert.deepEqual(chat.messages.map((m) => m.body), ["This message was deleted.", "See you Thursday"]);
  assert.equal((await employer.post("/api/messages", { matchId, message: "Hello?" })).status, 409);
  assert.equal((await employer.get("/api/candidates")).body.candidates.some((c) => c.id === candidate.id), false);
});

test("delete account (employer): jobs go, candidate keeps the job title", async () => {
  const { candidate, employer, job, matchId } = await pair();
  const unmatched = await newJob(employer, "No match");
  await employer.post("/api/messages", { matchId, message: "Call me" });
  assert.equal((await employer.post("/api/account/delete", { password })).status, 200);
  assert.equal(await db.job.findUnique({ where: { id: unmatched.id } }), null);
  const kept = await db.job.findUnique({ where: { id: job.id }, include: { employer: true } });
  assert.doesNotMatch(JSON.stringify(kept), /Test Kitchen|Private kitchen|Newark|Cooking/);
  assert.equal(kept.status, "closed");
  const [match] = (await candidate.get("/api/matches")).body.matches;
  assert.equal(match.job.title, "Line cook");
  assert.equal(match.otherUser.name, "Deleted account");
  assert.doesNotMatch(JSON.stringify((await browser().get("/api/employers")).body), new RegExp(employer.id));
  assert.equal((await likeJob(await person("candidate", "B"), job)).status, 409);
});

test("a deleted address can sign up again as someone new", async () => {
  const user = await person("candidate", "A");
  await user.post("/api/account/delete", { password });
  await browser().post("/api/auth/register", { email: user.email, password });
  const fresh = await db.user.findUnique({ where: { email: user.email } });
  assert.ok(fresh && fresh.id !== user.id);
});

test("a save or message racing a deletion leaves nothing behind", async () => {
  for (let i = 0; i < 6; i++) {
    const { candidate, matchId } = await pair();
    await Promise.all([
      candidate.post("/api/account/delete", { password }),
      candidate.post("/api/profile", { profileMode: "candidate", candidate: { fullName: "Ghost" } }),
      candidate.post("/api/messages", { matchId, message: "Ghost" }),
    ]);
    assert.equal(await db.candidateProfile.count({ where: { userId: candidate.id } }), 0);
    assert.equal(await db.message.count({ where: { senderId: candidate.id, body: "Ghost" } }), 0);
  }
});

test("block: hides both sides everywhere, and unblock brings the chat back", async () => {
  for (const blockerIs of ["candidate", "employer"]) {
    const all = await pair();
    const { candidate, employer, matchId } = all;
    const second = await newJob(employer, "Second");
    const blocker = all[blockerIs];
    const blocked = blockerIs === "candidate" ? employer : candidate;
    const { conversationId } = (await candidate.get("/api/messages?matchId=" + matchId)).body;
    assert.equal((await blocker.post("/api/blocks", { userId: blocked.id })).status, 200);
    assert.equal((await blocker.post("/api/blocks", { userId: blocked.id })).status, 200, "twice is fine");

    for (const side of [candidate, employer]) {
      assert.equal((await side.get("/api/matches")).body.matches.length, 0);
      for (const ref of [{ matchId }, { conversationId }]) {
        assert.equal((await side.get("/api/messages?" + new URLSearchParams(ref))).status, 404);
        assert.equal((await side.post("/api/messages", { ...ref, message: "hi" })).status, 404);
      }
    }
    const jobs = (await candidate.get("/api/jobs?limit=50")).body.jobs;
    assert.equal(jobs.some((j) => j.id === second.id), false);
    assert.equal((await likeJob(candidate, second)).status, 409);
    assert.equal((await likePerson(employer, candidate)).status, 409);
    assert.doesNotMatch(JSON.stringify((await candidate.get("/api/employers")).body), new RegExp(employer.id));

    const list = (await blocker.get("/api/blocks")).body.blocks;
    assert.deepEqual(list.map((b) => [b.userId, b.name]), [[blocked.id, blocked.name]]);
    assert.equal((await blocked.get("/api/blocks")).body.blocks.length, 0, "the other side is not told");
    await blocked.del("/api/blocks", { userId: blocker.id });
    assert.equal((await blocker.get("/api/matches")).body.matches.length, 0, "only the blocker can undo it");
    await blocker.del("/api/blocks", { userId: blocked.id });
    assert.equal((await candidate.get("/api/matches")).body.matches.length, 1);
    assert.equal((await candidate.post("/api/messages", { matchId, message: "back" })).status, 200);
  }
});

test("block before matching hides the candidate from the employer", async () => {
  const candidate = await person("candidate", "Hidden");
  const employer = await person("employer", "E");
  const sees = async () =>
    (await employer.get("/api/candidates?limit=50")).body.candidates.some((c) => c.id === candidate.id);
  assert.equal(await sees(), true);
  await candidate.post("/api/blocks", { userId: employer.id });
  assert.equal(await sees(), false);
});

test("a like racing a block never leaves a visible match", async () => {
  for (let i = 0; i < 6; i++) {
    const candidate = await person("candidate", "A");
    const employer = await person("employer", "E");
    const job = await newJob(employer);
    await likeJob(candidate, job);
    await Promise.all([
      likePerson(employer, candidate),
      candidate.post("/api/blocks", { userId: employer.id }),
    ]);
    assert.equal((await employer.get("/api/matches")).body.matches.length, 0);
  }
});

test("block rejects yourself, strangers and bad input", async () => {
  const a = await person("candidate", "A");
  const b = await person("candidate", "B");
  assert.equal((await a.post("/api/blocks", { userId: a.id })).status, 400);
  assert.equal((await a.post("/api/blocks", { userId: b.id })).status, 404, "candidates never see each other");
  assert.equal((await a.post("/api/blocks", { userId: randomUUID() })).status, 404);
  assert.equal((await a.post("/api/blocks", { userId: "1 OR 1=1" })).status, 400);
  assert.equal((await browser().get("/api/blocks")).status, 401);
});

test("report a user, job and message once each, keeping what was seen", async () => {
  const { candidate, employer, job, matchId } = await pair();
  const { message } = (await employer.post("/api/messages", { matchId, message: "Send me $50 first" })).body;
  await candidate.post("/api/blocks", { userId: employer.id });
  const report = (targetType, targetId, extra) =>
    candidate.post("/api/reports", { targetType, targetId, reason: "scam", ...extra });
  assert.equal((await report("message", message.id, { note: "Asked for money" })).status, 201);
  assert.equal((await report("job", job.id)).status, 201);
  assert.equal((await report("user", employer.id)).status, 201);
  const again = await report("job", job.id);
  assert.deepEqual([again.status, again.body.alreadyReported], [200, true]);
  await employer.post("/api/account/delete", { password });
  const rows = await db.report.findMany({ where: { reportedUserId: employer.id }, orderBy: { createdAt: "asc" } });
  assert.equal(rows.length, 3);
  assert.equal(rows[0].content, "Send me $50 first");
  assert.equal(rows[0].note, "Asked for money");
});

test("report only what you could see, never yourself, and not endlessly", async () => {
  const { employer, job, matchId } = await pair();
  const { message } = (await employer.post("/api/messages", { matchId, message: "Private" })).body;
  const outsider = await person("candidate", "O");
  const report = (who, targetType, targetId, reason = "spam") =>
    who.post("/api/reports", { targetType, targetId, reason });
  assert.equal((await report(outsider, "message", message.id)).status, 404);
  await db.job.update({ where: { id: job.id }, data: { status: "draft" } });
  assert.equal((await report(outsider, "job", job.id)).status, 404);
  assert.equal((await report(outsider, "user", outsider.id)).status, 400);
  assert.equal((await report(employer, "message", message.id)).status, 400);
  assert.equal((await report(outsider, "user", employer.id, "because")).status, 400);
  const seen = [];
  for (let i = 0; i < 9; i++) seen.push((await report(outsider, "user", randomUUID())).status);
  assert.ok(seen.includes(429));
});

test("a stranger's wrong passwords do not lock out the owner", async () => {
  const user = await person("candidate", "A");
  const wrong = (client) => client.post("/api/auth/login", { email: user.email, password: "wrong" });
  const stranger = browser();
  const seen = [];
  for (let i = 0; i < 10; i++) seen.push((await wrong(stranger)).status);
  assert.deepEqual([seen[7], seen[8]], [401, 429], "one network is stopped");
  assert.equal((await signIn(browser(), user.email)).status, 200, "owner on a new device");
  // A larger attack from many networks.
  for (let i = 0; i < 8; i++) {
    const client = browser();
    await Promise.all(Array.from({ length: 8 }, () => wrong(client)));
  }
  assert.equal((await wrong(browser())).status, 429, "guessing across networks is stopped");
  assert.equal((await signIn(user, user.email)).status, 200, "owner on a known device");
  const raw = randomBytes(32).toString("hex");
  await db.passwordResetToken.create({
    data: { userId: user.id, token: createHash("sha256").update(raw).digest("hex"), expiresAt: new Date(Date.now() + 6e5) },
  });
  const fresh = browser();
  await fresh.post("/api/auth/reset-password", { token: raw, password });
  assert.equal((await signIn(fresh, user.email)).status, 200, "owner on a new device after a reset");
  const forged = browser();
  forged.jar.set("device", "a".repeat(32) + "." + "b".repeat(64));
  assert.equal((await wrong(forged)).status, 429, "a made-up device mark gives nothing");
});

test("clearing old limits keeps the ones in use", async () => {
  // Runs about once in a hundred requests, so make enough of them to see it happen.
  const email = `${randomUUID()}@example.test`;
  const old = `old-${randomUUID()}`;
  await db.$executeRaw`INSERT INTO "RateLimit" VALUES (${old}, 1, NOW() - interval '1 day')`;
  const client = browser();
  for (let i = 0; i < 4; i++) await client.post("/api/auth/forgot-password", { email });
  for (let i = 0; i < 40 && (await db.rateLimit.count({ where: { key: old } })); i++)
    await Promise.all(Array.from({ length: 25 }, () =>
      browser().post("/api/auth/resend-verification", { email: `${randomUUID()}@example.test` })));
  assert.equal(await db.rateLimit.count({ where: { key: old } }), 0, "old limits are cleared");
  assert.equal((await client.post("/api/auth/forgot-password", { email })).status, 429);
});

test("forgot password answers the same for everyone while mail is down", async () => {
  const user = await person("candidate", "A");
  const ask = (email) => browser().post("/api/auth/forgot-password", { email });
  const [known, unknown] = [await ask(user.email), await ask(`${randomUUID()}@example.test`)];
  assert.equal(known.status, 200);
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
  for (let i = 0; i < 20 && !(await db.passwordResetToken.count({ where: { userId: user.id } })); i++)
    await new Promise((done) => setTimeout(done, 100));
  assert.equal(await db.passwordResetToken.count({ where: { userId: user.id } }), 1, "the link is still made");
});

test("pay is saved whole and shown to the other side", async () => {
  const employer = await person("employer", "E");
  const candidate = await person("candidate", "C");
  const post = (pay) => employer.post("/api/my-jobs", { title: "Baker", ...pay });
  for (const pay of [{ payMin: 20 }, { payMin: 25, payMax: 20, payPer: "hour" }, { payMin: 20, payMax: null, payPer: null }, { payMin: -1, payMax: null, payPer: "hour" }])
    assert.equal((await post(pay)).status, 400, JSON.stringify(pay));
  const made = await post({ payMin: 19.5, payMax: 23, payPer: "hour", schedule: "Tue to Sat" });
  assert.equal(made.status, 201);
  const job = (await candidate.get("/api/jobs?limit=50")).body.jobs.find((j) => j.id === made.body.job.id);
  assert.deepEqual([job.payMin, job.payMax, job.payPer, job.schedule, job.isExample], [19.5, 23, "hour", "Tue to Sat", false]);
  assert.equal((await employer.post("/api/my-jobs", { title: "Baker", isExample: true })).status, 400, "nobody can mark their own post");
  await candidate.post("/api/profile", { profileMode: "candidate", candidate: { about: "Early riser", payMin: 19, payPer: "hour" } });
  const seen = (await employer.get("/api/candidates?limit=50")).body.candidates.find((c) => c.id === candidate.id);
  assert.deepEqual([seen.about, seen.payMin, seen.payPer], ["Early riser", 19, "hour"]);
});

test("my-jobs and profile return what is stored", async () => {
  const employer = await person("both", "E");
  const { body } = await employer.post("/api/my-jobs", { title: "No place set" });
  assert.equal(body.job.location, null);
  await employer.post("/api/profile", { profileMode: "both", candidate: { openToWork: false } });
  const { profile } = (await employer.get("/api/profile")).body;
  assert.equal(profile.candidate.openToWork, false);
  assert.equal(profile.employer.isHiring, true);
  assert.equal((await employer.post("/api/profile", profile)).status, 200, "what we return can be saved back");
});
