import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { ApiError } from "./api";
import { limit } from "./limits";

const DAY = 60 * 60 * 24;
const cookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
} as const;

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Session signing unavailable.");
  return secret;
}

/** Without "remember me" the session ends with the browser, and after a day at most. */
export function startSession(
  response: NextResponse,
  { id, sessionVersion }: { id: string; sessionVersion: number },
  remember: boolean,
) {
  const age = DAY * (remember ? 30 : 1);
  const token = jwt.sign({ sub: id, sessionVersion, remember }, secretKey(), {
    algorithm: "HS256",
    expiresIn: age,
  });
  response.cookies.set("session", token, {
    ...cookie,
    ...(remember ? { maxAge: age } : {}),
  });
}

export function endSession(response: NextResponse) {
  response.cookies.set("session", "", { ...cookie, maxAge: 0 });
}

// A browser that has signed in before gets its own attempt allowance, so wrong
// passwords sent by a stranger cannot use up the owner's.
const deviceMark = (userId: string, nonce: string) =>
  createHmac("sha256", secretKey())
    .update(`device:${userId}:${nonce}`)
    .digest("hex");

export function rememberDevice(response: NextResponse, userId: string) {
  const nonce = randomBytes(16).toString("hex");
  response.cookies.set("device", `${nonce}.${deviceMark(userId, nonce)}`, {
    ...cookie,
    maxAge: DAY * 365,
  });
}

/** An id for this browser if it has signed in to this account before. */
export async function knownDevice(userId: string) {
  const [nonce, mark] =
    (await cookies()).get("device")?.value.split(".") ?? [];
  if (!nonce || !/^[a-f0-9]{64}$/.test(mark ?? "")) return null;
  const expected = Buffer.from(deviceMark(userId, nonce));
  return timingSafeEqual(expected, Buffer.from(mark)) ? nonce : null;
}

/** Ask for the password again before a sensitive change. */
export async function confirmPassword(userId: string, password: string) {
  await limit("confirm-password", userId, 6, 900);
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!(await bcrypt.compare(password, user.passwordHash)))
    throw new ApiError(400, "That password is not correct.");
  return user.passwordHash;
}

export async function getSessionUser() {
  const token = (await cookies()).get("session")?.value;
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  let claims;
  try {
    claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch {
    return null;
  }
  if (
    typeof claims === "string" ||
    !claims.sub ||
    !Number.isInteger(claims.sessionVersion)
  )
    return null;
  const user = await prisma.user.findFirst({
    where: {
      id: claims.sub,
      sessionVersion: claims.sessionVersion,
      emailVerified: true,
      deletedAt: null,
      OR: [{ visitUntil: null }, { visitUntil: { gt: new Date() } }],
    },
    select: { id: true, profileMode: true, visitKey: true },
  });
  return user && { ...user, remember: claims.remember === true };
}

export async function requireUser(mode?: "candidate" | "employer") {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "Please sign in again.");
  if (mode && user.profileMode !== mode && user.profileMode !== "both") {
    throw new ApiError(
      403,
      "Enable and save " + mode + " mode in your profile first.",
    );
  }
  return user;
}
