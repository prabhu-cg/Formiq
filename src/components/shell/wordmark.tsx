import { cn } from "@/lib/utils";

/** Authored mark: a form with a filled field, a half field and a short field — structure emerging from a loose idea. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-6", className)}>
      <rect x="1" y="1" width="22" height="22" rx="5" className="fill-primary" />
      <rect x="6" y="6.5" width="12" height="2.4" rx="1.2" className="fill-primary-foreground" />
      <rect x="6" y="10.8" width="8" height="2.4" rx="1.2" className="fill-primary-foreground" opacity="0.75" />
      <rect x="6" y="15.1" width="4.5" height="2.4" rx="1.2" className="fill-primary-foreground" opacity="0.5" />
    </svg>
  );
}

export function Wordmark({ className, showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Mark />
      {showText && <span className="text-md font-extrabold tracking-[-0.02em]">Formiq</span>}
    </span>
  );
}
