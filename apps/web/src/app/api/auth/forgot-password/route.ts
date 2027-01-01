import { after } from "next/server";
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
    select: { id: true, email: true },
  });
  // Sent after the answer, so neither its content nor its timing shows whether the
  // account exists or whether mail is working. Failures are logged by the mailer.
  after(async () => {
    if (user) await issueLink(user, "reset").catch(() => {});
  });
  return Response.json({
    ok: true,
    message: "If an account exists, check your inbox for the reset link.",
  });
});
