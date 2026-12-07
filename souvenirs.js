// Coin Souvenirs : photos, clips vidéo courts et récits de la famille.
import * as fb from "./fb.js";
import {
  el, toast, ecrire, vider, aujourdhui, dateLongue, moisAnnee, compresserImage, preparerVideo,
  blobEnBase64, base64EnBlob, avatar, confettis, VIDEO_MAX_S
} from "./util.js";
import { blocSocial } from "./social.js";

const MAX_PHOTOS = 6;
const TAILLE_MORCEAU = 900000; // caractères base64 par document (limite Firestore : 1 Mo)
const cacheMedias = new Map();

let ctx; // { etat, fenetre, membre(uid), notifierAutres(titre, msg, tags), estAdmin(), apresSouvenirDefi(defiId, id) }
export function initSouvenirs(c) { ctx = c; }

const fermer = () => ctx.fenetre.close();
const dureeTxt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// ---------- Liste ----------
export function vueSouvenirs() {
  const liste = [...ctx.etat.souvenirs].sort((a, b) =>
    (b.date || "").localeCompare(a.date || "") || (b.creeLe || 0) - (a.creeLe || 0));

  const entete = el("div", { class: "entete-section" },
    el("h2", {}, "Nos souvenirs"),
    el("button", { class: "b-principal", onclick: () => fenetreNouveauSouvenir() }, "＋ Ajouter")
  );
  if (!liste.length) {
    return el("div", {}, entete,
      el("div", { class: "vide-illustre" },
        el("div", { class: "vide-icone" }, "📸"),
        el("p", {}, "Aucun souvenir pour l'instant."),
        el("p", { class: "aide" }, "Ajoutez une photo de famille, un clip de 30 secondes ou le récit d'une belle journée."),
        el("button", { class: "b-principal", onclick: () => fenetreNouveauSouvenir() }, "Créer le premier souvenir")
      ));
  }

  const parMois = new Map();
  liste.forEach((s) => {
    const k = moisAnnee(s.date || aujourdhui());
    if (!parMois.has(k)) parMois.set(k, []);
    parMois.get(k).push(s);
  });

  return el("div", {}, entete,
    [...parMois.entries()].map(([mois, items]) => [
      el("h3", { class: "mois" }, mois),
      el("div", { class: "galerie" }, items.map(tuile))
    ])
  );
}

function tuile(s) {
  const m = ctx.membre(s.creePar);
  const nbCoeurs = (s.coeurs || []).length;
  return el("button", { class: "tuile", onclick: () => ouvrirSouvenir(s) },
    el("div", { class: "tuile-image" },
      s.vignette ? el("img", { src: s.vignette, alt: "", loading: "lazy" }) : el("div", { class: "tuile-texte" }, "📝"),
      el("div", { class: "badges" },
        s.nbPhotos > 1 ? el("span", {}, `📷 ${s.nbPhotos}`) : null,
        s.video ? el("span", {}, `🎬 ${dureeTxt(s.video.duree || 0)}`) : null
      )
    ),
    el("div", { class: "tuile-pied" },
      el("strong", {}, s.titre),
      el("div", { class: "tuile-meta" },
        avatar(m, 20),
        el("span", {}, new Date((s.date || aujourdhui()) + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })),
        nbCoeurs ? el("span", { class: "coeurs" }, `❤️ ${nbCoeurs}`) : null
      )
    )
  );
}

// ---------- Détail ----------
async function chargerMedia(id) {
  if (cacheMedias.has(id)) return cacheMedias.get(id);
  const m = await fb.getMedia(id);
  if (m) cacheMedias.set(id, m);
  return m;
}

export function ouvrirSouvenir(s) {
  const moi = ctx.etat.user.uid;
  const auteur = ctx.membre(s.creePar);
  const galerie = el("div", { class: "carrousel" });
  const zoneVideo = el("div", {});

  const coeurs = s.coeurs || [];
  const jaime = coeurs.includes(moi);
  const noms = coeurs.map((u) => (ctx.membre(u) || {}).prenom).filter(Boolean).join(", ");

  vider(ctx.fenetre, 
    el("div", { class: "souvenir-tete" },
      avatar(auteur, 36),
      el("div", {},
        el("h3", {}, s.titre),
        el("div", { class: "aide" }, `${dateLongue(s.date)} · par ${(auteur || {}).prenom || "?"}`)
      )
    ),
    zoneVideo,
    galerie,
    s.texte ? el("p", { class: "recit" }, s.texte) : null,
    el("div", { class: "actions" },
      el("button", {
        class: jaime ? "b-coeur actif" : "b-coeur",
        onclick: () => {
          ecrire(fb.basculerCoeur(s.id, moi, !jaime));
          if (!jaime && s.creePar !== moi) {
            ctx.notifierUn(s.creePar, "❤️ Souvenir aimé", `${ctx.etat.moi.prenom} aime « ${s.titre} »`, ["heart"]);
          }
          fermer();
        }
      }, `${jaime ? "❤️" : "🤍"} ${coeurs.length || ""}`.trim()),
      (s.creePar === moi || ctx.estAdmin()) ? el("button", {
        class: "b-danger", onclick: () => supprimer(s)
      }, "Supprimer") : null,
      el("button", { onclick: fermer }, "Fermer")
    ),
    noms ? el("p", { class: "aide" }, `Aimé par ${noms}`) : null,
    blocSocial(`souvenir:${s.id}`, s.creePar !== moi ? [s.creePar] : [], s.titre, { ouvert: true })
  );
  ctx.fenetre.showModal();

  // Photos
  for (let i = 0; i < (s.nbPhotos || 0); i++) {
    const img = el("img", { class: "photo", alt: `Photo ${i + 1}` });
    img.src = i === 0 && s.vignette ? s.vignette : "";
    galerie.append(img);
    chargerMedia(`${s.id}_p${i}`).then((m) => { if (m) img.src = m.data; }).catch(console.error);
  }
  if ((s.nbPhotos || 0) > 1) galerie.after(el("p", { class: "aide centre" }, "↔ Faites glisser pour voir les autres photos"));

  // Vidéo
  if (s.video) {
    const etatV = el("p", { class: "aide" }, "Chargement de la vidéo…");
    zoneVideo.append(etatV);
    (async () => {
      try {
        const parts = [];
        for (let k = 0; k < s.video.nbMorceaux; k++) {
          const m = await chargerMedia(`${s.id}_v${k}`);
          if (!m) throw new Error("morceau manquant");
          parts.push(m.data);
          etatV.textContent = `Chargement de la vidéo… ${Math.round(((k + 1) / s.video.nbMorceaux) * 100)} %`;
        }
        const blob = base64EnBlob(parts.join(""), s.video.type || "video/mp4");
        const video = el("video", { class: "video", controls: true, playsinline: true, poster: s.vignette || null });
        video.src = URL.createObjectURL(blob);
        etatV.replaceWith(video);
      } catch (e) {
        console.error(e);
        etatV.textContent = "Vidéo indisponible (connexion ?).";
      }
    })();
  }
}

async function supprimer(s) {
  if (!confirm(`Supprimer le souvenir « ${s.titre} » ? Les photos et la vidéo seront effacées.`)) return;
  fermer();
  try {
    const ids = [];
    for (let i = 0; i < (s.nbPhotos || 0); i++) ids.push(`${s.id}_p${i}`);
    for (let k = 0; k < ((s.video && s.video.nbMorceaux) || 0); k++) ids.push(`${s.id}_v${k}`);
    await Promise.all(ids.map((id) => fb.supprimerMedia(id)));
    await fb.supprimerSouvenir(s.id);
    toast("Souvenir supprimé");
  } catch (e) {
    console.error(e);
    toast("Suppression impossible : " + (e.message || e));
  }
}

// ---------- Création ----------
// prerempli : { titre, texte, date, photos: [dataURL], defiId }
export function fenetreNouveauSouvenir(prerempli = {}) {
  const photos = [...(prerempli.photos || [])];
  let video = null;
  let occupe = false;

  const titre = el("input", { maxlength: 80, required: true, placeholder: "Ex. : Promenade au bord du fleuve", value: prerempli.titre || "" });
  const date = el("input", { type: "date", value: prerempli.date || aujourdhui(), max: aujourdhui() });
  const texte = el("textarea", { maxlength: 1500, placeholder: "Racontez ce moment…" });
  texte.value = prerempli.texte || "";
  const apercus = el("div", { class: "apercus" });
  const zoneVideo = el("div", {});
  const statut = el("p", { class: "aide statut-envoi" });

  const majApercus = () => {
    apercus.replaceChildren(...photos.map((p, i) => el("div", { class: "apercu-photo" },
      el("img", { src: p, alt: "" }),
      el("button", { type: "button", title: "Retirer", onclick: () => { photos.splice(i, 1); majApercus(); } }, "×")
    )));
    choixPhotos.disabled = photos.length >= MAX_PHOTOS;
  };

  const choixPhotos = el("input", {
    type: "file", accept: "image/*", multiple: true, class: "fichier",
    onchange: async () => {
      const fichiers = [...choixPhotos.files].slice(0, MAX_PHOTOS - photos.length);
      if (choixPhotos.files.length > fichiers.length) toast(`${MAX_PHOTOS} photos au maximum par souvenir.`);
      statut.textContent = "Préparation des photos…";
      for (const f of fichiers) {
        try { photos.push(await compresserImage(f, 1280, 0.7)); } catch { toast("Une photo est illisible."); }
      }
      choixPhotos.value = "";
      statut.textContent = "";
      majApercus();
    }
  });

  const choixVideo = el("input", {
    type: "file", accept: "video/*", class: "fichier",
    onchange: async () => {
      const f = choixVideo.files[0];
      if (!f) return;
      occupe = true;
      publier.disabled = true;
      try {
        video = await preparerVideo(f, (t) => (statut.textContent = t));
        const lecteur = el("video", { class: "video", controls: true, playsinline: true, poster: video.vignette });
        lecteur.src = URL.createObjectURL(video.blob);
        const mo = (video.blob.size / 1048576).toFixed(1);
        zoneVideo.replaceChildren(lecteur,
          el("p", { class: "aide" }, `Clip de ${dureeTxt(video.duree)} · ${mo} Mo${video.coupe ? ` · coupé aux ${VIDEO_MAX_S} premières secondes` : ""}`),
          el("button", { type: "button", class: "b-danger", onclick: () => { video = null; zoneVideo.replaceChildren(); } }, "Retirer la vidéo"));
        if (video.blob.size > 6 * 1048576) {
          video = null;
          zoneVideo.replaceChildren();
          toast("Vidéo trop lourde même après réduction. Choisissez un clip plus court.");
        }
        statut.textContent = "";
      } catch (e) {
        console.error(e);
        statut.textContent = "";
        toast(e.message || "Vidéo illisible.");
      }
      choixVideo.value = "";
      occupe = false;
      publier.disabled = false;
    }
  });

  const publier = el("button", { class: "b-principal", type: "submit" }, "Publier");
  const form = el("form", {
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (occupe) return;
      const t = titre.value.trim();
      if (!t) return toast("Donnez un titre au souvenir.");
      if (!photos.length && !video && !texte.value.trim()) return toast("Ajoutez au moins une photo, une vidéo ou un texte.");
      if (!navigator.onLine) return toast("Connexion internet nécessaire pour publier un souvenir.");
      occupe = true;
      publier.disabled = true;
      try {
        const id = fb.nouvelIdSouvenir();
        for (let i = 0; i < photos.length; i++) {
          statut.textContent = `Envoi des photos… ${i + 1}/${photos.length}`;
          await fb.setMedia(`${id}_p${i}`, { data: photos[i] });
        }
        let infoVideo = null;
        if (video) {
          const b64 = await blobEnBase64(video.blob);
          const n = Math.ceil(b64.length / TAILLE_MORCEAU);
          for (let k = 0; k < n; k++) {
            statut.textContent = `Envoi de la vidéo… ${Math.round(((k + 1) / n) * 100)} %`;
            await fb.setMedia(`${id}_v${k}`, { data: b64.slice(k * TAILLE_MORCEAU, (k + 1) * TAILLE_MORCEAU) });
          }
          infoVideo = { nbMorceaux: n, type: video.type, duree: Math.round(video.duree) };
        }
        let vignette = video ? video.vignette : "";
        if (photos.length) {
          const blob = await (await fetch(photos[0])).blob();
          vignette = await compresserImage(blob, 420, 0.6);
        }
        await fb.setSouvenir(id, {
          titre: t,
          texte: texte.value.trim(),
          date: date.value || aujourdhui(),
          creePar: ctx.etat.user.uid,
          creeLe: Date.now(),
          nbPhotos: photos.length,
          video: infoVideo,
          vignette,
          coeurs: [],
          defiId: prerempli.defiId || ""
        });
        if (prerempli.defiId) ctx.apresSouvenirDefi(prerempli.defiId, id);
        ctx.notifierAutres("Nouveau souvenir 📸", `${ctx.etat.moi.prenom} a ajouté « ${t} »`, ["camera"]);
        fermer();
        toast("Souvenir publié 📸");
        confettis();
      } catch (e) {
        console.error(e);
        statut.textContent = "";
        toast("Envoi impossible : " + (e.message || e));
        occupe = false;
        publier.disabled = false;
      }
    }
  },
    el("h3", {}, prerempli.defiId ? "Garder ce défi en souvenir" : "Nouveau souvenir"),
    el("label", {}, "Titre"), titre,
    el("label", {}, "Date du souvenir"), date,
    el("label", {}, "Récit (facultatif)"), texte,
    el("label", {}, `Photos (jusqu'à ${MAX_PHOTOS})`),
    el("label", { class: "bouton-fichier" }, "📷 Choisir des photos", choixPhotos),
    apercus,
    el("label", {}, `Vidéo (clip de ${VIDEO_MAX_S} s maximum)`),
    el("label", { class: "bouton-fichier" }, "🎬 Choisir une vidéo", choixVideo),
    zoneVideo,
    statut,
    el("div", { class: "actions" }, publier, el("button", { type: "button", onclick: () => { if (!occupe) fermer(); } }, "Annuler"))
  );
  vider(ctx.fenetre, form);
  majApercus();
  ctx.fenetre.showModal();
}
