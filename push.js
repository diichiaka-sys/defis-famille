// Notifications push : abonnement du téléphone et envoi via le serveur Apps Script.
import * as fb from "./fb.js";
import { VAPID_KEY, PUSH_URL } from "./firebase-config.js";

const FILE = "pushEnAttente";
export const pushConfigure = () => !String(VAPID_KEY).includes("COLLER_ICI") && !String(PUSH_URL).includes("COLLER_ICI");
export const pushPossible = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
export const permission = () => (pushPossible() ? Notification.permission : "unsupported");

// Clé courte pour ranger le jeton dans le profil (les jetons sont longs)
function cle(t) {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
  return "j" + h.toString(36);
}

// Active les notifications sur ce téléphone. silencieux : sans demander la permission (rafraîchit le jeton).
export async function activer(uid, silencieux = false) {
  if (!pushConfigure()) throw new Error("Notifications pas encore configurées sur le serveur.");
  if (!pushPossible()) throw new Error("Ce navigateur ne prend pas en charge les notifications. Utilisez Chrome.");
  if (silencieux) { if (Notification.permission !== "granted") return null; }
  else {
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error("Notifications refusées. Autorisez-les dans les réglages de Chrome pour ce site.");
  }
  const reg = await navigator.serviceWorker.ready;
  const jeton = await fb.jetonPush(VAPID_KEY, reg);
  if (jeton && localStorage.getItem("pushJeton:" + uid) !== jeton) {
    await fb.setMembre(uid, { push: { [cle(jeton)]: { t: jeton, le: Date.now(), appareil: (navigator.userAgentData && navigator.userAgentData.platform) || "téléphone" } } });
    localStorage.setItem("pushJeton:" + uid, jeton);
  }
  return jeton;
}

async function poster(req) {
  const id = await fb.idToken();
  // Requête « simple » (text/plain) : pas de vérification CORS préalable avec Apps Script
  await fetch(PUSH_URL, { method: "POST", mode: "no-cors", body: JSON.stringify({ ...req, idToken: id }) });
}

// req : { to: [uid], titre, corps, lien, tag } ou { action: "test" | "demande", corps }
export function envoyer(req) {
  if (!pushConfigure()) return;
  const garder = () => {
    try {
      const f = JSON.parse(localStorage.getItem(FILE) || "[]");
      f.push(req);
      localStorage.setItem(FILE, JSON.stringify(f.slice(-50)));
    } catch {}
  };
  if (!navigator.onLine) return garder();
  poster(req).catch(garder);
}

async function viderFile() {
  let f;
  try { f = JSON.parse(localStorage.getItem(FILE) || "[]"); } catch { f = []; }
  if (!f.length || !navigator.onLine) return;
  const reste = [];
  for (const r of f) { try { await poster(r); } catch { reste.push(r); } }
  localStorage.setItem(FILE, JSON.stringify(reste));
}
window.addEventListener("online", viderFile);
setTimeout(viderFile, 4000);
