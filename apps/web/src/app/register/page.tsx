import RegisterForm from "./RegisterForm";

/** "Hire someone" on the landing page links here with ?for=hiring, so the form and the scene beside it open on that choice. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ for?: string | string[] }> }) {
  return <RegisterForm start={(await searchParams).for === "hiring" ? "employer" : "candidate"} />;
}
