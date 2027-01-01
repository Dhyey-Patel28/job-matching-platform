import { NextResponse } from "next/server";
import { body, route } from "@/server/api";
import { rememberDevice } from "@/server/auth";
import { reset } from "@/server/validation";
import { consumeLink } from "@/server/tokens";

export const POST = route(async (req) => {
  const { token, password } = await body(req, reset);
  const userId = await consumeLink(token, password);
  const response = NextResponse.json({
    ok: true,
    message: "Password has been reset.",
  });
  // The link proved who they are, so they can sign in here even during an attack.
  rememberDevice(response, userId);
  return response;
});
