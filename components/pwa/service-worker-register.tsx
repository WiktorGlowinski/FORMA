"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_ENABLE_SW_DEV !== "1") return;

    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Nie udało się zarejestrować service workera.", error);
    });
  }, []);

  return null;
}
