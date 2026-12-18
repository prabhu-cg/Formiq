"use client";

import { FlaskConical, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, className }: { title: string; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-6", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-[var(--measure)] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageBody({ children, wide, className }: { children: ReactNode; wide?: boolean; className?: string }) {
  return <div className={cn("mx-auto w-full px-4 py-6 sm:px-6 lg:px-10 lg:py-9", wide ? "max-w-[78rem]" : "max-w-[62rem]", className)}>{children}</div>;
}

export function EmptyState({ icon: Icon, title, children, action, className }: { icon: React.ElementType; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-2xl border border-dashed px-5 py-7", className)}>
      <span className="grid size-9 place-items-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-[1.125rem]" aria-hidden />
      </span>
      <div>
        <h2 className="text-base font-bold">{title}</h2>
        {children && <p className="mt-1 max-w-[52ch] text-sm text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorNotice({ title = "Something went wrong", children, onRetry, retryLabel = "Try again" }: { title?: string; children?: ReactNode; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
      <p className="font-bold text-destructive">{title}</p>
      {children && <p className="mt-1 text-sm">{children}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function Busy({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </p>
  );
}

/** Shown wherever AI-derived content appears and the provider is the deterministic mock. */
export function MockNotice({ className }: { className?: string }) {
  return (
    <p className={cn("inline-flex items-center gap-1.5 rounded-full bg-warn-bg px-2 py-1 text-xs font-semibold text-warn", className)}>
      <FlaskConical className="size-3.5" aria-hidden />
      Mock AI: rule-based results for development, not from a live model.
    </p>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            onClick={async () => {
              await onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days} d ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

export const CATEGORY_LABEL: Record<string, string> = {
  writing: "Writing", business: "Business", design: "Design", development: "Development", research: "Research", marketing: "Marketing", education: "Education", data: "Data", productivity: "Productivity", creative: "Creative", general: "General",
};
export const STAGE_LABEL: Record<string, string> = { idea: "Idea", understand: "Understanding", discovery: "Questions", blueprint: "Blueprint", prompt: "Prompt" };
