// Causerie : fil de la famille et conversations privées à deux, en temps réel.
import * as fb from "./fb.js";
import { el, vider, toast, ecrire, avatar, compresserImage, blobEnBase64, base64EnBlob, aujourdhui } from "./util.js";

const FAMILLE = "famille";
const PAS = 200;                 // messages chargés par palier
const VOCAL_MAX_S = 60;
const REACTIONS = ["👍", "❤️", "😂", "😮", "🙏"];

let ctx;   // { etat, membre(uid), notifierCanalPour(uid, titre, msg, tags, click), urlApp(), rendre(), fenetre }
let ouverte = null;              // identifiant de la conversation ouverte
let messages = [];
let limite = PAS;
let arreterMessages = null;
let racine = null;               // élément de la conversation ouverte
let ui = {};                     // références des zones de la conversation
const noeuds = new Map();        // id -> { sig, node } : réutilisés pour ne pas couper un audio en lecture
const urlsAudio = new Map();
let reponse = null;
let minuteurEcrit = 0;
let intervalleTete = null;

export function initCauserie(c) { ctx = c; }

const moi = () => ctx.etat.user.uid;
const idPrive = (a, b) => "p_" + [a, b].sort().join("_");
const membresCauserie = () => ctx.etat.membres.filter((m) => !m.gere);
const autreDe = (conv, cid) => {
  if (conv && conv.membres) return conv.membres.find((u) => u !== moi());
  const ids = cid.slice(2).split("_");
  return ids.find((u) => u !== moi());
};
export const causerieOuverte = () => !!ouverte;

// ---------- Écoute des conversations ----------
export function demarrerCauserie() {
  ctx.etat.convs = ctx.etat.convs || {};
  const maj = () => {
    if (ouverte) majTete();
    if (ouverte) rendreMessages(false);
    else if (ctx.etat.onglet === "causerie") ctx.rendre();
    else ctx.majPastilles();
  };
  return [
    fb.ecouterConv(FAMILLE, (c) => {
      if (c) ctx.etat.convs[FAMILLE] = c; else delete ctx.etat.convs[FAMILLE];
      maj();
    }, (e) => console.error(e)),
    fb.ecouterConvsPrivees(moi(), (liste) => {
      Object.keys(ctx.etat.convs).filter((k) => k !== FAMILLE).forEach((k) => delete ctx.etat.convs[k]);
      liste.forEach((c) => (ctx.etat.convs[c.id] = c));
      // Conversation privée tout juste créée : démarrer l'écoute des messages
      if (ouverte && ouverte !== FAMILLE && ctx.etat.convs[ouverte] && !arreterMessages) ecouterMessages();
      maj();
    }, (e) => console.error(e))
  ];
}

const nonLu = (conv) => {
  const d = conv && conv.dernierMessage;
  return !!d && d.par !== moi() && d.le > ((conv.lu || {})[moi()] || 0);
};
export function nbNonLus() {
  return Object.values(ctx.etat.convs || {}).filter(nonLu).length;
}

// ---------- Liste des conversations ----------
const heureCourte = (ms) => {
  if (!ms) return "";
  const d = new Date(ms);
  const iso = new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return iso === aujourdhui() ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};
const apercuDe = (d) => (d ? `${d.par === moi() ? "Vous : " : ""}${d.apercu || ""}` : "");

export function vueCauserie() {
  if (ouverte) return racine;
  const convs = ctx.etat.convs || {};
  const ligne = (cid, titre, av, sousTitre) => {
    const c = convs[cid];
    const nl = nonLu(c);
    return el("button", { class: "ligne-conv" + (nl ? " non-lu" : ""), onclick: () => ouvrirConv(cid) },
      av,
      el("div", { class: "ligne-conv-texte" },
        el("div", { class: "ligne-conv-haut" }, el("strong", {}, titre), el("small", {}, heureCourte(c && c.dernierMessage && c.dernierMessage.le))),
        el("div", { class: "ligne-conv-bas" }, el("span", {}, apercuDe(c && c.dernierMessage) || sousTitre), nl ? el("b", { class: "point-non-lu" }) : null)
      ));
  };
  const autres = membresCauserie().filter((m) => m.id !== moi());
  const tri = autres.map((m) => ({ m, cid: idPrive(moi(), m.id) }))
    .sort((a, b) => (((convs[b.cid] || {}).dernierMessage || {}).le || 0) - (((convs[a.cid] || {}).dernierMessage || {}).le || 0));
  return el("div", {},
    el("h2", {}, "Causerie"),
    el("div", { class: "carte liste-conv" },
      ligne(FAMILLE, "Famille", el("span", { class: "avatar avatar-famille", style: "width:46px;height:46px;font-size:22px" }, "👨‍👩‍👧"), "Le fil de toute la famille"),
    ),
    el("h3", { class: "mois" }, "🔒 Conversations privées"),
    autres.length
      ? el("div", { class: "carte liste-conv" }, tri.map(({ m, cid }) => ligne(cid, m.prenom, avatar(m, 46), "Écrire un message privé")))
      : el("p", { class: "vide" }, "Les autres membres apparaîtront ici."),
    el("p", { class: "aide" }, "Une conversation privée n'est lisible que par ses deux participants.")
  );
}

// ---------- Conversation ----------
export function ouvrirConv(cid) {
  if (cid !== FAMILLE) {
    const autre = autreDe(null, cid);
    if (!cid.split("_").includes(moi()) || !ctx.membre(autre)) return toast("Conversation introuvable.");
  }
  fermerConv(true);
  ouverte = cid;
  limite = PAS;
  messages = [];
  noeuds.clear();
  reponse = null;
  construire();
  ctx.etat.onglet = "causerie";
  document.body.classList.add("mode-conv");
  ctx.rendre();
  if (cid === FAMILLE || ctx.etat.convs[cid]) ecouterMessages();
  else rendreMessages(true);
  clearInterval(intervalleTete);
  intervalleTete = setInterval(majTete, 2000);
}

export function fermerConv(silencieux = false) {
  if (arreterMessages) { arreterMessages(); arreterMessages = null; }
  clearInterval(intervalleTete);
  urlsAudio.forEach((u) => URL.revokeObjectURL(u));
  urlsAudio.clear();
  ouverte = null;
  racine = null;
  document.body.classList.remove("mode-conv");
  if (location.hash.startsWith("#conv=")) history.replaceState(null, "", location.pathname);
  if (!silencieux) ctx.rendre();
}

function ecouterMessages() {
  if (arreterMessages) arreterMessages();
  const cid = ouverte;
  arreterMessages = fb.ecouterMessages(cid, limite, (liste) => {
    if (ouverte !== cid) return;
    messages = liste;
    rendreMessages(false);
    marquerLu();
  }, (e) => {
    console.error(e);
    if (ui.fil) vider(ui.liste, el("p", { class: "vide centre" }, "Messages indisponibles (connexion ?)."));
  });
}

let dernierLu = 0;
function marquerLu() {
  const conv = ctx.etat.convs[ouverte];
  if (!conv || document.hidden) return;
  const d = conv.dernierMessage;
  const lu = (conv.lu || {})[moi()] || 0;
  if (d && d.le > lu && Date.now() - dernierLu > 1500) {
    dernierLu = Date.now();
    ecrire(fb.majConv(ouverte, { lu: { [moi()]: Date.now() } }));
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && ouverte) marquerLu(); });

function titreConv() {
  if (ouverte === FAMILLE) return { titre: "Famille", av: el("span", { class: "avatar avatar-famille", style: "width:36px;height:36px;font-size:18px" }, "👨‍👩‍👧") };
  const m = ctx.membre(autreDe(ctx.etat.convs[ouverte], ouverte));
  return { titre: (m && m.prenom) || "?", av: avatar(m, 36) };
}

function majTete() {
  if (!ui.sous) return;
  const conv = ctx.etat.convs[ouverte] || {};
  const ecrit = Object.entries(conv.ecrit || {})
    .filter(([u, t]) => u !== moi() && Date.now() - t < 6000)
    .map(([u]) => (ctx.membre(u) || {}).prenom).filter(Boolean);
  ui.sous.textContent = ecrit.length ? `${ecrit.join(", ")} écrit…`
    : ouverte === FAMILLE ? membresCauserie().map((m) => m.prenom).join(", ") : "🔒 Conversation privée";
  ui.sous.classList.toggle("ecrit", ecrit.length > 0);
  const sourdine = ((ctx.etat.moi || {}).sourdine || {})[ouverte];
  ui.cloche.textContent = sourdine ? "🔕" : "🔔";
  ui.cloche.title = sourdine ? "Notifications coupées pour cette conversation" : "Couper les notifications de cette conversation";
}

function construire() {
  const { titre, av } = titreConv();
  ui = {};
  ui.sous = el("small", {});
  ui.cloche = el("button", {
    class: "b-icone", onclick: () => {
      const s = { ...((ctx.etat.moi || {}).sourdine || {}) };
      s[ouverte] = !s[ouverte];
      ctx.etat.moi.sourdine = s;
      ecrire(fb.setMembre(moi(), { sourdine: { [ouverte]: s[ouverte] } }), s[ouverte] ? "Notifications coupées pour cette conversation" : "Notifications réactivées");
      majTete();
    }
  });
  ui.liste = el("div", { class: "conv-liste" });
  ui.plus = el("button", { class: "petit plus-anciens", hidden: true, onclick: () => { limite += PAS; ecouterMessages(); } }, "Messages plus anciens");
  ui.fil = el("div", { class: "conv-fil" }, ui.plus, ui.liste);
  ui.fil.addEventListener("click", (e) => { if (!e.target.closest(".msg, .msg-menu")) fermerMenu(); });

  ui.reponse = el("div", { class: "conv-reponse", hidden: true });
  ui.texte = el("textarea", { rows: 1, maxlength: 2000, placeholder: "Message…" });
  ui.envoyer = el("button", { class: "b-rond", title: "Envoyer" }, "🎤");
  const photo = el("input", {
    type: "file", accept: "image/*", class: "fichier",
    onchange: async () => {
      const f = photo.files[0];
      photo.value = "";
      if (!f) return;
      try {
        const img = await compresserImage(f, 1024, 0.6);
        envoyer({ photo: img, texte: ui.texte.value.trim() });
        ui.texte.value = "";
        majSaisie();
      } catch { toast("Photo illisible."); }
    }
  });
  ui.saisie = el("div", { class: "conv-saisie" },
    el("label", { class: "b-rond b-clair", title: "Envoyer une photo" }, "📷", photo),
    ui.texte, ui.envoyer);
  ui.texte.addEventListener("input", () => { majSaisie(); signalerEcrit(); });
  ui.texte.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !/Android|iPhone/i.test(navigator.userAgent)) { e.preventDefault(); ui.envoyer.click(); }
  });
  ui.envoyer.addEventListener("click", () => {
    const t = ui.texte.value.trim();
    if (!t) return demarrerVocal();
    ui.texte.value = "";
    majSaisie();
    envoyer({ texte: t });
    ui.texte.focus();
  });

  racine = el("div", { class: "conv" },
    el("div", { class: "conv-tete" },
      el("button", { class: "b-icone", title: "Retour", onclick: () => fermerConv() }, "←"),
      av,
      el("div", { class: "conv-titre" }, el("strong", {}, titre), ui.sous),
      ui.cloche),
    ui.fil, ui.reponse, ui.saisie);
  const entete = document.querySelector(".entete");
  if (entete) racine.style.top = entete.offsetHeight + "px";
  majTete();
  majSaisie();
}

function majSaisie() {
  ui.texte.style.height = "auto";
  ui.texte.style.height = Math.min(120, ui.texte.scrollHeight) + "px";
  ui.envoyer.textContent = ui.texte.value.trim() ? "➤" : "🎤";
  ui.envoyer.title = ui.texte.value.trim() ? "Envoyer" : "Message vocal";
}

function signalerEcrit() {
  if (!ui.texte.value.trim()) return;
  if (Date.now() - minuteurEcrit < 4000) return;
  minuteurEcrit = Date.now();
  if (ouverte === FAMILLE || ctx.etat.convs[ouverte]) fb.majConv(ouverte, { ecrit: { [moi()]: Date.now() } }).catch(() => {});
}

// ---------- Affichage des messages ----------
const jourDe = (ms) => {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
function libelleJour(iso) {
  const auj = aujourdhui();
  const hier = jourDe(Date.now() - 86400000);
  if (iso === auj) return "Aujourd'hui";
  if (iso === hier) return "Hier";
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}
const dureeTxt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function noeudMessage(m) {
  const mien = m.par === moi();
  const auteur = ctx.membre(m.par);
  const reacs = Object.entries(m.reactions || {});
  const groupes = {};
  reacs.forEach(([u, e]) => (groupes[e] = (groupes[e] || []).concat(u)));

  let contenu;
  if (m.supprime) contenu = el("em", { class: "supprime" }, "Message supprimé");
  else {
    const parts = [];
    if (m.photo) parts.push(el("img", { class: "msg-photo", src: m.photo, alt: "Photo", onclick: (e) => { e.stopPropagation(); voirPhoto(m.photo); } }));
    if (m.audio) {
      let url = urlsAudio.get(m.id);
      if (!url) { url = URL.createObjectURL(base64EnBlob(m.audio.data, m.audio.type)); urlsAudio.set(m.id, url); }
      parts.push(el("div", { class: "msg-audio" }, el("audio", { controls: true, preload: "metadata", src: url }), el("small", {}, `🎤 ${dureeTxt(m.audio.duree || 0)}`)));
    }
    if (m.texte) parts.push(el("div", { class: "msg-texte" }, m.texte));
    contenu = parts;
  }
  const bulle = el("div", { class: "bulle-msg" },
    !mien && ouverte === FAMILLE ? el("div", { class: "msg-auteur" }, (auteur || {}).prenom || "?") : null,
    m.reponseA ? el("div", { class: "msg-citation" }, el("strong", {}, (ctx.membre(m.reponseA.par) || {}).prenom || "?"), el("span", {}, m.reponseA.extrait)) : null,
    contenu,
    el("div", { class: "msg-heure" }, new Date(m.le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }))
  );
  const node = el("div", { class: "msg " + (mien ? "moi" : "autre"), "data-id": m.id },
    !mien && ouverte === FAMILLE ? avatar(auteur, 28) : null,
    el("div", { class: "msg-colonne" },
      bulle,
      reacs.length ? el("div", { class: "msg-reacs" }, Object.entries(groupes).map(([e, us]) =>
        el("span", { title: us.map((u) => (ctx.membre(u) || {}).prenom).join(", ") }, e, us.length > 1 ? el("small", {}, us.length) : null))) : null)
  );
  if (!m.supprime) node.addEventListener("click", (e) => { e.stopPropagation(); ouvrirMenu(m, node); });
  return node;
}

function rendreMessages(premier) {
  if (!ui.liste) return;
  const presDuBas = ui.fil.scrollHeight - ui.fil.scrollTop - ui.fil.clientHeight < 120;
  const ancienneHauteur = ui.fil.scrollHeight;
  const premierAffichage = !ui.liste.childElementCount;
  ui.plus.hidden = messages.length < limite;

  const enfants = [];
  let jour = null;
  messages.forEach((m) => {
    const j = jourDe(m.le);
    if (j !== jour) { jour = j; enfants.push(el("div", { class: "separateur-jour" }, el("span", {}, libelleJour(j)))); }
    const sig = JSON.stringify([m.texte, m.reactions, !!m.photo, !!m.audio, m.supprime]);
    let n = noeuds.get(m.id);
    if (!n || n.sig !== sig) { n = { sig, node: noeudMessage(m) }; noeuds.set(m.id, n); }
    enfants.push(n.node);
  });
  // « Vu » sous mon dernier message
  const conv = ctx.etat.convs[ouverte] || {};
  const dernierMien = [...messages].reverse().find((m) => m.par === moi());
  if (dernierMien && messages[messages.length - 1] === dernierMien) {
    const vus = Object.entries(conv.lu || {}).filter(([u, t]) => u !== moi() && t >= dernierMien.le).map(([u]) => (ctx.membre(u) || {}).prenom).filter(Boolean);
    if (vus.length) enfants.push(el("div", { class: "vu" }, ouverte === FAMILLE ? `Vu par ${vus.join(", ")}` : "Vu ✓✓"));
  }
  if (!messages.length) {
    enfants.push(el("div", { class: "vide-illustre conv-vide" },
      el("div", { class: "vide-icone" }, ouverte === FAMILLE ? "👨‍👩‍👧" : "🔒"),
      el("p", {}, ouverte === FAMILLE ? "Le fil de la famille est vide." : "Aucun message pour l'instant."),
      el("p", { class: "aide" }, "Écrivez le premier message, envoyez une photo ou un message vocal.")));
  }
  ui.liste.replaceChildren(...enfants);
  if (premier || premierAffichage || presDuBas || envoiRecent) {
    ui.fil.scrollTop = ui.fil.scrollHeight;
    envoiRecent = false;
  } else if (ui.fil.scrollHeight > ancienneHauteur && ui.fil.scrollTop < 50) {
    ui.fil.scrollTop = ui.fil.scrollHeight - ancienneHauteur; // messages plus anciens ajoutés en haut
  }
}

// ---------- Menu d'un message ----------
let menu = null;
function fermerMenu() { if (menu) { menu.remove(); menu = null; } }
function ouvrirMenu(m, node) {
  const deja = menu && menu.dataset.id === m.id;
  fermerMenu();
  if (deja) return;
  const mien = m.par === moi();
  const maReac = (m.reactions || {})[moi()];
  menu = el("div", { class: "msg-menu " + (mien ? "moi" : "autre"), "data-id": m.id },
    el("div", { class: "msg-menu-reacs" }, REACTIONS.map((e) => el("button", {
      class: maReac === e ? "actif" : "",
      onclick: (ev) => {
        ev.stopPropagation();
        fermerMenu();
        ecrire(fb.majMessage(ouverte, m.id, { [`reactions.${moi()}`]: maReac === e ? fb.champSupprime() : e }));
        if (maReac !== e && !mien) {
          ctx.notifierCanalPour(m.par, `${e} ${ctx.etat.moi.prenom}`, `a réagi à : ${extraitDe(m)}`, [], lienConv(), ouverte);
        }
      }
    }, e))),
    el("div", { class: "msg-menu-actions" },
      el("button", { onclick: (ev) => { ev.stopPropagation(); fermerMenu(); repondreA(m); } }, "↩️ Répondre"),
      m.texte ? el("button", { onclick: (ev) => { ev.stopPropagation(); fermerMenu(); navigator.clipboard && navigator.clipboard.writeText(m.texte).then(() => toast("Copié")); } }, "📋 Copier") : null,
      mien ? el("button", { class: "b-danger", onclick: (ev) => {
        ev.stopPropagation(); fermerMenu();
        if (confirm("Supprimer ce message pour tout le monde ?")) {
          ecrire(fb.majMessage(ouverte, m.id, { supprime: true, texte: "", photo: fb.champSupprime(), audio: fb.champSupprime() }));
        }
      } }, "🗑️ Supprimer") : null)
  );
  node.after(menu);
  menu.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

const extraitDe = (m) => m.texte ? m.texte.slice(0, 80) : m.photo ? "📷 Photo" : m.audio ? "🎤 Message vocal" : "";

function repondreA(m) {
  reponse = { id: m.id, par: m.par, extrait: extraitDe(m) };
  vider(ui.reponse,
    el("div", {}, el("strong", {}, `Réponse à ${(ctx.membre(m.par) || {}).prenom || "?"}`), el("span", {}, reponse.extrait)),
    el("button", { class: "suppr-com", onclick: () => { reponse = null; ui.reponse.hidden = true; } }, "×"));
  ui.reponse.hidden = false;
  ui.texte.focus();
}

function voirPhoto(src) {
  vider(ctx.fenetre, el("img", { src, alt: "Photo" }), el("div", { class: "actions" }, el("button", { onclick: () => ctx.fenetre.close() }, "Fermer")));
  ctx.fenetre.showModal();
}

// ---------- Envoi ----------
let envoiRecent = false;
const lienConv = () => ctx.urlApp() + "#conv=" + ouverte;

async function envoyer(contenu) {
  const cid = ouverte;
  const prive = cid !== FAMILLE;
  const maintenant = Date.now();
  if (prive && !ctx.etat.convs[cid]) {
    if (!navigator.onLine) return toast("Connexion nécessaire pour démarrer une conversation privée.");
    try {
      await fb.majConv(cid, { type: "privee", membres: [moi(), autreDe(null, cid)].sort(), creeLe: maintenant });
    } catch (e) { console.error(e); return toast("Impossible de créer la conversation."); }
  }
  const msg = { par: moi(), le: maintenant, ...contenu };
  if (!msg.texte) delete msg.texte;
  if (reponse) { msg.reponseA = reponse; reponse = null; ui.reponse.hidden = true; }
  envoiRecent = true;
  ecrire(fb.envoyerMessage(cid, msg));
  const apercu = extraitDe(msg);
  ecrire(fb.majConv(cid, {
    ...(prive ? {} : { type: "famille" }),
    dernierMessage: { par: moi(), le: maintenant, apercu },
    lu: { [moi()]: maintenant },
    ecrit: { [moi()]: 0 }
  }));
  if (!arreterMessages) ecouterMessages();
  // Notifications
  const titre = prive ? `🔒 ${ctx.etat.moi.prenom}` : `💬 ${ctx.etat.moi.prenom} · Famille`;
  const dest = prive ? [autreDe(null, cid)] : membresCauserie().map((m) => m.id).filter((u) => u !== moi());
  dest.forEach((u) => ctx.notifierCanalPour(u, titre, apercu, ["speech_balloon"], ctx.urlApp() + "#conv=" + cid, cid));
}

// ---------- Message vocal ----------
async function demarrerVocal() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
    return toast("Les messages vocaux ne sont pas pris en charge sur ce téléphone.");
  }
  if (!navigator.onLine) return toast("Connexion nécessaire pour un message vocal.");
  let flux;
  try { flux = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return toast("Micro refusé : autorisez le micro pour cette application dans Chrome."); }
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  const type = types.find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const rec = new MediaRecorder(flux, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
  const morceaux = [];
  let annule = false;
  const debut = Date.now();
  rec.ondataavailable = (e) => e.data.size && morceaux.push(e.data);

  const chrono = el("span", { class: "chrono" }, "0:00");
  const barre = el("div", { class: "conv-saisie enregistrement" },
    el("button", { class: "b-rond b-clair", title: "Annuler", onclick: () => { annule = true; rec.stop(); } }, "✕"),
    el("div", { class: "rec" }, el("i", { class: "rec-point" }), " Enregistrement ", chrono, el("small", {}, ` / ${dureeTxt(VOCAL_MAX_S)}`)),
    el("button", { class: "b-rond", title: "Envoyer", onclick: () => rec.stop() }, "➤"));
  ui.saisie.replaceWith(barre);
  const tic = setInterval(() => {
    const s = (Date.now() - debut) / 1000;
    chrono.textContent = dureeTxt(s);
    if (s >= VOCAL_MAX_S) rec.stop();
  }, 250);

  rec.onstop = async () => {
    clearInterval(tic);
    flux.getTracks().forEach((t) => t.stop());
    barre.replaceWith(ui.saisie);
    if (annule) return;
    const duree = Math.min(VOCAL_MAX_S, (Date.now() - debut) / 1000);
    if (duree < 1) return toast("Message trop court.");
    const blob = new Blob(morceaux, { type: (type || "audio/webm").split(";")[0] });
    if (blob.size > 700 * 1024) return toast("Message vocal trop lourd.");
    const data = await blobEnBase64(blob);
    envoyer({ audio: { data, type: blob.type, duree: Math.round(duree) } });
  };
  rec.start(500);
}
