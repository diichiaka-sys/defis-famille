// Banque de questions du Jeu des complices.
// t : "qui"   → « Qui de nous deux… » : chacun désigne une personne, point si les deux désignent la même.
//     "nous"  → fait partagé : chacun répond, point si les réponses concordent (validé par un joueur).
//     "choix" → chacun répond pour soi et devine la réponse de l'autre parmi les options.
//     "libre" → chacun répond pour soi et devine la réponse de l'autre ; la personne concernée juge.
// {autre} est remplacé par le prénom de l'autre joueur.

export const THEMES = {
  gouts: { label: "Goûts", icone: "🍲" },
  habitudes: { label: "Habitudes", icone: "⏰" },
  souvenirs: { label: "Souvenirs", icone: "📷" },
  reves: { label: "Rêves et projets", icone: "✈️" },
  couple: { label: "Notre couple", icone: "💞" },
  famille: { label: "Famille", icone: "🏡" }
};

const Q = [];
const ajout = (theme, t, liste) => liste.forEach((x) => {
  const [q, o] = Array.isArray(x) ? x : [x];
  Q.push({ theme, t, q, ...(o ? { o } : {}) });
});

// ---------- Goûts ----------
ajout("gouts", "libre", [
  "Ton plat préféré ?",
  "Ta boisson préférée ?",
  "Ta couleur préférée ?",
  "Ton fruit préféré ?",
  "Le plat que tu n'aimes pas du tout ?",
  "Ton chanteur ou ta chanteuse préféré(e) ?",
  "La chanson que tu écoutes en ce moment ?",
  "L'émission ou la série que tu ne rates pas ?",
  "Le cadeau qui te ferait le plus plaisir ?",
  "Ta ville préférée au Mali ?",
  "Le parfum ou l'odeur que tu préfères ?"
]);
ajout("gouts", "choix", [
  ["Plutôt thé ou café ?", ["Thé", "Café", "Aucun des deux"]],
  ["Plutôt sucré ou salé ?", ["Sucré", "Salé"]],
  ["Tô ou riz ?", ["Tô", "Riz", "Les deux pareil"]],
  ["Pour une fête, tu préfères porter…", ["Du bazin", "Du wax", "Une tenue moderne"]],
  ["Plutôt viande, poisson ou poulet ?", ["Viande", "Poisson", "Poulet"]],
  ["Musique traditionnelle ou moderne ?", ["Traditionnelle", "Moderne", "Les deux"]],
  ["Ta saison préférée ?", ["Saison froide", "Saison chaude", "Hivernage"]],
  ["La sortie idéale ?", ["Restaurant", "Promenade", "Visite à la famille", "Rester à la maison"]]
]);

// ---------- Habitudes ----------
ajout("habitudes", "libre", [
  "La première chose que tu fais au réveil ?",
  "Ce qui t'énerve le plus au quotidien ?",
  "Ton moment préféré de la journée ?",
  "La tâche de la maison que tu détestes ?",
  "Ce que tu fais pour te détendre ?",
  "Le mot ou l'expression que tu répètes tout le temps ?",
  "Ce que tu ne peux pas t'empêcher de grignoter ?"
]);
ajout("habitudes", "choix", [
  ["Tu es plutôt du matin ou du soir ?", ["Du matin", "Du soir"]],
  ["Combien de temps pour te préparer avant de sortir ?", ["Moins de 15 min", "15 à 30 min", "30 min à 1 h", "Plus d'1 h"]],
  ["Quand tu es fatigué(e), tu préfères…", ["Dormir", "Regarder la télé", "Parler avec quelqu'un", "Être seul(e)"]],
  ["Ton téléphone, tu le regardes…", ["Rarement", "Souvent", "Tout le temps"]],
  ["Après une dispute, tu…", ["En parles tout de suite", "Attends d'être calme", "Boudes un peu", "Fais le premier pas"]],
  ["Ton jour préféré de la semaine ?", ["Vendredi", "Samedi", "Dimanche", "Un jour de semaine"]]
]);
ajout("habitudes", "qui", [
  "Qui de nous deux est le plus gourmand ?",
  "Qui de nous deux dort le plus ?",
  "Qui de nous deux se lève le premier ?",
  "Qui de nous deux est le plus souvent en retard ?",
  "Qui de nous deux cuisine le mieux ?",
  "Qui de nous deux passe le plus de temps au téléphone ?",
  "Qui de nous deux est le plus drôle ?",
  "Qui de nous deux dépense le plus ?",
  "Qui de nous deux est le plus sportif ?",
  "Qui de nous deux s'énerve le plus vite ?",
  "Qui de nous deux est le plus bavard ?",
  "Qui de nous deux range le mieux ?",
  "Qui de nous deux oublie le plus ses affaires ?",
  "Qui de nous deux chante le plus faux ?"
]);

// ---------- Souvenirs ----------
ajout("souvenirs", "libre", [
  "Ton meilleur souvenir d'enfance ?",
  "Ton plus beau souvenir avec {autre} ?",
  "La première chose que tu as remarquée chez {autre} ?",
  "Ton plus beau voyage ?",
  "Le métier dont tu rêvais enfant ?",
  "Ton plus grand fou rire ?",
  "Le jour où tu as été le plus fier ou la plus fière ?",
  "L'école ou le professeur qui t'a le plus marqué(e) ?"
]);
ajout("souvenirs", "nous", [
  "Le lieu de notre première rencontre ?",
  "Le mois et l'année de notre mariage ?",
  "Notre plus beau jour passé ensemble ?",
  "Notre premier voyage ensemble ?",
  "Notre plus gros fou rire ensemble ?",
  "La chanson qui nous rappelle notre histoire ?"
]);

// ---------- Rêves et projets ----------
ajout("reves", "libre", [
  "Le pays que tu rêves de visiter ?",
  "Ton plus grand rêve ?",
  "Si tu gagnais beaucoup d'argent, ta première dépense ?",
  "Le projet que tu veux réaliser cette année ?",
  "Où aimerais-tu vivre plus tard ?",
  "Ce que tu voudrais apprendre ?",
  "À quoi ressemble ta maison idéale ?"
]);
ajout("reves", "choix", [
  ["Les vacances idéales ?", ["Au village", "Au bord de l'eau", "À l'étranger", "À la maison"]],
  ["Dans 10 ans, tu te vois surtout…", ["Au même endroit", "Dans une autre ville du Mali", "À l'étranger"]]
]);
ajout("reves", "nous", [
  "Notre prochain grand projet ensemble ?"
]);

// ---------- Notre couple ----------
ajout("couple", "libre", [
  "Ce que tu préfères chez {autre} ?",
  "Ce que fait {autre} qui te touche le plus ?",
  "Ce que tu voudrais que {autre} fasse plus souvent ?",
  "Le moment où tu as su que {autre} était la bonne personne ?",
  "Ce qui te rend fier ou fière de notre couple ?",
  "Le petit geste de {autre} qui te fait plaisir ?",
  "Ce que dit {autre} qui te fait toujours rire ?",
  "Ce qui te manque quand {autre} est absent(e) ?",
  "Un petit défaut de {autre} que tu trouves mignon ?",
  "Ce que tu as appris grâce à {autre} ?",
  "Le mot qui décrit le mieux notre couple ?",
  "Ce qu'on devrait faire ensemble cette année ?",
  "La qualité de {autre} que tu voudrais transmettre aux enfants ?",
  "Ce qui t'inquiète parfois pour notre couple ?"
]);
ajout("couple", "choix", [
  ["Pour te faire plaisir, {autre} devrait plutôt…", ["Te dire un mot gentil", "T'offrir un cadeau", "Passer du temps avec toi", "T'aider dans une tâche"]],
  ["Une soirée idéale à deux ?", ["Dîner au restaurant", "Promenade", "Film à la maison", "Causer sur la terrasse"]],
  ["Tu préfères qu'on te dise « je t'aime »…", ["En paroles", "Par des gestes", "Par des cadeaux", "Par des messages"]],
  ["Combien d'enfants, idéalement ?", ["1 ou 2", "3 ou 4", "5 ou plus", "Autant que Dieu voudra"]],
  ["Quand tu as un souci, tu préfères que {autre}…", ["T'écoute sans rien dire", "Te donne un conseil", "Te change les idées", "Te laisse tranquille"]]
]);
ajout("couple", "qui", [
  "Qui de nous deux a fait le premier pas ?",
  "Qui de nous deux dit « je t'aime » le plus souvent ?",
  "Qui de nous deux est le plus romantique ?",
  "Qui de nous deux est le plus jaloux ?",
  "Qui de nous deux s'excuse le plus vite après une dispute ?",
  "Qui de nous deux est le plus patient ?",
  "Qui de nous deux a le plus changé depuis le mariage ?",
  "Qui de nous deux pense le plus aux dates importantes ?",
  "Qui de nous deux gère le mieux l'argent du ménage ?",
  "Qui de nous deux est le plus têtu ?",
  "Qui de nous deux fait le plus de surprises ?",
  "Qui de nous deux pleure le plus facilement ?"
]);

// ---------- Famille ----------
ajout("famille", "libre", [
  "La personne de ta famille dont tu es le plus proche ?",
  "La tradition familiale que tu préfères ?",
  "Le conseil de tes parents que tu suis encore ?",
  "Le plat de ta mère que tu préfères ?",
  "La personne de la famille qui te fait le plus rire ?",
  "Ce que tu voudrais qu'on fasse tous ensemble en famille ?"
]);
ajout("famille", "choix", [
  ["Ta fête préférée ?", ["Tabaski", "Fin du Ramadan", "Maouloud", "Nouvel an"]]
]);
ajout("famille", "qui", [
  "Qui de nous deux a le plus de patience avec les enfants ?",
  "Qui de nous deux appelle le plus souvent la famille ?",
  "Qui de nous deux reçoit le mieux les invités ?"
]);

export const QUESTIONS = Q.map((x, i) => ({ id: "b" + String(i + 1).padStart(3, "0"), ...x }));
