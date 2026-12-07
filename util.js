// Outils partagés : construction d'éléments, messages, images, vidéos, avatars, confettis.

// Construit un élément HTML ; le texte est toujours inséré comme texte (pas de HTML injecté).
export function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of enfants.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

export function toast(texte, duree = 2600) {
  const m = document.getElementById("message");
  m.textContent = texte;
  m.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (m.hidden = true), duree);
}

// Les écritures ne bloquent pas l'écran : hors ligne, elles partent au retour du réseau.
export function ecrire(promesse, okTexte) {
  return promesse
    .then(() => okTexte && toast(okTexte))
    .catch((e) => {
      console.error(e);
      toast(e && e.code === "permission-denied"
        ? "Accès refusé par les règles Firestore."
        : "Erreur d'enregistrement : " + (e.message || e));
    });
}

export const aujourdhui = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export function dateFr(iso) {
  if (!iso) return "";
  const [a, m, j] = iso.split("-");
  return `${j}/${m}/${a}`;
}
export const dateMs = (ms) => (ms ? new Date(ms).toLocaleDateString("fr-FR") : "");
export function dateLongue(iso) {
  if (!iso) return "";
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
export function moisAnnee(iso) {
  const t = new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- Images ----------
// Réduit une photo (fichier ou blob) et la renvoie en JPEG (data URL).
export function compresserImage(fichier, max = 1024, qualite = 0.65, carre = false) {
  return new Promise((ok, ko) => {
    const img = new Image();
    const url = URL.createObjectURL(fichier);
    img.onload = () => {
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      if (carre) {
        const cote = Math.min(img.width, img.height);
        c.width = c.height = Math.min(max, cote);
        ctx.drawImage(img, (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, c.width, c.height);
      } else {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        c.width = Math.round(img.width * r);
        c.height = Math.round(img.height * r);
        ctx.drawImage(img, 0, 0, c.width, c.height);
      }
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", qualite));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Image illisible")); };
    img.src = url;
  });
}

// ---------- Vidéos ----------
export const VIDEO_MAX_S = 30;
export const VIDEO_MAX_OCTETS = 6 * 1024 * 1024;

function chargerVideo(url) {
  return new Promise((ok, ko) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.playsInline = true;
    v.onloadeddata = () => ok(v);
    v.onerror = () => ko(new Error("Vidéo illisible"));
    v.src = url;
  });
}

// Image fixe tirée de la vidéo, pour la vignette.
async function vignetteVideo(v) {
  await new Promise((ok) => {
    v.onseeked = ok;
    v.currentTime = Math.min(1, (v.duration || 2) / 2);
  });
  const r = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * r);
  c.height = Math.round(v.videoHeight * r);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.6);
}

// Prépare une vidéo : limite à 30 s et réduit sa taille si besoin (lecture en temps réel).
// suivi(texte) affiche l'avancement.
export async function preparerVideo(fichier, suivi = () => {}) {
  const url = URL.createObjectURL(fichier);
  try {
    const v = await chargerVideo(url);
    const duree = v.duration;
    const vignette = await vignetteVideo(v);

    if (duree <= VIDEO_MAX_S + 0.5 && fichier.size <= 4 * 1024 * 1024) {
      return { blob: fichier, type: fichier.type || "video/mp4", duree, vignette, coupe: false };
    }
    if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error("Ce téléphone ne peut pas réduire la vidéo. Choisissez un clip plus court.");
    }

    // Réencodage : dessin sur un canevas réduit (480 px) + son, enregistrés ensemble.
    const r = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * r / 2) * 2;
    c.height = Math.round(v.videoHeight * r / 2) * 2;
    const ctx = c.getContext("2d");
    const flux = c.captureStream(25);
    let audioCtx = null;
    try {
      audioCtx = new AudioContext();
      await audioCtx.resume();
      const src = audioCtx.createMediaElementSource(v);
      const dest = audioCtx.createMediaStreamDestination();
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => flux.addTrack(t));
    } catch (e) { console.warn("Son non conservé", e); }

    const types = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
    const type = types.find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 700000, audioBitsPerSecond: 48000 });
    const morceaux = [];
    rec.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
    const fin = new Promise((ok) => (rec.onstop = ok));

    const limite = Math.min(duree, VIDEO_MAX_S);
    v.currentTime = 0;
    await new Promise((ok) => { v.onseeked = ok; });
    rec.start(1000);
    await v.play();
    await new Promise((ok) => {
      const dessiner = () => {
        ctx.drawImage(v, 0, 0, c.width, c.height);
        suivi(`Préparation de la vidéo… ${Math.min(100, Math.round((v.currentTime / limite) * 100))} %`);
        if (v.currentTime >= limite || v.ended) { v.pause(); ok(); }
        else requestAnimationFrame(dessiner);
      };
      dessiner();
    });
    rec.stop();
    await fin;
    if (audioCtx) audioCtx.close();
    const blob = new Blob(morceaux, { type: (type || "video/webm").split(";")[0] });
    return { blob, type: blob.type, duree: limite, vignette, coupe: duree > VIDEO_MAX_S + 0.5 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const blobEnBase64 = (blob) => new Promise((ok, ko) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1]);
  r.onerror = () => ko(r.error);
  r.readAsDataURL(blob);
});
export function base64EnBlob(b64, type) {
  const bin = atob(b64);
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return new Blob([o], { type });
}

// ---------- Avatars ----------
const TEINTES = ["#c8553d", "#2a6f62", "#e09f3e", "#7b4b94", "#3d6fa8", "#b5446e"];
export function avatar(m, taille = 32) {
  const style = `width:${taille}px;height:${taille}px;font-size:${Math.round(taille * 0.42)}px`;
  if (m && m.avatar) return el("img", { class: "avatar", src: m.avatar, alt: m.prenom || "", style });
  const nom = (m && m.prenom) || "?";
  const h = [...((m && m.id) || nom)].reduce((s, c) => s + c.charCodeAt(0), 0);
  return el("span", { class: "avatar", style: `${style};background:${TEINTES[h % TEINTES.length]}` }, nom.charAt(0).toUpperCase());
}

// ---------- Confettis ----------
export function confettis() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const couleurs = ["#c8553d", "#e09f3e", "#2a6f62", "#f2c94c", "#b5446e", "#3d6fa8"];
  const zone = el("div", { class: "confettis" });
  for (let i = 0; i < 80; i++) {
    const p = el("i", {});
    p.style.left = Math.random() * 100 + "vw";
    p.style.background = couleurs[i % couleurs.length];
    p.style.animationDelay = Math.random() * 0.6 + "s";
    p.style.animationDuration = 1.8 + Math.random() * 1.4 + "s";
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    p.style.width = 6 + Math.random() * 6 + "px";
    zone.append(p);
  }
  document.body.append(zone);
  setTimeout(() => zone.remove(), 4000);
}

// Remplace le contenu d'un élément en ignorant les valeurs vides (null, false).
export const vider = (parent, ...enfants) =>
  parent.replaceChildren(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
