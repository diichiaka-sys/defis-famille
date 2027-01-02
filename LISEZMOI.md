# Denbaya – Guide d'installation

Denbaya (« la famille » en bambara) : défis, souvenirs et causerie pour la famille.

Application web installable (PWA) pour Android. Les données sont stockées dans Firebase (Google), sur l'offre gratuite « Spark ». L'application est hébergée gratuitement sur GitHub Pages.

Durée : 30 à 45 minutes. Il faut un ordinateur avec Chrome pour les étapes 1 à 5. Prévoyez aussi un compte Google.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| index.html, style.css, app.js, util.js, souvenirs.js, social.js, dates.js, badges.js, rappels.js, modeles.js, sauvegarde.js, causerie.js | L'application |
| fb.js | Connexion à Firebase (ne pas modifier) |
| firebase-config.js | **À remplir** à l'étape 3 (configuration + votre adresse) |
| firestore.rules | Règles d'accès à copier dans Firebase à l'étape 2 |
| manifest.webmanifest, sw.js, icon-192.png, icon-512.png | Installation sur le téléphone et fonctionnement hors ligne |

## Étape 1 – Créer le projet Firebase

1. Allez sur https://console.firebase.google.com et connectez-vous avec votre compte Google.
2. Cliquez sur **Créer un projet**. Donnez-lui un nom, par exemple `defis-famille`. Google Analytics n'est pas nécessaire : vous pouvez le désactiver.
3. Dans le menu de gauche, ouvrez **Authentication** et cliquez sur **Commencer**.
4. Onglet **Sign-in method** : activez **Adresse e-mail/Mot de passe**, puis enregistrez.

Vous n'avez aucun compte à créer dans la console : chacun crée le sien depuis l'application (étape 6).

## Étape 2 – Créer la base de données et protéger l'accès

1. Dans le menu de gauche, ouvrez **Firestore Database** puis **Créer une base de données**.
2. Emplacement : choisissez une région européenne (par exemple `eur3` ou `europe-west1`), la plus proche du Mali. Ce choix est définitif.
3. Choisissez le **mode production**.
4. Ouvrez l'onglet **Règles**. Effacez son contenu et collez celui du fichier `firestore.rules`.
5. Remplacez `votre.adresse@gmail.com` par **votre** adresse, en minuscules. C'est la seule adresse à renseigner.
6. Cliquez sur **Publier**.

Tout le monde peut créer un compte depuis l'application, mais un nouveau compte ne voit rien tant que vous ne l'avez pas approuvé.

## Étape 3 – Relier l'application au projet

1. Cliquez sur la roue dentée, puis **Paramètres du projet**.
2. Dans **Vos applications**, cliquez sur l'icône Web `</>`. Donnez un nom (par exemple `defis`), ne cochez pas « Firebase Hosting », puis cliquez sur **Enregistrer l'application**.
3. Firebase affiche un bloc `const firebaseConfig = { apiKey: ..., ... }`.
4. Ouvrez le fichier `firebase-config.js` avec un éditeur de texte (Bloc-notes, par exemple). Remplacez chaque `COLLER_ICI` par la valeur correspondante.
5. Dans le même fichier, remplacez `votre.adresse@gmail.com` (ligne `ADMIN_EMAIL`) par votre adresse : la même que dans les règles. Enregistrez.

Ces clés ne sont pas secrètes : ce sont les règles de l'étape 2 qui protègent les données.

## Étape 4 – Mettre l'application en ligne (GitHub Pages)

1. Créez un compte gratuit sur https://github.com.
2. Cliquez sur **New repository**. Nom : `defis-famille`, visibilité **Public**, puis **Create repository**.
   L'offre gratuite de GitHub Pages exige un dépôt public. Le code est donc visible, mais vos données ne le sont pas : elles sont dans Firebase.
3. Cliquez sur **uploading an existing file**. Glissez tous les fichiers, puis cliquez sur **Commit changes**.
4. Allez dans **Settings** puis **Pages**. Sous Source, choisissez **Deploy from a branch**, branche `main`, dossier `/ (root)`, puis **Save**.
5. Une à deux minutes plus tard, l'adresse s'affiche : `https://VOTRE-NOM.github.io/defis-famille/`.

## Étape 5 – Autoriser l'adresse dans Firebase

Dans **Authentication**, ouvrez **Settings** puis **Domaines autorisés**. Cliquez sur **Ajouter un domaine** et saisissez `VOTRE-NOM.github.io`.

## Étape 6 – Installer et créer les comptes

1. Sur votre téléphone, ouvrez l'adresse de l'étape 4 dans **Chrome**.
2. Ouvrez le menu ⋮, puis choisissez **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
3. Ouvrez l'application, puis touchez « Pas encore de compte ? En créer un ». Saisissez votre prénom, **votre adresse (celle des règles)** et un mot de passe.
   **Créez votre compte en premier**, avant de transmettre l'adresse de l'application à qui que ce soit. Votre compte a directement accès à tout.
4. Votre femme fait la même chose sur son téléphone, avec sa propre adresse. Elle voit alors l'écran « Demande envoyée ».
5. Vous recevez une notification. Dans l'onglet Défis, rubrique « Demandes d'accès », touchez **Approuver**. Son application s'ouvre aussitôt.

## Étape 7 – Activer les notifications (chaque membre)

Les notifications arrivent directement de l'application (voir « Notifications » plus bas).

1. Installez **ntfy** depuis le Play Store.
2. Dans Défis en famille, touchez 🔔 en haut de l'écran. L'application affiche votre canal personnel (par exemple `defis-k3m9…`). Touchez **Copier**.
3. Dans ntfy, touchez **+**, collez le nom du canal, puis **S'abonner**.
4. Revenez dans Défis en famille et touchez **Tester** : une notification doit arriver.

Vous êtes prévenu dans ces cas :

| Événement | Qui reçoit la notification |
|---|---|
| Nouvelle demande d'accès | L'administrateur |
| Accès approuvé | Le nouveau membre |
| Nouveau défi | La personne défiée |
| Défi accepté, refusé ou abandonné | Le lanceur |
| Réalisation déclarée (preuve envoyée) | Le lanceur |
| Défi validé, non validé ou déclaré échoué | La personne défiée |
| Récompense remise | La personne défiée |

Toucher la notification ouvre l'application. Sans réseau, la notification est gardée sur le téléphone, puis envoyée au retour de la connexion (pendant que l'application est ouverte).

Le nom du canal fonctionne comme un mot de passe : ne le partagez pas. Les notifications ne contiennent que le prénom, le titre du défi et la récompense, jamais les photos.

## Fonctionnement

1. **Lancer** : onglet Nouveau. Vous indiquez le titre, la catégorie, les points, l'échéance et, si vous voulez, une récompense.
2. **Répondre** : la personne défiée accepte ou refuse. Un refus peut être motivé.
3. **Réaliser** : la personne défiée appuie sur « J'ai réussi » et ajoute une photo et/ou un commentaire.
4. **Valider** : c'est le lanceur qui valide, ou qui renvoie le défi avec un motif. Une fois l'échéance dépassée, il peut aussi le déclarer échoué.
5. **Récompense** : quand la récompense a été donnée, le lanceur la marque comme remise.

Seuls les défis validés rapportent des points. L'onglet Scores affiche le classement du mois, de l'année ou de toute la période.

## Souvenirs, couverture et profils

- **Couverture** : sur l'accueil, touchez ✏️ pour choisir la photo de famille et le nom affiché. Tout membre approuvé peut la changer.
- **Photo de profil** : touchez votre avatar en haut à droite.
- **Souvenirs** : onglet 📸. Un souvenir contient un titre, une date, un récit, jusqu'à 6 photos et un clip vidéo. Les clips de plus de 30 secondes sont coupés, et les vidéos lourdes sont réduites. La réduction se fait en temps réel : un clip de 30 secondes demande environ 30 secondes de préparation. Une connexion internet est nécessaire pour publier.
- **Défi réussi** : le bouton « 📸 Garder en souvenir » en fait un souvenir, avec la photo de preuve.
- **Capacité** : la base gratuite contient 1 Go. Une photo pèse environ 0,2 Mo et un clip de 30 secondes entre 1,5 et 6 Mo.

## Autres fonctions

- **Suivi jour par jour** : à la création (case « Suivi jour par jour » et premier jour), ou plus tard avec le bouton « 📅 Suivi jour par jour » (pour le lanceur). La personne défiée coche chaque journée, avec une photo ou une note si elle le souhaite. Elle peut aussi rattraper la veille. Le lanceur reçoit une notification à chaque journée cochée.
- **Rappels** : à 20 h, pour chaque journée pas encore cochée, et la veille de l'échéance à 9 h. Pour les dates de famille, la veille à 18 h et le jour même à 8 h. Ils sont programmés à l'ouverture de l'application, au plus 3 jours à l'avance (limite de ntfy) : il faut donc ouvrir l'application au moins tous les 2 ou 3 jours.
- **Défi à deux** : cochez « Défi à deux » à la création. Quand l'autre accepte, le même défi est créé pour vous, et la carte affiche le face-à-face.
- **Encouragements** : des réactions (👏 💪 ❤️ 🎉 😂) et des commentaires sous les défis et les souvenirs.
- **Niveaux, séries et badges** : dans l'onglet Scores.
- **Dates de famille** : rubrique « À venir » sur l'accueil, bouton « Gérer ». La rubrique « Il y a un an » rappelle les souvenirs de la même période.
- **Enfants** : dans Mon profil, rubrique « Enfants ». Ces profils n'ont pas d'adresse e-mail : le parent accepte et coche leurs défis, et reçoit leurs notifications.
- **Sauvegarde** : dans Mon profil, « Télécharger la sauvegarde ». Le fichier ZIP contient tous les souvenirs (photos, vidéos, récits) et l'historique au format JSON.

## Notifications (serveur Apps Script)

Les notifications passent par Firebase Cloud Messaging. Elles sont envoyées par un script Google Apps Script, « Denbaya notifications », sur le compte de l'administrateur (code : `serveur-notifications.gs`).
- Chaque membre touche une fois « Activer sur ce téléphone » dans son profil.
- Le script vérifie que l'expéditeur est un membre approuvé, puis envoie les notifications aux téléphones abonnés.
- Un déclencheur horaire envoie les rappels : 20 h (journée non cochée), 9 h (veille d'échéance), 18 h et 8 h (dates de famille).
- Pour modifier le script : script.google.com › Denbaya notifications. Après une modification, utilisez « Déployer › Gérer les déploiements › Modifier › Nouvelle version », pour garder la même adresse.

## Causerie

- **Onglet 💬** : un fil « Famille » pour tous, et une conversation privée avec chaque membre. Une conversation privée n'est lisible que par ses deux participants : ce sont les règles Firestore qui l'imposent.
- **Contenu** : textes, photos, messages vocaux d'une minute au plus (micro à autoriser dans Chrome), réponses à un message précis, réactions (touchez un message), suppression de ses propres messages.
- **Suivi** : « Vu », « … écrit », pastille des conversations non lues.
- **Notifications** : une par message. La cloche 🔔 en haut d'une conversation les coupe pour cette conversation uniquement.
- **Limites** : l'application charge les 200 derniers messages, et le bouton « Messages plus anciens » donne la suite. La sauvegarde ZIP ne contient pas les conversations.

## Jeu des complices (onglet 💞 Jeu)

- « Nouvelle manche » : choisir l'autre joueur, la longueur (5, 8 ou 10 questions) et les thèmes. « Notre couple » contient les questions plus personnelles.
- Chacun répond de son côté : pour soi, et en devinant la réponse de l'autre. Les réponses ne sont lisibles par l'autre joueur qu'une fois que les deux ont terminé (règles Firestore `jeux`, `reponsesJeu`).
- Révélation question par question. Questions « Qui de nous deux » et « Choix » : vérification automatique. Réponses libres : la personne concernée juge « Juste », « Presque » (½ point) ou « Faux ».
- Score de complicité = bonnes réponses / comparaisons. Les points du jeu sont séparés des points des défis.
- « Nos questions » : ajouter vos propres questions ; `{autre}` insère le prénom de l'autre joueur.
- Une manche n'est visible que par ses deux joueurs. Elle n'est pas incluse dans la sauvegarde ZIP.

## Ajouter un membre de la famille

Envoyez-lui l'adresse de l'application. Il crée son compte, vous approuvez sa demande, puis il active ses notifications (étape 7). Ni la console Firebase ni le code ne sont à modifier.

Si vous refusez une demande, son profil est supprimé. Son compte de connexion reste dans Firebase › Authentication › Users, d'où vous pouvez le supprimer si vous le souhaitez.

## Mettre à jour l'application

Remplacez les fichiers modifiés dans le dépôt GitHub. Dans `sw.js`, augmentez aussi le numéro de version (`defis-v3` devient `defis-v4`), sinon les téléphones garderont l'ancienne version en mémoire.

## Limites de cette version

- **Notifications via ntfy.** Elles passent par le serveur public ntfy.sh et dépendent de son bon fonctionnement. Il n'y a pas de rappel automatique avant une échéance : il faudrait un serveur pour cela.
- **Les photos sont réduites** (1024 px au maximum, environ 100 à 200 Ko) et stockées dans Firestore. Le stockage Firebase « Storage » n'est pas utilisé, car il exige désormais l'offre payante.
- **Hors ligne**, l'application affiche les dernières données reçues. Les actions faites sans réseau sont envoyées au retour de la connexion.
- **Pour une famille**, la consommation reste très en dessous des quotas de l'offre gratuite Spark. Les quotas sont affichés dans la console Firebase, onglet **Utilisation**.
