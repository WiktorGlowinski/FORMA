"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function isPanelModalTarget(target: EventTarget | null) {
  return target instanceof Element && target.closest("[data-panel-modal]") !== null;
}

export function isOutsideMenuTarget(
  container: HTMLElement | null,
  target: EventTarget | null,
) {
  return (
    container !== null &&
    target instanceof Node &&
    !container.contains(target) &&
    !isPanelModalTarget(target)
  );
}

export function DismissibleDetails({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const details = detailsRef.current;
      if (details?.open && isOutsideMenuTarget(details, event.target)) {
        details.open = false;
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      const details = detailsRef.current;
      if (
        event.key !== "Escape" ||
        !details?.open ||
        isPanelModalTarget(event.target)
      ) {
        return;
      }

      details.open = false;
      details.querySelector("summary")?.focus();
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <details ref={detailsRef} className={className}>
      {children}
    </details>
  );
}
