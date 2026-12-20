import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * A native <select> (best for mobile and accessibility) with the app's field styling: one height, one minimum
 * width, our own chevron with proper right padding instead of each browser's.
 */
export function NativeSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative inline-flex min-w-36 max-w-full">
      <select
        {...props}
        className={cn(
          "h-9 w-full cursor-pointer appearance-none rounded-lg border border-input bg-background pr-9 pl-3 text-sm font-normal text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  );
}
