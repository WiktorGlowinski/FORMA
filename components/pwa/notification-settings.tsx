"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Settings } from "lucide-react";
import {
  getNotificationPreferencesAction,
  subscribePushAction,
  unsubscribePushAction,
  updateNotificationPreferencesAction,
  type NotificationPreferences,
} from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";
import { SheetDialog } from "@/components/ui/sheet-dialog";
import type { StaffRole } from "@/lib/access";
import { cn } from "@/lib/utils";
import { LoadingRegion } from "@/components/ui/skeleton";
import { SkeletonToggleList } from "@/components/skeletons";

type PushState =
  | "loading"
  | "unconfigured"
  | "ready"
  | "subscribed"
  | "blocked"
  | "ios-install"
  | "unsupported";

type PreferenceKey = keyof NotificationPreferences;

type PreferenceItem = {
  key: PreferenceKey;
  label: string;
  description: string;
  subItems?: PreferenceItem[];
};

const DEFAULT_PREFERENCES: NotificationPreferences = {
  evaluate_reminder: true,
  plan_draft_reminder: true,
  readiness_digest: true,
  upcoming_training: true,
  evaluate_followup: true,
  survey_not_sent: true,
  survey_low_response: true,
  player_signals: true,
  coordinator_daily: true,
  daily_unevaluated: true,
  daily_plans: true,
  daily_signals: true,
  coordinator_weekly: false,
};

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

function getDeviceStatusLabel(state: PushState): string {
  switch (state) {
    case "loading":
      return "Sprawdzanie ustawień…";
    case "unconfigured":
      return "Powiadomienia push nie są skonfigurowane na serwerze.";
    case "ios-install":
      return "W Safari wybierz „Udostępnij → Dodaj do ekranu początkowego”, a potem włącz powiadomienia w aplikacji.";
    case "unsupported":
      return "Ta przeglądarka nie obsługuje powiadomień push.";
    case "blocked":
      return "Powiadomienia są zablokowane w ustawieniach przeglądarki.";
    case "subscribed":
      return "Włączone na tym urządzeniu.";
    case "ready":
      return "Wyłączone na tym urządzeniu.";
  }
}

export function NotificationSettings({
  enabled,
  role,
  sessionPlansEnabled,
  leadsTrainings = false,
}: {
  enabled: boolean;
  role: StaffRole;
  sessionPlansEnabled: boolean;
  leadsTrainings?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pushState, setPushState] = useState<PushState>(enabled ? "loading" : "unconfigured");
  const [busy, setBusy] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [prefsMessage, setPrefsMessage] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const baseId = useId();

  const showCoachSwitches = role === "coach" || (role === "coordinator" && leadsTrainings);
  const showCoordinatorSwitches = role === "coordinator";

  const items: PreferenceItem[] = [];
  if (showCoachSwitches) {
    items.push(
      {
        key: "upcoming_training",
        label: "Nadchodzący trening",
        description: "1–2 godz. przed rozpoczęciem treningu (7:30–21:30).",
      },
      {
        key: "evaluate_reminder",
        label: "Ocena po treningu",
        description: "30 min–6 godz. po zakończeniu, jeśli skład nie jest oceniony (7:30–21:30).",
      },
      {
        key: "evaluate_followup",
        label: "Zaległa ocena z wczoraj",
        description: "Dzień po treningu, 9:00–12:00, jeśli ocena nadal nie jest gotowa.",
      },
    );
    if (sessionPlansEnabled) {
      items.push({
        key: "plan_draft_reminder",
        label: "Konspekt na jutro",
        description: "Dzień przed treningiem, 18:00–21:30, gdy konspekt jest szkicem lub go brakuje.",
      });
    }
    items.push(
      {
        key: "survey_not_sent",
        label: "Niewysłane ankiety",
        description: "1–4 godz. po zakończeniu oceny, jeśli ostatnio wysyłałeś ankiety (7:30–21:30).",
      },
      {
        key: "survey_low_response",
        label: "Niska frekwencja ankiet",
        description: "Dzień po treningu, 9:00–12:00, gdy odpowiedziało mniej niż 50%.",
      },
      {
        key: "player_signals",
        label: "Sygnały zawodników",
        description: "Zbiorcze powiadomienie o nowych sygnałach wymagających uwagi (7:30–21:30).",
      },
    );
  }
  if (showCoordinatorSwitches) {
    const dailySubItems: PreferenceItem[] = [
      {
        key: "daily_unevaluated",
        label: "Nieocenione treningi",
        description: "Treningi starsze niż 24 godz. bez pełnej oceny.",
      },
    ];
    if (sessionPlansEnabled) {
      dailySubItems.push({
        key: "daily_plans",
        label: "Brakujące konspekty",
        description: "Zaplanowane treningi w ciągu 7 dni bez gotowego konspektu.",
      });
    }
    dailySubItems.push({
      key: "daily_signals",
      label: "Nowe sygnały",
      description: "Nowe sygnały od ostatniego podsumowania.",
    });

    items.push(
      {
        key: "coordinator_daily",
        label: "Podsumowanie dnia",
        description: "Codziennie 19:00–21:30, gdy są braki w wybranych obszarach.",
        subItems: dailySubItems,
      },
      {
        key: "coordinator_weekly",
        label: "Podsumowanie tygodnia",
        description: "W poniedziałki 8:00–11:00. Domyślnie wyłączone.",
      },
    );
  }

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function readDeviceState() {
      if (!enabled) {
        if (!cancelled) setPushState("unconfigured");
        return;
      }

      if (isIosDevice() && !isStandalone()) {
        if (!cancelled) setPushState("ios-install");
        return;
      }

      if (
        !("serviceWorker" in navigator)
        || !("PushManager" in window)
        || !("Notification" in window)
      ) {
        if (!cancelled) setPushState("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (!cancelled) setPushState("blocked");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (!cancelled) setPushState(subscription ? "subscribed" : "ready");
      } catch {
        if (!cancelled) setPushState("unsupported");
      }
    }

    async function loadPreferences() {
      setPrefsLoading(true);
      setPrefsMessage("");
      try {
        const result = await getNotificationPreferencesAction();
        if (cancelled) return;
        if (result.success && result.preferences) {
          setPreferences(result.preferences);
          setPrefsLoaded(true);
        } else {
          setPrefsMessage(result.error ?? "Nie udało się pobrać ustawień powiadomień.");
        }
      } catch {
        if (!cancelled) setPrefsMessage("Nie udało się pobrać ustawień powiadomień.");
      } finally {
        if (!cancelled) setPrefsLoading(false);
      }
    }

    void readDeviceState();
    void loadPreferences();

    return () => {
      cancelled = true;
    };
  }, [enabled, open]);

  async function enablePush() {
    setBusy(true);
    setDeviceMessage("");

    try {
      if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_ENABLE_SW_DEV !== "1") {
        setDeviceMessage("Powiadomienia push są dostępne poza trybem deweloperskim.");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setPushState("blocked");
        setDeviceMessage("Zezwól na powiadomienia w ustawieniach przeglądarki.");
        return;
      }
      if (permission !== "granted") {
        setDeviceMessage("Zezwól na powiadomienia w ustawieniach przeglądarki.");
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
        setDeviceMessage(result.error ?? "Nie udało się włączyć powiadomień.");
        return;
      }

      setPushState("subscribed");
      setDeviceMessage("Powiadomienia zostały włączone.");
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
      setDeviceMessage("Nie udało się włączyć powiadomień. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setDeviceMessage("");

    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) {
        setPushState("ready");
        return;
      }

      const result = await unsubscribePushAction(subscription.endpoint);
      if (!result.success) {
        setDeviceMessage(result.error ?? "Nie udało się wyłączyć powiadomień.");
        return;
      }

      await subscription.unsubscribe();
      setPushState("ready");
      setDeviceMessage("Powiadomienia zostały wyłączone na tym urządzeniu.");
    } catch {
      setDeviceMessage("Nie udało się wyłączyć powiadomień. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePreference(key: PreferenceKey) {
    if (!prefsLoaded) return;

    const previous = preferences;
    const next: NotificationPreferences = {
      ...previous,
      [key]: !previous[key],
    };

    setPreferences(next);
    setPrefsMessage("");

    try {
      const result = await updateNotificationPreferencesAction(next);
      if (!result.success) {
        setPreferences(previous);
        setPrefsMessage(result.error ?? "Nie udało się zapisać ustawień powiadomień.");
      }
    } catch {
      setPreferences(previous);
      setPrefsMessage("Nie udało się zapisać ustawień powiadomień.");
    }
  }

  const dialog = open && typeof document !== "undefined"
    ? createPortal(
      <div data-panel-modal="true">
        <SheetDialog
          open={open}
          title="Ustawienia powiadomień"
          onClose={() => setOpen(false)}
          returnFocusRef={triggerRef}
          maxWidthClassName="sm:max-w-lg"
        >
          <div className="space-y-6">
            <section aria-labelledby={`${baseId}-device-heading`} className="space-y-3">
              <h3
                id={`${baseId}-device-heading`}
                className="font-mono text-xs font-bold uppercase tracking-widest text-muted-foreground"
              >
                To urządzenie
              </h3>
              <div className="space-y-3 rounded-xl border-2 border-foreground/15 bg-background p-4">
                <p className="text-sm text-foreground">
                  {getDeviceStatusLabel(pushState)}
                </p>
                {pushState === "ready" && (
                  <Button
                    type="button"
                    size="lg"
                    disabled={busy}
                    onClick={enablePush}
                    className="min-h-11 w-full rounded-xl border-2 border-foreground font-heading text-sm font-bold uppercase tracking-wide shadow-[2px_2px_0_0_var(--foreground)] sm:w-auto"
                  >
                    Włącz
                  </Button>
                )}
                {pushState === "subscribed" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={busy}
                    onClick={disablePush}
                    className="min-h-11 w-full rounded-xl border-2 border-foreground/25 font-heading text-sm font-bold uppercase tracking-wide sm:w-auto"
                  >
                    Wyłącz na tym urządzeniu
                  </Button>
                )}
                {deviceMessage && (
                  <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
                    {deviceMessage}
                  </p>
                )}
              </div>
            </section>

            <section aria-labelledby={`${baseId}-prefs-heading`} className="space-y-3">
              <div className="space-y-1">
                <h3
                  id={`${baseId}-prefs-heading`}
                  className="font-mono text-xs font-bold uppercase tracking-widest text-muted-foreground"
                >
                  Co ma przychodzić
                </h3>
                <p className="text-xs text-muted-foreground">
                  Ustawienia dotyczą Twojego konta, nie pojedynczego urządzenia.
                </p>
                {pushState !== "subscribed" && (
                  <p className="text-xs font-medium text-foreground/80">
                    Działają po włączeniu powiadomień na tym urządzeniu.
                  </p>
                )}
              </div>

              {items.length === 0 ? (
                <p className="rounded-xl border-2 border-foreground/15 bg-background p-4 text-sm text-muted-foreground">
                  Powiadomienia automatyczne są dostępne dla ról trenera i koordynatora.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-xl border-2 border-foreground/15 bg-background">
                  {items.map((item) => {
                    const switchId = `${baseId}-${item.key}`;
                    const descId = `${switchId}-desc`;
                    const checked = preferences[item.key];
                    return (
                      <div key={item.key}>
                        <div className="flex min-h-11 items-center justify-between gap-4 p-4">
                          <div className="min-w-0 flex-1 space-y-1">
                            <label
                              htmlFor={switchId}
                              className="block cursor-pointer font-heading text-base font-bold uppercase tracking-wide text-foreground"
                            >
                              {item.label}
                            </label>
                            <p id={descId} className="text-xs text-muted-foreground">
                              {item.description}
                            </p>
                          </div>
                          <button
                            id={switchId}
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            aria-describedby={descId}
                            disabled={prefsLoading || !prefsLoaded}
                            onClick={() => togglePreference(item.key)}
                            className={cn(
                              "relative flex min-h-11 min-w-14 shrink-0 cursor-pointer items-center justify-center rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex h-7 w-12 items-center rounded-full border-2 border-foreground p-0.5 transition-colors",
                                checked
                                  ? "justify-end bg-primary"
                                  : "justify-start bg-muted",
                              )}
                            >
                              <span className="block size-5 rounded-full border border-foreground/30 bg-background shadow-[1px_1px_0_0_var(--foreground)]" />
                            </span>
                          </button>
                        </div>
                        {item.subItems && item.subItems.length > 0 && (
                          <div className="space-y-1 border-t border-border/60 bg-muted/20 py-2 pl-6 pr-4">
                            {item.subItems.map((subItem) => {
                              const subSwitchId = `${baseId}-${subItem.key}`;
                              const subDescId = `${subSwitchId}-desc`;
                              const subChecked = preferences[subItem.key];
                              const subDisabled = prefsLoading || !prefsLoaded || !checked;
                              return (
                                <div
                                  key={subItem.key}
                                  className="flex min-h-11 items-center justify-between gap-4 py-1.5"
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <label
                                      htmlFor={subSwitchId}
                                      className={cn(
                                        "block font-heading text-sm font-bold uppercase tracking-wide text-foreground",
                                        subDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                                      )}
                                    >
                                      {subItem.label}
                                    </label>
                                    <p id={subDescId} className="text-xs text-muted-foreground">
                                      {subItem.description}
                                    </p>
                                  </div>
                                  <button
                                    id={subSwitchId}
                                    type="button"
                                    role="switch"
                                    aria-checked={subChecked}
                                    aria-describedby={subDescId}
                                    disabled={subDisabled}
                                    onClick={() => togglePreference(subItem.key)}
                                    className="relative flex min-h-11 min-w-14 shrink-0 cursor-pointer items-center justify-center rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={cn(
                                        "flex h-6 w-11 items-center rounded-full border-2 border-foreground p-0.5 transition-colors",
                                        subChecked
                                          ? "justify-end bg-primary"
                                          : "justify-start bg-muted",
                                      )}
                                    >
                                      <span className="block size-4 rounded-full border border-foreground/30 bg-background shadow-[1px_1px_0_0_var(--foreground)]" />
                                    </span>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {prefsLoading && (
                <LoadingRegion label="Ładowanie ustawień…">
                  <SkeletonToggleList rows={4} />
                </LoadingRegion>
              )}
              {prefsMessage && (
                <p role="alert" aria-live="polite" className="text-xs font-medium text-destructive">
                  {prefsMessage}
                </p>
              )}
            </section>
          </div>
        </SheetDialog>
      </div>,
      document.body,
    )
    : null;

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        Powiadomienia
      </p>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="lg"
        onClick={() => setOpen(true)}
        className="min-h-11 w-full justify-start gap-2 rounded-lg border-2 border-foreground/20 px-3 text-left font-heading text-xs font-bold uppercase tracking-wide"
      >
        {pushState === "subscribed" ? (
          <Bell className="size-4 shrink-0 text-primary" aria-hidden="true" />
        ) : (
          <Settings className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span>Ustawienia powiadomień</span>
      </Button>
      {dialog}
    </div>
  );
}
