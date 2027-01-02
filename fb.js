// Accès à Firebase (connexion + base Firestore). Toute l'application passe par ce fichier.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot,
  arrayUnion, arrayRemove, query, where, orderBy, limit, deleteField
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getMessaging, getToken, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import { firebaseConfig } from "./firebase-config.js";

export const configureOk = !String(firebaseConfig.apiKey).includes("COLLER_ICI");

let app, auth, db;
if (configureOk) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  auth.languageCode = "fr";
  // Cache local : l'application reste lisible hors ligne et
  // les modifications sont envoyées au retour de la connexion.
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });
}

const enListe = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

export const ecouterAuth = (cb) =>
  onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: (u.email || "").toLowerCase() } : null));
export const connexion = (email, mdp) => signInWithEmailAndPassword(auth, email, mdp);
export const creerCompte = (email, mdp) => createUserWithEmailAndPassword(auth, email, mdp);
export const deconnexion = () => signOut(auth);
export const reinitMdp = (email) => sendPasswordResetEmail(auth, email);

export const ecouterMembres = (cb, err) =>
  onSnapshot(collection(db, "membres"), (s) => cb(enListe(s)), err);
export const ecouterDefis = (cb, err) =>
  onSnapshot(collection(db, "defis"), (s) => cb(enListe(s)), err);

export const getMembre = async (uid) => {
  const s = await getDoc(doc(db, "membres", uid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
};
export const setMembre = (uid, data) => setDoc(doc(db, "membres", uid), data, { merge: true });
export const supprimerMembre = (uid) => deleteDoc(doc(db, "membres", uid));
export const ecouterMembre = (uid, cb, err) =>
  onSnapshot(doc(db, "membres", uid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), err);

export const getConfig = async () => {
  const s = await getDoc(doc(db, "config", "general"));
  return s.exists() ? s.data() : {};
};
export const setConfig = (data) => setDoc(doc(db, "config", "general"), data, { merge: true });

export const ajouterDefi = (data) => addDoc(collection(db, "defis"), data);
export const majDefi = (id, data) => updateDoc(doc(db, "defis", id), data);
export const supprimerDefi = (id) => deleteDoc(doc(db, "defis", id));

export const setPreuve = (id, data) => setDoc(doc(db, "preuves", id), data);
export const getPreuve = async (id) => {
  const s = await getDoc(doc(db, "preuves", id));
  return s.exists() ? s.data() : null;
};

// ---------- Famille (couverture, nom) ----------
export const ecouterFamille = (cb, err) =>
  onSnapshot(doc(db, "famille", "general"), (s) => cb(s.exists() ? s.data() : {}), err);
export const setFamille = (data) => setDoc(doc(db, "famille", "general"), data, { merge: true });

// ---------- Souvenirs ----------
export const nouvelIdSouvenir = () => doc(collection(db, "souvenirs")).id;
export const ecouterSouvenirs = (cb, err) =>
  onSnapshot(collection(db, "souvenirs"), (s) => cb(enListe(s)), err);
export const setSouvenir = (id, data) => setDoc(doc(db, "souvenirs", id), data);
export const supprimerSouvenir = (id) => deleteDoc(doc(db, "souvenirs", id));
export const basculerCoeur = (id, uid, on) =>
  updateDoc(doc(db, "souvenirs", id), { coeurs: on ? arrayUnion(uid) : arrayRemove(uid) });

// Médias (photos et morceaux de vidéo), chargés à la demande
export const setMedia = (id, data) => setDoc(doc(db, "medias", id), data);
export const getMedia = async (id) => {
  const s = await getDoc(doc(db, "medias", id));
  return s.exists() ? s.data() : null;
};
export const supprimerMedia = (id) => deleteDoc(doc(db, "medias", id));

// ---------- Accès générique ----------
export const nouvelId = (col) => doc(collection(db, col)).id;
export const ecouterCollection = (col, cb, err) =>
  onSnapshot(collection(db, col), (s) => cb(enListe(s)), err);
export const ajouterDoc = (col, data) => addDoc(collection(db, col), data);
export const setDocument = (col, id, data, fusion = false) =>
  setDoc(doc(db, col, id), data, fusion ? { merge: true } : {});
export const majDoc = (col, id, data) => updateDoc(doc(db, col, id), data);
export const supprimerDoc = (col, id) => deleteDoc(doc(db, col, id));
export const getDocument = async (col, id) => {
  const s = await getDoc(doc(db, col, id));
  return s.exists() ? { id: s.id, ...s.data() } : null;
};

// ---------- Causerie ----------
export const champSupprime = () => deleteField();
export const ecouterConv = (cid, cb, err) =>
  onSnapshot(doc(db, "conversations", cid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), err);
export const ecouterConvsPrivees = (uid, cb, err) =>
  onSnapshot(query(collection(db, "conversations"), where("membres", "array-contains", uid)), (s) => cb(enListe(s)), err);
export const majConv = (cid, data) => setDoc(doc(db, "conversations", cid), data, { merge: true });
export const ecouterMessages = (cid, n, cb, err) =>
  onSnapshot(query(collection(db, "conversations", cid, "messages"), orderBy("le", "desc"), limit(n)),
    (s) => cb(enListe(s).reverse()), err);
export const envoyerMessage = (cid, data) => addDoc(collection(db, "conversations", cid, "messages"), data);
export const majMessage = (cid, mid, data) => updateDoc(doc(db, "conversations", cid, "messages", mid), data);
export const supprimerMessage = (cid, mid) => deleteDoc(doc(db, "conversations", cid, "messages", mid));

// ---------- Jeu des complices ----------
export const ecouterJeux = (uid, cb, err) =>
  onSnapshot(query(collection(db, "jeux"), where("joueurs", "array-contains", uid)), (s) => cb(enListe(s)), err);

// ---------- Notifications push (Firebase Cloud Messaging) ----------
export async function jetonPush(vapidKey, registration) {
  if (!(await isSupported())) throw new Error("Notifications non prises en charge par ce navigateur.");
  return getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
}
export const idToken = () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.reject(new Error("non connecté")));
