"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Scroll reveal. Content is fully visible by default (no JS, reduced motion, or already on screen).
 * Only blocks that start below the fold are hidden, then eased in once when they scroll into view.
 */
export function Reveal({ children, className, delay = 0, style }: { children: ReactNode; className?: string; delay?: number; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    el.dataset.reveal = "hidden";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.dataset.reveal = "shown";
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className} style={{ ...style, ["--reveal-delay" as string]: `${delay}ms` }}>
      {children}
    </div>
  );
}

function flash(target: HTMLElement) {
  const heading = (target.matches("h1,h2,h3") ? target : target.querySelector("h1,h2,h3")) as HTMLElement | null;
  if (!heading || reduced()) return;
  heading.classList.remove("anchor-flash");
  void heading.offsetWidth; // restart the animation
  heading.classList.add("anchor-flash");
  window.setTimeout(() => heading.classList.remove("anchor-flash"), 1500);
}

/** Smooth, header-aware scrolling for in-page links, with a brief highlight on the heading you land on. */
export function AnchorBehavior() {
  useEffect(() => {
    const go = (id: string, push: boolean) => {
      const target = document.getElementById(id);
      if (!target) return false;
      target.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      if (push) history.pushState(null, "", `#${id}`);
      window.setTimeout(() => flash(target), reduced() ? 0 : 450);
      return true;
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || !a.hash || a.origin !== location.origin || a.pathname !== location.pathname) return;
      if (go(decodeURIComponent(a.hash.slice(1)), true)) {
        // Capture phase: we handle it before Next's <Link> does, so the scroll is ours (smooth, header-aware, with the flash).
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("click", onClick, true);
    // Arriving from another page with a hash (e.g. /privacy -> /#faq)
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      window.setTimeout(() => {
        const t = document.getElementById(id);
        if (t) flash(t);
      }, 500);
    }
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}

const NAV = [
  { href: "/#how", id: "how", label: "How it works", hideBelow: "md" },
  { href: "/#faq", id: "faq", label: "FAQ", hideBelow: "md" },
  { href: "/privacy", id: "privacy-page", label: "Privacy", hideBelow: "sm" },
] as const;

/** Header links with a scroll-spy: the section you are reading is marked as current. */
export function NavLinks() {
  const path = usePathname();
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (path !== "/") return;
    const ids = ["how", "faq"];
    const seen = new Map<string, boolean>();
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        setActive(ids.find((id) => seen.get(id)) ?? null);
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [path]);
  return (
    <>
      {NAV.map((n) => {
        const current = n.id === "privacy-page" ? path === "/privacy" : path === "/" && active === n.id;
        return (
          <Link
            key={n.id}
            href={n.href}
            aria-current={current ? (n.id === "privacy-page" ? "page" : "location") : undefined}
            className={cn(
              "hidden h-9 items-center rounded-full px-3.5 text-sm font-semibold text-ink transition-colors duration-[140ms] hover:bg-secondary",
              n.hideBelow === "md" ? "md:inline-flex" : "sm:inline-flex",
              current && "bg-primary-soft text-foreground",
            )}
          >
            {n.label}
          </Link>
        );
      })}
    </>
  );
}
