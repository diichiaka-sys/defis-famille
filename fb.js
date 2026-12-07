// Accès à Firebase (connexion + base Firestore). Toute l'application passe par ce fichier.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const configureOk = !String(firebaseConfig.apiKey).includes("COLLER_ICI");

let auth, db;
if (configureOk) {
  const app = initializeApp(firebaseConfig);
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
