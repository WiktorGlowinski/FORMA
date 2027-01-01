import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type SkeletonProps = ComponentProps<"div">;

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse motion-reduce:animate-none rounded-md bg-foreground/10",
        className,
      )}
      {...props}
    />
  );
}

export function LoadingRegion({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn(
        "animate-[skeleton-fade-in_150ms_ease_150ms_both] motion-reduce:animate-none",
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
