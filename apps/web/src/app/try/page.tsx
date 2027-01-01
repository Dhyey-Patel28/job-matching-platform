"use client";

import Link from "next/link";
import { useState } from "react";
import AuthFrame, { authLink } from "@/components/AuthFrame";
import TryIt from "@/components/TryIt";
import { Choice } from "@/components/ui/Field";

/** A link to share: pick a side of the street and step in. */
export default function TryPage() {
  const [as, setAs] = useState<"candidate" | "employer">("candidate");
  return (
    <AuthFrame title="Look around first" intro="You get a made-up person and a made-up shop, both just yours. Like something on one side, switch, and answer it from the other. It all clears itself after a day." side={as === "employer" ? "shop" : "home"}>
      <Choice legend="Where do you want to start?" name="as" value={as} onChange={setAs} options={[["candidate", "Finding work"], ["employer", "Hiring"]]} />
      <div className="mt-5"><TryIt as={as} className="min-h-13 w-full rounded-control bg-ink px-6 font-semibold text-white hover:bg-[#22345c]">Start looking around</TryIt></div>
      <p className="mt-5">Want to keep what you do? <Link href="/register" className={authLink}>Create an account</Link></p>
    </AuthFrame>
  );
}
