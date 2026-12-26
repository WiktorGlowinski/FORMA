"use client";

import { useEffect, useState } from "react";
import {
  subscribePushAction,
  unsubscribePushAction,
} from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";

type PushState = "loading" | "ready" | "subscribed" | "ios-install" | "unsupported";

function isIosDevice() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || navigator.standalone === true;
}

function decodeVapidPublicKey(value: string): ArrayBuffer {
  const padded = value + "=".repeat((4 - value.length % 4) % 4);
  const decoded = window.atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(decoded.length);

  for (let index = 0; index < decoded.length; index += 1) {
    bytes[index] = decoded.charCodeAt(index);
  }

  return bytes.buffer;
}

export function PushToggle({ enabled }: { enabled: boolean }) {
  const [pushState, setPushState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!enabled) return;

    async function readSubscription() {
      if (isIosDevice() && !isStandalone()) {
        setPushState("ios-install");
        return;
      }

      if (
        !("serviceWorker" in navigator)
        || !("PushManager" in window)
        || !("Notification" in window)
      ) {
        setPushState("unsupported");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        setPushState(subscription ? "subscribed" : "ready");
      } catch {
        setPushState("unsupported");
      }
    }

    void readSubscription();
  }, [enabled]);

  if (!enabled) return null;

  async function enablePush() {
    setBusy(true);
    setMessage("");

    try {
      if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_ENABLE_SW_DEV !== "1") {
        setMessage("Powiadomienia push są dostępne poza trybem deweloperskim.");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage("Zezwól na powiadomienia w ustawieniach przeglądarki.");
        return;
      }

      const registration = await navigator.serviceWorker.getRegistration()
        ?? await navigator.serviceWorker.register("/sw.js");
      const existingSubscription = await registration.pushManager.getSubscription();
      const subscription = existingSubscription ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidPublicKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""),
      });

      const result = await subscribePushAction(subscription.toJSON());
      if (!result.success) {
        if (!existingSubscription) await subscription.unsubscribe();
        setMessage(result.error ?? "Nie udało się włączyć powiadomień.");
        return;
      }

      setPushState("subscribed");
      setMessage("Powiadomienia zostały włączone.");
      if (Notification.permission === "granted") {
        try {
          await registration.showNotification("FORMA", {
            body: "Powiadomienia włączone. Tak będą wyglądać przypomnienia.",
            icon: "/icons/icon-192.png",
            badge: "/icons/badge-96.png",
            tag: "forma-enabled",
            lang: "pl",
          });
        } catch {
          // Gdy system odmówi pokazania lokalnego powiadomienia, pomijamy podgląd.
        }
      }
    } catch {
      setMessage("Nie udało się włączyć powiadomień. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setMessage("");

    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) {
        setPushState("ready");
        return;
      }

      const result = await unsubscribePushAction(subscription.endpoint);
      if (!result.success) {
        setMessage(result.error ?? "Nie udało się wyłączyć powiadomień.");
        return;
      }

      await subscription.unsubscribe();
      setPushState("ready");
      setMessage("Powiadomienia zostały wyłączone.");
    } catch {
      setMessage("Nie udało się wyłączyć powiadomień. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        Powiadomienia
      </p>
      {pushState === "ios-install" ? (
        <p className="px-3 text-xs text-muted-foreground">
          W Safari wybierz „Udostępnij → Dodaj do ekranu początkowego”, a potem włącz powiadomienia w aplikacji.
        </p>
      ) : pushState === "unsupported" ? (
        <p className="px-3 text-xs text-muted-foreground">
          Ta przeglądarka nie obsługuje powiadomień push.
        </p>
      ) : pushState === "loading" ? (
        <p className="px-3 text-xs text-muted-foreground">Sprawdzanie ustawień…</p>
      ) : pushState === "subscribed" ? (
        <Button
          type="button"
          variant="ghost"
          size="lg"
          disabled={busy}
          onClick={disablePush}
          className="min-h-10 w-full justify-start rounded-lg px-3 text-left font-heading text-xs font-bold uppercase tracking-wide"
        >
          Wyłącz powiadomienia
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={busy}
          onClick={enablePush}
          className="min-h-10 w-full justify-start rounded-lg border-2 border-foreground/20 px-3 text-left font-heading text-xs font-bold uppercase tracking-wide"
        >
          Włącz powiadomienia
        </Button>
      )}
      {message && (
        <p role="status" aria-live="polite" className="px-3 text-xs text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}
