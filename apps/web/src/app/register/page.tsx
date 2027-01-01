import type { Metadata } from "next";
import RegisterForm from "./RegisterForm";

export const metadata: Metadata = { title: "Create your account" };

/** "Hire someone" on the landing page links here with ?for=hiring, so the form and the scene beside it open on that choice. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ for?: string | string[] }> }) {
  return <RegisterForm start={(await searchParams).for === "hiring" ? "employer" : "candidate"} />;
}
