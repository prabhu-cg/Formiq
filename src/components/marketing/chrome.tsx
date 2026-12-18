import Link from "next/link";
import { Wordmark } from "@/components/shell/wordmark";
import { LinkButton } from "@/components/common/link-button";
import { ThemeToggle } from "./theme-toggle";

export const WRAP = "mx-auto w-full max-w-[80rem] px-5 sm:px-8 lg:px-16";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background">
      <div className={`${WRAP} flex h-16 items-center justify-between gap-4`}>
        <Link href="/" aria-label="Formiq home" className="rounded-md">
          <Wordmark />
        </Link>
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
          <Link href="/#how" className="hidden h-9 items-center rounded-full px-3.5 text-sm font-semibold text-ink hover:bg-secondary md:inline-flex">How it works</Link>
          <Link href="/#faq" className="hidden h-9 items-center rounded-full px-3.5 text-sm font-semibold text-ink hover:bg-secondary md:inline-flex">FAQ</Link>
          <Link href="/privacy" className="hidden h-9 items-center rounded-full px-3.5 text-sm font-semibold text-ink hover:bg-secondary sm:inline-flex">Privacy</Link>
          <ThemeToggle />
          <LinkButton href="/app" size="sm">Try Formiq</LinkButton>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-surface">
      <div className={`${WRAP} flex flex-col gap-8 py-10 md:flex-row md:items-start md:justify-between`}>
        <div className="max-w-xs">
          <Wordmark />
          <p className="mt-3 text-ink">Think clearly. Instruct intelligently.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-base sm:grid-cols-3">
          <Link href="/app" className="font-semibold text-foreground hover:underline">Open the app</Link>
          <Link href="/#how" className="hover:underline">How it works</Link>
          <Link href="/#honest" className="hover:underline">Where each line comes from</Link>
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <Link href="/#faq" className="hover:underline">FAQ</Link>
          <Link href="/app/settings" className="hover:underline">Back up or delete your data</Link>
        </nav>
      </div>
      <div className="border-t">
        <p className={`${WRAP} py-4 text-sm text-muted-foreground`}>Formiq V1.0. No accounts, no analytics, no ads.</p>
      </div>
    </footer>
  );
}
