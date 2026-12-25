// Budget du ménage : saisie, prévisions, objectifs d'épargne et vacances.
// Réservé à l'administrateur et à la personne qu'il choisit (voir firestore.rules).
import * as fb from "./fb.js";
import { el, ecrire, vider, toast, aujourdhui, dateFr } from "./util.js";

// ---------- Référentiels ----------
// Les identifiants sont enregistrés dans la base : ne pas les modifier.
export const CATS = [
  ["salaire", "revenu", "💼", "Salaire"],
  ["primes", "revenu", "🧾", "Primes et per diem"],
  ["commerce", "revenu", "🏪", "Commerce ou activité"],
  ["autres_revenus", "revenu", "➕", "Autres revenus"],
  ["nourriture", "depense", "🍚", "Nourriture (riz, huile, céréales)"],
  ["condiments", "depense", "🧺", "Condiments et marché"],
  ["loyer", "depense", "🏠", "Loyer"],
  ["electricite", "depense", "💡", "Électricité"],
  ["eau", "depense", "💧", "Eau"],
  ["gaz", "depense", "🔥", "Gaz et charbon"],
  ["telephone", "depense", "📱", "Téléphone et internet"],
  ["transport", "depense", "⛽", "Carburant et transport"],
  ["entretien", "depense", "🔧", "Entretien moto ou voiture"],
  ["ecole", "depense", "🎒", "École et fournitures"],
  ["sante", "depense", "💊", "Santé et pharmacie"],
  ["habillement", "depense", "👗", "Habillement"],
  ["aide_menagere", "depense", "🧹", "Aide ménagère"],
  ["equipement", "depense", "🛋️", "Équipement de la maison"],
  ["famille", "depense", "🤝", "Aide à la famille"],
  ["ceremonies", "depense", "💒", "Cérémonies (mariages, baptêmes)"],
  ["fetes", "depense", "🎉", "Fêtes (Ramadan, Tabaski)"],
  ["cotisations", "depense", "👥", "Cotisations (famille, grin)"],
  ["loisirs", "depense", "⚽", "Loisirs"],
  ["dettes", "depense", "📉", "Remboursement de dettes"],
  ["autres_depenses", "depense", "📦", "Autres dépenses"],
  ["tontine", "epargne", "🔄", "Tontine"],
  ["securite", "epargne", "🛟", "Épargne de sécurité"],
  ["vacances", "epargne", "🏖️", "Épargne vacances"],
  ["projets", "epargne", "🏗️", "Épargne pour projets"]
].map(([id, type, icone, nom]) => ({ id, type, icone, nom }));
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
const TYPES = [["depense", "Dépense"], ["revenu", "Revenu"], ["epargne", "Épargne"]];
const TITRES = { revenu: "Revenus", depense: "Dépenses", epargne: "Épargne" };
const PAIEMENTS = ["Espèces", "Mobile money", "Banque"];
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const MOIS_A = ["Janv.", "Févr.", "Mars", "Avril", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const MOIS_C = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

const POSTES = [
  ["trajet", "Transport aller-retour", "par personne", (v) => v.personnes],
  ["surplace", "Transport sur place", "par jour", (v) => v.jours],
  ["hebergement", "Hébergement", "par nuit", (v) => Math.max(0, v.jours - 1)],
  ["repas", "Repas", "par personne et par jour", (v) => v.personnes * v.jours],
  ["loisirs", "Loisirs et visites", "par personne", (v) => v.personnes],
  ["cadeaux", "Cadeaux et achats", "forfait", () => 1],
  ["sante", "Santé et pharmacie", "forfait", () => 1]
].map(([id, nom, base, quantite]) => ({ id, nom, base, quantite }));

const OPS = "budget/commun/operations";
const REGLAGES = "budget/commun/reglages";

// ---------- État ----------
let ctx; // { etat, fenetre, estAdmin, rendre, majNav }
const vide = () => ({ membres: [], ops: [], reglages: {}, erreur: false, ecoute: [], vue: "mois", mois: aujourdhui().slice(0, 7) });
let B = vide();

export function initBudget(c) { ctx = c; }
const moi = () => ctx.etat.user.uid;
export const budgetVisible = () => !!ctx.etat.user && (ctx.estAdmin() || B.membres.includes(moi()));

function arreterDonnees() {
  B.ecoute.forEach((f) => f());
  B.ecoute = [];
  B.ops = [];
  B.reglages = {};
}
function suivreDonnees() {
  if (B.ecoute.length) return;
  const erreur = (e) => { console.error(e); B.erreur = true; rafraichir(); };
  B.ecoute = [
    fb.ecouterCollection(OPS, (l) => { B.ops = l; B.erreur = false; rafraichir(); }, erreur),
    fb.ecouterCollection(REGLAGES, (l) => {
      B.reglages = Object.fromEntries(l.map((r) => [r.id, r]));
      rafraichir();
    }, erreur)
  ];
}
const rafraichir = () => { if (ctx.etat.onglet === "budget") ctx.rendre(); };

// À appeler à la connexion ; renvoie les fonctions de désabonnement.
export function demarrerBudget() {
  B = vide();
  const appliquer = () => {
    if (budgetVisible()) suivreDonnees(); else arreterDonnees();
    ctx.majNav();
  };
  const f = fb.ecouterCollection("budgetAcces", (l) => {
    B.membres = (l.find((x) => x.id === "general") || {}).membres || [];
    appliquer();
    rafraichir();
  }, (e) => { console.error(e); B.membres = []; appliquer(); });
  return [f, arreterDonnees];
}

// ---------- Calculs ----------
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
export const fcfa = (n) => nf.format(Math.round(n || 0)).replace(/[\u202f\u00a0]/g, "\u00a0");
// « 25 000 », « 25.000 » et « 25000,00 » donnent 25000 (le FCFA n'a pas de centimes).
export function lireMontant(t) {
  const s = String(t || "").replace(/[\s\u00a0\u202f]/g, "").replace(/[.,]\d{1,2}$/, "").replace(/[^\d]/g, "");
  return s ? Number(s) : 0;
}
const somme = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
const decalerMois = (m, n) => {
  const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
const ecartMois = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const nomMois = (m) => `${MOIS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const typeDe = (o) => (CAT[o.cat] || {}).type;
const opsDe = (prefixe) => B.ops.filter((o) => (o.date || "").startsWith(prefixe));

const plan = (annee) => B.reglages[`plan-${annee}`] || {};
// Sans prévisions pour l'année, celles de l'année précédente servent de base.
function habituel(annee) {
  return plan(annee).base || plan(Number(annee) - 1).base || {};
}
function prevu(m, cat) {
  const a = m.slice(0, 4);
  const special = ((plan(a).mois || {})[m.slice(5)] || {})[cat];
  return special === undefined || special === null ? habituel(a)[cat] || 0 : special;
}
const prevuType = (m, type) => somme(CATS.filter((c) => c.type === type), (c) => prevu(m, c.id));

export function calculVacances(ref = aujourdhui()) {
  const v = { destination: "", depart: "", jours: 15, personnes: 0, deja: 0, imprevus: 10, prix: {}, depense: {}, ...(B.reglages.vacances || {}) };
  const lignes = POSTES.map((p) => ({ ...p, prevu: p.quantite(v) * ((v.prix || {})[p.id] || 0), depense: (v.depense || {})[p.id] || 0 }));
  lignes.push({ id: "imprevus", nom: "Imprévus", base: `${v.imprevus} % du total`, prevu: Math.round(somme(lignes, (l) => l.prevu) * v.imprevus / 100), depense: (v.depense || {}).imprevus || 0 });
  const total = somme(lignes, (l) => l.prevu);
  const epargne = v.deja + somme(B.ops.filter((o) => o.cat === "vacances"), (o) => o.montant);
  const reste = Math.max(0, total - epargne);
  const mois = v.depart && v.depart >= ref ? Math.max(1, ecartMois(ref, v.depart)) : 0;
  return { v, lignes, total, epargne, reste, mois, parMois: mois ? Math.ceil(reste / mois) : 0 };
}

function calculObjectifs(annee) {
  const ref = aujourdhui();
  const restants = annee > ref.slice(0, 4) ? 12 : annee === ref.slice(0, 4) ? 13 - Number(ref.slice(5, 7)) : 0;
  const vac = calculVacances();
  return CATS.filter((c) => c.type === "epargne").map((c) => {
    const fait = somme(opsDe(annee).filter((o) => o.cat === c.id), (o) => o.montant);
    const avant = somme(B.ops.filter((o) => o.cat === c.id && o.date < annee), (o) => o.montant);
    const vise = c.id === "vacances" ? Math.max(0, vac.total - vac.v.deja - avant) : (plan(annee).objectifs || {})[c.id] || 0;
    const reste = Math.max(0, vise - fait);
    const parMois = c.id === "vacances" && vac.mois ? vac.parMois : restants ? Math.ceil(reste / restants) : 0;
    return { ...c, vise, fait, reste, parMois, part: vise ? fait / vise : 0 };
  });
}

// ---------- Vue principale ----------
export function vueBudget() {
  if (!budgetVisible()) return el("p", { class: "vide" }, "Le budget est réservé.");
  const onglets = [["mois", "Mois"], ["objectifs", "Objectifs"], ["vacances", "Vacances"], ["annee", "Année"]];
  const vues = { mois: vueMois, objectifs: vueObjectifs, vacances: vueVacances, annee: vueAnnee };
  return el("div", { class: "budget" },
    B.erreur ? el("div", { class: "carte" }, el("p", { style: "margin:0" }, "Le budget n'est pas accessible. Vérifiez que les nouvelles règles Firestore sont publiées.")) : null,
    B.membres.length < 2 && ctx.estAdmin() ? carteInvitation() : null,
    el("div", { class: "filtre" }, onglets.map(([k, t]) =>
      el("button", { class: B.vue === k ? "actif" : "", onclick: () => { B.vue = k; ctx.rendre(); window.scrollTo(0, 0); } }, t))),
    vues[B.vue](),
    piedAcces()
  );
}

// ---------- Accès ----------
const candidats = () => ctx.etat.membres.filter((m) => !m.gere && m.id !== moi());
function carteInvitation() {
  const c = candidats();
  return el("div", { class: "carte budget-acces" },
    el("h3", {}, "🔒 Partager le budget"),
    el("p", { class: "aide" }, "Pour l'instant, vous seul voyez cet onglet. Choisissez la personne qui le gère avec vous. Les autres membres ne le verront pas."),
    c.length ? el("div", { class: "actions" }, el("button", { class: "b-principal", onclick: fenetreAcces }, "Choisir")) : el("p", { class: "vide" }, "Aucun autre membre adulte approuvé."));
}
function piedAcces() {
  if (B.membres.length < 2) return null;
  const noms = B.membres.map((id) => (ctx.etat.membres.find((m) => m.id === id) || {}).prenom || "?").join(" et ");
  return el("p", { class: "aide centre budget-pied" }, `🔒 Visible seulement par ${noms}. `,
    ctx.estAdmin() ? el("button", { class: "lien", onclick: fenetreAcces }, "Modifier") : null);
}
function fenetreAcces() {
  const autre = B.membres.find((id) => id !== moi()) || "";
  const choix = el("select", {}, el("option", { value: "" }, "Personne"),
    candidats().map((m) => el("option", { value: m.id, selected: m.id === autre }, m.prenom)));
  vider(ctx.fenetre,
    el("h3", {}, "🔒 Accès au budget"),
    el("label", {}, "Gérer le budget avec"), choix,
    el("p", { class: "aide" }, "Cette personne pourra lire, ajouter, corriger et supprimer toutes les opérations."),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        ecrire(fb.setDocument("budgetAcces", "general", { membres: choix.value ? [moi(), choix.value] : [moi()], modifieLe: Date.now() }), "Accès enregistré");
        ctx.fenetre.close();
      } }, "Enregistrer"),
      el("button", { onclick: () => ctx.fenetre.close() }, "Annuler")));
  ctx.fenetre.showModal();
}

// ---------- Mois ----------
function choixMois(annuel = false) {
  const pas = annuel ? 12 : 1;
  const aller = (n) => { B.mois = decalerMois(B.mois, n * pas); ctx.rendre(); };
  return el("div", { class: "budget-mois" },
    el("button", { "aria-label": "Précédent", onclick: () => aller(-1) }, "‹"),
    el("strong", {}, annuel ? B.mois.slice(0, 4) : nomMois(B.mois)),
    el("button", { "aria-label": "Suivant", onclick: () => aller(1) }, "›"));
}

function jauge(fait, vise, type) {
  const max = Math.max(fait, vise, 1);
  return el("div", { class: `b-jauge t-${type}` + (type === "depense" && vise && fait > vise ? " depasse" : "") },
    el("i", { style: `width:${(fait / max) * 100}%` }),
    vise ? el("b", { style: `left:${(vise / max) * 100}%` }) : null);
}

function vueMois() {
  const m = B.mois, ops = opsDe(m);
  const total = (type) => somme(ops.filter((o) => typeDe(o) === type), (o) => o.montant);
  const T = { revenu: total("revenu"), depense: total("depense"), epargne: total("epargne") };
  const reste = T.revenu - T.depense - T.epargne;
  const parCat = CATS.filter((c) => c.type === "depense")
    .map((c) => ({ ...c, reel: somme(ops.filter((o) => o.cat === c.id), (o) => o.montant), prevu: prevu(m, c.id) }))
    .filter((c) => c.reel || c.prevu).sort((a, b) => b.reel - a.reel || b.prevu - a.prevu);
  const tri = [...ops].sort((a, b) => b.date.localeCompare(a.date) || (b.creeLe || 0) - (a.creeLe || 0));

  return el("div", {},
    choixMois(),
    el("div", { class: "carte budget-solde" },
      el("small", {}, "Reste disponible"),
      el("div", { class: "budget-reste" + (reste < 0 ? " negatif" : "") }, `${fcfa(reste)} `, el("span", {}, "FCFA")),
      ["revenu", "depense", "epargne"].map((t) => el("div", { class: "budget-ligne" },
        el("div", { class: "budget-ligne-haut" }, el("span", {}, TITRES[t]),
          el("span", {}, el("b", {}, fcfa(T[t])), prevuType(m, t) ? ` / ${fcfa(prevuType(m, t))}` : "")),
        jauge(T[t], prevuType(m, t), t)))),
    el("button", { class: "b-principal b-large", onclick: () => fenetreOperation() }, "➕ Ajouter une opération"),
    el("div", { class: "entete-section", style: "margin-top:18px" }, el("h2", {}, "Dépenses par catégorie"),
      el("button", { class: "petit", onclick: () => fenetrePrevisions() }, "Prévisions")),
    parCat.length ? el("div", { class: "carte" },
      parCat.map((c) => el("div", { class: "budget-ligne" },
        el("div", { class: "budget-ligne-haut" }, el("span", {}, `${c.icone} ${c.nom}`),
          el("span", {}, el("b", { class: c.prevu && c.reel > c.prevu ? "rouge" : "" }, fcfa(c.reel)), c.prevu ? ` / ${fcfa(c.prevu)}` : "")),
        jauge(c.reel, c.prevu, "depense"))),
      el("p", { class: "aide" }, "Le trait marque le montant prévu. En rouge : dépassement."))
      : el("p", { class: "vide" }, "Aucune dépense ni prévision pour ce mois."),
    blocParts(ops),
    el("h2", {}, `Opérations (${ops.length})`),
    tri.length ? el("div", { class: "carte" }, tri.map(ligneOperation)) : el("p", { class: "vide" }, "Rien de saisi pour ce mois.")
  );
}

const personnes = () => {
  const ids = B.membres.length ? B.membres : [moi()];
  return [...ids.map((id) => ({ id, m: ctx.etat.membres.find((x) => x.id === id) })).map((x) => ({ id: x.id, nom: (x.m || {}).prenom || "?", m: x.m })), { id: "commun", nom: "Commun" }];
};
const nomQui = (id) => (personnes().find((p) => p.id === id) || { nom: (ctx.etat.membres.find((m) => m.id === id) || {}).prenom || "?" }).nom;

function blocParts(ops) {
  if (!ops.length) return null;
  const t = (id, type) => somme(ops.filter((o) => o.qui === id && typeDe(o) === type), (o) => o.montant);
  return el("div", {}, el("h2", {}, "Part de chacun"),
    el("div", { class: "carte budget-defile" }, el("table", { class: "budget-table" },
      el("tr", {}, ["", "Revenus", "Dépenses", "Épargne"].map((x) => el("th", {}, x))),
      personnes().map((p) => el("tr", {}, el("td", {}, p.nom), ["revenu", "depense", "epargne"].map((k) => el("td", {}, fcfa(t(p.id, k)))))))));
}

function ligneOperation(o) {
  const c = CAT[o.cat] || { icone: "❔", nom: "Catégorie inconnue", type: "depense" };
  const signe = c.type === "revenu" ? "+" : "−";
  return el("button", { class: "budget-op", onclick: () => fenetreOperation(o) },
    el("span", { class: "budget-op-icone" }, c.icone),
    el("span", { class: "budget-op-texte" }, el("strong", {}, c.nom),
      el("small", {}, [dateFr(o.date), nomQui(o.qui), o.note].filter(Boolean).join(" · "))),
    el("b", { class: `t-${c.type}` }, `${signe} ${fcfa(o.montant)}`));
}

// ---------- Saisie ----------
const champMontant = (valeur, attrs = {}) => {
  const i = el("input", { inputmode: "numeric", autocomplete: "off", value: valeur ? fcfa(valeur) : "", placeholder: "0", ...attrs });
  i.addEventListener("blur", () => { const n = lireMontant(i.value); i.value = i.value.trim() ? fcfa(n) : ""; });
  return i;
};

export function fenetreOperation(o = null) {
  const auj = aujourdhui();
  let type = o ? typeDe(o) || "depense" : "depense";
  const montant = champMontant(o && o.montant, { class: "budget-montant", "aria-label": "Montant en FCFA" });
  const cat = el("select", {});
  const date = el("input", { type: "date", value: o ? o.date : auj.startsWith(B.mois) ? auj : `${B.mois}-01` });
  const qui = el("select", {}, personnes().map((p) => el("option", { value: p.id, selected: p.id === (o ? o.qui : moi()) }, p.nom)));
  if (o && ![...qui.options].some((x) => x.value === o.qui)) qui.append(el("option", { value: o.qui, selected: true }, nomQui(o.qui)));
  const paiement = el("select", {}, PAIEMENTS.map((p) => el("option", { value: p, selected: !!o && o.paiement === p }, p)));
  const note = el("input", { maxlength: 80, value: o ? o.note || "" : "", placeholder: "Facultatif" });
  const boutons = TYPES.map(([k, t]) => el("button", { type: "button", onclick: () => { type = k; maj(); } }, t));
  const maj = () => {
    boutons.forEach((b, i) => { b.className = TYPES[i][0] === type ? "actif" : ""; });
    const garde = cat.value || (o && o.cat);
    vider(cat, el("option", { value: "" }, "Choisir…"), CATS.filter((c) => c.type === type).map((c) => el("option", { value: c.id, selected: c.id === garde }, `${c.icone} ${c.nom}`)));
  };
  maj();
  vider(ctx.fenetre,
    el("h3", {}, o ? "Modifier l'opération" : "Nouvelle opération"),
    el("div", { class: "filtre" }, boutons),
    el("label", {}, "Montant (FCFA)"), montant,
    el("label", {}, "Catégorie"), cat,
    el("div", { class: "ligne" }, el("div", {}, el("label", {}, "Date"), date), el("div", {}, el("label", {}, "Qui"), qui)),
    el("label", {}, "Paiement"), paiement,
    el("label", {}, "Note"), note,
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        const n = lireMontant(montant.value);
        if (!n) return toast("Indiquez le montant.");
        if (!cat.value) return toast("Choisissez une catégorie.");
        if (!date.value) return toast("Indiquez la date.");
        const d = { montant: n, cat: cat.value, date: date.value, qui: qui.value, paiement: paiement.value, note: note.value.trim() };
        if (o) ecrire(fb.majDoc(OPS, o.id, { ...d, modifiePar: moi(), modifieLe: Date.now() }), "Opération modifiée");
        else ecrire(fb.ajouterDoc(OPS, { ...d, creePar: moi(), creeLe: Date.now() }), "Opération enregistrée");
        B.mois = d.date.slice(0, 7);
        ctx.fenetre.close();
        ctx.rendre();
      } }, "Enregistrer"),
      o ? el("button", { class: "b-danger", onclick: () => {
        if (!confirm(`Supprimer cette opération de ${fcfa(o.montant)} FCFA ?`)) return;
        ecrire(fb.supprimerDoc(OPS, o.id), "Opération supprimée");
        ctx.fenetre.close();
      } }, "Supprimer") : null,
      el("button", { onclick: () => ctx.fenetre.close() }, "Annuler")));
  ctx.fenetre.showModal();
  if (!o) montant.focus();
}

// ---------- Prévisions ----------
function fenetrePrevisions(seul = false) {
  const m = B.mois, a = m.slice(0, 4), mm = m.slice(5);
  const base = habituel(a), special = (plan(a).mois || {})[mm] || {};
  const champs = {};
  const groupe = (type) => [el("h4", { class: `budget-groupe t-${type}` }, TITRES[type]),
    CATS.filter((c) => c.type === type).map((c) => {
      const v = seul ? special[c.id] : base[c.id];
      const i = el("input", { inputmode: "numeric", autocomplete: "off", "aria-label": c.nom,
        value: v === undefined || v === null || (!seul && !v) ? "" : fcfa(v), placeholder: seul ? fcfa(base[c.id] || 0) : "0" });
      i.addEventListener("blur", () => { if (i.value.trim()) i.value = fcfa(lireMontant(i.value)); });
      champs[c.id] = i;
      return el("label", { class: "budget-champ" }, el("span", {}, `${c.icone} ${c.nom}`), i);
    })];
  vider(ctx.fenetre,
    el("h3", {}, "Prévisions"),
    el("div", { class: "filtre" },
      el("button", { class: seul ? "" : "actif", onclick: () => { ctx.fenetre.close(); fenetrePrevisions(false); } }, `Chaque mois de ${a}`),
      el("button", { class: seul ? "actif" : "", onclick: () => { ctx.fenetre.close(); fenetrePrevisions(true); } }, `${MOIS[Number(mm) - 1]} seulement`)),
    el("p", { class: "aide" }, seul ? "Remplissez seulement ce qui change ce mois-ci (rentrée, Tabaski). Une case vide garde le montant habituel." : "Montants habituels, en FCFA."),
    groupe("revenu"), groupe("depense"), groupe("epargne"),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        const v = Object.fromEntries(Object.entries(champs).map(([k, i]) =>
          [k, i.value.trim() ? lireMontant(i.value) : seul ? fb.champSupprime() : 0]));
        ecrire(fb.setDocument(REGLAGES, `plan-${a}`, seul ? { mois: { [mm]: v } } : { base: v }, true), "Prévisions enregistrées");
        ctx.fenetre.close();
      } }, "Enregistrer"),
      el("button", { onclick: () => ctx.fenetre.close() }, "Annuler")));
  ctx.fenetre.showModal();
}

// ---------- Objectifs ----------
function vueObjectifs() {
  const a = B.mois.slice(0, 4), L = calculObjectifs(a);
  const effort = somme(L, (o) => o.parMois), prevoit = prevuType(aujourdhui().slice(0, 4) === a ? aujourdhui().slice(0, 7) : `${a}-01`, "epargne");
  const ecart = prevoit - effort;
  return el("div", {},
    choixMois(true),
    el("div", { class: "entete-section" }, el("h2", {}, "Objectifs d'épargne"), el("button", { class: "petit", onclick: fenetreObjectifs }, "Fixer")),
    L.map((o) => el("div", { class: "carte" },
      el("div", { class: "carte-haut" }, el("span", {}, `${o.icone} ${o.nom}`), el("span", { class: "budget-part" }, o.vise ? `${Math.floor(o.part * 100)} %` : "")),
      el("h3", {}, `${fcfa(o.fait)} `, el("small", {}, o.vise ? `sur ${fcfa(o.vise)} FCFA` : "FCFA épargnés")),
      o.vise ? jauge(Math.min(o.fait, o.vise), o.vise, "epargne") : null,
      el("p", { class: "aide" }, !o.vise ? (o.id === "vacances" ? "L'objectif vient du budget de l'onglet Vacances." : "Pas encore d'objectif.")
        : !o.reste ? "Objectif atteint 🎉" : `Reste ${fcfa(o.reste)} FCFA${o.parMois && o.parMois < o.reste ? `, soit ${fcfa(o.parMois)} par mois` : ""}.`))),
    effort ? el("div", { class: "carte budget-bilan" },
      el("div", { class: "budget-ligne-haut" }, el("span", {}, "Effort nécessaire par mois"), el("b", {}, fcfa(effort))),
      el("div", { class: "budget-ligne-haut" }, el("span", {}, "Épargne prévue par mois"), el("b", {}, fcfa(prevoit))),
      el("div", { class: "budget-ligne-haut" }, el("span", {}, ecart < 0 ? "Manque" : "Surplus"), el("b", { class: ecart < 0 ? "rouge" : "" }, fcfa(Math.abs(ecart))))) : null
  );
}
function fenetreObjectifs() {
  const a = B.mois.slice(0, 4), actuels = plan(a).objectifs || {}, champs = {};
  vider(ctx.fenetre,
    el("h3", {}, `Objectifs ${a}`),
    el("p", { class: "aide" }, "Montant à épargner dans l'année, en FCFA. Celui des vacances vient de l'onglet Vacances."),
    CATS.filter((c) => c.type === "epargne" && c.id !== "vacances").map((c) => {
      champs[c.id] = champMontant(actuels[c.id], { "aria-label": c.nom });
      return el("label", { class: "budget-champ" }, el("span", {}, `${c.icone} ${c.nom}`), champs[c.id]);
    }),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        const v = Object.fromEntries(Object.entries(champs).map(([k, i]) => [k, lireMontant(i.value)]));
        ecrire(fb.setDocument(REGLAGES, `plan-${a}`, { objectifs: v }, true), "Objectifs enregistrés");
        ctx.fenetre.close();
      } }, "Enregistrer"),
      el("button", { onclick: () => ctx.fenetre.close() }, "Annuler")));
  ctx.fenetre.showModal();
}

// ---------- Vacances ----------
function vueVacances() {
  const { v, lignes, total, epargne, reste, mois, parMois } = calculVacances();
  const passe = v.depart && v.depart < aujourdhui();
  const depense = somme(lignes, (l) => l.depense);
  return el("div", {},
    el("div", { class: "carte budget-vacances" },
      el("div", { class: "carte-haut" }, el("span", {}, "🏖️ Vacances en famille"), el("button", { class: "petit", onclick: fenetreVacances }, "Régler")),
      el("h3", {}, v.destination || "Destination à choisir"),
      el("p", { class: "aide" }, [`${v.jours} jours`, v.personnes ? `${v.personnes} personne${v.personnes > 1 ? "s" : ""}` : "nombre de personnes à indiquer", v.depart ? `départ le ${dateFr(v.depart)}` : "date à fixer"].join(" · ")),
      total ? [
        el("div", { class: "budget-ligne-haut" }, el("span", {}, "Épargné"), el("span", {}, el("b", {}, fcfa(epargne)), ` / ${fcfa(total)}`)),
        jauge(Math.min(epargne, total), total, "epargne"),
        el("p", { class: "budget-effort" }, !reste ? "Le budget est réuni 🎉"
          : passe ? `Il manquait ${fcfa(reste)} FCFA au départ prévu.`
          : mois ? ["À épargner : ", el("b", {}, `${fcfa(parMois)} FCFA par mois`), ` pendant ${mois} mois`]
          : `Reste ${fcfa(reste)} FCFA. Fixez la date pour connaître l'effort par mois.`),
        reste && mois ? el("button", { onclick: () => reporter(mois, parMois) }, "Reporter dans les prévisions") : null
      ] : el("p", { class: "vide" }, "Touchez « Régler » pour indiquer les prix.")),
    total ? [
      el("div", { class: "entete-section" }, el("h2", {}, "Budget du séjour"), el("button", { class: "petit", onclick: fenetreDepensesVacances }, "Dépensé")),
      el("div", { class: "carte" },
        lignes.filter((l) => l.prevu || l.depense).sort((x, y) => y.prevu - x.prevu).map((l) => el("div", { class: "budget-ligne" },
          el("div", { class: "budget-ligne-haut" }, el("span", {}, l.nom), el("span", {}, el("b", {}, fcfa(l.prevu)))),
          el("div", { class: "b-jauge t-vacances" }, el("i", { style: `width:${(l.prevu / Math.max(...lignes.map((x) => x.prevu), 1)) * 100}%` })),
          l.depense ? el("small", { class: l.depense > l.prevu ? "rouge" : "" }, `Dépensé : ${fcfa(l.depense)}`) : null)),
        el("div", { class: "budget-total" }, el("span", {}, "Total"), el("b", {}, `${fcfa(total)} FCFA`)),
        depense ? el("div", { class: "budget-total" }, el("span", {}, "Dépensé"), el("b", { class: depense > total ? "rouge" : "" }, `${fcfa(depense)} FCFA`)) : null),
      el("p", { class: "aide" }, "Pendant le séjour, notez les dépenses avec « Dépensé » et non dans l'onglet Mois : elles sont payées par l'épargne déjà comptée.")
    ] : null
  );
}
function reporter(mois, montant) {
  const debut = aujourdhui().slice(0, 7);
  const liste = Array.from({ length: mois }, (_, i) => decalerMois(debut, i));
  if (!confirm(`Prévoir ${fcfa(montant)} FCFA d'épargne vacances par mois, entre ${nomMois(liste[0]).toLowerCase()} et ${nomMois(liste[liste.length - 1]).toLowerCase()} ?`)) return;
  const annees = {};
  liste.forEach((m) => { const a = m.slice(0, 4); (annees[a] = annees[a] || {})[m.slice(5)] = { vacances: montant }; });
  ecrire(Promise.all(Object.entries(annees).map(([a, x]) => fb.setDocument(REGLAGES, `plan-${a}`, { mois: x }, true))), "Prévisions mises à jour");
}
function fenetreVacances() {
  const { v } = calculVacances();
  const destination = el("input", { maxlength: 50, value: v.destination, placeholder: "Ex. : Sikasso" });
  const depart = el("input", { type: "date", value: v.depart });
  const jours = el("input", { type: "number", min: 1, max: 60, value: v.jours });
  const nb = el("input", { type: "number", min: 1, max: 30, value: v.personnes || "" });
  const deja = champMontant(v.deja);
  const imprevus = el("input", { type: "number", min: 0, max: 50, value: v.imprevus });
  const prix = {};
  vider(ctx.fenetre,
    el("h3", {}, "🏖️ Vacances en famille"),
    el("label", {}, "Destination"), destination,
    el("label", {}, "Date de départ"), depart,
    el("div", { class: "ligne" }, el("div", {}, el("label", {}, "Jours"), jours), el("div", {}, el("label", {}, "Personnes"), nb)),
    el("div", { class: "ligne" }, el("div", {}, el("label", {}, "Déjà de côté"), deja), el("div", {}, el("label", {}, "Imprévus (%)"), imprevus)),
    el("p", { class: "aide" }, "« Déjà de côté » : la somme mise de côté avant d'utiliser cet onglet."),
    el("h4", {}, "Prix (FCFA)"),
    POSTES.map((p) => {
      prix[p.id] = champMontant((v.prix || {})[p.id], { "aria-label": p.nom });
      return el("label", { class: "budget-champ" }, el("span", {}, p.nom, el("small", {}, p.base)), prix[p.id]);
    }),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        const borne = (i, min, max, d) => (i.value === "" ? d : Math.min(max, Math.max(min, Math.round(Number(i.value)) || min)));
        ecrire(fb.setDocument(REGLAGES, "vacances", {
          destination: destination.value.trim(), depart: depart.value, jours: borne(jours, 1, 60, 15), personnes: borne(nb, 1, 30, 0),
          deja: lireMontant(deja.value), imprevus: borne(imprevus, 0, 50, 10),
          prix: Object.fromEntries(Object.entries(prix).map(([k, i]) => [k, lireMontant(i.value)]))
        }, true), "Vacances enregistrées");
        ctx.fenetre.close();
      } }, "Enregistrer"),
      el("button", { onclick: () => ctx.fenetre.close() }, "Annuler")));
  ctx.fenetre.showModal();
}
function fenetreDepensesVacances() {
  const { lignes } = calculVacances(), champs = {};
  vider(ctx.fenetre,
    el("h3", {}, "Dépenses du séjour"),
    el("p", { class: "aide" }, "Total dépensé pour chaque poste, en FCFA."),
    lignes.map((l) => {
      champs[l.id] = champMontant(l.depense, { "aria-label": l.nom });
      return el("label", { class: "budget-champ" }, el("span", {}, l.nom, el("small", {}, `prévu ${fcfa(l.prevu)}`)), champs[l.id]);
    }),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        ecrire(fb.setDocument(REGLAGES, "vacances", { depense: Object.fromEntries(Object.entries(champs).map(([k, i]) => [k, lireMontant(i.value)])) }, true), "Dépenses enregistrées");
        ctx.fenetre.close();
      } }, "Enregistrer"),
      el("button", { onclick: () => ctx.fenetre.close() }, "Annuler")));
  ctx.fenetre.showModal();
}

// ---------- Année ----------
function vueAnnee() {
  const a = B.mois.slice(0, 4);
  const L = MOIS.map((nom, i) => {
    const m = `${a}-${String(i + 1).padStart(2, "0")}`, ops = opsDe(m);
    const t = (type) => somme(ops.filter((o) => typeDe(o) === type), (o) => o.montant);
    const x = { m, nom, revenu: t("revenu"), depense: t("depense"), epargne: t("epargne") };
    return { ...x, reste: x.revenu - x.depense - x.epargne };
  });
  const max = Math.max(1, ...L.flatMap((x) => [x.revenu, x.depense, x.epargne]));
  const T = ["revenu", "depense", "epargne", "reste"].map((k) => somme(L, (x) => x[k]));
  const nb = opsDe(a).length;
  return el("div", {},
    choixMois(true),
    el("div", { class: "carte" },
      nb ? el("div", { class: "budget-barres", role: "img", "aria-label": `Revenus, dépenses et épargne par mois en ${a}` }, L.map((x, i) => el("div", {},
        el("div", { class: "budget-colonnes" }, ["revenu", "depense", "epargne"].map((k) => el("i", { class: `t-${k}`, title: `${TITRES[k]} : ${fcfa(x[k])}`, style: `height:${(x[k] / max) * 100}%` }))),
        el("small", {}, MOIS_C[i])))) : el("p", { class: "vide" }, `Aucune opération en ${a}.`),
      el("div", { class: "budget-legende" }, ["revenu", "depense", "epargne"].map((k) => el("span", {}, el("i", { class: `t-${k}` }), TITRES[k])))),
    el("div", { class: "carte budget-defile" }, el("table", { class: "budget-table serre" },
      el("tr", {}, ["Mois", "Revenus", "Dépenses", "Épargne", "Reste"].map((x) => el("th", {}, x))),
      L.filter((x) => x.revenu || x.depense || x.epargne).map((x) => el("tr", {}, el("td", {}, MOIS_A[Number(x.m.slice(5)) - 1]), ["revenu", "depense", "epargne", "reste"].map((k) => el("td", { class: x[k] < 0 ? "rouge" : "" }, fcfa(x[k]))))),
      el("tr", { class: "total" }, el("td", {}, "Total"), T.map((n) => el("td", { class: n < 0 ? "rouge" : "" }, fcfa(n)))))),
    nb ? el("button", { onclick: () => exporter(a) }, "⬇️ Exporter pour Excel") : null
  );
}
function exporter(a) {
  // Une note qui commence par = + - @ est gardée comme texte par Excel.
  const c = (t) => { const s = String(t || ""); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const lignes = [["Date", "Type", "Catégorie", "Montant", "Qui", "Paiement", "Note"].map(c).join(";"),
    ...opsDe(a).sort((x, y) => x.date.localeCompare(y.date)).map((o) =>
      [c(dateFr(o.date)), c((TYPES.find((t) => t[0] === typeDe(o)) || [])[1]), c((CAT[o.cat] || {}).nom), o.montant, c(nomQui(o.qui)), c(o.paiement), c(o.note)].join(";"))];
  const lien = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + lignes.join("\r\n")], { type: "text/csv;charset=utf-8" })), download: `Budget-${a}.csv` });
  document.body.append(lien);
  lien.click();
  lien.remove();
}
