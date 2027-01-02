// Jeu des complices : deux joueurs répondent aux mêmes questions, chacun pour soi,
// et devinent les réponses de l'autre. Les réponses restent cachées jusqu'à ce
// que les deux aient terminé, puis elles sont révélées question par question.
import * as fb from "./fb.js";
import { el, vider, toast, ecrire, avatar, confettis, dateMs } from "./util.js";
import { QUESTIONS, THEMES } from "./questions-jeu.js";

let ctx;   // { etat, membre(uid), notifier(uid, titre, msg, tags, lien), urlApp(), rendre(), fenetre }
export function initJeu(c) { ctx = c; }

const TAILLES = [5, 8, 10];
const charges = new Map();     // id de réponse -> document de réponses
const enCours = new Set();

const moi = () => ctx.etat.user.uid;
const prenom = (uid) => (ctx.membre(uid) || {}).prenom || "?";
const autreDe = (p, uid = moi()) => p.joueurs.find((u) => u !== uid);
const idRep = (pid, uid) => `${pid}_${uid}`;
const lienJeu = (pid) => ctx.urlApp() + "#jeu=" + pid;
const texte = (q, repondant, p) => q.q.replace(/\{autre\}/g, prenom(autreDe(p, repondant)));
const texteNeutre = (q) => q.q.replace(/\{autre\}/g, "l'autre");
const theme = (q) => THEMES[q.theme] || { label: "Nos questions", icone: "✍️" };
const normal = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const melanger = (t) => { const a = [...t]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const lu = (cle, def) => { try { return JSON.parse(localStorage.getItem(cle)) ?? def; } catch { return def; } };
const garder = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* plein */ } };

// ---------- Écoute ----------
export function demarrerJeu() {
  const e = ctx.etat;
  e.jeux = [];
  e.questionsPerso = [];
  return [
    fb.ecouterJeux(moi(), (liste) => {
      e.jeux = liste.sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0));
      liste.forEach((p) => {
        const f = p.fini || {};
        if (f[moi()]) charger(idRep(p.id, moi()));
        if (f[moi()] && f[autreDe(p)]) charger(idRep(p.id, autreDe(p)));
        finaliserSiPret(p);
      });
      majVue();
    }, (err) => console.error(err)),
    fb.ecouterCollection("questionsJeu", (liste) => {
      e.questionsPerso = liste.sort((a, b) => (a.le || 0) - (b.le || 0));
      if (e.onglet === "jeu" && !e.jeuOuvert) ctx.rendre();
    }, (err) => console.error(err))
  ];
}

function majVue() {
  const o = ctx.etat.onglet;
  if (o === "jeu" || o === "defis") ctx.rendre();
  else ctx.majPastilles();
}

async function charger(id) {
  if (charges.has(id) || enCours.has(id)) return;
  enCours.add(id);
  try {
    const d = await fb.getDocument("reponsesJeu", id);
    if (d) {
      charges.set(id, d);
      const p = ctx.etat.jeux.find((x) => x.id === d.partie);
      if (p) finaliserSiPret(p);
      majVue();
    }
  } catch (err) {
    console.warn("Réponses pas encore lisibles", id, err.code || err);
  } finally {
    enCours.delete(id);
  }
}

const reponses = (p) => {
  const [a, b] = p.joueurs;
  const ra = charges.get(idRep(p.id, a)), rb = charges.get(idRep(p.id, b));
  return ra && rb ? { [a]: ra, [b]: rb } : null;
};

// ---------- Étape et score ----------
function etape(p) {
  const f = p.fini || {};
  if (!f[moi()]) return "jouer";
  if (!f[autreDe(p)]) return "attente";
  return p.resultat ? "termine" : "revelation";
}

// Liste des comparaisons : valeur 1 (juste), 0,5 (presque), 0 (faux) ou null (à juger)
function comparer(p, R, jug = p.jugements || {}) {
  const [A, B] = p.joueurs;
  const items = [];
  p.questions.forEach((q, i) => {
    if (q.t === "qui") {
      items.push({ i, q, type: "qui", val: R[A].moi[i] === R[B].moi[i] ? 1 : 0, pour: [A, B] });
    } else if (q.t === "nous") {
      const k = `q${i}_nous`;
      const auto = normal(R[A].moi[i]) === normal(R[B].moi[i]) ? 1 : null;
      items.push({ i, q, type: "nous", cle: k, val: jug[k] ?? auto, pour: [A, B] });
    } else {
      [[A, B], [B, A]].forEach(([cible, devineur]) => {
        const rep = R[cible].moi[i], dev = R[devineur].devine[i];
        const k = `q${i}_${cible}`;
        let val;
        if (q.t === "choix") val = rep === dev ? 1 : 0;
        else val = jug[k] ?? (normal(rep) === normal(dev) ? 1 : null);
        items.push({ i, q, type: q.t, cle: k, cible, devineur, rep, dev, val, pour: [devineur] });
      });
    }
  });
  return items;
}

function bilan(p, items) {
  const points = Object.fromEntries(p.joueurs.map((u) => [u, 0]));
  let justes = 0;
  items.forEach((it) => { justes += it.val || 0; it.pour.forEach((u) => (points[u] += it.val || 0)); });
  return { justes, total: items.length, pct: items.length ? Math.round((justes / items.length) * 100) : 0, points };
}

function finaliserSiPret(p, notifier = false) {
  if (p.resultat) return false;
  const R = reponses(p);
  if (!R) return false;
  const items = comparer(p, R);
  if (items.some((it) => it.val === null)) return false;
  const res = bilan(p, items);
  p.resultat = res;
  ecrire(fb.majDoc("jeux", p.id, { resultat: res, statut: "termine", termineLe: Date.now() }));
  if (notifier) ctx.notifier(autreDe(p), "💞 Jeu des complices", `Résultat de la manche : ${res.pct} % de complicité.`, [], lienJeu(p.id));
  return true;
}

const aDecouvrir = (p) => {
  const e = etape(p);
  if (e === "revelation") {
    const R = reponses(p);
    const vus = lu(`jeuRevele_${p.id}_${moi()}`, 0);
    if (vus < p.questions.length) return true;
    return !!R && aJuger(comparer(p, R)).length > 0;
  }
  return e === "termine" && !(p.vu || {})[moi()];
};

export const nbJeuAFaire = () => (ctx.etat.jeux || []).filter((p) => etape(p) === "jouer" || aDecouvrir(p)).length;

// ---------- Carte sur l'accueil ----------
export function blocAccueilJeu() {
  const jeux = (ctx.etat.jeux || []);
  const aJouer = jeux.filter((p) => etape(p) === "jouer");
  const aVoir = jeux.filter(aDecouvrir);
  if (!aJouer.length && !aVoir.length) return null;
  const p = aJouer[0] || aVoir[0];
  const msg = aJouer.length
    ? `${prenom(p.creePar === moi() ? autreDe(p) : p.creePar)} t'attend pour une manche de ${p.questions.length} questions.`
    : `Les réponses de ta manche avec ${prenom(autreDe(p))} sont prêtes.`;
  return el("div", { class: "carte carte-jeu-accueil" },
    el("h3", {}, "💞 Jeu des complices"),
    el("p", { style: "margin:0" }, msg),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => ouvrirJeu(p.id) }, aJouer.length ? "Jouer" : "Découvrir"))
  );
}

export function ouvrirJeu(pid) {
  ctx.etat.onglet = "jeu";
  ctx.etat.jeuOuvert = pid;
  const f = document.querySelector("form#form-jeu");
  if (f) f.remove();
  ctx.rendre();
  window.scrollTo(0, 0);
}

function fermerJeu() {
  ctx.etat.jeuOuvert = null;
  const f = document.querySelector("form#form-jeu");
  if (f) f.remove();
  ctx.rendre();
  window.scrollTo(0, 0);
}

// ---------- Vue principale ----------
export function vueJeu() {
  const e = ctx.etat;
  if (e.jeuOuvert) {
    const p = (e.jeux || []).find((x) => x.id === e.jeuOuvert);
    if (p) return vuePartie(p);
    e.jeuOuvert = null;
  }
  const jeux = e.jeux || [];
  const aJouer = jeux.filter((p) => etape(p) === "jouer");
  const aVoir = jeux.filter((p) => etape(p) !== "jouer" && aDecouvrir(p));
  const attente = jeux.filter((p) => etape(p) === "attente");
  const termines = jeux.filter((p) => etape(p) === "termine" && !aVoir.includes(p));

  const section = (titre, liste) => liste.length ? [el("h2", {}, `${titre} (${liste.length})`), liste.map(lignePartie)] : null;

  return el("div", {},
    el("div", { class: "carte intro-jeu" },
      el("h3", {}, "💞 Jeu des complices"),
      el("p", { class: "desc" }, "Chacun répond aux mêmes questions de son côté : pour soi, et en devinant ce que l'autre va répondre. Les réponses restent cachées jusqu'à ce que les deux aient fini, puis on les découvre une par une."),
      el("div", { class: "actions" },
        el("button", { class: "b-principal", onclick: fenetreNouvellePartie }, "Nouvelle manche"),
        el("button", { onclick: fenetreQuestions }, "✍️ Nos questions"))
    ),
    !jeux.length ? el("p", { class: "vide" }, "Aucune manche pour le moment. Lancez la première !") : null,
    section("À toi de jouer", aJouer),
    section("Résultats à découvrir", aVoir),
    section("En attente de l'autre joueur", attente),
    blocComplicite(jeux.filter((p) => p.resultat)),
    termines.length ? el("details", {},
      el("summary", {}, `Manches terminées (${termines.length})`),
      termines.map(lignePartie)) : null
  );
}

function lignePartie(p) {
  const autre = autreDe(p);
  const et = etape(p);
  const etat = {
    jouer: "À toi de répondre",
    attente: `En attente de ${prenom(autre)}`,
    revelation: "Réponses à découvrir",
    termine: p.resultat ? `${p.resultat.pct} % de complicité` : "Terminée"
  }[et];
  return el("button", { class: "carte ligne-partie" + (et === "jouer" || aDecouvrir(p) ? " a-faire" : ""), onclick: () => ouvrirJeu(p.id) },
    avatar(ctx.membre(autre) || { prenom: "?" }, 42),
    el("span", { class: "ligne-partie-texte" },
      el("strong", {}, `Avec ${prenom(autre)}`),
      el("small", {}, `${p.questions.length} questions · ${dateMs(p.creeLe)}`),
      el("span", { class: "etat-partie" }, etat))
  );
}

function blocComplicite(finies) {
  if (!finies.length) return null;
  const parAutre = {};
  finies.forEach((p) => (parAutre[autreDe(p)] = parAutre[autreDe(p)] || []).push(p));
  return [
    el("h2", {}, "Notre complicité"),
    Object.entries(parAutre).map(([autre, liste]) => {
      const moy = Math.round(liste.reduce((s, p) => s + p.resultat.pct, 0) / liste.length);
      const meilleur = Math.max(...liste.map((p) => p.resultat.pct));
      const pts = (u) => liste.reduce((s, p) => s + ((p.resultat.points || {})[u] || 0), 0);
      return el("div", { class: "carte" },
        el("div", { class: "score-tete" },
          el("span", { class: "score-nom" }, avatar(ctx.membre(autre) || {}, 36), `Avec ${prenom(autre)}`),
          el("span", { class: "score-points" }, `${moy} %`)),
        el("div", { class: "barre" }, el("div", { style: `width:${moy}%` })),
        el("div", { class: "infos" },
          el("span", {}, "Manches : ", el("b", {}, liste.length)),
          el("span", {}, "Meilleure : ", el("b", {}, `${meilleur} %`)),
          el("span", {}, "Bonnes réponses : ", el("b", {}, `${prenom(moi())} ${fmt(pts(moi()))} · ${prenom(autre)} ${fmt(pts(autre))}`)))
      );
    })
  ];
}
const fmt = (n) => String(Math.round(n * 10) / 10).replace(".", ",");

// ---------- Une manche ----------
function vuePartie(p) {
  const et = etape(p);
  const autre = autreDe(p);
  const retour = el("button", { class: "b-retour", onclick: fermerJeu }, "← Toutes les manches");
  const supprimer = (p.creePar === moi() && et !== "termine")
    ? el("button", { class: "b-danger b-petit", onclick: () => fenetreSupprimer(p) }, "Supprimer cette manche") : null;

  if (et === "jouer") return el("div", {}, retour, formulaireJeu(p), supprimer);
  if (et === "attente") {
    return el("div", {}, retour,
      el("div", { class: "vide-illustre" },
        el("div", { class: "vide-icone" }, "⏳"),
        el("h3", {}, "Réponses envoyées"),
        el("p", {}, `${prenom(autre)} n'a pas encore fini. Vous serez prévenu(e) dès que les résultats seront prêts.`),
        el("div", { class: "actions", style: "justify-content:center" },
          el("button", { onclick: () => {
            ctx.notifier(autre, "💞 Jeu des complices", `${prenom(moi())} attend tes réponses pour découvrir les résultats.`, [], lienJeu(p.id));
            toast("Rappel envoyé");
          } }, "🔔 Lui rappeler"))),
      supprimer);
  }
  return el("div", {}, retour, vueRevelation(p), supprimer);
}

// ---------- Répondre ----------
function formulaireJeu(p) {
  const cle = `jeuBrouillon_${p.id}_${moi()}`;
  const br = lu(cle, { moi: {}, devine: {} });
  const autre = autreDe(p);
  const n = p.questions.length;
  const compteur = el("span", {});
  const complete = (q, i) => br.moi[i] !== undefined && br.moi[i] !== ""
    && (q.t === "qui" || q.t === "nous" || (br.devine[i] !== undefined && br.devine[i] !== ""));
  const majCompteur = () => (compteur.textContent = `${p.questions.filter(complete).length}/${n}`);

  const options = (liste, champ, i) => {
    const zone = el("div", { class: "options" });
    const dessiner = () => vider(zone, liste.map(([val, txt]) => el("button", {
      type: "button",
      class: "option" + (br[champ][i] === val ? " choisi" : ""),
      onclick: () => { br[champ][i] = val; garder(cle, br); dessiner(); majCompteur(); }
    }, txt)));
    dessiner();
    return zone;
  };
  const saisie = (champ, i, ph) => el("input", {
    type: "text", maxlength: "120", placeholder: ph, value: br[champ][i] || "",
    oninput: (ev) => { br[champ][i] = ev.target.value.trim(); garder(cle, br); majCompteur(); }
  });

  const cartes = p.questions.map((q, i) => {
    const th = theme(q);
    const corps = [];
    if (q.t === "qui") {
      corps.push(options([[moi(), `Moi (${prenom(moi())})`], [autre, prenom(autre)]], "moi", i));
    } else if (q.t === "nous") {
      corps.push(el("label", {}, "Ta réponse"), saisie("moi", i, "Votre souvenir commun…"),
        el("small", { class: "aide" }, `${prenom(autre)} répond aussi : un point si vos réponses concordent.`));
    } else if (q.t === "choix") {
      const o = q.o.map((x) => [x, x.replace(/\{autre\}/g, prenom(autre))]);
      corps.push(el("label", {}, "Ta réponse"), options(o, "moi", i),
        el("label", {}, `Selon toi, ${prenom(autre)} répondra :`), options(o, "devine", i));
    } else {
      corps.push(el("label", {}, "Ta réponse"), saisie("moi", i, "Ta réponse…"),
        el("label", {}, `Selon toi, ${prenom(autre)} répondra :`), saisie("devine", i, `La réponse de ${prenom(autre)}…`));
    }
    return el("div", { class: "carte jeu-q" },
      el("div", { class: "carte-haut" }, el("span", {}, `${i + 1}/${n}`), el("span", {}, `${th.icone} ${th.label}`)),
      el("h3", {}, texte(q, moi(), p)),
      corps);
  });

  const form = el("form", { id: "form-jeu", onsubmit: (ev) => {
    ev.preventDefault();
    const manque = p.questions.findIndex((q, i) => !complete(q, i));
    if (manque >= 0) {
      toast(`Il manque une réponse à la question ${manque + 1}.`);
      cartes[manque].scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    confirmerEnvoi(p, br, form);
  } },
    el("p", { class: "aide" }, `Manche avec ${prenom(autre)}. Vos réponses sont enregistrées sur ce téléphone au fur et à mesure ; ${prenom(autre)} ne les verra qu'après avoir répondu.`),
    cartes,
    el("div", { class: "barre-envoi" },
      el("button", { class: "b-principal b-large", type: "submit" }, "Envoyer mes réponses (", compteur, ")"))
  );
  majCompteur();
  return form;
}

function confirmerEnvoi(p, br, form) {
  const f = ctx.fenetre;
  vider(f,
    el("h3", {}, "Envoyer vos réponses ?"),
    el("p", {}, "Une fois envoyées, elles ne pourront plus être modifiées."),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => { f.close(); envoyer(p, br, form); } }, "Envoyer"),
      el("button", { onclick: () => f.close() }, "Relire"))
  );
  f.showModal();
}

function envoyer(p, br, form) {
  const autre = autreDe(p);
  const doc = { partie: p.id, par: moi(), moi: br.moi, devine: br.devine, fini: true, le: Date.now() };
  charges.set(idRep(p.id, moi()), doc);
  // Les réponses d'abord, puis le drapeau « fini » : l'ordre des écritures est conservé, même hors ligne.
  ecrire(fb.setDocument("reponsesJeu", idRep(p.id, moi()), doc));
  ecrire(fb.majDoc("jeux", p.id, { [`fini.${moi()}`]: true, modifieLe: Date.now() }), "Réponses envoyées");
  // Mettre à jour aussi la copie courante de la manche (la liste a pu être rechargée entre-temps)
  [p, ...(ctx.etat.jeux || []).filter((x) => x.id === p.id)].forEach((x) => (x.fini = { ...(x.fini || {}), [moi()]: true }));
  localStorage.removeItem(`jeuBrouillon_${p.id}_${moi()}`);
  if ((p.fini || {})[autre]) {
    charger(idRep(p.id, autre));
    ctx.notifier(autre, "💞 Résultats disponibles", `${prenom(moi())} a répondu. Découvrez ensemble votre score de complicité !`, [], lienJeu(p.id));
  } else {
    ctx.notifier(autre, "💞 À toi de jouer", `${prenom(moi())} a répondu à la manche. Réponds à ton tour pour découvrir les résultats.`, [], lienJeu(p.id));
  }
  form.remove();
  ctx.rendre();
  window.scrollTo(0, 0);
}

// ---------- Révélation ----------
function vueRevelation(p) {
  const R = reponses(p);
  if (!R) {
    p.joueurs.forEach((u) => charger(idRep(p.id, u)));
    return el("p", { class: "chargement" }, navigator.onLine ? "Chargement des réponses…" : "Connexion nécessaire pour découvrir les réponses.");
  }
  const items = comparer(p, R);
  const n = p.questions.length;
  const cleVus = `jeuRevele_${p.id}_${moi()}`;
  let vus = Math.min(lu(cleVus, p.resultat && (p.vu || {})[moi()] ? n : 0), n);
  const autre = autreDe(p);

  const reveler = (jusqua) => {
    const avant = vus;
    vus = Math.min(jusqua, n);
    garder(cleVus, vus);
    const nouveaux = items.filter((it) => it.i >= avant && it.i < vus);
    if (nouveaux.some((it) => it.val === 1)) confettis();
    ctx.rendre();
    ctx.majPastilles();
    setTimeout(() => {
      const c = document.querySelectorAll(".resultat-q");
      if (c[vus - 1]) c[vus - 1].scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  };

  const enAttente = items.filter((it) => it.val === null);
  if (vus >= n && p.resultat && !(p.vu || {})[moi()]) {
    p.vu = { ...(p.vu || {}), [moi()]: true };
    ecrire(fb.majDoc("jeux", p.id, { [`vu.${moi()}`]: true }));
  }

  return el("div", {},
    el("h2", {}, `Manche avec ${prenom(autre)}`),
    p.questions.slice(0, vus).map((q, i) => carteResultat(p, q, i, items.filter((it) => it.i === i))),
    vus < n ? el("div", { class: "actions revelation" },
      el("button", { class: "b-principal b-large", onclick: () => reveler(vus + 1) }, vus ? `Question suivante (${vus + 1}/${n}) ▶` : "Révéler la première réponse ▶"),
      el("button", { onclick: () => reveler(n) }, "Tout révéler")) : null,
    vus >= n ? (enAttente.length ? el("div", { class: "carte" },
      el("p", { style: "margin:0" }, aJuger(enAttente).length
        ? `⚖️ Il vous reste ${aJuger(enAttente).length} réponse(s) à juger avant le score final.`
        : `⏳ ${prenom(autre)} doit encore juger ${enAttente.length} réponse(s) avant le score final.`),
      el("small", { class: "aide" }, "Pour les réponses libres, c'est la personne concernée qui dit si la supposition est juste.")) : carteScore(p)) : null
  );
}

const aJuger = (items) => items.filter((it) => it.val === null && (it.type === "nous" || it.cible === moi()));

function boutonsJugement(p, it) {
  const juger = (v) => {
    const jug = { ...(p.jugements || {}), [it.cle]: v };
    p.jugements = jug;
    ecrire(fb.majDoc("jeux", p.id, { [`jugements.${it.cle}`]: v }));
    if (v === 1) confettis();
    if (!finaliserSiPret(p, true)) ctx.rendre();
  };
  return el("div", { class: "jugement" },
    el("button", { class: "ok", onclick: () => juger(1) }, "✓ Juste"),
    el("button", { onclick: () => juger(0.5) }, "≈ Presque"),
    el("button", { class: "ko", onclick: () => juger(0) }, "✗ Faux"));
}

const marque = (v) => v === null ? el("span", { class: "marque attente" }, "?")
  : el("span", { class: "marque " + (v === 1 ? "juste" : v === 0.5 ? "presque" : "faux") }, v === 1 ? "✓" : v === 0.5 ? "≈" : "✗");

function carteResultat(p, q, i, its) {
  const th = theme(q);
  const [A, B] = p.joueurs;
  const R = reponses(p);
  const lignes = [];
  if (q.t === "qui") {
    const it = its[0];
    lignes.push(el("div", { class: "ligne-res" },
      el("span", {}, `${prenom(A)} a désigné `, el("b", {}, prenom(R[A].moi[i])), el("br"), `${prenom(B)} a désigné `, el("b", {}, prenom(R[B].moi[i]))),
      marque(it.val)));
  } else if (q.t === "nous") {
    const it = its[0];
    lignes.push(el("div", { class: "ligne-res" },
      el("span", {}, `${prenom(A)} : « ${R[A].moi[i]} »`, el("br"), `${prenom(B)} : « ${R[B].moi[i]} »`), marque(it.val)));
    if (it.val === null) lignes.push(el("small", { class: "aide" }, "Les deux réponses disent-elles la même chose ?"), boutonsJugement(p, it));
  } else {
    its.forEach((it) => {
      lignes.push(el("div", { class: "ligne-res" },
        el("span", {}, `${prenom(it.cible)} : `, el("b", {}, `« ${String(it.rep).replace(/\{autre\}/g, prenom(it.devineur))} »`), el("br"),
          el("small", {}, `${prenom(it.devineur)} pensait : « ${String(it.dev).replace(/\{autre\}/g, prenom(it.devineur))} »`)),
        marque(it.val)));
      if (it.val === null) {
        lignes.push(it.cible === moi() ? boutonsJugement(p, it)
          : el("small", { class: "aide" }, `En attente de l'avis de ${prenom(it.cible)}.`));
      }
    });
  }
  return el("div", { class: "carte resultat-q" },
    el("div", { class: "carte-haut" }, el("span", {}, `${i + 1}/${p.questions.length}`), el("span", {}, `${th.icone} ${th.label}`)),
    el("h3", {}, texteNeutre(q)),
    lignes);
}

function carteScore(p) {
  const r = p.resultat || bilan(p, comparer(p, reponses(p)));
  const mot = r.pct >= 80 ? "Âmes sœurs 💞" : r.pct >= 60 ? "Très complices 😍" : r.pct >= 40 ? "Encore des choses à découvrir 🙂" : "Il est temps de causer un peu plus 😄";
  return el("div", { class: "carte carte-score-jeu" },
    el("div", { class: "score-jeu" }, `${r.pct} %`),
    el("h3", {}, mot),
    el("p", {}, `${fmt(r.justes)} bonne(s) réponse(s) sur ${r.total}.`),
    el("div", { class: "infos", style: "justify-content:center" },
      p.joueurs.map((u) => el("span", {}, `${prenom(u)} : `, el("b", {}, fmt(r.points[u] || 0))))),
    el("div", { class: "actions", style: "justify-content:center" },
      el("button", { class: "b-principal", onclick: fenetreNouvellePartie }, "Nouvelle manche"))
  );
}

function fenetreSupprimer(p) {
  const f = ctx.fenetre;
  vider(f,
    el("h3", {}, "Supprimer cette manche ?"),
    el("p", {}, "Les réponses déjà données seront perdues."),
    el("div", { class: "actions" },
      el("button", { class: "b-danger", onclick: () => {
        f.close();
        if ((p.fini || {})[moi()]) ecrire(fb.supprimerDoc("reponsesJeu", idRep(p.id, moi())));
        ecrire(fb.supprimerDoc("jeux", p.id), "Manche supprimée");
        localStorage.removeItem(`jeuBrouillon_${p.id}_${moi()}`);
        ctx.etat.jeux = ctx.etat.jeux.filter((x) => x.id !== p.id);
        fermerJeu();
      } }, "Supprimer"),
      el("button", { onclick: () => f.close() }, "Annuler"))
  );
  f.showModal();
}

// ---------- Nouvelle manche ----------
const joueursPossibles = () => ctx.etat.membres.filter((m) => !m.gere && m.id !== moi());

function fenetreNouvellePartie() {
  const f = ctx.fenetre;
  const possibles = joueursPossibles();
  if (!possibles.length) {
    vider(f, el("h3", {}, "Nouvelle manche"), el("p", {}, "Il faut un autre membre avec son propre compte pour jouer."),
      el("div", { class: "actions" }, el("button", { onclick: () => f.close() }, "Fermer")));
    return f.showModal();
  }
  let autre = possibles[0].id;
  let taille = 8;
  const themes = new Set(Object.keys(THEMES));
  const zoneJoueur = el("div", { class: "filtre", style: "flex-wrap:wrap" });
  const zoneTaille = el("div", { class: "filtre" });
  const zoneThemes = el("div", { class: "themes-jeu" });
  const dessiner = () => {
    vider(zoneJoueur, possibles.map((m) => el("button", { type: "button", class: autre === m.id ? "actif" : "", onclick: () => { autre = m.id; dessiner(); } }, avatar(m, 22), " ", m.prenom)));
    vider(zoneTaille, TAILLES.map((t) => el("button", { type: "button", class: taille === t ? "actif" : "", onclick: () => { taille = t; dessiner(); } }, `${t} questions`)));
    vider(zoneThemes, Object.entries(THEMES).map(([k, t]) => el("label", { class: "case" },
      el("input", { type: "checkbox", checked: themes.has(k), onchange: (ev) => { ev.target.checked ? themes.add(k) : themes.delete(k); } }),
      ` ${t.icone} ${t.label}`)));
  };
  dessiner();
  vider(f,
    el("h3", {}, "💞 Nouvelle manche"),
    el("label", {}, "Jouer avec"), zoneJoueur,
    el("label", {}, "Longueur"), zoneTaille,
    el("label", {}, "Thèmes"), zoneThemes,
    el("small", { class: "aide" }, "« Notre couple » contient les questions plus personnelles. Vos propres questions sont ajoutées au tirage."),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        if (!themes.size) return toast("Choisissez au moins un thème.");
        const pid = lancer(autre, taille, themes);
        f.close();
        if (pid) ouvrirJeu(pid);
      } }, "Lancer la manche"),
      el("button", { onclick: () => f.close() }, "Annuler"))
  );
  f.showModal();
}

function tirer(autre, taille, themes) {
  const perso = (ctx.etat.questionsPerso || []).map((x) => ({ id: "p_" + x.id, theme: "perso", t: x.t, q: x.q, ...(x.o ? { o: x.o } : {}) }));
  const pool = [...QUESTIONS.filter((q) => themes.has(q.theme)), ...perso];
  const deja = new Set((ctx.etat.jeux || []).filter((p) => p.joueurs.includes(autre)).flatMap((p) => p.questions.map((q) => q.id)));
  const neuves = pool.filter((q) => !deja.has(q.id));
  // Questions jamais posées à ce duo d'abord, puis les autres si la banque est épuisée
  const ordre = [...melanger(neuves), ...melanger(pool.filter((q) => deja.has(q.id)))];
  const maxQui = Math.ceil(taille * 0.35);
  const choisies = [];
  let nbQui = 0;
  for (const q of ordre) {
    if (choisies.length >= taille) break;
    const estQui = q.t === "qui" || q.t === "nous";
    if (estQui && nbQui >= maxQui) continue;
    if (estQui) nbQui++;
    choisies.push(q);
  }
  for (const q of ordre) { if (choisies.length >= taille) break; if (!choisies.includes(q)) choisies.push(q); }
  return melanger(choisies);
}

function lancer(autre, taille, themes) {
  const questions = tirer(autre, taille, themes);
  if (questions.length < 3) { toast("Pas assez de questions dans ces thèmes."); return null; }
  const pid = fb.nouvelId("jeux");
  const p = { joueurs: [moi(), autre], creePar: moi(), creeLe: Date.now(), questions, fini: {}, jugements: {}, vu: {}, statut: "en_cours" };
  ecrire(fb.setDocument("jeux", pid, p), "Manche lancée");
  ctx.etat.jeux = [{ id: pid, ...p }, ...(ctx.etat.jeux || [])];
  ctx.notifier(autre, "💞 Jeu des complices", `${prenom(moi())} te propose une manche de ${questions.length} questions.`, [], lienJeu(pid));
  return pid;
}

// ---------- Questions de la famille ----------
function fenetreQuestions() {
  const f = ctx.fenetre;
  const liste = el("div", {});
  const dessinerListe = () => {
    const qs = ctx.etat.questionsPerso || [];
    vider(liste, qs.length ? qs.map((x) => el("div", { class: "ligne-question" },
      el("span", {}, x.q, el("br"), el("small", { class: "aide" }, `${{ libre: "Réponse libre", choix: "Choix", qui: "Qui de nous deux", nous: "Souvenir commun" }[x.t]} · par ${prenom(x.par)}`)),
      x.par === moi() ? el("button", { class: "b-petit", onclick: () => { ecrire(fb.supprimerDoc("questionsJeu", x.id)); ctx.etat.questionsPerso = qs.filter((y) => y.id !== x.id); dessinerListe(); } }, "Retirer") : null
    )) : el("p", { class: "vide" }, "Aucune question ajoutée pour le moment."));
  };
  dessinerListe();
  const type = el("select", {},
    el("option", { value: "libre" }, "Réponse libre (chacun répond et devine)"),
    el("option", { value: "choix" }, "Choix parmi des réponses"),
    el("option", { value: "qui" }, "Qui de nous deux…"),
    el("option", { value: "nous" }, "Souvenir commun"));
  const q = el("input", { type: "text", maxlength: "120", placeholder: "Ex. : Ton plus beau cadeau reçu ?" });
  const opts = el("input", { type: "text", maxlength: "160", placeholder: "Réponses séparées par des virgules" });
  const zoneOpts = el("div", { hidden: true }, el("label", {}, "Réponses possibles"), opts);
  type.addEventListener("change", () => (zoneOpts.hidden = type.value !== "choix"));
  vider(f,
    el("h3", {}, "✍️ Nos questions"),
    liste,
    el("h3", { style: "margin-top:14px" }, "Ajouter une question"),
    el("label", {}, "Type"), type,
    el("label", {}, "Question"), q,
    zoneOpts,
    el("small", { class: "aide" }, "Écrivez {autre} pour insérer le prénom de l'autre joueur, par exemple : « Ce que tu admires chez {autre} ? »."),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        const txt = q.value.trim();
        if (txt.length < 5) return toast("Écrivez la question.");
        const data = { q: txt, t: type.value, par: moi(), le: Date.now() };
        if (type.value === "choix") {
          const o = opts.value.split(",").map((s) => s.trim()).filter(Boolean);
          if (o.length < 2) return toast("Indiquez au moins deux réponses possibles.");
          data.o = o.slice(0, 6);
        }
        const id = fb.nouvelId("questionsJeu");
        ecrire(fb.setDocument("questionsJeu", id, data), "Question ajoutée");
        ctx.etat.questionsPerso = [...(ctx.etat.questionsPerso || []), { id, ...data }];
        q.value = ""; opts.value = "";
        dessinerListe();
      } }, "Ajouter"),
      el("button", { onclick: () => f.close() }, "Fermer"))
  );
  f.showModal();
}
