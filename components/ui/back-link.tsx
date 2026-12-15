import Link from "next/link";
import type { ComponentProps } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "cn";

type BackLinkProps = ComponentProps<typeof Link>;

export function BackLink({
  children,
  className,
  ...props
}: BackLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        "group lift inline-flex min-h-10 items-center gap-2 rounded-md border-2 border-foreground/15 bg-card px-3.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase hover:border-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
      {children}
    </Link>
  );
}
