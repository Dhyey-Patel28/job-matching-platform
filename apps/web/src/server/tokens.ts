import { createHash, randomBytes } from "node:crypto";
import { prisma } from "./db";
import { sendLink } from "./email";
import { ApiError } from "./api";
import bcrypt from "bcryptjs";

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const invalid = () =>
  new ApiError(400, "Invalid, used or expired link. Request a new email.");

export async function issueLink(
  user: { id: string; email: string },
  purpose: "verify" | "reset",
) {
  const token = randomBytes(32).toString("hex");
  const data = {
    userId: user.id,
    token: digest(token),
    expiresAt: new Date(Date.now() + (purpose === "verify" ? 24 : 1) * 3600000),
  };
  if (purpose === "verify")
    await prisma.emailVerificationToken.create({ data });
  else await prisma.passwordResetToken.create({ data });
  // A failed resend must not invalidate an earlier working link.
  await sendLink(user.email, purpose, token);
}

export async function consumeLink(value: string, password?: string) {
  const token = digest(value);
  const reset = password !== undefined;
  const record = reset
    ? await prisma.passwordResetToken.findUnique({ where: { token } })
    : await prisma.emailVerificationToken.findUnique({ where: { token } });
  if (!record || record.used || record.expiresAt <= new Date()) throw invalid();
  const passwordHash = reset ? await bcrypt.hash(password, 12) : undefined;

  const userId = record.userId;
  await prisma.$transaction(async (tx) => {
    // Serialize even different links for one account, then claim only a live token.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const claim = {
      where: { userId, token, used: false, expiresAt: { gt: new Date() } },
      data: { used: true },
    };
    const result = reset
      ? await tx.passwordResetToken.updateMany(claim)
      : await tx.emailVerificationToken.updateMany(claim);
    if (result.count !== 1) throw invalid();
    const siblings = { where: { userId, used: false }, data: { used: true } };
    if (reset) await tx.passwordResetToken.updateMany(siblings);
    else await tx.emailVerificationToken.updateMany(siblings);
    await tx.user.update({
      where: { id: userId },
      data: reset
        ? { passwordHash, sessionVersion: { increment: 1 } }
        : { emailVerified: true },
    });
  });
  return userId;
}
