"use client";

import type { ReactNode } from "react";

/** Odnośnik do sekcji strony głównej z płynnym przewinięciem i odstępem pod nagłówek. */
export function scrollToTarget(event: React.MouseEvent<HTMLAnchorElement>, targetId: string) {
  event.preventDefault();
  const element = document.getElementById(targetId);
  if (element) {
    const topOffset = element.getBoundingClientRect().top + window.scrollY - 80;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: topOffset, behavior: reduceMotion ? "auto" : "smooth" });
    window.history.pushState(null, "", `#${targetId}`);
  }
}

export function ScrollLink({
  target,
  className,
  children,
}: {
  target: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={`#${target}`} onClick={(event) => scrollToTarget(event, target)} className={className}>
      {children}
    </a>
  );
}
