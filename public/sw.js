// FORMA service worker: tylko powiadomienia push.
// Celowo bez cache'owania stron: aplikacja zawsze pobiera aktualną wersję z serwera.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = typeof payload.title === "string" && payload.title ? payload.title : "FORMA";
  const url = typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/login";
  const tag = typeof payload.tag === "string" && payload.tag ? payload.tag : undefined;
  const options = {
    body: typeof payload.body === "string" ? payload.body : "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { url },
  };

  if (tag !== undefined) options.tag = tag;
  if (tag !== undefined && typeof payload.renotify === "boolean") options.renotify = payload.renotify;
  if (typeof payload.timestamp === "number" && Number.isFinite(payload.timestamp)) options.timestamp = payload.timestamp;
  if (typeof payload.lang === "string" && payload.lang) options.lang = payload.lang;

  event.waitUntil(
    self.registration.showNotification(title, options),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/login";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
