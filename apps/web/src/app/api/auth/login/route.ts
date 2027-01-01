import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/server/db";
import { knownDevice, rememberDevice, startSession } from "@/server/auth";
import { ApiError, body, route } from "@/server/api";
import { login } from "@/server/validation";
import { limitLogin } from "@/server/limits";

// Compared when the account does not exist, so both cases take the same time.
const NO_ACCOUNT =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZBpM0iFzYVQ4V0N9pQ0y1rOQ8v2G3K";

export const POST = route(async (req) => {
  const { email, password, remember = false } = await body(req, login);
  const user = await prisma.user.findUnique({ where: { email } });
  await limitLogin(req, email, user && (await knownDevice(user.id)));
  const correct = await bcrypt.compare(
    password,
    user?.passwordHash ?? NO_ACCOUNT,
  );
  if (!user || !correct) {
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
  startSession(response, user, remember);
  rememberDevice(response, id);
  return response;
});
