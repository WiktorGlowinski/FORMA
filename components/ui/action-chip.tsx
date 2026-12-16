import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";

type ActionChipProps = {
  children: ReactNode;
  className?: string;
  href?: string;
  target?: string;
  rel?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
};

export function ActionChip(props: ActionChipProps) {
  const className = cn(
    "group lift inline-flex min-h-8 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-background px-2.5 font-mono text-[11px] font-bold tracking-wide text-foreground hover:border-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    props.className,
  );
  const content = (
    <>
      {props.children}
      <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
    </>
  );

  if ("href" in props && props.href) {
    return (
      <Link
        href={props.href}
        target={props.target}
        rel={props.rel}
        className={className}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type={props.type ?? "button"}
      onClick={props.onClick}
      disabled={props.disabled}
      className={className}
    >
      {content}
    </button>
  );
}
