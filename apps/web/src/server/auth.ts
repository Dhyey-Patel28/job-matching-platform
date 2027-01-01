import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { ApiError } from "./api";

export function signSession({
  id,
  sessionVersion,
}: {
  id: string;
  sessionVersion: number;
}) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Session signing unavailable.");
  return jwt.sign({ sub: id, sessionVersion }, secret, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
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
  return prisma.user.findFirst({
    where: {
      id: claims.sub,
      sessionVersion: claims.sessionVersion,
      emailVerified: true,
    },
    select: { id: true, profileMode: true },
  });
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
