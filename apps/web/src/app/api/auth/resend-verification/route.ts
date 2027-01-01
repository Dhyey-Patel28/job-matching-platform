import { body, route } from "@/server/api";
import { emailRequest } from "@/server/validation";
import { issueLink } from "@/server/tokens";
import { limitAuth } from "@/server/limits";
import { prisma } from "@/server/db";

export const POST = route(async (req) => {
  const { email } = await body(req, emailRequest);
  await limitAuth(req, "resend-verification", email);
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, emailVerified: true },
  });
  if (user && !user.emailVerified) await issueLink(user, "verify");
  return Response.json({
    ok: true,
    message:
      "If your account needs verification, check your inbox for the link.",
  });
});
