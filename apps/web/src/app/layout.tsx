import { APP_NAME } from "@/lib/brand";
import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const description =
  "Candidates and employers see each other one at a time. When both say yes, you can start talking.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description,
  openGraph: { title: APP_NAME, description, siteName: APP_NAME, type: "website" },
  twitter: { card: "summary_large_image" },
};

// The security policy puts a fresh nonce on every page's scripts, so pages render per request.
export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${archivo.variable} antialiased`}>{children}</body>
    </html>
  );
}
