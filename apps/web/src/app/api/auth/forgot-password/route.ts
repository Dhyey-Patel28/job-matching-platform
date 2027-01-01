import { body, route } from "@/server/api";
import { emailRequest } from "@/server/validation";
import { issueLink } from "@/server/tokens";
import { limitAuth } from "@/server/limits";
import { prisma } from "@/server/db";

export const POST = route(async (req) => {
  const { email } = await body(req, emailRequest);
  await limitAuth(req, "forgot-password", email);
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, emailVerified: true },
  });
  if (user) await issueLink(user, "reset");
  return Response.json({
    ok: true,
    message: "If an account exists, check your inbox for the reset link.",
  });
});
