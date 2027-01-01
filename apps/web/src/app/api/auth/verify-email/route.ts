import { body, route } from "@/server/api";
import { verification } from "@/server/validation";
import { consumeLink } from "@/server/tokens";

export const POST = route(async (req) => {
  const { token } = await body(req, verification);
  await consumeLink(token);
  return Response.json({
    ok: true,
    message: "Email verified. You can now sign in.",
  });
});
