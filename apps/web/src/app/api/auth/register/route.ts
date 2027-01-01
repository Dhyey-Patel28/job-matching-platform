import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError, body, route } from "@/server/api";
import { registration } from "@/server/validation";
import { limitAuth } from "@/server/limits";
import { issueLink } from "@/server/tokens";

export const POST = route(async (req) => {
  const { email, password, profileMode } = await body(req, registration);
  await limitAuth(req, "register", email);
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        profileMode,
        role: profileMode === "candidate" ? "candidate" : "recruiter",
      },
      select: { id: true, email: true },
    });
    try {
      await issueLink(user, "verify");
    } catch {
      throw new ApiError(
        503,
        "Account created, but verification email could not be sent. Request another email below.",
      );
    }
    return Response.json({
      ok: true,
      message: "Check your email to verify your account.",
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ApiError(
        409,
        "Account already registered. Sign in or request another verification email.",
      );
    }
    throw err;
  }
});
