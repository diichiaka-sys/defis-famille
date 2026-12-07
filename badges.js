// Séries, badges et niveaux, calculés à partir des données.
import { aujourdhui } from "./util.js";

export const NIVEAUX = [
  { min: 0, nom: "Débutant", icone: "🌱" },
  { min: 100, nom: "Motivé", icone: "💪" },
  { min: 300, nom: "Champion", icone: "🏅" },
  { min: 600, nom: "Expert", icone: "🏆" },
  { min: 1000, nom: "Légende", icone: "👑" }
];

export const BADGES = [
  { id: "premier", icone: "🥇", nom: "Premier défi réussi", test: (s) => s.reussis >= 1 },
  { id: "cinq", icone: "🏅", nom: "5 défis réussis", test: (s) => s.reussis >= 5 },
  { id: "dix", icone: "🏆", nom: "10 défis réussis", test: (s) => s.reussis >= 10 },
  { id: "serie7", icone: "🔥", nom: "7 jours d'affilée", test: (s) => s.record >= 7 },
  { id: "serie14", icone: "⚡", nom: "14 jours d'affilée", test: (s) => s.record >= 14 },
  { id: "serie30", icone: "🌟", nom: "30 jours d'affilée", test: (s) => s.record >= 30 },
  { id: "polyvalent", icone: "🎨", nom: "Réussi dans 3 catégories", test: (s) => s.categories >= 3 },
  { id: "duel", icone: "⚔️", nom: "Défi à deux réussi", test: (s) => s.duels >= 1 },
  { id: "genereux", icone: "🎁", nom: "5 récompenses données", test: (s) => s.donnees >= 5 },
  { id: "photographe", icone: "📸", nom: "10 souvenirs partagés", test: (s) => s.souvenirs >= 10 }
];

const jourAvant = (iso) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

export function statistiques(uid, defis, souvenirs) {
  const siens = defis.filter((d) => d.pourQui === uid);
  const reussis = siens.filter((d) => d.statut === "reussi");
  // Jours cochés, tous défis confondus
  const jours = new Set();
  siens.forEach((d) => Object.keys(d.jours || {}).forEach((j) => jours.add(j)));
  const tries = [...jours].sort();
  let record = 0, courant = 0, prec = null;
  tries.forEach((j) => {
    courant = prec && jourAvant(j) === prec ? courant + 1 : 1;
    record = Math.max(record, courant);
    prec = j;
  });
  // Série en cours : se termine aujourd'hui ou hier
  let serie = 0;
  let j = jours.has(aujourdhui()) ? aujourdhui() : jourAvant(aujourdhui());
  while (jours.has(j)) { serie++; j = jourAvant(j); }

  const points = reussis.reduce((s, d) => s + (d.points || 0), 0);
  return {
    points,
    reussis: reussis.length,
    categories: new Set(reussis.map((d) => d.categorie)).size,
    duels: reussis.filter((d) => d.duel).length,
    donnees: defis.filter((d) => d.creePar === uid && d.recompenseRemise).length,
    souvenirs: souvenirs.filter((s) => s.creePar === uid).length,
    record,
    serie
  };
}

export function niveau(points) {
  let n = NIVEAUX[0], suivant = null;
  NIVEAUX.forEach((x, i) => { if (points >= x.min) { n = x; suivant = NIVEAUX[i + 1] || null; } });
  return { ...n, suivant, reste: suivant ? suivant.min - points : 0 };
}

export const badgesObtenus = (stats) => BADGES.filter((b) => b.test(stats)).map((b) => b.id);
