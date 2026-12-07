import * as fb from "./fb.js";
import { ADMIN_EMAIL, NTFY } from "./firebase-config.js";

// ---------- Référentiels ----------
const CATEGORIES = {
  sport: { label: "Sport", icone: "🏃" },
  socioculturel: { label: "Socioculturel", icone: "🎭" },
  educatif: { label: "Éducatif", icone: "📚" },
  autre: { label: "Autre", icone: "✨" }
};
const STATUTS = {
  propose: "En attente de réponse",
  en_cours: "En cours",
  a_valider: "À valider",
  reussi: "Réussi",
  echoue: "Échoué",
  refuse: "Refusé"
};

// ---------- État ----------
const etat = {
  user: null,          // { uid, email }
  moi: null,           // profil membre
  membres: [],         // membres approuvés
  tousMembres: [],     // y compris les demandes en attente
  demandes: [],        // comptes en attente d'approbation
  prenomInscription: null,
  defis: [],
  onglet: "defis",
  periodeScores: "tout",
  desabonner: []
};

const $contenu = document.getElementById("contenu");
const $nav = document.getElementById("navigation");
const $fenetre = document.getElementById("fenetre");

// ---------- Outils ----------
// Construit un élément HTML ; le texte est toujours inséré comme texte (pas de HTML injecté).
function el(tag, attrs = {}, ...enfants) {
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

function toast(texte, duree = 2600) {
  const m = document.getElementById("message");
  m.textContent = texte;
  m.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (m.hidden = true), duree);
}

// Les écritures ne bloquent pas l'écran : hors ligne, elles partent au retour du réseau.
function ecrire(promesse, okTexte) {
  promesse
    .then(() => okTexte && toast(okTexte))
    .catch((e) => {
      console.error(e);
      toast(e && e.code === "permission-denied"
        ? "Accès refusé : adresse non autorisée dans les règles Firestore."
        : "Erreur d'enregistrement : " + (e.message || e));
    });
}

const nomDe = (uid) => (etat.membres.find((m) => m.id === uid) || {}).prenom || "?";
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const enRetard = (d) => d.echeance && ["propose", "en_cours"].includes(d.statut) && d.echeance < aujourdhui();
function dateFr(iso) {
  if (!iso) return "";
  const [a, m, j] = iso.split("-");
  return `${j}/${m}/${a}`;
}
function dateMs(ms) {
  return ms ? new Date(ms).toLocaleDateString("fr-FR") : "";
}

// ---------- Notifications (application ntfy) ----------
// Chaque membre a un canal secret ; il s'y abonne dans l'application ntfy sur son téléphone.
const urlApp = () => location.origin + location.pathname.replace(/index\.html$/, "");
const nouveauCanal = () => {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return "defis-" + Array.from(a, (x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");
};
const FILE_NOTIF = "notifsEnAttente";

function envoyerNotif(n) {
  return fetch(NTFY + "/", { method: "POST", body: JSON.stringify(n) }).then((r) => {
    if (!r.ok) throw new Error("ntfy " + r.status);
  });
}
// Hors connexion, la notification est gardée et envoyée au retour du réseau.
function notifierCanal(canal, titre, message, tags = []) {
  if (!canal) return;
  const n = { topic: canal, title: titre, message, tags, click: urlApp(), icon: urlApp() + "icon-192.png" };
  envoyerNotif(n).catch(() => {
    try {
      const f = JSON.parse(localStorage.getItem(FILE_NOTIF) || "[]");
      f.push(n);
      localStorage.setItem(FILE_NOTIF, JSON.stringify(f.slice(-50)));
    } catch {}
  });
}
async function viderFileNotifs() {
  let f;
  try { f = JSON.parse(localStorage.getItem(FILE_NOTIF) || "[]"); } catch { f = []; }
  if (!f.length) return;
  const reste = [];
  for (const n of f) { try { await envoyerNotif(n); } catch { reste.push(n); } }
  localStorage.setItem(FILE_NOTIF, JSON.stringify(reste));
}
window.addEventListener("online", viderFileNotifs);
setTimeout(viderFileNotifs, 3000);

function notifier(uid, titre, message, tags) {
  if (!uid || uid === etat.user.uid) return;
  const m = etat.tousMembres.find((x) => x.id === uid);
  notifierCanal(m && m.sujetNotif, titre, message, tags);
}

const estAdmin = () => !!etat.user && etat.user.email === ADMIN_EMAIL.toLowerCase();

// ---------- Démarrage ----------
if (!fb.configureOk) {
  $contenu.replaceChildren(
    el("div", { class: "carte" },
      el("h3", {}, "Configuration manquante"),
      el("p", {}, "Ouvrez le fichier firebase-config.js et collez-y la configuration de votre projet Firebase (voir le guide LISEZMOI).")
    )
  );
} else {
  fb.ecouterAuth(async (u) => {
    etat.desabonner.forEach((f) => f());
    etat.desabonner = [];
    etat.user = u;
    etat.moi = null;
    if (!u) return afficherConnexion();
    let profil;
    try {
      profil = await fb.getMembre(u.uid);
    } catch (e) {
      console.error(e);
      return afficherErreurAcces(e);
    }
    if (!profil) {
      if (etat.prenomInscription) return creerProfil(etat.prenomInscription);
      return afficherProfil();
    }
    etat.moi = profil;
    if (!profil.sujetNotif) {
      profil.sujetNotif = nouveauCanal();
      ecrire(fb.setMembre(u.uid, { sujetNotif: profil.sujetNotif }));
    }
    if (estAdmin()) ecrire(fb.setConfig({ canalAdmin: profil.sujetNotif }));
    if (profil.approuve || estAdmin()) demarrerEcoute();
    else afficherAttente();
  });
}

function creerProfil(prenom) {
  etat.prenomInscription = null;
  const profil = {
    prenom,
    email: etat.user.email,
    approuve: estAdmin(),
    sujetNotif: nouveauCanal(),
    creeLe: Date.now()
  };
  etat.moi = { id: etat.user.uid, ...profil };
  ecrire(fb.setMembre(etat.user.uid, profil));
  if (estAdmin()) {
    ecrire(fb.setConfig({ canalAdmin: profil.sujetNotif }));
    demarrerEcoute();
  } else {
    fb.getConfig()
      .then((c) => notifierCanal(c.canalAdmin, "Demande d'accès", `${prenom} (${etat.user.email}) demande à rejoindre Défis en famille.`, ["bust_in_silhouette"]))
      .catch(console.error);
    afficherAttente();
  }
}

function afficherErreurAcces(e) {
  $nav.hidden = true;
  majZoneUser();
  $contenu.replaceChildren(
    el("div", { class: "carte" },
      el("h3", {}, "Accès impossible"),
      el("p", {}, e && e.code === "permission-denied"
        ? `Le compte ${etat.user.email} n'a pas accès aux données. Vérifiez l'adresse de l'administrateur dans les règles Firestore.`
        : "Impossible de joindre la base. Vérifiez la connexion internet."),
      el("button", { onclick: () => fb.deconnexion() }, "Se déconnecter")
    )
  );
}

// Compte créé, en attente d'approbation par l'administrateur
function afficherAttente() {
  $nav.hidden = true;
  majZoneUser();
  $contenu.replaceChildren(
    el("div", { class: "carte" },
      el("h3", {}, "Demande envoyée ⏳"),
      el("p", {}, "Votre compte est créé. L'administrateur doit maintenant approuver votre accès. Cet écran s'ouvrira automatiquement dès que ce sera fait."),
      el("p", { class: "aide" }, "En attendant, activez les notifications pour être prévenu(e) :")
    ),
    blocNotifications()
  );
  etat.desabonner.push(fb.ecouterMembre(etat.user.uid, (m) => {
    if (m && m.approuve) {
      etat.moi = m;
      etat.desabonner.forEach((f) => f());
      etat.desabonner = [];
      demarrerEcoute();
    }
  }, (e) => console.error(e)));
}

function demarrerEcoute() {
  $nav.hidden = false;
  majZoneUser();
  $contenu.replaceChildren(el("p", { class: "chargement" }, "Chargement des défis…"));
  const surErreur = (e) => { console.error(e); afficherErreurAcces(e); };
  etat.desabonner.push(
    fb.ecouterMembres((liste) => {
      etat.tousMembres = liste;
      etat.membres = liste.filter((m) => m.approuve)
        .sort((a, b) => (a.prenom || "").localeCompare(b.prenom || ""));
      etat.demandes = liste.filter((m) => !m.approuve);
      etat.moi = liste.find((m) => m.id === etat.user.uid) || etat.moi;
      majZoneUser();
      rendre();
    }, surErreur),
    fb.ecouterDefis((liste) => {
      etat.defis = liste.sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0));
      rendre();
    }, surErreur)
  );
}

function majZoneUser() {
  const z = document.getElementById("zone-user");
  z.replaceChildren();
  if (!etat.user) return;
  z.append(
    el("span", {}, etat.moi ? etat.moi.prenom : etat.user.email),
    etat.moi ? el("button", { title: "Notifications", onclick: fenetreNotifications }, "🔔") : null,
    el("button", { onclick: () => { if (confirm("Se déconnecter ?")) fb.deconnexion(); } }, "Quitter")
  );
}

// ---------- Réglage des notifications ----------
function blocNotifications() {
  const canal = etat.moi && etat.moi.sujetNotif;
  if (!canal) return el("p", { class: "aide" }, "Canal en cours de création…");
  const copier = el("button", {
    onclick: async () => {
      try { await navigator.clipboard.writeText(canal); toast("Nom du canal copié"); }
      catch { toast("Copie impossible : sélectionnez le texte à la main."); }
    }
  }, "Copier");
  return el("div", { class: "carte" },
    el("h3", {}, "🔔 Notifications"),
    el("ol", { class: "etapes" },
      el("li", {}, "Installez l'application gratuite « ntfy » depuis le Play Store."),
      el("li", {}, "Ouvrez-la, appuyez sur « + », collez le nom de canal ci-dessous, puis « S'abonner »."),
      el("li", {}, "Appuyez sur « Tester » : une notification doit arriver.")
    ),
    el("div", { class: "canal" }, canal),
    el("div", { class: "actions" },
      copier,
      el("button", {
        onclick: () => {
          envoyerNotif({ topic: canal, title: "Test", message: "Les notifications de Défis en famille fonctionnent.", tags: ["white_check_mark"], click: urlApp() })
            .then(() => toast("Notification de test envoyée"))
            .catch(() => toast("Envoi impossible : vérifiez la connexion."));
        }
      }, "Tester")
    ),
    el("p", { class: "aide" }, "Ce nom de canal sert de mot de passe : ne le partagez pas.")
  );
}

function fenetreNotifications() {
  $fenetre.replaceChildren(
    blocNotifications(),
    el("div", { class: "actions" }, el("button", { onclick: () => $fenetre.close() }, "Fermer"))
  );
  $fenetre.showModal();
}

// ---------- Connexion et création de compte ----------
function afficherConnexion(modeInscription = false) {
  $nav.hidden = true;
  majZoneUser();
  const prenom = el("input", { required: modeInscription, maxlength: 30, placeholder: "Ex. : Awa" });
  const email = el("input", { type: "email", required: true, autocomplete: "username", placeholder: "adresse@exemple.com" });
  const mdp = el("input", { type: "password", required: true, minlength: 6, autocomplete: modeInscription ? "new-password" : "current-password" });
  const bouton = el("button", { class: "b-principal b-large", type: "submit" }, modeInscription ? "Créer mon compte" : "Se connecter");

  const form = el("form", {
    class: "connexion",
    onsubmit: async (ev) => {
      ev.preventDefault();
      bouton.disabled = true;
      try {
        if (modeInscription) {
          etat.prenomInscription = prenom.value.trim();
          await fb.creerCompte(email.value.trim().toLowerCase(), mdp.value);
        } else {
          await fb.connexion(email.value.trim().toLowerCase(), mdp.value);
        }
      } catch (e) {
        etat.prenomInscription = null;
        const msg = {
          "auth/email-already-in-use": "Cette adresse a déjà un compte : connectez-vous.",
          "auth/weak-password": "Mot de passe trop court (6 caractères minimum).",
          "auth/invalid-email": "Adresse e-mail invalide."
        }[e && e.code];
        toast(msg || (modeInscription ? "Création du compte impossible." : "Connexion refusée : vérifiez l'adresse et le mot de passe."));
        bouton.disabled = false;
      }
    }
  },
    el("h2", {}, modeInscription ? "Créer un compte" : "Connexion"),
    modeInscription ? [el("label", {}, "Prénom"), prenom] : null,
    el("label", {}, "Adresse e-mail"), email,
    el("label", {}, "Mot de passe"), mdp,
    modeInscription ? el("p", { class: "aide" }, "6 caractères minimum.") : null,
    el("div", { style: "margin-top:16px" }, bouton),
    modeInscription ? null : el("button", {
      type: "button", class: "lien",
      onclick: async () => {
        if (!email.value.trim()) return toast("Saisissez d'abord votre adresse e-mail.");
        try { await fb.reinitMdp(email.value.trim()); toast("E-mail de réinitialisation envoyé."); }
        catch { toast("Envoi impossible pour cette adresse."); }
      }
    }, "Mot de passe oublié ?"),
    el("button", {
      type: "button", class: "lien", style: "display:block",
      onclick: () => afficherConnexion(!modeInscription)
    }, modeInscription ? "J'ai déjà un compte : me connecter" : "Pas encore de compte ? En créer un"),
    modeInscription ? el("p", { class: "aide" }, "Votre accès sera ouvert après approbation par l'administrateur.") : null
  );
  $contenu.replaceChildren(form);
}

// ---------- Profil manquant (cas rare : compte créé mais profil non enregistré) ----------
function afficherProfil() {
  $nav.hidden = true;
  majZoneUser();
  const prenom = el("input", { required: true, maxlength: 30, placeholder: "Ex. : Ichiaka" });
  const form = el("form", {
    class: "connexion",
    onsubmit: (ev) => {
      ev.preventDefault();
      const p = prenom.value.trim();
      if (p) creerProfil(p);
    }
  },
    el("h2", {}, "Bienvenue"),
    el("p", {}, "Quel prénom afficher aux autres membres ?"),
    el("label", {}, "Prénom"), prenom,
    el("div", { style: "margin-top:16px" }, el("button", { class: "b-principal b-large", type: "submit" }, "Continuer"))
  );
  $contenu.replaceChildren(form);
}

// ---------- Navigation ----------
$nav.addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-onglet]");
  if (!b) return;
  etat.onglet = b.dataset.onglet;
  rendre();
  window.scrollTo(0, 0);
});

function rendre() {
  if (!etat.user || !etat.moi) return;
  $nav.querySelectorAll("button").forEach((b) => b.classList.toggle("actif", b.dataset.onglet === etat.onglet));
  majPastilles();
  const vues = { defis: vueDefis, nouveau: vueNouveau, scores: vueScores, recompenses: vueRecompenses };
  // Ne pas effacer un formulaire en cours de saisie à chaque mise à jour de la base
  if (etat.onglet === "nouveau" && $contenu.querySelector("form#form-defi")) return;
  $contenu.replaceChildren(vues[etat.onglet]());
}

function majPastilles() {
  const moi = etat.user.uid;
  const aFaire = etat.defis.filter((d) =>
    (d.pourQui === moi && d.statut === "propose") || (d.creePar === moi && d.statut === "a_valider")).length
    + (estAdmin() ? etat.demandes.length : 0);
  const recomp = etat.defis.filter((d) => d.statut === "reussi" && d.recompense && !d.recompenseRemise && d.creePar === moi).length;
  const p1 = document.getElementById("pastille-defis");
  const p2 = document.getElementById("pastille-recomp");
  p1.hidden = !aFaire; p1.textContent = aFaire;
  p2.hidden = !recomp; p2.textContent = recomp;
}

// ---------- Vue : défis ----------
function vueDefis() {
  const moi = etat.user.uid;
  const D = etat.defis;
  const section = (titre, liste, vide) => [
    el("h2", {}, `${titre} (${liste.length})`),
    liste.length ? liste.map(carteDefi) : el("p", { class: "vide" }, vide)
  ];

  const aRepondre = D.filter((d) => d.pourQui === moi && d.statut === "propose");
  const aValider = D.filter((d) => d.creePar === moi && d.statut === "a_valider");
  const mesEnCours = D.filter((d) => d.pourQui === moi && ["en_cours", "a_valider"].includes(d.statut));
  const lances = D.filter((d) => d.creePar === moi && ["propose", "en_cours"].includes(d.statut));
  const termines = D.filter((d) => ["reussi", "echoue", "refuse"].includes(d.statut));

  const frag = el("div", {},
    estAdmin() && etat.demandes.length ? [
      el("h2", {}, `Demandes d'accès (${etat.demandes.length})`),
      etat.demandes.map(carteDemande)
    ] : null,
    !localStorage.getItem("notifOk") ? el("div", { class: "carte" },
      el("p", { style: "margin:0 0 8px" }, "🔔 Activez les notifications pour être prévenu(e) des nouveaux défis."),
      el("div", { class: "actions" },
        el("button", { class: "b-principal", onclick: fenetreNotifications }, "Configurer"),
        el("button", { onclick: () => { localStorage.setItem("notifOk", "1"); rendre(); } }, "C'est fait")
      )
    ) : null,
    section("Nouveaux défis reçus", aRepondre, "Aucun défi en attente de votre réponse."),
    section("Réalisations à valider", aValider, "Rien à valider pour le moment."),
    section("Mes défis en cours", mesEnCours, "Aucun défi en cours."),
    section("Défis que j'ai lancés", lances, "Vous n'avez pas de défi lancé en attente."),
    el("details", {},
      el("summary", {}, `Historique (${termines.length})`),
      termines.length ? termines.map(carteDefi) : el("p", { class: "vide" }, "Pas encore d'historique.")
    )
  );
  return frag;
}

function carteDemande(m) {
  return el("div", { class: "carte" },
    el("h3", {}, m.prenom || "?"),
    el("div", { class: "infos" }, el("span", {}, m.email || ""), el("span", {}, `Demande du ${dateMs(m.creeLe)}`)),
    el("div", { class: "actions" },
      el("button", {
        class: "b-principal", onclick: () => {
          ecrire(fb.setMembre(m.id, { approuve: true, approuveLe: Date.now() }), `${m.prenom} a maintenant accès`);
          notifierCanal(m.sujetNotif, "Accès accordé ✅", "Votre accès à Défis en famille est ouvert.", ["tada"]);
        }
      }, "Approuver"),
      el("button", {
        class: "b-danger", onclick: () => {
          if (confirm(`Refuser la demande de ${m.prenom} ?`)) ecrire(fb.supprimerMembre(m.id), "Demande refusée");
        }
      }, "Refuser")
    )
  );
}

function carteDefi(d) {
  const moi = etat.user.uid;
  const cat = CATEGORIES[d.categorie] || CATEGORIES.autre;
  const actions = [];

  const maj = (champs, ok) => ecrire(fb.majDefi(d.id, { ...champs, modifieLe: Date.now() }), ok);
  const mon = etat.moi.prenom;

  if (d.pourQui === moi && d.statut === "propose") {
    actions.push(
      el("button", { class: "b-principal", onclick: () => { maj({ statut: "en_cours", accepteLe: Date.now() }, "Défi accepté 💪"); notifier(d.creePar, "Défi accepté 💪", `${mon} a accepté : ${d.titre}`, ["muscle"]); } }, "Accepter"),
      el("button", { class: "b-danger", onclick: () => {
        const motif = prompt("Motif du refus (facultatif) :");
        if (motif === null) return;
        maj({ statut: "refuse", motifRefus: motif.trim() }, "Défi refusé");
        notifier(d.creePar, "Défi refusé", `${mon} a refusé : ${d.titre}${motif.trim() ? " – " + motif.trim() : ""}`, ["x"]);
      } }, "Refuser")
    );
  }
  if (d.pourQui === moi && d.statut === "en_cours") {
    actions.push(
      el("button", { class: "b-principal", onclick: () => fenetrePreuve(d) }, "J'ai réussi ✅"),
      el("button", { class: "b-danger", onclick: () => {
        if (!confirm("Abandonner ce défi ? Il sera compté comme échoué.")) return;
        maj({ statut: "echoue", termineLe: Date.now() }, "Défi abandonné");
        notifier(d.creePar, "Défi abandonné", `${mon} a abandonné : ${d.titre}`, ["white_flag"]);
      } }, "Abandonner")
    );
  }
  if (d.creePar === moi && d.statut === "a_valider") {
    actions.push(
      el("button", { onclick: () => voirPreuve(d) }, "Voir la preuve"),
      el("button", { class: "b-principal", onclick: () => {
        maj({ statut: "reussi", termineLe: Date.now() }, "Défi validé 🏆");
        notifier(d.pourQui, "Défi validé 🏆", `${d.titre} : +${d.points || 0} pts${d.recompense ? ". Récompense : " + d.recompense : ""}`, ["trophy"]);
      } }, "Valider"),
      el("button", { class: "b-danger", onclick: () => {
        const motif = prompt("Pourquoi la réalisation n'est-elle pas validée ?");
        if (motif === null) return;
        maj({ statut: "en_cours", motifRejet: motif.trim() }, "Renvoyé pour reprise");
        notifier(d.pourQui, "Réalisation non validée", `${d.titre}${motif.trim() ? " – " + motif.trim() : ""}`, ["leftwards_arrow_with_hook"]);
      } }, "Ne pas valider")
    );
  }
  if (d.creePar === moi && d.statut === "en_cours" && enRetard(d)) {
    actions.push(el("button", { class: "b-danger", onclick: () => {
      if (!confirm("Déclarer ce défi échoué (échéance dépassée) ?")) return;
      maj({ statut: "echoue", termineLe: Date.now() }, "Défi déclaré échoué");
      notifier(d.pourQui, "Défi échoué", `Échéance dépassée : ${d.titre}`, ["hourglass"]);
    } }, "Déclarer échoué"));
  }
  if (d.creePar === moi && d.statut === "propose") {
    actions.push(el("button", { class: "b-danger", onclick: () => {
      if (confirm("Supprimer ce défi ?")) ecrire(fb.supprimerDefi(d.id), "Défi supprimé");
    } }, "Supprimer"));
  }
  if (["reussi"].includes(d.statut) && d.aPreuve) {
    actions.push(el("button", { onclick: () => voirPreuve(d) }, "Voir la preuve"));
  }

  return el("div", { class: "carte" },
    el("div", { class: "carte-haut" },
      el("span", {}, `${cat.icone} ${cat.label}`),
      el("span", { class: `statut st-${d.statut}` }, STATUTS[d.statut] || d.statut)
    ),
    el("h3", {}, d.titre),
    d.description ? el("p", { class: "desc" }, d.description) : null,
    el("div", { class: "infos" },
      el("span", {}, `${nomDe(d.creePar)} → `, el("b", {}, nomDe(d.pourQui))),
      el("span", {}, "⭐ ", el("b", {}, `${d.points || 0} pts`)),
      d.echeance ? el("span", { class: enRetard(d) ? "retard" : "" }, `📅 ${dateFr(d.echeance)}${enRetard(d) ? " (en retard)" : ""}`) : null
    ),
    d.recompense ? el("div", { class: "infos", style: "margin-top:4px" }, el("span", {}, "🎁 ", el("b", {}, d.recompense))) : null,
    d.commentairePreuve ? el("div", { class: "note" }, "Commentaire : " + d.commentairePreuve) : null,
    d.statut === "en_cours" && d.motifRejet ? el("div", { class: "note" }, "Non validé : " + d.motifRejet) : null,
    d.statut === "refuse" && d.motifRefus ? el("div", { class: "note" }, "Motif du refus : " + d.motifRefus) : null,
    actions.length ? el("div", { class: "actions" }, actions) : null
  );
}

// ---------- Preuve de réalisation ----------
function compresserImage(fichier, max = 1024, qualite = 0.6) {
  return new Promise((ok, ko) => {
    const img = new Image();
    const url = URL.createObjectURL(fichier);
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", qualite));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Image illisible")); };
    img.src = url;
  });
}

function fenetrePreuve(d) {
  let photo = null;
  const apercu = el("img", { class: "apercu", hidden: true, alt: "Aperçu de la photo" });
  const commentaire = el("textarea", { placeholder: "Ex. : 5 km courus en 32 min" });
  const fichier = el("input", {
    type: "file", accept: "image/*",
    onchange: async () => {
      const f = fichier.files[0];
      if (!f) return;
      try {
        photo = await compresserImage(f);
        apercu.src = photo;
        apercu.hidden = false;
      } catch { toast("Photo illisible, essayez une autre."); }
    }
  });
  const envoyer = el("button", {
    class: "b-principal", onclick: () => {
      if (!photo && !commentaire.value.trim()) return toast("Ajoutez une photo ou un commentaire.");
      if (photo) ecrire(fb.setPreuve(d.id, { photo, date: Date.now(), par: etat.user.uid }));
      ecrire(fb.majDefi(d.id, {
        statut: "a_valider",
        commentairePreuve: commentaire.value.trim(),
        aPreuve: !!photo,
        soumisLe: Date.now(),
        motifRejet: "",
        modifieLe: Date.now()
      }), `Envoyé à ${nomDe(d.creePar)} pour validation`);
      notifier(d.creePar, "Réalisation à valider", `${etat.moi.prenom} dit avoir réussi : ${d.titre}`, ["white_check_mark"]);
      $fenetre.close();
    }
  }, "Envoyer pour validation");

  $fenetre.replaceChildren(
    el("h3", {}, "Prouver la réalisation"),
    el("p", { class: "aide" }, d.titre),
    el("label", {}, "Photo (facultative)"), fichier, apercu,
    el("label", {}, "Commentaire"), commentaire,
    el("div", { class: "actions" }, envoyer, el("button", { onclick: () => $fenetre.close() }, "Annuler"))
  );
  $fenetre.showModal();
}

async function voirPreuve(d) {
  $fenetre.replaceChildren(el("h3", {}, "Preuve"), el("p", { class: "aide" }, "Chargement…"));
  $fenetre.showModal();
  let p = null;
  try { if (d.aPreuve) p = await fb.getPreuve(d.id); } catch (e) { console.error(e); }
  $fenetre.replaceChildren(
    el("h3", {}, d.titre),
    d.commentairePreuve ? el("p", {}, d.commentairePreuve) : null,
    p && p.photo ? el("img", { src: p.photo, alt: "Photo de la réalisation" }) : el("p", { class: "aide" }, "Pas de photo."),
    el("div", { class: "actions" }, el("button", { onclick: () => $fenetre.close() }, "Fermer"))
  );
}

// ---------- Vue : nouveau défi ----------
function vueNouveau() {
  const autres = etat.membres.filter((m) => m.id !== etat.user.uid);
  if (!autres.length) {
    return el("div", { class: "carte" },
      el("h3", {}, "Personne à défier pour l'instant"),
      el("p", {}, "Les autres membres apparaîtront ici après leur première connexion à l'application.")
    );
  }
  const titre = el("input", { required: true, maxlength: 80, placeholder: "Ex. : Marcher 10 000 pas par jour pendant une semaine" });
  const description = el("textarea", { maxlength: 500, placeholder: "Règles, conditions de réussite…" });
  const categorie = el("select", {}, Object.entries(CATEGORIES).map(([k, c]) => el("option", { value: k }, `${c.icone} ${c.label}`)));
  const pourQui = el("select", {}, autres.map((m) => el("option", { value: m.id }, m.prenom)));
  const points = el("input", { type: "number", min: 1, max: 1000, value: 10, required: true });
  const echeance = el("input", { type: "date", min: aujourdhui() });
  const recompense = el("input", { maxlength: 120, placeholder: "Ex. : un repas au restaurant" });

  const form = el("form", {
    id: "form-defi",
    onsubmit: (ev) => {
      ev.preventDefault();
      const t = titre.value.trim();
      if (!t) return;
      ecrire(fb.ajouterDefi({
        titre: t,
        description: description.value.trim(),
        categorie: categorie.value,
        creePar: etat.user.uid,
        pourQui: pourQui.value,
        points: Math.max(1, parseInt(points.value, 10) || 1),
        echeance: echeance.value || "",
        recompense: recompense.value.trim(),
        recompenseRemise: false,
        statut: "propose",
        creeLe: Date.now()
      }), `Défi envoyé à ${nomDe(pourQui.value)} 🎯`);
      notifier(pourQui.value, "Nouveau défi 🎯", `${etat.moi.prenom} vous lance un défi : ${t} (${Math.max(1, parseInt(points.value, 10) || 1)} pts)`, ["dart"]);
      form.reset();
      etat.onglet = "defis";
      $contenu.replaceChildren(); // libère le formulaire
      rendre();
    }
  },
    el("h2", {}, "Lancer un défi"),
    el("label", {}, "Titre du défi"), titre,
    el("label", {}, "Description"), description,
    el("div", { class: "ligne" },
      el("div", {}, el("label", {}, "Catégorie"), categorie),
      el("div", {}, el("label", {}, "Pour"), pourQui)
    ),
    el("div", { class: "ligne" },
      el("div", {}, el("label", {}, "Points"), points),
      el("div", {}, el("label", {}, "Échéance"), echeance)
    ),
    el("label", {}, "Récompense promise (facultative)"), recompense,
    el("p", { class: "aide" }, "La personne défiée accepte ou refuse. Quand elle déclare l'avoir réussi, c'est vous qui validez."),
    el("div", { style: "margin-top:16px" }, el("button", { class: "b-principal b-large", type: "submit" }, "Envoyer le défi"))
  );
  return form;
}

// ---------- Vue : scores ----------
function vueScores() {
  const debutPeriode = (() => {
    const n = new Date();
    if (etat.periodeScores === "mois") return new Date(n.getFullYear(), n.getMonth(), 1).getTime();
    if (etat.periodeScores === "annee") return new Date(n.getFullYear(), 0, 1).getTime();
    return 0;
  })();
  const dansPeriode = (d) => (d.termineLe || d.modifieLe || d.creeLe || 0) >= debutPeriode;

  const stats = etat.membres.map((m) => {
    const siens = etat.defis.filter((d) => d.pourQui === m.id && dansPeriode(d));
    const reussis = siens.filter((d) => d.statut === "reussi");
    const echoues = siens.filter((d) => d.statut === "echoue");
    const parCat = {};
    reussis.forEach((d) => (parCat[d.categorie] = (parCat[d.categorie] || 0) + (d.points || 0)));
    return {
      m,
      points: reussis.reduce((s, d) => s + (d.points || 0), 0),
      reussis: reussis.length,
      termines: reussis.length + echoues.length,
      enCours: siens.filter((d) => ["en_cours", "a_valider"].includes(d.statut)).length,
      parCat
    };
  }).sort((a, b) => b.points - a.points);

  const maxPts = Math.max(1, ...stats.map((s) => s.points));
  const boutonPeriode = (val, txt) => el("button", {
    class: etat.periodeScores === val ? "actif" : "",
    onclick: () => { etat.periodeScores = val; rendre(); }
  }, txt);

  return el("div", {},
    el("h2", {}, "Classement"),
    el("div", { class: "filtre" }, boutonPeriode("mois", "Ce mois"), boutonPeriode("annee", "Cette année"), boutonPeriode("tout", "Tout")),
    stats.map((s, i) => el("div", { class: "score" },
      el("div", { class: "score-tete" },
        el("span", { class: "score-nom" }, `${i === 0 && s.points > 0 ? "👑 " : ""}${s.m.prenom}`),
        el("span", { class: "score-points" }, s.points, el("small", {}, " pts"))
      ),
      el("div", { class: "barre" }, el("div", { style: `width:${Math.round((s.points / maxPts) * 100)}%` })),
      el("div", { class: "infos" },
        el("span", {}, "Réussis : ", el("b", {}, `${s.reussis}/${s.termines}`)),
        el("span", {}, "Taux : ", el("b", {}, s.termines ? `${Math.round((s.reussis / s.termines) * 100)} %` : "–")),
        el("span", {}, "En cours : ", el("b", {}, s.enCours))
      ),
      Object.keys(s.parCat).length
        ? el("div", { class: "cats" }, Object.entries(s.parCat).map(([k, v]) =>
            el("span", {}, `${(CATEGORIES[k] || CATEGORIES.autre).icone} ${v} pts`)))
        : null
    )),
    el("p", { class: "aide" }, "Seuls les défis validés rapportent des points. Taux = défis réussis / défis terminés (réussis + échoués).")
  );
}

// ---------- Vue : récompenses ----------
function vueRecompenses() {
  const moi = etat.user.uid;
  const avecRecomp = etat.defis.filter((d) => d.statut === "reussi" && d.recompense);
  const aDonner = avecRecomp.filter((d) => d.creePar === moi && !d.recompenseRemise);
  const aRecevoir = avecRecomp.filter((d) => d.pourQui === moi && !d.recompenseRemise);
  const remises = avecRecomp.filter((d) => d.recompenseRemise);

  const ligne = (d, bouton) => el("div", { class: "carte" },
    el("h3", {}, `🎁 ${d.recompense}`),
    el("div", { class: "infos" },
      el("span", {}, `Défi : ${d.titre}`),
      el("span", {}, `${nomDe(d.creePar)} → ${nomDe(d.pourQui)}`),
      d.recompenseRemise ? el("span", {}, `Remise le ${dateMs(d.recompenseRemiseLe)}`) : el("span", {}, `Gagnée le ${dateMs(d.termineLe)}`)
    ),
    bouton ? el("div", { class: "actions" }, bouton) : null
  );

  return el("div", {},
    el("h2", {}, `Récompenses que je dois donner (${aDonner.length})`),
    aDonner.length ? aDonner.map((d) => ligne(d, el("button", {
      class: "b-principal",
      onclick: () => {
        ecrire(fb.majDefi(d.id, { recompenseRemise: true, recompenseRemiseLe: Date.now(), modifieLe: Date.now() }), "Récompense marquée comme remise");
        notifier(d.pourQui, "Récompense remise 🎁", `${d.recompense} (défi : ${d.titre})`, ["gift"]);
      }
    }, "Marquer comme remise"))) : el("p", { class: "vide" }, "Aucune récompense en attente."),
    el("h2", {}, `Récompenses que je dois recevoir (${aRecevoir.length})`),
    aRecevoir.length ? aRecevoir.map((d) => ligne(d)) : el("p", { class: "vide" }, "Aucune pour le moment."),
    el("details", {},
      el("summary", {}, `Récompenses déjà remises (${remises.length})`),
      remises.length ? remises.map((d) => ligne(d)) : el("p", { class: "vide" }, "Aucune.")
    )
  );
}
