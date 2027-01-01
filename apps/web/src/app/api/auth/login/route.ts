import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/server/db";
import { signSession } from "@/server/auth";
import { ApiError, body, route } from "@/server/api";
import { login } from "@/server/validation";
import { limitAuth } from "@/server/limits";

export const POST = route(async (req) => {
  const { email, password } = await body(req, login);
  await limitAuth(req, "login", email);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, "Invalid credentials.");
  }
  if (!user.emailVerified) {
    return NextResponse.json(
      {
        ok: false,
        needsVerification: true,
        error: "Verify your email before signing in.",
      },
      { status: 403 },
    );
  }
  const { id, profileMode, emailVerified } = user;
  const response = NextResponse.json({
    ok: true,
    user: { id, profileMode, emailVerified },
  });
  response.cookies.set("session", signSession(user), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
});
