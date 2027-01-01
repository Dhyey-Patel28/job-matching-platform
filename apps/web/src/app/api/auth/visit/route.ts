import { NextResponse } from "next/server";
import { getSessionUser, startSession } from "@/server/auth";
import { body, route } from "@/server/api";
import { prisma } from "@/server/db";
import { limitVisit } from "@/server/limits";
import { visit } from "@/server/validation";
import { startVisit } from "@/server/visit";

/** Start trying the app on one side, or change sides in the visit that is already going. */
export const POST = route(async (req) => {
  const { as } = await body(req, visit);
  const me = await getSessionUser();
  // Someone with a real account keeps their own session.
  if (me && !me.visitKey) return NextResponse.json({ ok: true, visiting: false });

  const role = as === "employer" ? "recruiter" : "candidate";
  let user = me && (await prisma.user.findFirst({ where: { visitKey: me.visitKey, role } }));
  if (!user) {
    await limitVisit(req);
    const made = await startVisit();
    user = as === "employer" ? made.hiring : made.looking;
  }
  const response = NextResponse.json({ ok: true, visiting: true });
  startSession(response, user, false);
  return response;
});
