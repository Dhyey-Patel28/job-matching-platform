import { body, route } from "@/server/api";
import { reset } from "@/server/validation";
import { consumeLink } from "@/server/tokens";

export const POST = route(async (req) => {
  const { token, password } = await body(req, reset);
  await consumeLink(token, password);
  return Response.json({ ok: true, message: "Password has been reset." });
});
