import { createHmac } from "node:crypto";
import { prisma } from "./db";
import { ApiError } from "./api";

// One fixed window per identity, using the shared database clock and an atomic increment.
export async function limit(
  action: string,
  identity: string,
  max: number,
  seconds = 60,
) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Rate limiting unavailable.");
  const key = createHmac("sha256", secret)
    .update(action + ":" + identity)
    .digest("hex");
  const [row] = await prisma.$queryRaw<{ count: number; retry: number }[]>`
    INSERT INTO "RateLimit" ("key","count","expiresAt")
    VALUES (${key}, 1, NOW() + ${seconds} * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" <= NOW() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= NOW() THEN EXCLUDED."expiresAt" ELSE "RateLimit"."expiresAt" END
    RETURNING "count", CEIL(EXTRACT(EPOCH FROM "expiresAt" - NOW()))::int AS retry`;
  if (row.count > max)
    throw new ApiError(
      429,
      "Too many requests. Please try again later.",
      Math.max(1, row.retry),
    );
  if (Math.random() < 0.01)
    await prisma.rateLimit.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
}

export async function limitAuth(req: Request, action: string, email: string) {
  // Only trust the proxy-supplied client identity on Vercel. Other hosts share a backstop.
  const ip =
    process.env.VERCEL === "1"
      ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim()
      : null;
  await limit(action + "-source", ip || "shared", ip ? 40 : 200, 900);
  await limit(action, email, action === "login" ? 8 : 4, 900);
}
