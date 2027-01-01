import { NextResponse } from "next/server";

import { ApiError, route } from "@/server/api";

export const POST = route(async (req) => {
  if (req.body && !(await req.body.getReader().read()).done) {
    throw new ApiError(400, "Logout accepts no request body.");
  }
  const res = NextResponse.json({ ok: true });

  res.cookies.set("session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return res;
});
