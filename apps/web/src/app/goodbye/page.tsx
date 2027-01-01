import type { Metadata } from "next";
import Link from "next/link";
import AuthFrame, { authLink } from "@/components/AuthFrame";

export const metadata: Metadata = { title: "Account deleted" };

/** Where deleting an account ends. */
export default function GoodbyePage() {
  return (
    <AuthFrame title="Your account is deleted" intro="Your profile, likes and messages are gone. You can sign up again with the same email whenever you like.">
      <Link href="/" className={authLink}>Back to the start</Link>
    </AuthFrame>
  );
}
