// Service worker : garde l'application disponible même avec une connexion faible.
// Augmentez le numéro de version à chaque mise à jour des fichiers.
const VERSION = "defis-v6";
const FICHIERS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./fb.js",
  "./util.js",
  "./souvenirs.js",
  "./modeles.js",
  "./rappels.js",
  "./badges.js",
  "./social.js",
  "./dates.js",
  "./sauvegarde.js",
  "./causerie.js",
  "./firebase-config.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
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
