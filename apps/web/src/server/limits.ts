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
    // The database clock again: comparing with this server's clock could clear live limits.
    await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "expiresAt" <= NOW()`;
}

// Only trust the proxy-supplied client identity on Vercel. Other hosts share a backstop.
const sourceOf = (req: Request) =>
  process.env.VERCEL === "1"
    ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || null
    : null;

async function limitSource(req: Request, action: string) {
  const ip = sourceOf(req);
  await limit(action + "-source", ip || "shared", ip ? 40 : 200, 900);
  return ip || "shared";
}

export async function limitAuth(req: Request, action: string, email: string) {
  await limitSource(req, action);
  await limit(action, email, 4, 900);
}

/**
 * Sign-in attempts are counted per account and network. A browser that has signed in
 * before (`device`) is counted alone, so strangers cannot lock the owner out of it.
 */
export async function limitLogin(
  req: Request,
  email: string,
  device: string | null,
) {
  const source = await limitSource(req, "login");
  if (device) return limit("login-device", email + ":" + device, 8, 900);
  await limit("login", email + ":" + source, 8, 900);
  // Slows guessing spread over many networks. A password reset still gets the owner in.
  await limit("login-new-devices", email, 60, 900);
}
