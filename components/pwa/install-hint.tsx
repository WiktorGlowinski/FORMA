"use client";

import { useEffect, useState } from "react";
import { ActionChip } from "@/components/ui/action-chip";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "forma-install-hint-dismissed-until";
const DISMISS_DAYS = 30;

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }

  interface Navigator {
    standalone?: boolean;
  }
}

function isDismissed() {
  try {
    const dismissedUntil = Number(window.localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(dismissedUntil) && dismissedUntil > Date.now();
  } catch {
    return false;
  }
}

function isIPhoneSafari() {
  const ua = window.navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua)
    && /Safari/.test(ua)
    && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
}

export function InstallHint({ offsetForFixedHeader = false }: { offsetForFixedHeader?: boolean }) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (isDismissed()) {
      queueMicrotask(() => setHidden(true));
      return;
    }

    const isStandalone = window.matchMedia("(display-mode: standalone)").matches
      || window.navigator.standalone === true;
    if (isStandalone) return;

    queueMicrotask(() => setShowIosHint(isIPhoneSafari()));

    const handleBeforeInstallPrompt = (event: BeforeInstallPromptEvent) => {
      event.preventDefault();
      setPromptEvent(event);
    };
    const handleAppInstalled = () => {
      setPromptEvent(null);
      setShowIosHint(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (hidden || (!promptEvent && !showIosHint)) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(
        DISMISS_KEY,
        String(Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000),
      );
    } catch {
      // Podpowiedź i tak może zostać ukryta na bieżącej stronie.
    }
    setHidden(true);
    setPromptEvent(null);
    setShowIosHint(false);
  };

  const install = () => {
    if (!promptEvent) return;
    void promptEvent.prompt();
    void promptEvent.userChoice.then(() => {
      setPromptEvent(null);
    });
  };

  return (
    <aside
      aria-label="Instalacja aplikacji FORMA"
      className={cn(
        "mx-auto my-3 w-full max-w-6xl px-4 sm:px-6",
        offsetForFixedHeader && "translate-y-16",
      )}
    >
      <div className="flex flex-col gap-3 rounded-lg border-2 border-foreground/20 bg-card p-3 shadow-[2px_2px_0_0_var(--foreground)] sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-foreground">
          {showIosHint
            ? "Na iPhonie stuknij Udostępnij, a następnie „Dodaj do ekranu początkowego”."
            : "Dodaj FORMĘ do ekranu głównego, żeby otwierać ją szybciej."}
        </p>
        <div className="flex items-center gap-2">
          {promptEvent && (
            <ActionChip onClick={install}>Zainstaluj FORMĘ</ActionChip>
          )}
          <ActionChip onClick={dismiss}>Nie teraz</ActionChip>
        </div>
      </div>
    </aside>
  );
}
