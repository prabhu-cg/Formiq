"use client";

import { ArrowUpCircle, FolderOpen, Gauge, HardDrive, Library, LayoutTemplate, PenLine, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";
import { runMigrations } from "@/storage/projects";
import { useEntitlements } from "@/entitlements/client";
import { useProjects } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { Wordmark } from "./wordmark";

const NAV = [
  { href: "/app", label: "Workspace", short: "Workspace", icon: PenLine },
  { href: "/app/projects", label: "My Projects", short: "Projects", icon: FolderOpen },
  { href: "/app/library", label: "Prompt Library", short: "Library", icon: Library },
  { href: "/app/templates", label: "Templates", short: "Templates", icon: LayoutTemplate },
  { href: "/app/settings", label: "Settings", short: "Settings", icon: Settings },
] as const;

function isActive(path: string, href: string) {
  if (href === "/app") return path === "/app" || path.startsWith("/app/project/");
  return path === href || path.startsWith(href + "/");
}

function LocalStatus({ compact }: { compact?: boolean }) {
  const { projects, error } = useProjects();
  const n = projects?.length ?? 0;
  const text = error ? "Storage unavailable" : projects === null ? "Checking storage…" : `${n} ${n === 1 ? "project" : "projects"} saved on this device`;
  return (
    <p className={cn("flex items-center gap-2 text-xs text-muted-foreground max-lg:justify-center", compact && "justify-center")} title={text}>
      <HardDrive className={cn("size-3.5 shrink-0", error && "text-destructive")} aria-hidden />
      <span className={cn("max-lg:sr-only", compact && "sr-only")} role="status">{text}</span>
    </p>
  );
}

function SideNav() {
  const path = usePathname();
  const { plan } = useEntitlements();
  const isFree = plan.id === "free";
  return (
    <aside
      aria-label="Primary"
      className="fixed inset-y-0 left-0 z-30 hidden w-(--rail-w) flex-col border-r bg-panel text-panel-foreground md:flex lg:w-(--sidebar-w)"
    >
      <div className="flex h-14 items-center px-4 lg:px-5">
        <Link href="/app" aria-label="Formiq workspace" className="rounded-md outline-offset-4">
          <Wordmark className="[&>span:last-child]:hidden lg:[&>span:last-child]:inline" />
        </Link>
      </div>
      <nav aria-label="Main" className="flex-1 px-2.5 py-2 lg:px-3">
        <ul className="space-y-0.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(path, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  title={label}
                  className={cn(
                    "flex h-9 items-center gap-3 rounded-full px-3 text-sm font-semibold text-panel-foreground transition-colors hover:bg-[var(--state-hover)] max-lg:justify-center",
                    active && "bg-primary-soft text-foreground hover:bg-primary-soft",
                  )}
                >
                  <Icon className="size-[1.0625rem] shrink-0" aria-hidden />
                  <span className="max-lg:sr-only">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-3 border-t px-2.5 py-3 lg:px-4">
        <Link
          href="/app/upgrade"
          title={isFree ? "Upgrade to Pro" : "Your plan"}
          aria-current={path === "/app/upgrade" ? "page" : undefined}
          className={cn(
            "flex h-10 items-center gap-3 rounded-full border border-border-strong bg-background px-3 text-sm font-semibold transition-colors hover:bg-secondary max-lg:justify-center",
            path === "/app/upgrade" && "bg-primary-soft",
          )}
        >
          <ArrowUpCircle className="size-[1.0625rem] shrink-0 text-primary-text" aria-hidden />
          <span className="max-lg:sr-only">{isFree ? "Upgrade to Pro" : `${plan.label} plan`}</span>
        </Link>
        <Link href="/app/usage" title="Usage" aria-current={path === "/app/usage" ? "page" : undefined} className={cn("flex h-9 items-center gap-3 rounded-full px-3 text-sm font-semibold text-panel-foreground hover:bg-[var(--state-hover)] max-lg:justify-center", path === "/app/usage" && "bg-primary-soft")}>
          <Gauge className="size-[1.0625rem] shrink-0" aria-hidden />
          <span className="max-lg:sr-only">Usage</span>
        </Link>
        <LocalStatus compact={false} />
      </div>
    </aside>
  );
}

function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5">
        {NAV.map(({ href, short, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground",
                  active && "text-foreground",
                )}
              >
                <span className={cn("grid h-6 w-12 place-items-center rounded-full", active && "bg-primary-soft")}>
                  <Icon className="size-[1.0625rem]" aria-hidden />
                </span>
                {short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function TopBar() {
  const { plan } = useEntitlements();
  return (
    <header className="sticky top-0 z-20 flex h-12 items-center justify-between border-b bg-panel px-4 md:hidden">
      <Link href="/app" aria-label="Formiq workspace">
        <Wordmark />
      </Link>
      <Link href="/app/upgrade" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-background px-3 text-sm font-semibold">
        <ArrowUpCircle className="size-3.5 text-primary-text" aria-hidden />
        {plan.id === "free" ? "Upgrade to Pro" : `${plan.label} plan`}
      </Link>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Rewrites V1.0 projects in the V1.1 shape, once and without changing their dates. Failures leave data untouched.
    void runMigrations().catch(() => {});
  }, []);
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Suspense fallback={null}>
        <SideNav />
      </Suspense>
      <div className="md:pl-(--rail-w) lg:pl-(--sidebar-w)">
        <TopBar />
        <main id="main" tabIndex={-1} className="min-h-dvh bg-background pb-24 outline-none md:pb-10">
          <Suspense fallback={null}>{children}</Suspense>
        </main>
      </div>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </>
  );
}
