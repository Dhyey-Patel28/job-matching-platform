import { NextResponse } from "next/server";

import { ApiError, route } from "@/server/api";
import { endSession } from "@/server/auth";

export const POST = route(async (req) => {
  if (req.body && !(await req.body.getReader().read()).done) {
    throw new ApiError(400, "Logout accepts no request body.");
  }
  const res = NextResponse.json({ ok: true });
  endSession(res);
  return res;
});
