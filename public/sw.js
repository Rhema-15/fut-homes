// FUT Homes service worker: room-alert phone notifications only.
// No offline caching — pages stay fresh on slow data.

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "FUT Homes";
  const options = {
    body: data.body || "A room that matches what you want just listed.",
    icon: "/icon.png",
    badge: "/icon.png",
    tag: data.tag || "fut-homes-room-alert",
    data: { url: data.url || "/rooms" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/rooms";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return clients.openWindow(url);
    }),
  );
});
