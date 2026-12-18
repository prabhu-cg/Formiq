import type { Metadata, Viewport } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/shell/providers";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap" });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], weight: ["500"], style: ["normal", "italic"], display: "swap" });

const description = "Turn a vague idea into a precise, structured AI prompt. Formiq asks only the questions that matter, then writes the prompt from a blueprint you can read and edit.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://getformiq.vercel.app"),
  title: { default: "Formiq: Think clearly. Instruct intelligently.", template: "%s · Formiq" },
  description,
  openGraph: { title: "Formiq: Think clearly. Instruct intelligently.", description, type: "website", siteName: "Formiq" },
  twitter: { card: "summary", title: "Formiq", description },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfaf3" },
    { media: "(prefers-color-scheme: dark)", color: "#181716" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${dmSans.variable} ${newsreader.variable}`}>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
