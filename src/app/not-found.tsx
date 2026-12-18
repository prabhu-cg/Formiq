import type { Metadata } from "next";
import { LinkButton } from "@/components/common/link-button";
import { SiteFooter, SiteHeader, WRAP } from "@/components/marketing/chrome";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className={`${WRAP} py-20 sm:py-28`}>
        <h1 className="text-4xl sm:text-5xl">That page isn&rsquo;t here.</h1>
        <p className="mt-4 max-w-[34rem] text-lg text-ink">The link may be old or mistyped. Your projects are safe, they live in your browser.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <LinkButton href="/app" size="lg">Open the app</LinkButton>
          <LinkButton href="/" variant="outline" size="lg">Back to the home page</LinkButton>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
