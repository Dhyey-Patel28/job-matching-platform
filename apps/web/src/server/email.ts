import { APP_NAME } from "@/lib/brand";
import nodemailer from "nodemailer";
import { ApiError } from "./api";

export async function sendLink(
  email: string,
  purpose: "verify" | "reset",
  token: string,
) {
  const {
    SMTP_HOST,
    SMTP_USER,
    SMTP_PASS,
    SMTP_PORT,
    SMTP_SECURE,
    EMAIL_FROM,
    NEXT_PUBLIC_APP_URL,
  } = process.env;
  try {
    if (!SMTP_USER || !SMTP_PASS || !NEXT_PUBLIC_APP_URL) throw new Error();
    const verify = purpose === "verify";
    const link = new URL(
      verify ? "/verify-email" : "/reset-password",
      NEXT_PUBLIC_APP_URL,
    );
    if (
      link.protocol !== "https:" &&
      !(
        link.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(link.hostname)
      )
    )
      throw new Error();
    link.searchParams.set("token", token);
    const transport = nodemailer.createTransport({
      host: SMTP_HOST || "smtp.gmail.com",
      port: Number(SMTP_PORT || 587),
      secure: SMTP_SECURE === "true",
      requireTLS: SMTP_SECURE !== "true",
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const action = verify ? "Verify your email" : "Reset your password";
    const result = await transport.sendMail({
      from: EMAIL_FROM || `"${APP_NAME}" <${SMTP_USER}>`,
      to: { name: "", address: email },
      subject: `${action} for ${APP_NAME}`,
      text: [
        `${action} for ${APP_NAME} using the link below.`,
        link.href,
        "This link expires in " + (verify ? "24 hours." : "one hour."),
        "If you did not request this, you can ignore this email.",
      ].join("\n\n"),
    });
    if (!result.accepted.length) throw new Error();
  } catch {
    console.error("Mail delivery failed", purpose);
    throw new ApiError(503, "Email could not be sent. Please try again later.");
  }
}
