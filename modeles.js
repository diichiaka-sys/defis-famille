// Modèles de défis prêts à lancer. jours = durée ; suivi = cocher chaque jour.
export const MODELES = [
  { categorie: "sport", titre: "30 minutes de marche par jour", description: "Au moins 30 minutes de marche rapide chaque jour. Cocher chaque soir, avec une photo du podomètre si possible.", points: 50, jours: 14, suivi: true },
  { categorie: "sport", titre: "10 000 pas par jour", description: "Atteindre 10 000 pas chaque jour (podomètre du téléphone).", points: 40, jours: 7, suivi: true },
  { categorie: "sport", titre: "10 minutes d'étirements chaque matin", description: "Étirements doux au réveil, 10 minutes.", points: 30, jours: 14, suivi: true },
  { categorie: "sport", titre: "3 séances de sport par semaine", description: "12 séances de 30 à 45 minutes en 4 semaines : marche, aérobic, vélo ou salle.", points: 80, jours: 28, suivi: false },
  { categorie: "sport", titre: "Une semaine sans boissons sucrées", description: "Eau, thé ou jus maison sans sucre ajouté pendant 7 jours.", points: 30, jours: 7, suivi: true },
  { categorie: "educatif", titre: "Lire 20 pages par jour", description: "Lire au moins 20 pages d'un livre chaque jour.", points: 40, jours: 14, suivi: true },
  { categorie: "educatif", titre: "Apprendre une nouvelle sourate", description: "Réciter la sourate choisie sans erreur à la fin du défi.", points: 50, jours: 14, suivi: false },
  { categorie: "educatif", titre: "10 mots d'une nouvelle langue", description: "Apprendre 10 mots (anglais, arabe, bambara, soninké…) et les réciter à la fin.", points: 30, jours: 7, suivi: false },
  { categorie: "educatif", titre: "Regarder un documentaire et le résumer", description: "Choisir un documentaire, le regarder et en raconter l'essentiel en 5 minutes.", points: 20, jours: 7, suivi: false },
  { categorie: "socioculturel", titre: "Cuisiner un plat jamais préparé", description: "Préparer un plat nouveau pour la famille. Photo du plat comme preuve.", points: 30, jours: 7, suivi: false },
  { categorie: "socioculturel", titre: "Appeler un parent éloigné chaque semaine", description: "Un appel par semaine à un parent qu'on voit peu.", points: 30, jours: 28, suivi: false },
  { categorie: "socioculturel", titre: "Organiser une sortie en famille", description: "Choisir le lieu, prévoir le budget et organiser la sortie.", points: 40, jours: 14, suivi: false },
  { categorie: "socioculturel", titre: "Repas sans téléphone", description: "Aucun téléphone à table pendant les repas, chaque jour.", points: 30, jours: 7, suivi: true },
  { categorie: "autre", titre: "Ranger et trier un placard", description: "Vider, trier, donner ce qui ne sert plus, ranger.", points: 20, jours: 3, suivi: false },
  { categorie: "autre", titre: "Mettre de côté 1 000 FCFA par jour", description: "Épargner 1 000 FCFA chaque jour dans une tirelire.", points: 50, jours: 30, suivi: true }
];
