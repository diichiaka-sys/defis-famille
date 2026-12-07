// Encouragements : réactions et commentaires sur un défi ou un souvenir.
import * as fb from "./fb.js";
import { el, ecrire, avatar } from "./util.js";

export const REACTIONS = ["👏", "💪", "❤️", "🎉", "😂"];
let ctx; // { etat, membre(uid), notifier(uid, titre, msg, tags) }
const blocs = new Set();

export function initSocial(c) { ctx = c; }

// Appelé à chaque mise à jour des messages : rafraîchit les blocs ouverts dans une fenêtre.
export function rafraichirBlocs() {
  blocs.forEach((b) => { if (!b.racine.isConnected) blocs.delete(b); else b.maj(); });
}

const ilYa = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};

// cible : "defi:<id>" ou "souvenir:<id>" ; destinataires : uids à prévenir ; titre : pour la notification
export function blocSocial(cible, destinataires, titre, { ouvert = false } = {}) {
  const moi = ctx.etat.user.uid;
  const zoneReactions = el("div", { class: "reactions" });
  const zoneFil = el("div", { class: "fil" });
  const champ = el("input", { class: "champ-commentaire", maxlength: 300, placeholder: "Écrire un encouragement…" });
  const envoyer = () => {
    const t = champ.value.trim();
    if (!t) return;
    champ.value = "";
    ecrire(fb.ajouterDoc("messages", { cible, par: moi, texte: t, le: Date.now() }));
    destinataires.forEach((u) => ctx.notifier(u, `💬 ${ctx.etat.moi.prenom}`, `${t} (${titre})`, ["speech_balloon"]));
  };
  champ.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); envoyer(); } });
  const saisie = el("div", { class: "saisie-commentaire" }, champ, el("button", { class: "b-envoyer", onclick: envoyer, title: "Envoyer" }, "➤"));
  const bascule = el("button", { class: "lien-fil" });
  const corps = el("div", { class: "fil-corps" }, zoneFil, saisie);
  let estOuvert = ouvert || (ctx.etat.filsOuverts && ctx.etat.filsOuverts.has(cible));

  const maj = () => {
    const msgs = ctx.etat.messages.filter((m) => m.cible === cible);
    const reac = msgs.filter((m) => m.emoji);
    const coms = msgs.filter((m) => m.texte).sort((a, b) => a.le - b.le);

    zoneReactions.replaceChildren(...REACTIONS.map((e) => {
      const de = reac.filter((m) => m.emoji === e);
      const mien = de.find((m) => m.par === moi);
      const noms = de.map((m) => (ctx.membre(m.par) || {}).prenom).filter(Boolean).join(", ");
      return el("button", {
        class: "reaction" + (mien ? " actif" : ""), title: noms || "Réagir",
        onclick: () => {
          if (mien) ecrire(fb.supprimerDoc("messages", mien.id));
          else {
            ecrire(fb.ajouterDoc("messages", { cible, par: moi, emoji: e, le: Date.now() }));
            destinataires.forEach((u) => ctx.notifier(u, `${e} ${ctx.etat.moi.prenom}`, `réagit : ${titre}`, []));
          }
        }
      }, e, de.length ? el("small", {}, de.length) : null);
    }), bascule);

    bascule.textContent = coms.length ? `💬 ${coms.length}` : "💬";
    bascule.title = estOuvert ? "Masquer les commentaires" : "Commentaires";
    zoneFil.replaceChildren(...coms.map((m) => {
      const a = ctx.membre(m.par);
      return el("div", { class: "commentaire" },
        avatar(a, 26),
        el("div", { class: "bulle" },
          el("div", { class: "bulle-tete" }, el("strong", {}, (a || {}).prenom || "?"), el("small", {}, ilYa(m.le))),
          el("div", {}, m.texte)
        ),
        m.par === moi ? el("button", { class: "suppr-com", title: "Supprimer", onclick: () => ecrire(fb.supprimerDoc("messages", m.id)) }, "×") : null
      );
    }));
    corps.hidden = !estOuvert;
  };
  bascule.addEventListener("click", () => {
    estOuvert = !estOuvert;
    if (ctx.etat.filsOuverts) estOuvert ? ctx.etat.filsOuverts.add(cible) : ctx.etat.filsOuverts.delete(cible);
    maj();
    if (estOuvert) champ.focus();
  });

  const racine = el("div", { class: "social" }, zoneReactions, corps);
  const b = { racine, maj };
  blocs.add(b);
  maj();
  return racine;
}
