import type { SVGProps } from "react";

import { cn } from "@/lib/utils";

export function BrandMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0", className)}
      {...props}
    >
      <rect x="2" y="2" width="32" height="32" rx="8" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M11 27V16c0-4 3-7 7-7s7 3 7 7v11"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M18 20v7M14.5 23.5h7"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandLockup({
  className,
  markClassName,
  nameClassName,
  subtitle,
  subtitleClassName,
}: {
  className?: string;
  markClassName?: string;
  nameClassName?: string;
  subtitle?: string;
  subtitleClassName?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark className={cn("h-8 w-8 text-primary", markClassName)} />
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className={cn(
            "truncate text-[1.12rem] font-semibold tracking-[-0.04em] text-foreground",
            nameClassName,
          )}
        >
          MediCore
        </span>
        {subtitle ? (
          <span
            className={cn(
              "mt-1.5 truncate font-mono text-[0.58rem] uppercase tracking-[0.16em] text-muted-foreground",
              subtitleClassName,
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}
