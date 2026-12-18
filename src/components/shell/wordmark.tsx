import { cn } from "@/lib/utils";

/**
 * The Formiq logo ("F" made of two swooshes), inlined from public/formiq-logo.svg.
 * The dark swoosh follows the theme foreground so it stays visible in dark mode; the amber one is brand-fixed.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 111 128" fill="none" aria-hidden="true" className={cn("h-6 w-auto shrink-0", className)} xmlns="http://www.w3.org/2000/svg">
      <path
        className="fill-foreground"
        d="M0.14022 96.0004C-0.175248 115.256 0.140174 128 0.140174 128C0.140174 128 28.1081 122.888 28.1081 113.359V98.7207C28.1081 98.7207 82.684 83.7447 85.0671 82.3803C87.4502 81.016 90.438 78.9787 91.5475 74.2101C92.657 69.4415 91.5475 49.0213 91.5475 49.0213C91.5475 49.0213 36.9804 64.6808 28.1081 67.7447C21.7332 69.9461 0.455687 76.7446 0.14022 96.0004Z"
      />
      <path
        fill="#D4A615"
        d="M2.63238e-05 55.4894C0.000295612 66.0425 1.71853e-09 78.2021 1.71853e-09 78.2021C1.71853e-09 78.2021 2.3875 67.9894 17.7357 59.1383C33.084 50.2872 75.0358 42.8059 104.027 34.2872C110.848 30.5505 110.848 23.734 110.848 23.734C110.848 23.734 111.189 10.8936 110.848 0C103.345 2.39096 30.0145 21.4468 15.0072 30.6383C-6.89576e-05 39.8298 -0.000242965 44.9362 2.63238e-05 55.4894Z"
      />
    </svg>
  );
}

export function Wordmark({ className, showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Mark />
      {showText && <span className="font-display text-xl leading-none">Formiq</span>}
    </span>
  );
}
