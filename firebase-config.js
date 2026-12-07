// ============================================================
// À REMPLIR : collez ici la configuration de VOTRE projet Firebase
// (Console Firebase > Paramètres du projet > Vos applications > Web > Config)
// Ces clés ne sont pas secrètes : la protection des données est assurée
// par les règles Firestore (fichier firestore.rules).
// ============================================================
export const firebaseConfig = {
  apiKey: "AIzaSyAdYR87PY5BKaqLCdzReK90u-r7lal5tVo",
  authDomain: "defis-famille.firebaseapp.com",
  projectId: "defis-famille",
  storageBucket: "defis-famille.firebasestorage.app",
  messagingSenderId: "106989079398",
  appId: "1:106989079398:web:af125389163238263956a7"
};

// Adresse de l'administrateur (vous), en minuscules.
// La même adresse doit figurer dans firestore.rules.
export const ADMIN_EMAIL = "diichiaka@gmail.com";

// Serveur de notifications (application ntfy). Ne pas modifier.
export const NTFY = "https://ntfy.sh";
