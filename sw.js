// Service worker : garde l'application disponible même avec une connexion faible.
// Augmentez le numéro de version à chaque mise à jour des fichiers.
const VERSION = "denbaya-v9";
const FICHIERS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./fb.js",
  "./util.js",
  "./souvenirs.js",
  "./modeles.js",
  "./push.js",
  "./badges.js",
  "./social.js",
  "./dates.js",
  "./sauvegarde.js",
  "./causerie.js",
  "./jeu.js",
  "./questions-jeu.js",
  "./firebase-config.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./badge-72.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((cles) =>
      Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Fichiers de l'application : réseau d'abord, copie locale si hors ligne
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request)
        .then((rep) => {
          const copie = rep.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copie));
          return rep;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  // Bibliothèque Firebase (gstatic) : copie locale d'abord
  if (["www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net"].includes(url.hostname)) {
    e.respondWith(
      caches.match(e.request).then(
        (local) =>
          local ||
          fetch(e.request).then((rep) => {
            const copie = rep.clone();
            caches.open(VERSION).then((c) => c.put(e.request, copie));
            return rep;
          })
      )
    );
  }
  // Les échanges avec la base Firestore ne passent pas par ce cache :
  // Firestore gère lui-même le mode hors ligne.
});

// ---------- Notifications push ----------
self.addEventListener("push", (e) => {
  let d = {};
  try {
    const j = e.data ? e.data.json() : {};
    d = j.data || j;
  } catch (err) {
    d = { corps: e.data ? e.data.text() : "" };
  }
  const titre = d.titre || "Denbaya";
  e.waitUntil(self.registration.showNotification(titre, {
    body: d.corps || "",
    icon: "icon-192.png",
    badge: "badge-72.png",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { lien: d.lien || "./" }
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const lien = (e.notification.data && e.notification.data.lien) || "./";
  e.waitUntil((async () => {
    const fenetres = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of fenetres) {
      if (c.url.startsWith(self.registration.scope)) {
        await c.focus();
        if ("navigate" in c) { try { await c.navigate(lien); } catch (err) {} }
        return;
      }
    }
    await clients.openWindow(lien);
  })());
});
