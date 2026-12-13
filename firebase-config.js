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

// Notifications push : clé publique « Web Push » (Firebase > Paramètres > Cloud Messaging)
// et adresse du petit serveur Google Apps Script qui envoie les notifications.
export const VAPID_KEY = "BIOm1iTxDC2ahK6v7_MaQZkVRN6KXkutOv6Z_vicKnjRWEZuC2cQ-8eZUQbPF8leSR6PF68JzHSTx6M3elUvmrw";
export const PUSH_URL = "https://script.google.com/macros/s/AKfycbxh-Kcejwvi5gIOO_iucsxvmK-WKCaq2dyNgpw8EAX-jgst6qzOVZPcm-mDe_FgLGtT/exec";
