// Sauvegarde : un fichier ZIP avec tous les souvenirs (photos, vidéos, récits) et les données.
import * as fb from "./fb.js";
import { el, vider, toast, base64EnBlob } from "./util.js";

const JSZIP = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";

function chargerJSZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  return new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = JSZIP;
    s.onload = () => ok(window.JSZip);
    s.onerror = () => ko(new Error("Bibliothèque ZIP indisponible (connexion ?)"));
    document.head.append(s);
  });
}

const nomFichier = (t) => (t || "sans-titre").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "souvenir";
const extension = (type) => (type || "").includes("webm") ? "webm" : "mp4";
const dataUrlEnBlob = (d) => base64EnBlob(d.split(",")[1], d.slice(5, d.indexOf(";")));

export async function sauvegarder(etat, fenetre) {
  if (!navigator.onLine) return toast("Connexion internet nécessaire pour la sauvegarde.");
  const statut = el("p", { class: "statut-envoi" }, "Préparation…");
  vider(fenetre, el("h3", {}, "⬇️ Sauvegarde"), statut,
    el("p", { class: "aide" }, "Gardez l'application ouverte pendant la préparation. Le fichier sera téléchargé dans le dossier Téléchargements."));
  fenetre.showModal();
  try {
    const JSZip = await chargerJSZip();
    const zip = new JSZip();
    const prenom = (uid) => (etat.tousMembres.find((m) => m.id === uid) || {}).prenom || "?";

    const souvenirs = [...etat.souvenirs].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    for (let n = 0; n < souvenirs.length; n++) {
      const s = souvenirs[n];
      statut.textContent = `Souvenir ${n + 1}/${souvenirs.length} : ${s.titre}`;
      const dossier = zip.folder(`souvenirs/${s.date || "sans-date"}_${nomFichier(s.titre)}`);
      dossier.file("recit.txt", `${s.titre}\n${s.date || ""} · par ${prenom(s.creePar)}\n\n${s.texte || ""}\n`);
      for (let i = 0; i < (s.nbPhotos || 0); i++) {
        const m = await fb.getMedia(`${s.id}_p${i}`);
        if (m) dossier.file(`photo-${i + 1}.jpg`, dataUrlEnBlob(m.data));
      }
      if (s.video) {
        const parts = [];
        for (let k = 0; k < s.video.nbMorceaux; k++) {
          const m = await fb.getMedia(`${s.id}_v${k}`);
          if (m) parts.push(m.data);
        }
        if (parts.length === s.video.nbMorceaux) dossier.file(`video.${extension(s.video.type)}`, base64EnBlob(parts.join(""), s.video.type));
      }
    }
    if (etat.famille && etat.famille.couverture) zip.file("couverture.jpg", dataUrlEnBlob(etat.famille.couverture));

    const donnees = {
      exporteLe: new Date().toISOString(),
      famille: { nom: (etat.famille || {}).nom || "" },
      membres: etat.tousMembres.map((m) => ({ id: m.id, prenom: m.prenom, enfant: !!m.gere })),
      defis: etat.defis.map((d) => ({ ...d, de: prenom(d.creePar), pour: prenom(d.pourQui) })),
      souvenirs: etat.souvenirs.map(({ vignette, ...s }) => ({ ...s, auteur: prenom(s.creePar) })),
      dates: etat.dates,
      messages: etat.messages.map((m) => ({ ...m, auteur: prenom(m.par) }))
    };
    zip.file("donnees.json", JSON.stringify(donnees, null, 2));

    statut.textContent = "Compression du fichier…";
    const blob = await zip.generateAsync({ type: "blob" }, (meta) => {
      statut.textContent = `Compression du fichier… ${Math.round(meta.percent)} %`;
    });
    const nom = `Sauvegarde-Defis-en-famille-${new Date().toISOString().slice(0, 10)}.zip`;
    const a = el("a", { href: URL.createObjectURL(blob), download: nom });
    document.body.append(a);
    a.click();
    a.remove();
    statut.textContent = `Terminé : ${nom} (${(blob.size / 1048576).toFixed(1)} Mo).`;
    fenetre.append(el("div", { class: "actions" }, el("button", { onclick: () => fenetre.close() }, "Fermer")));
  } catch (e) {
    console.error(e);
    statut.textContent = "Échec de la sauvegarde : " + (e.message || e);
    fenetre.append(el("div", { class: "actions" }, el("button", { onclick: () => fenetre.close() }, "Fermer")));
  }
}
