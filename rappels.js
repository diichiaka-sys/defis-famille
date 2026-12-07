// Rappels programmés via ntfy (envoi différé, au plus 3 jours à l'avance).
// Chaque téléphone programme ses propres rappels ; un rappel déjà programmé n'est pas renvoyé.
import { NTFY } from "./firebase-config.js";

const MAX_AVANCE = 3 * 24 * 3600 * 1000 - 5 * 60 * 1000;

export function programmer(canal, cle, quandMs, titre, message, tags = [], click = "") {
  if (!canal) return;
  const maintenant = Date.now();
  if (quandMs < maintenant + 60 * 1000 || quandMs > maintenant + MAX_AVANCE) return;
  const k = "rappel:" + cle;
  try { if (localStorage.getItem(k)) return; } catch { return; }
  fetch(NTFY + "/", {
    method: "POST",
    body: JSON.stringify({ topic: canal, title: titre, message, tags, click, delay: String(Math.floor(quandMs / 1000)) })
  }).then((r) => { if (r.ok) localStorage.setItem(k, String(quandMs)); }).catch(() => {});
}

// Heure locale d'une date AAAA-MM-JJ
export function aHeure(iso, h, m = 0) {
  const [a, mo, j] = iso.split("-").map(Number);
  return new Date(a, mo - 1, j, h, m, 0).getTime();
}

// Nettoie les clés de rappels passés
export function nettoyer() {
  try {
    const limite = Date.now() - 24 * 3600 * 1000;
    Object.keys(localStorage).filter((k) => k.startsWith("rappel:"))
      .forEach((k) => { if (Number(localStorage.getItem(k)) < limite) localStorage.removeItem(k); });
  } catch {}
}
