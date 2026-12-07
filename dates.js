// Dates de famille : anniversaires, fêtes, événements ; « il y a un an ».
import * as fb from "./fb.js";
import { el, ecrire, vider, toast, aujourdhui, dateLongue } from "./util.js";

export const TYPES = {
  anniversaire: { icone: "🎂", label: "Anniversaire" },
  mariage: { icone: "💍", label: "Anniversaire de mariage" },
  fete: { icone: "🎉", label: "Fête" },
  autre: { icone: "📌", label: "Événement" }
};

let ctx; // { etat, fenetre, notifierAutres }
export function initDates(c) { ctx = c; }

const jours = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);

// Prochaine occurrence (AAAA-MM-JJ) ou null si passée
export function prochaine(d, ref = aujourdhui()) {
  if (!d.date) return null;
  if (!d.annuel) return d.date >= ref ? d.date : null;
  const an = Number(ref.slice(0, 4));
  const md = d.date.slice(5);
  let c = `${an}-${md}`;
  if (c < ref) c = `${an + 1}-${md}`;
  return c;
}

export function aVenir(limiteJours = 30) {
  const ref = aujourdhui();
  return ctx.etat.dates
    .map((d) => ({ d, quand: prochaine(d, ref) }))
    .filter((x) => x.quand && jours(ref, x.quand) <= limiteJours)
    .sort((a, b) => a.quand.localeCompare(b.quand));
}

function libelle(x) {
  const n = jours(aujourdhui(), x.quand);
  const t = TYPES[x.d.type] || TYPES.autre;
  let age = "";
  if (x.d.annuel && ["anniversaire", "mariage"].includes(x.d.type)) {
    const ans = Number(x.quand.slice(0, 4)) - Number(x.d.date.slice(0, 4));
    if (ans > 0) age = ` (${ans} an${ans > 1 ? "s" : ""})`;
  }
  return { icone: t.icone, texte: `${x.d.titre}${age}`, quand: n === 0 ? "Aujourd'hui 🎉" : n === 1 ? "Demain" : `Dans ${n} jours` };
}

// Bloc pour l'accueil
export function blocDates() {
  const liste = aVenir(30).slice(0, 4);
  const ref = aujourdhui();
  const md = (iso) => iso.slice(5);
  const proches = (iso) => {
    const a = new Date(`2000-${md(iso)}T12:00:00`), b = new Date(`2000-${md(ref)}T12:00:00`);
    return Math.abs(a - b) <= 3 * 86400000;
  };
  const anciens = ctx.etat.souvenirs.filter((s) => s.date && s.date.slice(0, 4) < ref.slice(0, 4) && proches(s.date)).slice(0, 3);

  return el("div", {},
    el("div", { class: "entete-section" },
      el("h2", {}, "📅 À venir"),
      el("button", { class: "petit", onclick: fenetreDates }, "Gérer")
    ),
    liste.length
      ? el("div", { class: "carte liste-dates" }, liste.map((x) => {
          const l = libelle(x);
          return el("div", { class: "ligne-date" + (l.quand.startsWith("Aujourd") ? " jour-j" : "") },
            el("span", { class: "date-icone" }, l.icone),
            el("span", { class: "date-titre" }, l.texte),
            el("span", { class: "date-quand" }, l.quand));
        }))
      : el("p", { class: "vide" }, "Aucune date dans les 30 prochains jours. Ajoutez anniversaires et fêtes avec « Gérer »."),
    anciens.length ? el("div", { class: "carte il-y-a" },
      el("small", {}, "🕰️ Il y a un an ou plus, à la même période"),
      anciens.map((s) => el("button", { class: "ancien", onclick: () => ctx.ouvrirSouvenir(s) },
        s.vignette ? el("img", { src: s.vignette, alt: "" }) : el("span", { class: "grand-emoji" }, "📸"),
        el("span", {}, el("strong", {}, s.titre), el("small", {}, dateLongue(s.date)))))
    ) : null
  );
}

export function fenetreDates() {
  const titre = el("input", { maxlength: 60, placeholder: "Ex. : Anniversaire de Fatoumata" });
  const date = el("input", { type: "date" });
  const type = el("select", {}, Object.entries(TYPES).map(([k, t]) => el("option", { value: k }, `${t.icone} ${t.label}`)));
  const annuel = el("input", { type: "checkbox", checked: true, class: "case" });
  const liste = el("div", {});

  const majListe = () => {
    const tri = [...ctx.etat.dates].sort((a, b) => (prochaine(a) || "9").localeCompare(prochaine(b) || "9"));
    vider(liste, tri.length ? tri.map((d) => el("div", { class: "ligne-date" },
      el("span", { class: "date-icone" }, (TYPES[d.type] || TYPES.autre).icone),
      el("span", { class: "date-titre" }, d.titre, el("small", {}, ` ${dateLongue(d.date)}${d.annuel ? " · chaque année" : ""}`)),
      el("button", { class: "suppr-com", title: "Supprimer", onclick: () => {
        if (confirm(`Supprimer « ${d.titre} » ?`)) ecrire(fb.supprimerDoc("dates", d.id)).then(() => setTimeout(majListe, 300));
      } }, "×")
    )) : el("p", { class: "vide" }, "Aucune date enregistrée."));
  };

  vider(ctx.fenetre,
    el("h3", {}, "📅 Dates de famille"),
    liste,
    el("h4", {}, "Ajouter une date"),
    el("label", {}, "Intitulé"), titre,
    el("div", { class: "ligne" },
      el("div", {}, el("label", {}, "Date"), date),
      el("div", {}, el("label", {}, "Type"), type)),
    el("label", { class: "ligne-case" }, annuel, " Revient chaque année (anniversaire)"),
    el("p", { class: "aide" }, "Pour une fête à date variable (Tabaski, Ramadan…), décochez et saisissez la date de cette année. Pour un anniversaire, mettez l'année de naissance : l'âge s'affichera."),
    el("div", { class: "actions" },
      el("button", { class: "b-principal", onclick: () => {
        if (!titre.value.trim() || !date.value) return toast("Intitulé et date obligatoires.");
        ecrire(fb.ajouterDoc("dates", { titre: titre.value.trim(), date: date.value, type: type.value, annuel: annuel.checked, creePar: ctx.etat.user.uid, creeLe: Date.now() }), "Date ajoutée")
          .then(() => setTimeout(majListe, 300));
        titre.value = ""; date.value = "";
      } }, "Ajouter"),
      el("button", { onclick: () => ctx.fenetre.close() }, "Fermer"))
  );
  majListe();
  ctx.fenetre.showModal();
}
