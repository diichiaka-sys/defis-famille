// Serveur de notifications de l'application « Denbaya » (Google Apps Script).
// - doPost : reçoit une demande d'envoi depuis l'application, vérifie l'expéditeur,
//   puis envoie les notifications par Firebase Cloud Messaging.
// - rappels : déclenché chaque heure ; rappels du soir, veille d'échéance, dates de famille.
// Aucune clé secrète : le script agit avec le compte Google du propriétaire du projet Firebase.

const PROJET = "defis-famille";
const API_KEY = "AIzaSyAdYR87PY5BKaqLCdzReK90u-r7lal5tVo"; // clé publique du projet (déjà dans l'application)
const ADMIN = "diichiaka@gmail.com";
const APP_URL = "https://diichiaka-sys.github.io/defis-famille/";
const FUSEAU = "Africa/Bamako";
const FS = "https://firestore.googleapis.com/v1/projects/" + PROJET + "/databases/(default)/documents";

function entetes_() {
  return { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": PROJET };
}

// ---------- Lecture Firestore ----------
function valeur_(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("mapValue" in v) return champs_(v.mapValue.fields || {});
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(valeur_);
  return null;
}
function champs_(f) {
  const o = {};
  Object.keys(f || {}).forEach(function (k) { o[k] = valeur_(f[k]); });
  return o;
}
function lireDoc_(chemin) {
  const r = UrlFetchApp.fetch(FS + "/" + chemin, { headers: entetes_(), muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error("Firestore " + r.getResponseCode() + " " + r.getContentText().slice(0, 200));
  const d = JSON.parse(r.getContentText());
  const o = champs_(d.fields);
  o.id = d.name.split("/").pop();
  return o;
}
function lister_(collection) {
  const tout = [];
  let page = "";
  do {
    const r = UrlFetchApp.fetch(FS + "/" + collection + "?pageSize=300" + (page ? "&pageToken=" + page : ""),
      { headers: entetes_(), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("Firestore " + r.getResponseCode() + " " + r.getContentText().slice(0, 200));
    const d = JSON.parse(r.getContentText());
    (d.documents || []).forEach(function (doc) {
      const o = champs_(doc.fields);
      o.id = doc.name.split("/").pop();
      tout.push(o);
    });
    page = d.nextPageToken || "";
  } while (page);
  return tout;
}
function retirerJeton_(uid, cle) {
  // Supprime un jeton périmé du profil
  UrlFetchApp.fetch(FS + "/membres/" + uid + "?updateMask.fieldPaths=" + encodeURIComponent("push.`" + cle + "`"),
    { method: "patch", headers: entetes_(), contentType: "application/json", payload: JSON.stringify({ fields: {} }), muteHttpExceptions: true });
}

// ---------- Envoi ----------
function envoyerA_(uids, msg, cache) {
  cache = cache || {};
  const lire = function (u) { if (!(u in cache)) cache[u] = lireDoc_("membres/" + u); return cache[u]; };
  let n = 0;
  const vus = {};
  uids.forEach(function (uid) {
    let m = lire(uid);
    if (!m) return;
    let titre = msg.titre;
    if (m.gere && m.parent) { titre = titre + " (pour " + m.prenom + ")"; m = lire(m.parent); if (!m) return; }
    if (vus[m.id]) return;
    vus[m.id] = true;
    const push = m.push || {};
    Object.keys(push).forEach(function (cle) {
      const jeton = push[cle] && push[cle].t;
      if (!jeton) return;
      const corps = {
        message: {
          token: jeton,
          data: { titre: String(titre || ""), corps: String(msg.corps || ""), lien: String(msg.lien || APP_URL), tag: String(msg.tag || "") },
          webpush: { headers: { Urgency: "high", TTL: "86400" } }
        }
      };
      const r = UrlFetchApp.fetch("https://fcm.googleapis.com/v1/projects/" + PROJET + "/messages:send",
        { method: "post", headers: entetes_(), contentType: "application/json", payload: JSON.stringify(corps), muteHttpExceptions: true });
      const code = r.getResponseCode();
      if (code === 200) n++;
      else if (code === 404 || /UNREGISTERED|registration-token-not-registered/.test(r.getContentText())) retirerJeton_(m.id, cle);
      else console.warn("FCM " + code + " " + r.getContentText().slice(0, 300));
    });
  });
  return n;
}

// ---------- Point d'entrée de l'application ----------
function reponse_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function verifier_(idToken) {
  if (!idToken) return null;
  const r = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + API_KEY,
    { method: "post", contentType: "application/json", payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  const u = JSON.parse(r.getContentText()).users;
  return u && u[0] ? { uid: u[0].localId, email: (u[0].email || "").toLowerCase() } : null;
}
const lienSur_ = function (l) { return typeof l === "string" && l.indexOf(APP_URL) === 0 ? l : APP_URL; };
const court_ = function (t, n) { return String(t || "").slice(0, n); };

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const qui = verifier_(req.idToken);
    if (!qui) return reponse_({ ok: false, erreur: "jeton invalide" });
    const cache = {};
    const exp = lireDoc_("membres/" + qui.uid);
    cache[qui.uid] = exp;
    if (!exp) return reponse_({ ok: false, erreur: "profil inconnu" });

    // Nouveau compte en attente : prévenir l'administrateur
    if (req.action === "demande") {
      const admins = lister_("membres").filter(function (m) { return (m.email || "").toLowerCase() === ADMIN; });
      const n = envoyerA_(admins.map(function (m) { return m.id; }),
        { titre: "Demande d'accès", corps: court_(req.corps, 200), lien: APP_URL }, cache);
      return reponse_({ ok: true, n: n });
    }
    const approuve = exp.approuve === true || qui.email === ADMIN;
    if (req.action === "test") {
      return reponse_({ ok: true, n: envoyerA_([qui.uid], { titre: "Test ✅", corps: "Les notifications fonctionnent sur ce téléphone.", lien: APP_URL }, cache) });
    }
    if (!approuve) return reponse_({ ok: false, erreur: "non approuvé" });
    const dest = (req.to || []).filter(function (u) { return typeof u === "string" && u !== qui.uid; }).slice(0, 30);
    const n = envoyerA_(dest, { titre: court_(req.titre, 120), corps: court_(req.corps, 400), lien: lienSur_(req.lien), tag: court_(req.tag, 60) }, cache);
    return reponse_({ ok: true, n: n });
  } catch (err) {
    console.error(err);
    return reponse_({ ok: false, erreur: String(err) });
  }
}

function doGet() {
  return reponse_({ ok: true, service: "notifications Denbaya" });
}

// ---------- Rappels (déclencheur horaire) ----------
function jour_(d) { return Utilities.formatDate(d, FUSEAU, "yyyy-MM-dd"); }
function decaler_(iso, n) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function rappels() {
  const maintenant = new Date();
  const h = Number(Utilities.formatDate(maintenant, FUSEAU, "H"));
  const auj = jour_(maintenant);
  const demain = decaler_(auj, 1);
  const props = PropertiesService.getScriptProperties();
  if (h === 3) { props.deleteAllProperties(); return; }
  const dejaFait = function (k) { if (props.getProperty(k)) return true; props.setProperty(k, "1"); return false; };
  if ([8, 9, 18, 20].indexOf(h) < 0) return;

  const cache = {};
  if (h === 20 || h === 9) {
    lister_("defis").filter(function (d) { return d.statut === "en_cours"; }).forEach(function (d) {
      if (h === 20 && d.suivi && d.debut <= auj && auj <= d.echeance && !(d.jours || {})[auj]) {
        if (!dejaFait("soir:" + d.id + ":" + auj)) {
          envoyerA_([d.pourQui], { titre: "⏰ " + d.titre, corps: "Pensez à cocher votre journée dans l'application.", lien: APP_URL }, cache);
        }
      }
      if (h === 9 && d.echeance === demain && !dejaFait("echeance:" + d.id)) {
        envoyerA_([d.pourQui], { titre: "📅 Dernier jour demain", corps: d.titre + " se termine demain. N'oubliez pas d'envoyer votre preuve.", lien: APP_URL }, cache);
      }
    });
  }
  if (h === 8 || h === 18) {
    const cible = h === 8 ? auj : demain;
    const membres = lister_("membres").filter(function (m) { return m.approuve && !m.gere; });
    membres.forEach(function (m) { cache[m.id] = m; });
    lister_("dates").forEach(function (d) {
      if (!d.date) return;
      const quand = d.annuel ? cible.slice(0, 4) + d.date.slice(4) : d.date;
      if (quand !== cible || dejaFait("date:" + d.id + ":" + cible + ":" + h)) return;
      envoyerA_(membres.map(function (m) { return m.id; }),
        { titre: h === 8 ? "🎉 Aujourd'hui" : "📅 Demain", corps: d.titre, lien: APP_URL }, cache);
    });
  }
}

// À lancer une fois : crée le déclencheur horaire des rappels.
function installer() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("rappels").timeBased().everyHours(1).create();
  // Vérifie les accès (Firestore) et affiche le nombre de membres
  console.log("Membres : " + lister_("membres").length);
}
