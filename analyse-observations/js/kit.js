"use strict";
/*
 * Poste de travail local du commissaire enquêteur — pilotage des onglets du kit.
 *  - onglets, accueil et état du poste ;
 *  - stockage des données de l’utilisateur dans le dossier « donnees/ » du kit (via le serveur local) ;
 *  - module « Anonymiser / Pseudonymiser » (Exigence A) : import, traitement par lots avec Ollama,
 *    rapport, relecture humaine, tableau de correspondance chiffré, purge ;
 *  - export multi-format (Exigence E), guides et vidéo (Exigences B et C) ;
 *  - boîtes de dialogue de confirmation (deux étapes pour les actions sensibles).
 * Aucune valeur personnelle n’est écrite dans le journal ni dans le rapport.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const A = window.Anonymisation;
  const F = window.Formats;
  const IA = () => window.AnalyseIA;

  /* =========================================================================
   * Catalogue des modèles et recommandation selon la carte graphique
   * (noms, tailles et quantifications vérifiés le 03/12/2026 sur ollama.com/library).
   * Source unique pour l’application ; reprise dans docs/GRILLE_MODELES.md et les scripts de diagnostic.
   * ========================================================================= */
  const PALIERS = [
    { id: "processeur", libelle: "Sans carte graphique dédiée (ou moins de 6 Go de mémoire vidéo)", conseille: "ministral-3:3b", duree: "30 s à 2 min par observation (estimation)" },
    { id: "8", libelle: "Carte graphique NVIDIA de 8 Go (6 à 11 Go de mémoire vidéo)", conseille: "ministral-3:8b", duree: "10 à 20 s par observation (mesuré, RTX 3070 8 Go)" },
    { id: "16", libelle: "Carte graphique NVIDIA de 16 Go (12 à 19 Go de mémoire vidéo)", conseille: "ministral-3:14b", duree: "10 à 25 s par observation (estimation)" },
    { id: "24", libelle: "Carte graphique NVIDIA de 24 Go et plus", conseille: "mistral-small3.2:24b", duree: "15 à 30 s par observation (estimation)" }
  ];
  const CATALOGUE = [
    { modele: "ministral-3:3b", editeur: "Mistral AI", taille: 3.0, quantification: "Q4_K_M", palier: "processeur", inclus: true, note: "Rapide, pour les petits ordinateurs." },
    { modele: "ministral-3:8b", editeur: "Mistral AI", taille: 6.0, quantification: "Q4_K_M", palier: "8", inclus: true, note: "Très bon en français. Modèle par défaut." },
    { modele: "qwen3.5:9b", editeur: "Alibaba (Qwen)", taille: 6.6, quantification: "Q4_K_M", palier: "8", inclus: true, note: "Alternative de même niveau." },
    { modele: "qwen2.5:7b-instruct-q4_K_M", editeur: "Alibaba (Qwen)", taille: 4.7, quantification: "Q4_K_M", palier: "8", inclus: true, note: "Alternative plus légère." },
    { modele: "ministral-3:14b", editeur: "Mistral AI", taille: 9.1, quantification: "Q4_K_M", palier: "16", inclus: false, note: "Plus précis : détecte mieux les détails rares." },
    { modele: "gemma3:12b", editeur: "Google", taille: 8.2, quantification: "Q4_K_M", palier: "16", inclus: false, note: "Alternative." },
    { modele: "mistral-small3.2:24b", editeur: "Mistral AI", taille: 15, quantification: "Q4_K_M", palier: "24", inclus: false, note: "Le plus précis de la gamme : analyses et synthèses plus fines." },
    { modele: "gemma3:27b", editeur: "Google", taille: 17, quantification: "Q4_K_M", palier: "24", inclus: false, note: "Alternative." }
  ];
  const ORDRE_PALIERS = PALIERS.map((p) => p.id);
  function palierDe(d) {
    if (!d) return null;
    const ram = Number(d.ram_go) || 0;
    const vram = Number(d.vram_go) || 0;
    // Mac à puce Apple : la mémoire vive sert aussi de mémoire vidéo.
    if (d.apple_silicon) return ram >= 30 ? "16" : ram >= 15 ? "8" : "processeur";
    if (vram >= 20) return "24";
    if (vram >= 12) return "16";
    if (vram >= 6) return "8";
    return "processeur";
  }
  function recommander(d) {
    const id = palierDe(d);
    if (!id) return null;
    const p = PALIERS.find((x) => x.id === id);
    const m = CATALOGUE.find((x) => x.modele === p.conseille);
    return { palier: id, libelle: p.libelle, modele: m.modele, taille: m.taille.toLocaleString("fr-FR") + " Go", quantification: m.quantification, duree: p.duree, inclus: m.inclus };
  }

  /* =========================================================================
   * Utilitaires
   * ========================================================================= */
  let minuterieToast = null;
  function toast(texte) {
    const t = $("toast");
    t.textContent = texte;
    t.hidden = false;
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(() => (t.hidden = true), 3500);
  }
  function telecharger(nom, contenu, type) {
    const blob = contenu instanceof Blob ? contenu : new Blob([contenu], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const dateFichier = () => horodatageLocal().slice(0, 10);
  const horodatage = () => new Date().toLocaleString("fr-FR");
  function el(balise, proprietes, enfants) {
    const e = document.createElement(balise);
    for (const [k, v] of Object.entries(proprietes || {})) {
      if (k === "texte") e.textContent = v;
      else if (k === "classe") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const c of enfants || []) if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    return e;
  }

  /* =========================================================================
   * Mode kit / vitrine et stockage des données de l’utilisateur
   * ========================================================================= */
  const kit = { actif: false, info: null };

  async function detecterKit() {
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const r = await fetch("api/etat", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const e = await r.json();
      if (e && e.kit) {
        kit.actif = true;
        kit.info = e;
      }
    } catch (e) {
      kit.actif = false;
    }
  }

  const Stockage = {
    async lire(nom) {
      if (kit.actif) {
        // « X-Kit-Absent: vide » : un fichier pas encore créé répond 204 (pas d'erreur 404 dans la console).
        const r = await fetch("api/donnees/" + encodeURIComponent(nom), { cache: "no-store", headers: { "X-Kit-Absent": "vide" } });
        if (r.status === 404 || r.status === 204) return null;
        if (!r.ok) throw new Error("lecture impossible (" + r.status + ")");
        const t = await r.text();
        return /\.json$|\.enc$/.test(nom) ? JSON.parse(t) : t;
      }
      return Stockage.memoire[nom] == null ? null : JSON.parse(JSON.stringify(Stockage.memoire[nom]));
    },
    async ecrire(nom, valeur) {
      if (kit.actif) {
        const corps = typeof valeur === "string" ? valeur : JSON.stringify(valeur);
        // Écritures d’un même fichier en file d’attente (jamais deux en parallèle),
        // avec nouvelles tentatives si le fichier est momentanément verrouillé (503 :
        // antivirus, indexation, clé USB lente) ou si la connexion locale échoue.
        const precedente = Stockage.files[nom] || Promise.resolve();
        const tache = precedente.catch(() => {}).then(async () => {
          let dernier = "";
          for (let essai = 0; essai < 6; essai++) {
            if (essai) await new Promise((res) => setTimeout(res, 250 * essai));
            let r;
            try {
              r = await fetch("api/donnees/" + encodeURIComponent(nom), {
                method: "PUT",
                headers: { "Content-Type": "application/octet-stream", "X-Kit": "1" },
                body: corps
              });
            } catch (e) { dernier = "serveur injoignable"; continue; }
            if (r.ok) return;
            dernier = String(r.status);
            try {
              const j = await r.json();
              if (j && j.erreur) dernier = j.erreur;
            } catch (e) {
              /* réponse sans détail */
            }
            if (r.status !== 503 && r.status !== 500) break;
          }
          throw new Error("écriture impossible dans le dossier « donnees » : " + dernier + ". Vos dernières modifications ne sont PAS enregistrées" + (kit.info && kit.info.dossier_synchronise ? " : déplacez le dossier du kit (voir l’accueil)." : " : fermez les programmes qui pourraient utiliser ce dossier (Excel, explorateur, sauvegarde) puis réessayez."));
        });
        Stockage.files[nom] = tache;
        try { await tache; } finally { if (Stockage.files[nom] === tache) delete Stockage.files[nom]; }
        return;
      }
      // Vitrine : rien n’est écrit durablement (aucune donnée personnelle dans le navigateur).
      Stockage.memoire[nom] = typeof valeur === "string" ? valeur : JSON.parse(JSON.stringify(valeur));
    },
    async supprimer(nom) {
      if (kit.actif) {
        const r = await fetch("api/donnees/" + encodeURIComponent(nom), { method: "DELETE", headers: { "X-Kit": "1" } });
        if (!r.ok && r.status !== 404) throw new Error("suppression impossible (" + r.status + ")");
        return;
      }
      delete Stockage.memoire[nom];
    },
    memoire: {},
    files: {}
  };

  const minuteriesMiroir = {};
  const enAttenteMiroir = {};
  function miroir(nom, valeur) {
    if (!kit.actif) return;
    clearTimeout(minuteriesMiroir[nom]);
    enAttenteMiroir[nom] = valeur;
    minuteriesMiroir[nom] = setTimeout(() => {
      delete enAttenteMiroir[nom];
      Stockage.ecrire(nom, valeur).catch((e) => toast("Sauvegarde : " + e.message));
    }, 600);
  }
  /** Écrit tout de suite les sauvegardes différées et attend la fin des écritures en cours. */
  async function viderSauvegardes() {
    for (const [nom, valeur] of Object.entries(enAttenteMiroir)) {
      clearTimeout(minuteriesMiroir[nom]);
      delete enAttenteMiroir[nom];
      await Stockage.ecrire(nom, valeur);
    }
    await Promise.all(Object.values(Stockage.files).map((p) => p.catch(() => {})));
  }

  /* Journal local horodaté (sans aucune valeur personnelle), purgeable. */
  let lignesJournal = [];
  /** Date et heure de l’ordinateur (et non l’heure universelle UTC), avec le décalage : 2026-12-15T14:05:09+01:00. */
  function horodatageLocal(d = new Date()) {
    const z = (n) => String(n).padStart(2, "0");
    const o = -d.getTimezoneOffset();
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()) + ":" + z(d.getSeconds()) +
      (o >= 0 ? "+" : "-") + z(Math.floor(Math.abs(o) / 60)) + ":" + z(Math.abs(o) % 60);
  }
  function journal(message) {
    const ligne = horodatageLocal() + "  " + message;
    lignesJournal.push(ligne);
    if (lignesJournal.length > 3000) lignesJournal = lignesJournal.slice(-3000);
    $("journal-anon").textContent = lignesJournal.slice(-200).join("\n");
    miroir("journal.log", lignesJournal.join("\n") + "\n");
  }

  /* =========================================================================
   * Boîtes de dialogue
   * ========================================================================= */
  const dialogue = $("dialogue");
  function ouvrirDialogue(titre, construire) {
    return new Promise((resoudre) => {
      $("dialogue-titre").textContent = titre;
      const corps = $("dialogue-corps");
      const boutons = $("dialogue-boutons");
      corps.innerHTML = "";
      boutons.innerHTML = "";
      let termine = false;
      const fermer = (valeur) => {
        if (termine) return;
        termine = true;
        dialogue.close();
        resoudre(valeur);
      };
      dialogue.oncancel = (ev) => {
        ev.preventDefault();
        fermer(null);
      };
      construire(corps, boutons, fermer);
      if (typeof dialogue.showModal === "function") dialogue.showModal();
      else dialogue.setAttribute("open", "");
      const premier = corps.querySelector("input, textarea") || boutons.querySelector("button");
      if (premier) premier.focus();
    });
  }
  function boutonDialogue(texte, classe, action) {
    return el("button", { type: "button", classe: classe || "", texte, onclick: action });
  }

  /** Confirmation simple, avec case à cocher facultative. */
  function confirmer(o) {
    return ouvrirDialogue(o.titre, (corps, boutons, fermer) => {
      corps.appendChild(el("p", { texte: o.texte }));
      let caseEl = null;
      if (o.caseACocher) {
        caseEl = el("input", { type: "checkbox", id: "dialogue-case" });
        corps.appendChild(el("label", { classe: "case", for: "dialogue-case" }, [caseEl, " " + o.caseACocher]));
      }
      const ok = boutonDialogue(o.bouton || "Confirmer", "principal", () => fermer(true));
      if (caseEl) {
        ok.disabled = true;
        caseEl.addEventListener("change", () => (ok.disabled = !caseEl.checked));
      }
      boutons.append(boutonDialogue("Annuler", "doux", () => fermer(false)), ok);
    }).then(Boolean);
  }

  /**
   * Confirmation en deux étapes : explication + case à cocher, puis saisie d’un mot de confirmation.
   * o.noteEtape2 : phrase propre à l’action (par défaut : « Cette action ne pourra pas être annulée. »,
   * à n’utiliser que pour une action réellement définitive).
   */
  async function confirmer2Etapes(o) {
    const etape1 = await confirmer({ titre: o.titre + " — étape 1 sur 2", texte: o.etape1, caseACocher: o.caseACocher, bouton: "Continuer" });
    if (!etape1) return false;
    return ouvrirDialogue(o.titre + " — étape 2 sur 2", (corps, boutons, fermer) => {
      corps.appendChild(el("p", { texte: "Pour confirmer, saisissez le mot « " + o.motConfirmation + " » puis validez. " + (o.noteEtape2 || "Cette action ne pourra pas être annulée.") }));
      const champ = el("input", { type: "text", id: "dialogue-mot", autocomplete: "off", "aria-label": "Mot de confirmation" });
      corps.appendChild(champ);
      const ok = boutonDialogue(o.bouton || "Confirmer", "danger", () => fermer(true));
      ok.disabled = true;
      champ.addEventListener("input", () => (ok.disabled = champ.value.trim().toUpperCase() !== o.motConfirmation.toUpperCase()));
      boutons.append(boutonDialogue("Annuler", "doux", () => fermer(false)), ok);
    }).then(Boolean);
  }

  /** Saisie de champs (phrase de passe, texte…) ; renvoie un objet ou null. */
  function saisir(o) {
    return ouvrirDialogue(o.titre, (corps, boutons, fermer) => {
      if (o.texte) corps.appendChild(el("p", { texte: o.texte }));
      const champs = {};
      for (const c of o.champs) {
        const id = "dialogue-" + c.nom;
        const entree = c.type === "textarea" ? el("textarea", { id, rows: "8" }) : el("input", { id, type: c.type || "text", autocomplete: "off" });
        champs[c.nom] = entree;
        corps.appendChild(el("div", { classe: "champ" }, [el("label", { for: id, texte: c.libelle }), entree]));
      }
      boutons.append(
        boutonDialogue("Annuler", "doux", () => fermer(null)),
        boutonDialogue(o.bouton || "Valider", "principal", () => {
          const res = {};
          for (const [k, v] of Object.entries(champs)) res[k] = v.value;
          fermer(res);
        })
      );
    });
  }

  /** Mode « abonnement » : texte à copier dans le service d’IA, puis réponse à coller. */
  function dialogueAbonnement(texte, titre) {
    return ouvrirDialogue(titre || "Analyse par abonnement", (corps, boutons, fermer) => {
      corps.appendChild(
        el("ol", { classe: "etapes" }, [
          el("li", { texte: "Copiez le texte ci-dessous (bouton « Copier »)." }),
          el("li", { texte: "Collez-le dans une nouvelle conversation de votre service d’IA (Le Chat, ChatGPT, Claude…) et envoyez-le." }),
          el("li", { texte: "Copiez la réponse complète du service (le JSON) et collez-la dans le second cadre, puis « Importer la réponse »." })
        ])
      );
      const source = el("textarea", { rows: "8", readonly: "readonly", "aria-label": "Texte à copier" });
      source.value = texte;
      const copier = boutonDialogue("Copier le texte", "petit", async () => {
        try {
          await navigator.clipboard.writeText(texte);
          copier.textContent = "✓ Copié";
        } catch (e) {
          source.select();
          document.execCommand("copy");
          copier.textContent = "✓ Copié";
        }
      });
      const reponse = el("textarea", { rows: "8", "aria-label": "Réponse du service à coller" });
      reponse.placeholder = "Collez ici la réponse JSON du service…";
      corps.append(source, el("div", { classe: "boutons" }, [copier]), el("label", { texte: "Réponse du service :" }), reponse);
      boutons.append(boutonDialogue("Annuler", "doux", () => fermer(null)), boutonDialogue("Importer la réponse", "principal", () => fermer(reponse.value)));
    });
  }

  /* =========================================================================
   * Onglets
   * ========================================================================= */
  const ONGLETS = ["accueil", "anonymiser", "analyse", "export", "reunions", "juridique", "territoire", "guide", "installation", "maj"];
  let ongletCourant = null;
  function activerOnglet(nom, focus) {
    if (!ONGLETS.includes(nom)) nom = "accueil";
    // Nouvel onglet : on repart du haut de la page.
    if (ongletCourant !== null && ongletCourant !== nom) window.scrollTo({ top: 0, behavior: "auto" });
    ongletCourant = nom;
    for (const n of ONGLETS) {
      const actif = n === nom;
      const onglet = $("onglet-" + n);
      onglet.setAttribute("aria-selected", String(actif));
      onglet.tabIndex = actif ? 0 : -1;
      $("panneau-" + n).hidden = !actif;
      if (actif && focus) onglet.focus();
      if (actif && onglet.scrollIntoView) onglet.scrollIntoView({ block: "nearest", inline: "nearest" }); // petits écrans
    }
    if (location.hash !== "#" + nom) history.replaceState(null, "", "#" + nom);
    // Grand bandeau photo sur l’Accueil, bande fine sur les pages de travail.
    document.documentElement.classList.toggle("page-accueil", nom === "accueil");
    if (nom === "accueil") majAvancement();
    if (nom === "reunions" && window.Reunions) window.Reunions.afficher();
    if (nom === "juridique" && window.Juridique) window.Juridique.afficher();
    if (nom === "territoire" && window.Territoire) window.Territoire.afficher();
    if (nom === "installation") chargerInstallation();
    if (nom === "guide") chargerGuideUsage();
    if (nom === "maj") { afficherMiseAJour(); etatRaccourci(); }
    if (nom === "export") {
      majResumeExport();
      majResumeRapport();
    }
    if (nom === "anonymiser") majIndicateurLocal();
    if (nom === "accueil") majEtat();
    document.dispatchEvent(new CustomEvent("kit:onglet", { detail: nom }));
  }
  $("liste-onglets").addEventListener("click", (ev) => {
    const b = ev.target.closest("[role=tab]");
    if (b) activerOnglet(b.id.replace("onglet-", ""));
  });
  $("liste-onglets").addEventListener("keydown", (ev) => {
    const i = ONGLETS.indexOf(document.activeElement.id.replace("onglet-", ""));
    if (i < 0) return;
    let j = null;
    if (ev.key === "ArrowRight" || ev.key === "ArrowDown") j = (i + 1) % ONGLETS.length;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") j = (i - 1 + ONGLETS.length) % ONGLETS.length;
    if (ev.key === "Home") j = 0;
    if (ev.key === "End") j = ONGLETS.length - 1;
    if (j !== null) {
      ev.preventDefault();
      activerOnglet(ONGLETS[j], true);
    }
  });
  document.querySelectorAll("[data-aller]").forEach((b) => b.addEventListener("click", () => activerOnglet(b.dataset.aller, true)));

  /* ---------- Accueil : avancement de l’enquête, « Reprendre », conseil du jour ---------- */
  const CONSEILS = [
    "La voix est une donnée personnelle : l’enregistrement d’une réunion publique ne se met jamais en ligne.",
    "Pseudonymiser n’est pas anonymiser : un texte pseudonymisé reste une donnée personnelle (RGPD).",
    "Les avis des mairies et organismes publics peuvent être conservés tels quels : ce sont des personnes morales.",
    "Avant toute diffusion, tirez 5 contributions au hasard et relisez-les en entier, même sans alerte.",
    "Une IA externe (Mistral…) ne reçoit que des contributions anonymisées de façon irréversible et validées.",
    "Les fiches de l’IA sont des propositions : le commissaire enquêteur reste seul responsable de son rapport.",
    "Toutes les questions relevées par l’IA ne sont pas à poser : choisissez celles du procès-verbal de synthèse.",
    "Gardez le procès-verbal et son document annexe dans le même dossier : les références restent cliquables.",
    "Le classeur Excel d’analyse contient des tableaux croisés dynamiques : cliquez dedans pour les réorganiser."
  ];
  $("conseil-du-jour").textContent = CONSEILS[Math.floor(Math.random() * CONSEILS.length)];

  let cibleReprendre = "anonymiser";
  function etapeAvancement(n, chiffre, part, fait) {
    $("avancement-" + n + "-chiffre").textContent = chiffre;
    $("avancement-" + n + "-jauge").style.width = Math.round(Math.max(0, Math.min(1, part)) * 100) + "%";
    $("avancement-" + n).classList.toggle("fait", fait);
    $("etape-" + n).classList.toggle("fait", fait);
    // Le numéro reste affiché (la pastille passe au vert quand l’étape est faite).
    $("etape-" + n).textContent = String(n);
    $("etape-" + n).title = fait ? "Étape " + n + " faite" : "Étape " + n;
  }
  function majAvancement() {
    // Dossier de travail « exemple fictif » : registre de démonstration, déjà anonymisé.
    if (registreDossiers && registreDossiers.actif === "exemple") {
      const d = IA() && IA().donneesRapport ? IA().donneesRapport("registre") : null;
      const total = d ? d.entrees.length : 0;
      const analysees = d ? Object.keys(d.analyses).length : 0;
      const synthese = Boolean(d && d.synthese);
      const fait2 = total > 0 && analysees >= total && synthese;
      etapeAvancement(1, total ? total + " observations fictives, déjà anonymisées" : "exemple fictif", 1, true);
      etapeAvancement(2, total ? analysees + " / " + total + " analysées" + (synthese ? " · synthèse faite" : "") : "—", total ? (analysees + (synthese ? 1 : 0)) / (total + 1) : 0, fait2);
      etapeAvancement(3, fait2 ? "prêt à établir" : "après la synthèse", 0, false);
      let libelle;
      if (analysees < total) [libelle, cibleReprendre] = ["Reprendre : analyser les " + (total - analysees) + " contributions restantes", "analyse"];
      else if (!synthese) [libelle, cibleReprendre] = ["Reprendre : lancer la synthèse globale", "analyse"];
      else [libelle, cibleReprendre] = ["Établir le procès-verbal de synthèse", "export"];
      $("btn-reprendre").textContent = libelle + " →";
      majEcheances();
      majNouveautes();
      return;
    }
    const res = resultatsListe();
    const n = dossier ? dossier.observations.length : 0;
    const traitees = res.filter((r) => r.statut === "traitee" || r.statut === "validee").length;
    const aVerifier = res.filter((r) => r.statut === "a_verifier").length;
    const validees = res.filter((r) => r.statut === "validee").length;
    const d = n && IA() && IA().donneesRapport ? IA().donneesRapport("dossier") : null;
    const total = d ? d.entrees.length : 0;
    const analysees = d ? Object.keys(d.analyses).length : 0;
    const synthese = Boolean(d && d.synthese);
    const fait1 = n > 0 && res.length === n && aVerifier === 0;
    const fait2 = total > 0 && analysees >= total && synthese;
    etapeAvancement(1, n ? res.length + " / " + n + " traitées" + (validees ? " · " + validees + " validées" : "") + (aVerifier ? " · " + aVerifier + " à vérifier" : "") : "aucun dossier", n ? (traitees + aVerifier * 0.5) / n : 0, fait1);
    etapeAvancement(2, total ? analysees + " / " + total + " analysées" + (synthese ? " · synthèse faite" : "") : "après l’étape 1", total ? (analysees + (synthese ? 1 : 0)) / (total + 1) : 0, fait2);
    etapeAvancement(3, fait2 ? "prêt à établir" : "après la synthèse", 0, false);
    let libelle;
    if (!n) [libelle, cibleReprendre] = ["Commencer : importer les contributions", "anonymiser"];
    else if (!fait1) [libelle, cibleReprendre] = ["Reprendre : " + (aVerifier ? "relire " + aVerifier + " contribution" + (aVerifier > 1 ? "s" : "") + " à vérifier" : "terminer l’anonymisation"), "anonymiser"];
    else if (analysees < total) [libelle, cibleReprendre] = ["Reprendre : analyser les " + (total - analysees) + " contributions restantes", "analyse"];
    else if (!synthese) [libelle, cibleReprendre] = ["Reprendre : lancer la synthèse globale", "analyse"];
    else [libelle, cibleReprendre] = ["Établir le procès-verbal de synthèse", "export"];
    $("btn-reprendre").textContent = libelle + " →";
    majEcheances();
    majNouveautes();
  }

  /* Échéances calculées d’après la fiche de l’enquête (dates de début et de fin). */
  function majEcheances() {
    const ul = $("accueil-echeances");
    ul.textContent = "";
    let inf = null;
    try {
      inf = infosRapport;
    } catch (e) {
      return; // fiche pas encore chargée
    }
    const ds = RS() ? RS().dateSaisie : (x) => x;
    const debut = ds(inf.dateDebut);
    const fin = ds(inf.dateFin);
    const jour = (iso) => new Date(iso + "T12:00:00Z");
    const plus = (iso, n) => new Date(jour(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
    const auj = horodatageLocal().slice(0, 10);
    const ecart = (iso) => Math.round((jour(iso) - jour(auj)) / 864e5);
    const lisible = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);
    const ligne = (libelle, iso, note) => {
      const n = ecart(iso);
      const li = document.createElement("li");
      li.className = n < 0 ? "passee" : n <= 7 ? "proche" : "";
      const quand = n === 0 ? "aujourd’hui" : n > 0 ? "dans " + n + " jour" + (n > 1 ? "s" : "") : "il y a " + -n + " jour" + (n < -1 ? "s" : "");
      li.innerHTML = "<strong></strong> <span></span>";
      li.firstChild.textContent = libelle;
      li.lastChild.textContent = lisible(iso) + " — " + quand + (note ? " · " + note : "");
      ul.appendChild(li);
    };
    if (!fin) {
      const li = document.createElement("li");
      li.textContent = "Renseignez les dates de l’enquête dans la fiche de l’enquête pour voir vos échéances.";
      ul.appendChild(li);
      return;
    }
    if (ecart(plus(fin, 30)) < 0) {
      const li = document.createElement("li");
      li.className = "passee";
      li.textContent = "Enquête close le " + lisible(fin) + " (rapport attendu au plus tard le " + lisible(plus(fin, 30)) + "). Nouvelle enquête ? Mettez à jour la fiche de l’enquête.";
      ul.appendChild(li);
      return;
    }
    if (debut && ecart(debut) > 0) ligne("Ouverture de l’enquête", debut);
    if (ecart(fin) >= 0) ligne("Clôture de l’enquête", fin);
    ligne("Procès-verbal de synthèse au maître d’ouvrage", plus(fin, 8), "8 jours après la clôture (R.123-18)");
    ligne("Mémoire en réponse du maître d’ouvrage", plus(fin, 23), "15 jours après le procès-verbal, s’il est remis le 8e jour (R.123-18)");
    ligne("Remise du rapport et des conclusions", plus(fin, 30), "30 jours après la clôture (L.123-15)");
  }
  let nouveautesLues = false;
  async function majNouveautes() {
    if (nouveautesLues) return;
    nouveautesLues = true;
    try {
      const r = await fetch("CHANGELOG.md", { cache: "no-cache" });
      const texte = await r.text();
      const titre = (texte.match(/^## (.+)$/m) || [])[1] || "";
      const version = (titre.match(/^([\d.]+)/) || [])[1] || titre;
      const section = texte.slice(texte.indexOf("## " + titre) + titre.length + 3).split(/^## /m)[0];
      const puce = ((section.match(/^- (.+)$/m) || [])[1] || "").replace(/\*\*/g, "");
      const resume = puce.split(/ : | — /)[0].replace(/\s*[.:]\s*$/, "");
      $("accueil-nouveautes").textContent = resume ? "Version " + version + " : " + resume + "." : "Version " + version + ".";
    } catch (e) {
      $("accueil-nouveautes").textContent = "Consultez l’onglet « Mise à jour ».";
    }
  }
  $("btn-reprendre").addEventListener("click", () => {
    if (cibleReprendre === "analyse") {
      const s = document.getElementById("source-analyse");
      if (s && s.value !== "dossier" && dossier) {
        s.value = "dossier";
        s.dispatchEvent(new Event("change"));
      }
    }
    activerOnglet(cibleReprendre, true);
  });

  /* =========================================================================
   * Accueil : état du poste
   * ========================================================================= */
  let diagnostic = null;

  function majBadgeLocal() {
    const b = $("badge-local");
    if (kit.actif && !kit.info.ia_externe) {
      b.textContent = "✓ 100 % local / hors ligne";
      b.className = "badge badge-ok";
    } else if (kit.actif) {
      b.textContent = "Kit local · IA externe autorisée";
      b.className = "badge badge-attention";
    } else {
      b.textContent = "Vitrine en ligne (démonstration)";
      b.className = "badge badge-attention";
    }
  }

  async function majEtat() {
    const v = window.VERSION_KIT || { numero: "?", date: "" };
    $("version-kit").textContent = "version " + v.numero;
    $("etat-version").textContent = v.numero + " (" + v.date + ")" + (kit.actif && kit.info.version && kit.info.version !== v.numero ? " — attention : le serveur annonce " + kit.info.version : "");
    $("etat-mode").textContent = kit.actif
      ? "Kit local (serveur " + (kit.info.serveur || "local") + ", http://" + location.host + ")"
      : "Vitrine en ligne : démonstration uniquement, pas de traitement de données personnelles";
    $("etat-horsligne").textContent = kit.actif
      ? kit.info.ia_externe
        ? "Limitées à ce poste et aux services d’IA externes autorisés : " + (kit.info.hotes_externes || []).join(", ")
        : "✓ Bloquées : le navigateur n’autorise que ce poste (localhost). Hors ligne garanti."
      : "Non contrôlées (page servie depuis Internet)";
    $("etat-externe").textContent = kit.actif ? (kit.info.ia_externe ? "Autorisée (données anonymisées et validées uniquement)" : "Désactivée (protection par défaut)") : "—";
    const ia = IA();
    if (ia) {
      const e = ia.etat;
      $("etat-ollama").textContent = e.ollamaDetecte ? "✓ Détecté à " + e.ollama.url : "✗ Non détecté — voir l’onglet « Installation »";
      let charge = "";
      if (e.ollamaDetecte) {
        try {
          const r = await fetch(e.ollama.url.replace(/\/+$/, "") + "/api/ps");
          const d = await r.json();
          const noms = (d.models || []).map((m) => m.name);
          charge = noms.length ? " — en mémoire : " + noms.join(", ") : " — aucun modèle en mémoire pour l’instant";
        } catch (err) {
          /* sans importance */
        }
      }
      $("etat-modele").textContent = (e.ollama.modele || "aucun modèle choisi") + charge;
    }
    const rec = recommander(diagnostic);
    $("etat-config").textContent = diagnostic
      ? describeDiag(diagnostic) + (rec ? " → modèle conseillé : " + rec.modele + " (" + rec.libelle + ")" : "")
      : kit.actif
        ? "Diagnostic non disponible : relancez le kit avec le script de démarrage."
        : "Disponible dans le kit local (script de diagnostic).";
    majBadgeLocal();
  }
  function describeDiag(d) {
    const parts = [d.systeme || "système inconnu"];
    if (d.ram_go) parts.push(d.ram_go + " Go de RAM");
    if (d.apple_silicon) parts.push("puce Apple (mémoire unifiée)");
    else if (d.gpu) parts.push(d.gpu + (d.vram_go ? " (" + d.vram_go + " Go de VRAM)" : ""));
    return parts.join(", ");
  }
  $("btn-actualiser-etat").addEventListener("click", async () => {
    if (IA()) await IA().chargerModelesOllama(true);
    if (IA()) IA().mettreAJourBadgeIA();
    await majEtat();
    majIndicateurLocal();
  });

  /* =========================================================================
   * Anonymiser / Pseudonymiser
   * ========================================================================= */
  const DOSSIER = "dossier.json";
  const TABLE = "correspondance.enc";
  let dossier = null; // { version, cree, mode, options, observations: [], resultats: {}, sondage: [], compteur }
  let table = null; // Anonymisation.Correspondance (en mémoire)
  let phrasePasse = null; // jamais stockée
  let traitementEnCours = false;
  let arretDemande = false;

  function modeChoisi() {
    return document.querySelector("input[name=mode-traitement]:checked").value;
  }
  function majAvertissementMode() {
    const mode = dossier && Object.keys(dossier.resultats).length ? dossier.mode : modeChoisi();
    $("avertissement-mode").textContent = A.AVERTISSEMENTS[mode];
    $("avertissement-mode").className = "avertissement-rgpd " + (mode === "anonymisation" || mode === "parcellaire" ? "irreversible" : "");
    $("options-pseudo").hidden = mode !== "pseudonymisation";
    $("options-anon").hidden = mode !== "anonymisation";
    $("options-communes").hidden = mode === "parcellaire";
    $("bloc-phrase").hidden = !$("conserver-table").checked;
    const verrou = Boolean(dossier && Object.keys(dossier.resultats).length);
    document.querySelectorAll("input[name=mode-traitement]").forEach((r) => {
      r.disabled = verrou;
      if (verrou) r.checked = r.value === dossier.mode;
    });
    $("conserver-table").disabled = verrou;
    $("generaliser-date-depot").disabled = verrou;
    $("conserver-personnes-morales").disabled = verrou;
    $("localisation-rue").disabled = verrou;
    $("conserver-avis-institutionnels").disabled = verrou;
    $("options-verrouillees").hidden = !verrou;
    if (verrou) {
      $("conserver-personnes-morales").checked = Boolean(dossier.options.conserverPersonnesMorales);
      $("localisation-rue").checked = Boolean(dossier.options.localisationRue);
      $("conserver-avis-institutionnels").checked = Boolean(dossier.options.conserverAvisInstitutionnels);
    }
    rendreInstitutionnels();
  }
  $("conserver-avis-institutionnels").addEventListener("change", majAvertissementMode);

  /* ---------- Avis institutionnels (mairies, collectivités, services publics) : conservés tels quels ---------- */
  function rendreInstitutionnels() {
    const bloc = $("bloc-institutionnels");
    const actif = Boolean(dossier) && dossier.mode !== "parcellaire" && modeChoisi() !== "parcellaire" && $("conserver-avis-institutionnels").checked;
    const liste = actif ? dossier.observations.filter((o) => o.institutionnel !== undefined) : [];
    bloc.hidden = !actif;
    if (!actif) return;
    const n = liste.filter((o) => o.institutionnel).length;
    $("titre-institutionnels").textContent = "Avis institutionnels conservés tels quels : " + n + (liste.length > n ? " (sur " + liste.length + " reconnus)" : "");
    const zone = $("liste-institutionnels");
    zone.innerHTML = "";
    if (!liste.length) zone.appendChild(el("p", { classe: "aide", texte: "Aucun avis institutionnel reconnu dans ce fichier." }));
    for (const o of liste) {
      const traitee = Boolean(dossier.resultats[o.reference]);
      const caseEl = el("input", { type: "checkbox" });
      caseEl.checked = Boolean(o.institutionnel);
      caseEl.disabled = traitee;
      caseEl.addEventListener("change", async () => {
        o.institutionnel = caseEl.checked;
        journal("Avis institutionnel " + (caseEl.checked ? "conservé tel quel" : "traité comme une contribution ordinaire") + " : " + o.reference);
        await sauverDossier();
        rendreInstitutionnels();
      });
      const qui = o.organisme || o.auteur || o.typologie || "";
      zone.appendChild(
        el("label", { classe: "case" }, [
          caseEl,
          el("span", {}, [
            el("strong", { texte: o.reference + (qui ? " — " + qui : "") }),
            el("span", { classe: "precision", texte: (o.objet ? o.objet + " · " : "") + o.texte.slice(0, 110) + (o.texte.length > 110 ? "…" : "") + (traitee ? " (déjà traitée)" : "") })
          ])
        ])
      );
    }
  }
  $("btn-ajout-institutionnel").addEventListener("click", async () => {
    const ref = $("ajout-institutionnel").value.trim();
    const o = dossier && dossier.observations.find((x) => String(x.reference) === ref);
    if (!o) {
      toast("Aucune contribution avec la référence « " + ref + " »");
      return;
    }
    if (dossier.resultats[o.reference]) {
      toast("La contribution " + ref + " est déjà traitée");
      return;
    }
    o.institutionnel = true;
    $("ajout-institutionnel").value = "";
    journal("Avis institutionnel ajouté à la main : " + o.reference);
    await sauverDossier();
    rendreInstitutionnels();
  });
  document.querySelectorAll("input[name=mode-traitement]").forEach((r) => r.addEventListener("change", majAvertissementMode));
  $("conserver-table").addEventListener("change", majAvertissementMode);

  function majIndicateurLocal() {
    const ia = IA();
    const ind = $("indicateur-local");
    const pret = ia && ia.ollamaPret();
    $("moteur-anon").value = ia ? (ia.etat.ollama.modele ? "Ollama · " + ia.etat.ollama.modele + " (" + ia.etat.ollama.url + ")" : "Ollama : aucun modèle") : "—";
    if (!kit.actif) {
      ind.textContent = pret ? "Vitrine : jeu fictif uniquement · IA locale ✓" : "Vitrine : jeu fictif uniquement · IA locale à démarrer";
      ind.className = "badge badge-attention";
    } else if (pret && !kit.info.ia_externe) {
      ind.textContent = "✓ 100 % local / hors ligne";
      ind.className = "badge badge-ok";
    } else if (pret) {
      ind.textContent = "✓ Traitement 100 % local (Ollama sur ce poste)";
      ind.className = "badge badge-ok";
    } else {
      ind.textContent = "✗ Ollama non prêt — voir « Installation »";
      ind.className = "badge badge-erreur";
    }
    $("btn-importer").disabled = !kit.actif;
    $("btn-importer").title = kit.actif ? "" : "Import de fichiers réservé au kit local (protection des données)";
    majAccueilIA();
  }

  /* ---------- Accueil : choix du modèle et arrêt du kit ---------- */
  function majAccueilIA() {
    const ia = IA();
    const source = $("ollama-modele");
    const cible = $("accueil-modele");
    if (!source || !cible) return;
    // Même liste que « Paramètres IA » (copie des options, sans données).
    const options = [...source.options].map((o) => [o.value, o.textContent]);
    if (JSON.stringify(options) !== JSON.stringify([...cible.options].map((o) => [o.value, o.textContent]))) {
      cible.innerHTML = "";
      for (const [v, t] of options) cible.appendChild(el("option", { value: v, texte: t }));
    }
    cible.value = source.value;
    cible.disabled = !options.length;
    const badge = $("accueil-ia-etat");
    const pret = ia && ia.ollamaPret();
    badge.textContent = pret ? "✓ Prête (Ollama, sur ce poste)" : ia && ia.etat.ollamaDetecte ? "Aucun modèle choisi" : "✗ IA locale non détectée — voir « Installation »";
    badge.className = "badge " + (pret ? "badge-ok" : "badge-erreur");
    $("bloc-arreter-kit").hidden = !kit.actif;
  }
  $("accueil-modele").addEventListener("change", (ev) => {
    const source = $("ollama-modele");
    source.value = ev.target.value;
    source.dispatchEvent(new Event("change", { bubbles: true }));
    setTimeout(majIndicateurLocal, 50);
  });
  new MutationObserver(majAccueilIA).observe($("ollama-modele"), { childList: true });
  $("ollama-modele").addEventListener("change", () => setTimeout(majAccueilIA, 50));

  $("btn-arreter-kit").addEventListener("click", async () => {
    const enCours = traitementEnCours || (IA() && IA().etat.lotEnCours);
    const ok = await confirmer({
      titre: "Arrêter le kit",
      texte:
        (enCours ? "Un traitement est en cours : il sera interrompu (ce qui est déjà fait est enregistré). " : "") +
        "Le serveur local et l’IA intégrée au kit vont s’arrêter et libérer la mémoire. Vos données restent dans le dossier « donnees ». Pour relancer le kit : double-cliquez sur l’icône « Observ’IA » du Bureau (ou sur demarrer.bat).",
      bouton: "Arrêter le kit"
    });
    if (!ok) return;
    // Laisse partir les dernières sauvegardes en attente avant l’arrêt.
    await Promise.all(Object.values(Stockage.files)).catch(() => {});
    try {
      const r = await fetch("api/arreter", { method: "POST", headers: { "X-Kit": "1" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
    } catch (e) {
      toast("Arrêt impossible depuis l’application (" + e.message + ") : fermez la fenêtre noire du kit, puis lancez arreter.bat.");
      return;
    }
    document.querySelector("main").innerHTML = "";
    document.querySelector("main").appendChild(
      el("section", { classe: "carte" }, [
        el("h2", { texte: "Le kit est arrêté" }),
        el("p", { texte: "Le serveur local et l’IA intégrée sont arrêtés ; vos données sont conservées. Vous pouvez fermer cet onglet. Pour reprendre, double-cliquez sur demarrer.bat dans le dossier du kit." })
      ])
    );
  });

  async function sauverDossier() {
    if (!dossier) return;
    if (registreDossiers) {
      const avant = JSON.stringify(dossierActif() || {});
      majEtatActif();
      if (JSON.stringify(dossierActif() || {}) !== avant) {
        enregistrerRegistreDossiers().catch(() => {});
        rendreMenuDossiers();
      }
    }
    if (table && !(dossier.options.tableConservee && phrasePasse)) dossier.compteur = table.compteur;
    await Stockage.ecrire(DOSSIER, dossier);
    if (table && dossier.options.tableConservee && phrasePasse) {
      await Stockage.ecrire(TABLE, await window.Chiffrement.chiffrer(table.toJSON(), phrasePasse));
    }
  }

  function afficherImport() {
    const n = dossier ? dossier.observations.length : 0;
    $("resume-import").hidden = !dossier;
    $("apercu-import").hidden = !n;
    if (!dossier) return;
    const traitees = Object.keys(dossier.resultats).length;
    $("resume-import").textContent =
      "✓ " + n + " observation" + (n > 1 ? "s" : "") + " dans le dossier de travail" + (dossier.source ? " (« " + dossier.source + " »)" : "") +
      (traitees ? " — " + traitees + " déjà traitée" + (traitees > 1 ? "s" : "") + " en " + dossier.mode : "") + ".";
    $("resume-import").className = "retour retour-ok";
    const corps = $("corps-apercu");
    corps.innerHTML = "";
    for (const o of dossier.observations.slice(0, 5)) {
      corps.appendChild(el("tr", {}, [el("th", { scope: "row", texte: o.reference }), el("td", { texte: o.date }), el("td", { texte: o.objet }), el("td", { texte: o.texte.slice(0, 90) + (o.texte.length > 90 ? "…" : "") })]));
    }
    $("btn-traiter").textContent = traitees && traitees < n ? "Reprendre le traitement (" + (n - traitees) + " restantes)" : traitees >= n && n ? "✓ Toutes les observations sont traitées" : "Lancer le traitement";
    $("btn-traiter").disabled = !n || traitees >= n;
    rendreInstitutionnels();
  }

  /* ---------- Correspondance des colonnes (fenêtre de choix, à la manière de CADEPOTE) ---------- */
  const MODELE_PUBLILEGAL = {
    reference: ["ID Unique"],
    date: ["Date de dépôt"],
    auteur: ["Nom", "Prénom"],
    organisme: ["Organisme"],
    objet: ["Objet de la contribution"],
    texte: ["Texte de la contribution"],
    lieu: ["Adresse", "Ville", "Code postal"],
    emplacement: ["Emplacement (déposant)"],
    parcelle: ["Référence parcellaire"],
    themeDeclare: ["Thématique(s) (déposant)"],
    pieces: ["Pièce(s) jointes"],
    canal: ["Provenance"],
    typologie: ["Typologie du déposant"]
  };

  function dialogueCorrespondance(nom, tableau, encodage) {
    const auto = F.correspondreColonnes(tableau.colonnes);
    return ouvrirDialogue("Correspondance des colonnes — " + nom, (corps, boutons, fermer) => {
      corps.appendChild(
        el("p", {
          texte:
            tableau.lignes.length + " ligne" + (tableau.lignes.length > 1 ? "s" : "") + ", " + tableau.colonnes.length + " colonnes" +
            (encodage ? " — encodage détecté : " + encodage : "") +
            ". Indiquez pour chaque rubrique la colonne du fichier qui la contient. Seul le texte est obligatoire ; les colonnes non choisies ne sont pas importées."
        })
      );
      const selects = {};
      const exemple = (col) => {
        const v = (tableau.lignes.find((l) => String(l[col] || "").trim()) || {})[col];
        return v ? " — ex. « " + String(v).replace(/\s+/g, " ").slice(0, 28) + (String(v).length > 28 ? "…" : "") + " »" : " — (vide)";
      };
      const grille = el("div", { classe: "grille-correspondance" });
      for (const champ of F.CHAMPS_IMPORT) {
        selects[champ.cle] = [];
        const ligne = el("div", { classe: "ligne-correspondance" });
        const id = "corr-" + champ.cle;
        ligne.appendChild(el("label", { for: id, texte: champ.libelle + (champ.obligatoire ? " *" : champ.recommande ? " (recommandé)" : "") }));
        const zone = el("div", { classe: "choix-correspondance" });
        for (let k = 0; k < (champ.max || 1); k++) {
          const s = el("select", { id: k ? id + "-" + k : id, "aria-label": champ.libelle + (k ? " (colonne " + (k + 1) + ")" : "") });
          s.appendChild(el("option", { value: "", texte: k ? "+ autre colonne (facultatif)" : "— aucune —" }));
          for (const c of tableau.colonnes) s.appendChild(el("option", { value: c, texte: c + exemple(c) }));
          selects[champ.cle].push(s);
          zone.appendChild(s);
        }
        ligne.appendChild(zone);
        grille.appendChild(ligne);
      }
      corps.appendChild(grille);
      const bilan = el("p", { classe: "retour", role: "status" });
      corps.appendChild(bilan);
      const lire = () => {
        const corr = {};
        for (const [cle, liste] of Object.entries(selects)) {
          const cols = liste.map((s) => s.value).filter(Boolean);
          if (cols.length) corr[cle] = Array.from(new Set(cols));
        }
        return corr;
      };
      const majBilan = () => {
        const corr = lire();
        if (!corr.texte) {
          bilan.className = "retour retour-erreur";
          bilan.textContent = "Choisissez la colonne du texte des observations (obligatoire).";
          return;
        }
        const n = tableau.lignes.filter((l) => corr.texte.some((c) => String(l[c] || "").trim())).length;
        const manquants = ["reference", "date", "auteur"].filter((c) => !corr[c]).map((c) => F.CHAMPS_IMPORT.find((x) => x.cle === c).libelle.toLowerCase());
        bilan.className = "retour retour-ok";
        bilan.textContent =
          "✓ " + n + " observation" + (n > 1 ? "s" : "") + " avec texte." +
          (manquants.length ? " Non renseigné (facultatif) : " + manquants.join(", ") + (manquants.includes("référence (identifiant)") ? " — des références OBS-001… seront attribuées." : ".") : "");
      };
      const appliquer = (corr) => {
        for (const [cle, liste] of Object.entries(selects)) {
          const cols = (corr[cle] || []).filter((c) => tableau.colonnes.includes(c));
          liste.forEach((s, k) => (s.value = cols[k] || ""));
        }
        majBilan();
      };
      grille.addEventListener("change", majBilan);
      appliquer(auto);
      const publilegal = tableau.colonnes.includes("ID Unique") && tableau.colonnes.includes("Texte de la contribution");
      boutons.append(
        boutonDialogue("Annuler", "doux", () => fermer(null)),
        boutonDialogue("Détection automatique", "doux", () => appliquer(auto)),
        // « Modèle Publilégal » : proposé seulement pour un export Publilégal reconnu.
        publilegal ? boutonDialogue("Modèle Publilégal ✓", "doux", () => appliquer(MODELE_PUBLILEGAL)) : "",
        boutonDialogue("Importer", "principal", () => {
          const corr = lire();
          if (!corr.texte) {
            majBilan();
            return;
          }
          fermer(corr);
        })
      );
    });
  }

  /** Lecture d’un fichier choisi : XLSX, CSV (UTF-8 ou ANSI), JSON ou TXT. */
  async function lireFichierImport(f) {
    const ext = f.name.toLowerCase().split(".").pop();
    const octets = new Uint8Array(await f.arrayBuffer());
    if (ext === "xlsx") return { tableau: await F.lireXLSX(octets), encodage: "" };
    if (ext === "xls" || ext === "ods") throw new Error("format ." + ext + " non pris en charge : enregistrez le classeur au format .xlsx ou CSV");
    const d = F.decoderTexte(octets);
    if (ext === "json" || ext === "txt") return { texte: d.texte, encodage: d.encodage };
    return { tableau: F.lireCSV(d.texte), encodage: d.encodage };
  }

  const CLE_IMPORT_ATTENTE = "iales.import-en-attente";
  /** Crée un dossier de travail puis y reprend l'import du fichier déjà choisi (après le rechargement de la page). */
  async function nouveauDossierPuisImporter(nom, contenu, encodage) {
    try {
      sessionStorage.setItem(CLE_IMPORT_ATTENTE, JSON.stringify({ nom, contenu, encodage: encodage || null }));
    } catch (e) {
      sessionStorage.removeItem(CLE_IMPORT_ATTENTE); // fichier trop gros : il faudra le choisir à nouveau
    }
    // Création annulée : rien n'est repris.
    if (!(await nouveauDossier())) sessionStorage.removeItem(CLE_IMPORT_ATTENTE);
  }
  async function reprendreImportEnAttente() {
    const brut = sessionStorage.getItem(CLE_IMPORT_ATTENTE);
    if (!brut) return;
    sessionStorage.removeItem(CLE_IMPORT_ATTENTE);
    try {
      const a = JSON.parse(brut);
      activerOnglet("anonymiser");
      await chargerFichierObservations(a.nom, a.contenu, a.encodage || undefined);
    } catch (e) {
      toast("Import à reprendre : choisissez à nouveau le fichier (" + e.message + ")");
    }
  }

  async function chargerFichierObservations(nom, contenu, encodage) {
    if (registreDossiers && registreDossiers.actif === "exemple") {
      const ok = await confirmer({
        titre: "Créer d’abord le dossier de l’enquête",
        texte: "Le dossier ouvert est l’exemple fictif (registre de démonstration) : il ne reçoit pas d’observations. Créez un dossier de travail pour cette enquête ; l’import du fichier « " + nom + " » reprendra aussitôt dans ce nouveau dossier.",
        bouton: "Créer le dossier"
      });
      if (ok) await nouveauDossierPuisImporter(nom, contenu, encodage);
      return;
    }
    let obs;
    try {
      if (contenu && typeof contenu === "object") {
        // Tableau (CSV ou XLSX) : l’utilisateur valide ou corrige la correspondance des colonnes.
        if (!contenu.colonnes.length || !contenu.lignes.length) throw new Error("le fichier ne contient aucune ligne de données");
        const corr = await dialogueCorrespondance(nom, contenu, encodage);
        if (!corr) return;
        obs = F.importerObservations(nom, contenu, corr);
      } else {
        obs = F.importerObservations(nom, contenu);
      }
    } catch (e) {
      toast("Import impossible : " + e.message);
      return;
    }
    if (!obs.length) {
      toast("Aucune observation trouvée dans ce fichier");
      return;
    }
    if (dossier && dossier.observations && dossier.observations.length) {
      const nomActif = (dossierActif() && dossierActif().nom) || dossier.source || "en cours";
      const choix = await ouvrirDialogue("Ce dossier contient déjà des observations", (corps, boutons, fermer) => {
        corps.appendChild(el("p", { texte: "Le dossier « " + nomActif + " » contient déjà " + dossier.observations.length + " observation(s)." }));
        corps.appendChild(el("p", { texte: registreDossiers ? "S’il s’agit d’une autre enquête ou d’un autre fichier, créez un nouveau dossier : celui-ci sera conservé tel quel, et l’import reprendra dans le nouveau dossier." : "L’importer remplace le dossier et ses résultats. Exportez-les d’abord si nécessaire." }));
        boutons.append(boutonDialogue("Annuler", "doux", () => fermer(null)));
        if (registreDossiers) boutons.append(boutonDialogue("Créer un nouveau dossier", "principal", () => fermer("nouveau")));
        boutons.append(boutonDialogue("Remplacer ce dossier", registreDossiers ? "doux" : "principal", () => fermer("remplacer")));
      });
      if (!choix) return;
      if (choix === "nouveau") {
        await nouveauDossierPuisImporter(nom, contenu, encodage);
        return;
      }
    }
    // Avis des mairies et organismes publics : reconnus d'après l'organisme, la typologie ou l'auteur.
    for (const o of obs) {
      if (A.estAvisInstitutionnel(o)) o.institutionnel = true;
    }
    dossier = { version: 1, cree: new Date().toISOString(), source: nom, mode: modeChoisi(), options: {}, observations: obs, resultats: {}, sondage: [], compteur: 0 };
    table = new A.Correspondance();
    phrasePasse = null;
    $("conserver-avis-institutionnels").checked = true; // réglage par défaut pour un nouveau dossier
    await sauverDossier();
    journal("Import : " + obs.length + " observations (fichier " + nom.replace(/[^\w.-]/g, "_") + ")");
    majAvertissementMode();
    afficherImport();
    rendreRapport();
  }

  $("btn-importer").addEventListener("click", () => $("fichier-observations").click());
  $("fichier-observations").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    let lu;
    try {
      lu = await lireFichierImport(f);
    } catch (e) {
      toast("Import impossible : " + e.message);
      return;
    }
    await chargerFichierObservations(f.name, lu.tableau || lu.texte, lu.encodage);
  });
  $("btn-exemple-fictif").addEventListener("click", async () => {
    try {
      const r = await fetch("exemples/observations-fictives.csv", { cache: "no-store" });
      await chargerFichierObservations("observations-fictives.csv", await r.text());
    } catch (e) {
      toast("Jeu d’exemple introuvable");
    }
  });

  async function preparerTable() {
    if (dossier.mode !== "pseudonymisation") {
      table = table || new A.Correspondance();
      return true;
    }
    if (dossier.options.tableConservee) {
      if (table && phrasePasse) return true;
      // Reprise : déchiffrer le tableau existant.
      const env = await Stockage.lire(TABLE);
      if (!env) {
        table = new A.Correspondance();
        return true;
      }
      const s = await saisir({ titre: "Reprise de la pseudonymisation", texte: "Saisissez la phrase de passe du tableau de correspondance pour conserver des pseudonymes stables.", champs: [{ nom: "phrase", libelle: "Phrase de passe", type: "password" }], bouton: "Déchiffrer" });
      if (!s) return false;
      try {
        table = new A.Correspondance(await window.Chiffrement.dechiffrer(env, s.phrase));
        phrasePasse = s.phrase;
        return true;
      } catch (e) {
        toast(e.message);
        return false;
      }
    }
    table = table || new A.Correspondance({ compteur: dossier.compteur || 0 });
    return true;
  }

  $("btn-traiter").addEventListener("click", async () => {
    if (traitementEnCours || !dossier) return;
    const ia = IA();
    if (!kit.actif && dossier.source !== "observations-fictives.csv") {
      // Vitrine en ligne : seul le jeu d’exemple FICTIF peut être traité (aucune donnée personnelle).
      toast("Sur le site en ligne, seul le jeu d’exemple fictif peut être traité. Vos fichiers se traitent dans le kit installé sur votre PC.");
      return;
    }
    if (!ia || !ia.ollamaPret()) {
      const aller = await confirmer({ titre: "Ollama n’est pas prêt", texte: "Le traitement s’exécute uniquement avec Ollama sur ce poste. Ollama n’est pas détecté ou aucun modèle n’est choisi.", bouton: "Voir l’installation" });
      if (aller) activerOnglet("installation");
      return;
    }
    const premiereFois = !Object.keys(dossier.resultats).length;
    if (premiereFois) {
      dossier.mode = modeChoisi();
      if (dossier.mode === "anonymisation") {
        const ok = await confirmer2Etapes({
          titre: "Anonymisation irréversible",
          etape1: A.AVERTISSEMENTS.anonymisation,
          caseACocher: "J’ai conservé une copie du fichier original dans un espace sécurisé.",
          motConfirmation: "ANONYMISER",
          bouton: "Lancer l’anonymisation"
        });
        if (!ok) return;
        dossier.options = { generaliserDateDepot: $("generaliser-date-depot").checked };
      } else if (dossier.mode === "parcellaire") {
        const ok = await confirmer({
          titre: "Profil « enquête parcellaire »",
          texte: A.AVERTISSEMENTS.parcellaire,
          caseACocher: "Ces données resteront à usage interne : aucune publication en ligne.",
          bouton: "Lancer le traitement"
        });
        if (!ok) return;
        dossier.options = {};
        table = new A.Correspondance();
      } else {
        dossier.options = { tableConservee: $("conserver-table").checked };
        if (dossier.options.tableConservee) {
          const p1 = $("phrase-passe").value;
          if (p1 !== $("phrase-passe-2").value) {
            toast("Les deux phrases de passe ne correspondent pas");
            return;
          }
          try {
            window.Chiffrement.verifierPhrase(p1);
          } catch (e) {
            toast(e.message);
            return;
          }
          phrasePasse = p1;
          $("phrase-passe").value = $("phrase-passe-2").value = "";
        }
        table = new A.Correspondance();
      }
      majAvertissementMode();
    }
    if (dossier.mode !== "parcellaire") {
      dossier.options.conserverPersonnesMorales = premiereFois ? $("conserver-personnes-morales").checked : Boolean(dossier.options.conserverPersonnesMorales);
      dossier.options.localisationRue = premiereFois ? $("localisation-rue").checked : Boolean(dossier.options.localisationRue);
      dossier.options.conserverAvisInstitutionnels = premiereFois ? $("conserver-avis-institutionnels").checked : Boolean(dossier.options.conserverAvisInstitutionnels);
    }
    if (!(await preparerTable())) return;

    const restantes = dossier.observations.filter((o) => !dossier.resultats[o.reference]);
    const taille = parseInt($("taille-lot").value, 10);
    traitementEnCours = true;
    arretDemande = false;
    $("btn-traiter").disabled = true;
    $("btn-traiter-stop").hidden = false;
    $("progression-anon").hidden = false;
    const modele = ia.etat.ollama.modele;
    journal("Début du traitement : mode " + dossier.mode + ", modèle " + modele + ", " + restantes.length + " observations, lots de " + taille);
    let faites = 0;
    let erreurs = 0;
    const total = dossier.observations.length;
    try {
      for (let i = 0; i < restantes.length && !arretDemande; i += taille) {
        const lot = restantes.slice(i, i + taille);
        let douteux = 0;
        for (const o of lot) {
          if (arretDemande) break;
          const deja = Object.keys(dossier.resultats).length;
          $("remplissage-anon").style.width = Math.round((100 * deja) / total) + "%";
          $("texte-progression-anon").textContent =
            "Lot " + (Math.floor(i / taille) + 1) + " / " + Math.ceil(restantes.length / taille) + " — " + o.reference + " (" + (deja + 1) + " / " + total + ") : détection, remplacement, contrôle qualité…";
          try {
            const r = await A.traiterObservation(o, {
              mode: dossier.mode,
              appelModele: (m, opt) => ia.appelLocal(m, opt),
              table,
              generaliserDateDepot: dossier.options.generaliserDateDepot !== false,
              conserverPersonnesMorales: dossier.options.conserverPersonnesMorales,
              localisationRue: dossier.options.localisationRue,
              conserverAvisInstitutionnels: dossier.options.conserverAvisInstitutionnels
            });
            r.modele = modele;
            dossier.resultats[o.reference] = r;
            faites += 1;
            if (r.statut === "a_verifier") douteux += 1;
          } catch (e) {
            erreurs += 1;
            journal("Erreur sur " + o.reference + " : " + String(e.message || e).slice(0, 160));
            if (/injoignable|refusé|introuvable/i.test(e.message || "")) {
              arretDemande = true;
              toast("Traitement interrompu : " + e.message);
            }
          }
        }
        await sauverDossier();
        journal("Lot terminé : " + lot.length + " observations, " + douteux + " à vérifier");
        rendreRapport();
      }
    } finally {
      traitementEnCours = false;
      $("btn-traiter-stop").hidden = true;
      $("remplissage-anon").style.width = Math.round((100 * Object.keys(dossier.resultats).length) / total) + "%";
      $("texte-progression-anon").textContent =
        (arretDemande ? "Interrompu" : "Terminé") + " : " + faites + " observation(s) traitée(s)" + (erreurs ? ", " + erreurs + " erreur(s) (voir le journal)" : "") +
        ". Total : " + Object.keys(dossier.resultats).length + " / " + total + ".";
      journal((arretDemande ? "Traitement interrompu" : "Traitement terminé") + " : " + faites + " traitées, " + erreurs + " erreurs");
      await sauverDossier().catch(() => {});
      afficherImport();
      rendreRapport();
    }
  });
  $("btn-traiter-stop").addEventListener("click", () => {
    arretDemande = true;
    $("texte-progression-anon").textContent = "Interruption à la fin de l’observation en cours…";
  });

  /* ---------- Rapport ---------- */
  function resultatsListe() {
    return dossier ? dossier.observations.map((o) => dossier.resultats[o.reference]).filter(Boolean) : [];
  }
  function rapportCourant() {
    return A.rapport(resultatsListe(), {
      mode: dossier.mode,
      modele: (resultatsListe()[0] || {}).modele || "",
      nbImportees: dossier.observations.length,
      tableConservee: Boolean(dossier.options.tableConservee)
    });
  }
  function rendreRapport() {
    const liste = resultatsListe();
    $("section-rapport").hidden = !liste.length;
    if (!liste.length) return;
    const r = rapportCourant();
    const zone = $("rapport-anon");
    zone.innerHTML = "";
    zone.appendChild(
      el("dl", { classe: "grille-etat" }, [
        el("div", {}, [el("dt", { texte: "Mode" }), el("dd", { texte: r.mode })]),
        el("div", {}, [el("dt", { texte: "Observations traitées" }), el("dd", { texte: r.observationsTraitees + " / " + r.observationsImportees })]),
        el("div", {}, [el("dt", { texte: "Entités remplacées" }), el("dd", { texte: String(r.entitesRemplacees) })]),
        el("div", {}, [el("dt", { texte: "À vérifier" }), el("dd", { texte: String(r.aVerifier) })]),
        el("div", {}, [el("dt", { texte: "Validées" }), el("dd", { texte: String(r.validees) })]),
        el("div", {}, [el("dt", { texte: "Tableau de correspondance" }), el("dd", { texte: r.tableauCorrespondance })])
      ])
    );
    if (r.parType.length) {
      const tb = el("tbody");
      for (const t of r.parType) tb.appendChild(el("tr", {}, [el("th", { scope: "row", texte: t.libelle }), el("td", { texte: String(t.nombre) })]));
      zone.appendChild(el("div", { classe: "tableau-conteneur" }, [el("table", {}, [el("thead", {}, [el("tr", {}, [el("th", { scope: "col", texte: "Type d’élément" }), el("th", { scope: "col", texte: "Remplacements" })])]), tb])]));
    }
    if (r.avisInstitutionnelsConserves) {
      zone.appendChild(el("p", { classe: "note-normale", texte: r.avisInstitutionnelsConserves + " avis institutionnel(s) (mairies, organismes publics) conservé(s) tel(s) quel(s), sur décision du commissaire enquêteur : nom des signataires et coordonnées de l’organisme non masqués." }));
    }
    if (r.quasiIdentifiantsConserves) {
      zone.appendChild(el("p", { classe: "note-normale", texte: "Pseudonymisation : " + r.quasiIdentifiantsConserves + " quasi-identifiant(s) (fonction, date, parcelle, lieu, santé…) ont été volontairement conservés. Les données restent personnelles." }));
    }
    rendreRelecture();
    rendreContributeurs();
  }

  /* ---------- Regroupement par contributeur (pseudonymisation) ---------- */
  function rendreContributeurs() {
    const section = $("section-contributeurs");
    const liste = resultatsListe();
    section.hidden = !(dossier && dossier.mode === "pseudonymisation" && liste.length);
    if (section.hidden) return;
    const groupes = A.regrouperParContributeur(liste);
    const nommes = groupes.filter((g) => g.pseudo);
    const multiples = nommes.filter((g) => g.references.length > 1);
    $("resume-contributeurs").className = "retour retour-ok";
    $("resume-contributeurs").textContent =
      nommes.length + " contributeur" + (nommes.length > 1 ? "s" : "") + " identifié" + (nommes.length > 1 ? "s" : "") + " pour " + liste.length + " observations" +
      (multiples.length ? " — " + multiples.length + (multiples.length > 1 ? " ont" : " a") + " déposé plusieurs contributions." : ".") +
      (groupes.some((g) => !g.pseudo) ? " Les observations sans auteur sont regroupées en fin de tableau." : "");
    const corps = $("corps-contributeurs");
    corps.innerHTML = "";
    for (const g of groupes) {
      const action = el("td");
      if (g.pseudo && nommes.length > 1) {
        const choix = el("select", { "aria-label": "Même personne que (pour " + g.pseudo + ")" }, [el("option", { value: "", texte: "Même personne que…" })]);
        for (const autre of nommes) if (autre.pseudo !== g.pseudo) choix.appendChild(el("option", { value: autre.pseudo, texte: autre.pseudo + " (" + autre.references.length + ")" }));
        const bouton = el("button", { type: "button", classe: "petit", texte: "Fusionner", onclick: () => choix.value && fusionner(choix.value, g.pseudo) });
        action.append(choix, " ", bouton);
      }
      corps.appendChild(
        el("tr", {}, [
          el("th", { scope: "row", texte: g.pseudo || "Sans auteur identifié" }),
          el("td", { texte: String(g.references.length) }),
          el("td", { texte: g.references.join(", ") }),
          el("td", { texte: g.canaux.join(", ") || "—" }),
          action
        ])
      );
    }
  }

  async function fusionner(garde, absorbe) {
    const ok = await confirmer({
      titre: "Fusionner deux pseudonymes",
      texte:
        "Toutes les mentions de " + absorbe + " seront remplacées par " + garde + " dans les observations traitées" +
        (dossier.options.tableConservee ? " et dans le tableau de correspondance chiffré" : "") +
        ". Ne fusionnez que si vous êtes certain qu’il s’agit de la même personne : l’opération ne peut pas être annulée automatiquement.",
      bouton: "Fusionner"
    });
    if (!ok) return;
    const resultats = Object.values(dossier.resultats);
    const avant = {};
    for (const r of resultats) avant[r.reference] = r.texte;
    const modifiees = A.fusionnerPseudonymes(resultats, garde, absorbe, table);
    const textes = {};
    for (const ref of modifiees) textes[ref] = [avant[ref], dossier.resultats[ref].texte];
    if (IA() && IA().fusionPseudonymes) IA().fusionPseudonymes(absorbe, garde, textes);
    dossier.fusions = (dossier.fusions || []).concat([{ garde, absorbe, date: new Date().toISOString() }]);
    await sauverDossier();
    journal("Fusion de pseudonymes : " + absorbe + " → " + garde + " (" + modifiees.length + " observation(s))");
    rendreRapport();
    toast(absorbe + " fusionné avec " + garde + " (" + modifiees.length + " observation" + (modifiees.length > 1 ? "s" : "") + ")");
  }
  $("btn-rapport-json").addEventListener("click", () => telecharger("rapport-traitement-" + dateFichier() + ".json", JSON.stringify(rapportCourant(), null, 2), "application/json"));
  $("btn-rapport-txt").addEventListener("click", () => {
    const r = rapportCourant();
    const l = [
      "RAPPORT DE TRAITEMENT — " + (r.mode === "anonymisation" ? "ANONYMISATION IRRÉVERSIBLE" : r.mode === "parcellaire" ? "ENQUÊTE PARCELLAIRE (données nominatives conservées)" : "PSEUDONYMISATION"),
      "Date : " + horodatage(),
      "Modèle local : " + r.modele,
      "Observations traitées : " + r.observationsTraitees + " / " + r.observationsImportees,
      "Entités remplacées : " + r.entitesRemplacees,
      "À vérifier : " + r.aVerifier + " ; validées : " + r.validees,
      "Tableau de correspondance : " + r.tableauCorrespondance,
      "",
      "Détail par type :"
    ].concat(r.parType.map((t) => "  - " + t.libelle + " : " + t.nombre));
    if (r.avisInstitutionnelsConserves) l.push("", "Avis institutionnels (mairies, organismes publics) conservés tels quels : " + r.avisInstitutionnelsConserves);
    if (r.quasiIdentifiantsConserves) l.push("", "Quasi-identifiants conservés (pseudonymisation) : " + r.quasiIdentifiantsConserves);
    l.push("", "Ce rapport ne contient aucune donnée personnelle.");
    telecharger("rapport-traitement-" + dateFichier() + ".txt", "﻿" + l.join("\r\n"), "text/plain;charset=utf-8");
  });

  /* ---------- Relecture humaine ---------- */
  function texteSurligne(texte, residus) {
    const frag = document.createDocumentFragment();
    const t = String(texte || "");
    const zones = [];
    for (const r of residus || []) {
      const n = A.normaliser(r.valeur);
      const tl = A.normaliser(t);
      // Les longueurs sont préservées par normaliser() sauf espaces multiples : recherche simple.
      let i = t.toLowerCase().indexOf(r.valeur.toLowerCase());
      if (i < 0) i = tl.indexOf(n);
      while (i >= 0) {
        zones.push([i, i + r.valeur.length]);
        i = t.toLowerCase().indexOf(r.valeur.toLowerCase(), i + 1);
      }
    }
    zones.sort((a, b) => a[0] - b[0]);
    let pos = 0;
    for (const [a, b] of zones) {
      if (a < pos) continue;
      frag.appendChild(document.createTextNode(t.slice(pos, a)));
      frag.appendChild(el("mark", { texte: t.slice(a, b) }));
      pos = b;
    }
    frag.appendChild(document.createTextNode(t.slice(pos)));
    return frag;
  }

  const LIBELLES_STATUT = { a_verifier: "À vérifier", traitee: "Traitée — à valider", validee: "Validée" };

  function rendreRelecture() {
    const zone = $("liste-relecture");
    zone.innerHTML = "";
    const filtre = $("filtre-relecture").value;
    let liste = resultatsListe();
    if (filtre === "sondage") liste = liste.filter((r) => (dossier.sondage || []).includes(r.reference));
    else if (filtre !== "toutes") liste = liste.filter((r) => r.statut === filtre);
    if (!liste.length) {
      zone.appendChild(el("p", { classe: "note-normale", texte: "Aucune observation dans cette catégorie." }));
      return;
    }
    for (const r of liste.slice(0, 100)) zone.appendChild(carteRelecture(r));
    if (liste.length > 100) zone.appendChild(el("p", { classe: "note-normale", texte: "100 premières observations affichées sur " + liste.length + "." }));
  }
  $("filtre-relecture").addEventListener("change", rendreRelecture);

  function carteRelecture(r) {
    const original = dossier.observations.find((o) => o.reference === r.reference) || {};
    const carte = el("article", { classe: "carte-relecture statut-" + r.statut });
    carte.appendChild(
      el("div", { classe: "carte-entete" }, [
        el("h3", { texte: r.reference + (r.auteur ? " — " + r.auteur : "") }),
        el("span", { classe: "badge " + (r.statut === "validee" ? "badge-ia" : r.statut === "a_verifier" ? "badge-demo" : "badge-neutre-clair"), texte: LIBELLES_STATUT[r.statut] })
      ])
    );
    if (r.institutionnel) carte.appendChild(el("p", { classe: "note-normale", texte: "Avis institutionnel conservé tel quel (aucun masquage). « Masquer un autre terme… » reste possible." }));
    if (r.objet) carte.appendChild(el("p", { classe: "objet-observation" }, [document.createTextNode("Objet : "), texteSurligne(r.objet, r.residus)]));
    // Champs complémentaires traités (import Publilégal…) : à relire comme le texte.
    for (const [cle, libelle] of [["organisme", "Organisme"], ["lieu", "Localisation du déposant"], ["emplacement", "Emplacement concerné"], ["parcelle", "Référence parcellaire"]]) {
      if (r[cle]) carte.appendChild(el("p", { classe: "objet-observation" }, [document.createTextNode(libelle + " : "), texteSurligne(r[cle], r.residus)]));
    }
    const meta = [r.themeDeclare ? "Thème déclaré : " + r.themeDeclare : "", r.canal ? "Provenance : " + r.canal : "", r.pieces ? r.pieces : ""].filter(Boolean);
    if (meta.length) carte.appendChild(el("p", { classe: "aide", texte: meta.join(" · ") }));
    const bloc = el("div", { classe: "texte-observation" }, [texteSurligne(r.texte, r.residus)]);
    carte.appendChild(bloc);

    if (r.residus && r.residus.length) {
      const ul = el("ul", { classe: "residus" });
      for (const x of r.residus) {
        ul.appendChild(
          el("li", {}, [
            el("strong", { texte: x.valeur }),
            " — " + ((A.TYPES[x.type] || A.TYPES.AUTRE).libelle) + (x.raison ? " : " + x.raison : "") + " ",
            boutonPetit("Masquer", async () => {
              if (!table && !(await preparerTable())) return;
              A.masquerTerme(r, x.valeur, x.type, table);
              journal("Relecture " + r.reference + " : élément masqué (" + x.type + ")");
              await apresRelecture();
            }),
            boutonPetit("Ce n’est pas identifiant", async () => {
              r.residus = r.residus.filter((y) => y !== x);
              if (!r.residus.length && r.statut === "a_verifier") r.statut = "traitee";
              journal("Relecture " + r.reference + " : signalement écarté (" + x.type + ")");
              await apresRelecture();
            }, "doux")
          ])
        );
      }
      carte.appendChild(ul);
    }
    const actions = el("div", { classe: "boutons" });
    actions.appendChild(
      boutonPetit("Masquer un autre terme…", async () => {
        const s = await saisir({ titre: "Masquer un terme dans " + r.reference, champs: [{ nom: "terme", libelle: "Terme exact à masquer (toutes ses occurrences)" }], bouton: "Masquer" });
        if (!s || !s.terme.trim()) return;
        if (!table && !(await preparerTable())) return;
        const n = A.masquerTerme(r, s.terme.trim(), "AUTRE", table);
        toast(n + " occurrence(s) masquée(s)");
        journal("Relecture " + r.reference + " : terme masqué manuellement (" + n + " occurrence(s))");
        await apresRelecture();
      })
    );
    actions.appendChild(
      boutonPetit("Modifier le texte…", async () => {
        const s = await ouvrirDialogue("Modifier le texte traité — " + r.reference, (corps, boutons, fermer) => {
          const zoneTexte = el("textarea", { rows: "12", "aria-label": "Texte traité" });
          zoneTexte.value = r.texte;
          corps.appendChild(zoneTexte);
          boutons.append(boutonDialogue("Annuler", "doux", () => fermer(null)), boutonDialogue("Enregistrer", "principal", () => fermer(zoneTexte.value)));
        });
        if (s == null) return;
        r.texte = s;
        r.residus = A.validerResidus({ residus: [] }, s, r.mode);
        r.statut = r.residus.length ? "a_verifier" : "traitee";
        journal("Relecture " + r.reference + " : texte modifié manuellement");
        await apresRelecture();
      })
    );
    const voir = boutonPetit("Voir l’original", () => {
      const visible = carte.querySelector(".original");
      if (visible) {
        visible.remove();
        voir.textContent = "Voir l’original";
        return;
      }
      carte.insertBefore(el("div", { classe: "texte-observation original" }, [el("strong", { texte: "Original (nominatif, local) : " }), original.texte || ""]), actions);
      voir.textContent = "Masquer l’original";
    }, "doux");
    actions.appendChild(voir);
    if (r.statut !== "validee") {
      const b = boutonPetit("✓ Valider cette observation", async () => {
        if (r.residus && r.residus.length) {
          const ok = await confirmer({ titre: "Valider malgré des signalements", texte: "Des éléments restent signalés. Vous les avez relus et jugés non identifiants ?", caseACocher: "Oui, j’ai relu cette observation et elle ne permet plus d’identifier une personne.", bouton: "Valider" });
          if (!ok) return;
          r.residus = [];
        }
        r.statut = "validee";
        journal("Relecture " + r.reference + " : observation validée");
        await apresRelecture();
      }, "principal");
      actions.appendChild(b);
    } else {
      actions.appendChild(
        boutonPetit("Retirer la validation", async () => {
          r.statut = "traitee";
          journal("Relecture " + r.reference + " : validation retirée");
          await apresRelecture();
        }, "doux")
      );
    }
    carte.appendChild(actions);
    return carte;
  }
  function boutonPetit(texte, action, classe) {
    return el("button", { type: "button", classe: "petit " + (classe || ""), texte, onclick: action });
  }
  async function apresRelecture() {
    await sauverDossier().catch((e) => toast(e.message));
    rendreRapport();
  }

  $("btn-valider-tout").addEventListener("click", async () => {
    const candidates = resultatsListe().filter((r) => r.statut === "traitee");
    if (!candidates.length) {
      toast("Aucune observation traitée sans résidu à valider");
      return;
    }
    const ok = await confirmer({
      titre: "Validation groupée",
      texte: candidates.length + " observation(s) n’ont aucun résidu signalé. La relecture humaine reste obligatoire : un modèle peut oublier un identifiant.",
      caseACocher: "J’ai relu ces observations (ou un échantillon par sondage) et elles ne permettent plus d’identifier une personne.",
      bouton: "Valider " + candidates.length + " observation(s)"
    });
    if (!ok) return;
    candidates.forEach((r) => (r.statut = "validee"));
    journal("Validation groupée : " + candidates.length + " observations");
    await apresRelecture();
  });

  $("btn-sondage").addEventListener("click", async () => {
    const pool = resultatsListe().filter((r) => r.statut !== "a_verifier").map((r) => r.reference);
    const tirage = [];
    while (pool.length && tirage.length < 5) tirage.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    dossier.sondage = tirage;
    journal("Contrôle par sondage : " + tirage.length + " observations tirées au hasard");
    $("filtre-relecture").value = "sondage";
    await apresRelecture();
  });

  /* ---------- Outils ---------- */
  $("btn-reidentifier").addEventListener("click", async () => {
    if (!dossier || dossier.mode !== "pseudonymisation" || !dossier.options.tableConservee) {
      toast("Réidentification impossible : aucun tableau de correspondance conservé.");
      return;
    }
    const s = await saisir({
      titre: "Réidentifier un texte pseudonymisé",
      texte: "Le résultat contient des données personnelles : ne le diffusez pas.",
      champs: [
        { nom: "phrase", libelle: "Phrase de passe du tableau", type: "password" },
        { nom: "texte", libelle: "Texte contenant des pseudonymes [PSEUDO-xx]", type: "textarea" }
      ],
      bouton: "Réidentifier"
    });
    if (!s) return;
    try {
      const env = await Stockage.lire(TABLE);
      if (!env) throw new Error("tableau de correspondance introuvable");
      const donnees = await window.Chiffrement.dechiffrer(env, s.phrase);
      const resultat = A.reidentifier(s.texte, donnees);
      journal("Réidentification effectuée (outil)");
      await ouvrirDialogue("Texte réidentifié", (corps, boutons, fermer) => {
        const z = el("textarea", { rows: "10", readonly: "readonly", "aria-label": "Texte réidentifié" });
        z.value = resultat;
        corps.append(el("p", { classe: "avertissement", texte: "Données personnelles : usage interne uniquement." }), z);
        boutons.append(boutonDialogue("Fermer", "principal", () => fermer(null)));
      });
    } catch (e) {
      toast(e.message);
    }
  });

  $("btn-detruire-table").addEventListener("click", async () => {
    const existe = kit.actif ? await Stockage.lire(TABLE).catch(() => null) : null;
    if (!existe && !(table && Object.keys(table.entrees).length)) {
      toast("Aucun tableau de correspondance à détruire.");
      return;
    }
    const ok = await confirmer2Etapes({
      titre: "Détruire le tableau de correspondance",
      etape1: "La destruction du tableau rend la réidentification définitivement impossible. À faire à la clôture du dossier. Les textes pseudonymisés restent des données personnelles.",
      caseACocher: "Je n’aurai plus besoin de réidentifier les auteurs des observations.",
      motConfirmation: "DÉTRUIRE",
      bouton: "Détruire"
    });
    if (!ok) return;
    await Stockage.supprimer(TABLE);
    if (table) table = new A.Correspondance({ compteur: table.compteur });
    phrasePasse = null;
    if (dossier) {
      dossier.options.tableConservee = false;
      dossier.compteur = table ? table.compteur : dossier.compteur;
      await sauverDossier();
    }
    journal("Tableau de correspondance détruit");
    toast("Tableau de correspondance détruit");
    rendreRapport();
  });

  $("btn-purger-dossier").addEventListener("click", async () => {
    const ok = await confirmer2Etapes({
      titre: "Vider le dossier de travail" + (dossierActif() ? " « " + dossierActif().nom + " »" : ""),
      etape1: "Les observations de ce dossier (originales importées et protégées), leurs analyses, la synthèse et le tableau de correspondance seront supprimés de ce poste. Le dossier reste dans la liste, avec sa fiche de l’enquête (pour le supprimer entièrement : bouton 🗑 en haut de l’écran). Exportez d’abord ce que vous devez conserver.",
      caseACocher: "J’ai exporté ce que je dois conserver.",
      motConfirmation: "PURGER",
      bouton: "Purger"
    });
    if (!ok) return;
    for (const f of [DOSSIER, TABLE, "analyses-dossier.json", "synthese-dossier.json"]) await Stockage.supprimer(f).catch(() => {});
    dossier = null;
    table = null;
    phrasePasse = null;
    if (IA()) IA().chargerAnalyses("dossier", {});
    if (registreDossiers) {
      const d = dossierActif();
      if (d && d.id !== "exemple") d.etat = { n: 0, traitees: 0, analysees: 0 };
      await enregistrerRegistreDossiers();
      rendreMenuDossiers();
      synchroniserDepouillement(true);
    } else if (IA() && IA().sourceCourante() === "dossier") IA().changerSource("registre");
    journal("Dossier de travail vidé");
    majAvertissementMode();
    afficherImport();
    rendreRapport();
    toast("Dossier de travail vidé");
  });

  $("btn-purger-journal").addEventListener("click", async () => {
    const ok = await confirmer({ titre: "Purger le journal", texte: "Le journal local du traitement sera effacé.", bouton: "Purger" });
    if (!ok) return;
    lignesJournal = [];
    $("journal-anon").textContent = "";
    await Stockage.supprimer("journal.log").catch(() => {});
  });

  /** Entrées du dossier (version traitée uniquement) pour l’onglet « Analyse ». */
  function entreesDossierPourAnalyse() {
    return resultatsListe().map((r) => ({
      id: r.reference,
      type: "ecrite",
      auteur: r.auteur,
      date: r.date,
      objet: r.objet,
      lieu: r.lieu,
      // Contexte transmis à l’IA avec le texte (version traitée) : localisation, parcelle, organisme, pièces jointes.
      contexte: [
        r.organisme ? "Organisme : " + r.organisme : "",
        r.typologie ? "Typologie du déposant : " + r.typologie : "",
        r.emplacement ? "Emplacement concerné : " + r.emplacement : "",
        r.lieu ? "Localisation du déposant : " + r.lieu : "",
        r.parcelle ? "Référence parcellaire : " + r.parcelle : "",
        r.pieces ? "Pièces jointes : " + r.pieces + " (non transmises)" : ""
      ].filter(Boolean).join("\n"),
      themeDeclare: r.themeDeclare || "",
      canal: r.canal || "",
      organisme: r.organisme || "",
      typologie: r.typologie || "",
      emplacement: r.emplacement || "",
      parcelle: r.parcelle || "",
      pieces: r.pieces || "",
      texte: r.texte,
      modeTraitement: r.mode,
      statutTraitement: r.statut
    }));
  }

  /* =========================================================================
   * Export des contributions
   * ========================================================================= */
  const COLONNES_CONTRIB = [
    { cle: "reference", titre: "Référence" },
    { cle: "date", titre: "Date" },
    { cle: "objet", titre: "Objet" },
    { cle: "texte", titre: "Texte" },
    { cle: "mode", titre: "Mode de traitement appliqué" },
    { cle: "pseudonyme", titre: "Pseudonyme de l’auteur" }
  ];
  const COLONNES_ANALYSES = [
    { cle: "reference", titre: "Référence" },
    { cle: "position", titre: "Position" },
    { cle: "themes", titre: "Thèmes" },
    { cle: "synthese", titre: "Synthèse neutre" },
    { cle: "demandes", titre: "Demandes explicites" },
    { cle: "questions", titre: "Questions au maître d’ouvrage" },
    { cle: "points", titre: "Points à vérifier" },
    { cle: "modele", titre: "Moteur et modèle" },
    { cle: "date", titre: "Date de l’analyse" }
  ];

  /** Source réelle de l'export : l'exemple fictif quand c'est lui le dossier de travail. */
  function sourceExport() {
    const v = $("export-source").value;
    if (registreDossiers && registreDossiers.actif === "exemple") return /analyses/.test(v) ? "analyses-registre" : "registre";
    return v;
  }
  function donneesExport() {
    const source = sourceExport();
    const valides = $("export-valides").checked;
    const auteur = $("export-auteur").checked;
    let colonnes = COLONNES_CONTRIB.slice();
    let lignes = [];
    let nominatif = false;
    if (source === "registre") {
      lignes = (IA() ? IA().entreesRegistre() : []).map((e) => ({
        reference: e.id,
        date: e.date || "",
        objet: e.objet || "",
        texte: (e.contexte ? e.contexte + "\n\n" : "") + e.texte,
        mode: "anonymisation irréversible (registre)",
        pseudonyme: "",
        auteur: e.auteur || ""
      }));
    } else if (source === "dossier-traite") {
      lignes = resultatsListe()
        .filter((r) => !valides || r.statut === "validee")
        .map((r) => ({
          reference: r.reference,
          date: r.date,
          objet: r.objet,
          texte: r.texte,
          mode: r.mode + (r.statut === "validee" ? " (validée)" : " (non validée)"),
          pseudonyme: r.mode === "pseudonymisation" ? (r.auteur.match(/\[PSEUDO-\d+\]/g) || []).join(", ") : "",
          auteur: r.auteur
        }));
    } else if (source === "dossier-original") {
      nominatif = true;
      lignes = dossier
        ? dossier.observations.map((o) => ({ reference: o.reference, date: o.date, objet: o.objet, texte: o.texte, mode: "aucun (original nominatif)", pseudonyme: "", auteur: o.auteur }))
        : [];
    } else {
      const src = source === "analyses-dossier" ? "dossier" : "registre";
      const analyses = IA() ? IA().analysesDe(src) : {};
      colonnes = COLONNES_ANALYSES.slice();
      lignes = Object.values(analyses).map((a) => ({
        reference: a.reference,
        position: a.position,
        themes: (a.themes || []).join(" ; "),
        synthese: a.synthese,
        demandes: (a.demandes || []).join(" ; "),
        questions: (a.questions || []).join(" ; "),
        points: (a.points || []).join(" ; "),
        modele: a.modele || "",
        date: a.date || ""
      }));
      return { colonnes, lignes, nominatif: false, source };
    }
    if (auteur) colonnes.splice(2, 0, { cle: "auteur", titre: "Auteur" });
    return { colonnes, lignes, nominatif: nominatif || (auteur && source !== "registre" && lignes.some((l) => l.mode && /pseudonymisation|original/.test(l.mode))) || lignes.some((l) => /parcellaire/.test(l.mode || "")), source };
  }

  function majResumeExport() {
    const d = donneesExport();
    $("export-resume").textContent = d.lignes.length
      ? d.lignes.length + " ligne(s) à exporter, colonnes : " + d.colonnes.map((c) => c.titre).join(", ") + "." + (d.nominatif ? " ⚠ Données nominatives : confirmation requise." : "")
      : "Rien à exporter pour ce contenu.";
  }
  ["export-source", "export-valides", "export-auteur"].forEach((id) => $(id).addEventListener("change", majResumeExport));
  /* Choix du contenu à exporter : cartes explicites (le sélecteur caché garde la valeur). Chaque carte
     indique combien de lignes le fichier contiendra. */
  const radiosExport = [...document.querySelectorAll('input[name="export-quoi"]')];
  function majChoixExport() {
    const sel = $("export-source");
    const actuel = sel.value;
    for (const r of radiosExport) {
      r.checked = r.value === actuel;
      r.closest(".choix-export").classList.toggle("choisi", r.checked);
      const c = document.querySelector('[data-compte="' + r.value + '"]');
      if (!c) continue;
      sel.value = r.value;
      let n = 0;
      try {
        n = donneesExport().lignes.length;
      } catch (e) {
        /* compte indisponible */
      }
      c.textContent = n
        ? n + " ligne" + (n > 1 ? "s" : "") + " à exporter"
        : r.value === "analyses-dossier"
          ? "Aucune analyse pour l’instant : lancez-la à l’onglet 2 « Dépouiller »"
          : r.value === "dossier-traite"
            ? (dossier ? "Pas encore de version protégée : lancez le traitement à l’onglet 1" : "Aucune observation importée : onglet 1")
            : "Rien pour l’instant";
      c.classList.toggle("vide", !n);
    }
    sel.value = actuel;
  }
  for (const r of radiosExport)
    r.addEventListener("change", () => {
      $("export-source").value = r.value;
      majResumeExport();
      majChoixExport();
    });
  // Comptes à jour chaque fois que l'onglet Procès-verbal s'affiche.
  new MutationObserver(() => {
    if (!$("panneau-export").hidden) majChoixExport();
  }).observe($("panneau-export"), { attributes: true, attributeFilter: ["hidden"] });
  ["export-valides", "export-auteur"].forEach((id) => $(id).addEventListener("change", majChoixExport));
  setTimeout(majChoixExport, 500);

  document.querySelectorAll("[data-format]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (b.dataset.format === "classeur") {
        const src = /registre/.test(sourceExport()) ? "registre" : "dossier";
        try {
          await telechargerClasseur(src);
        } catch (e) {
          toast("Classeur impossible : " + e.message);
        }
        return;
      }
      const d = donneesExport();
      if (!d.lignes.length) {
        toast("Rien à exporter");
        return;
      }
      if (d.nominatif) {
        const ok = await confirmer2Etapes({
          titre: "Export de données nominatives",
          noteEtape2: "Une fois enregistré, le fichier échappe au contrôle du kit : c’est à vous d’en assurer la protection et la suppression.",
          etape1: "Le fichier contiendra des données personnelles (noms ou textes non anonymisés). Il ne doit être ni diffusé, ni chargé dans un service en ligne, et doit être conservé dans un espace sécurisé.",
          caseACocher: "Cet export est nécessaire et sera conservé de façon sécurisée.",
          motConfirmation: "NOMINATIF",
          bouton: "Exporter"
        });
        if (!ok) return;
      }
      const base = "contributions-" + d.source + "-" + dateFichier();
      const fmt = b.dataset.format;
      if (fmt === "csv") telecharger(base + ".csv", F.versCSV(d.colonnes, d.lignes), "text/csv;charset=utf-8");
      else if (fmt === "xlsx") telecharger(base + ".xlsx", new Blob([F.versXLSX(d.colonnes, d.lignes, "Contributions")], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      else if (fmt === "json") telecharger(base + ".json", F.versJSON(d.colonnes, d.lignes, { source: d.source, kit: (window.VERSION_KIT || {}).numero }), "application/json");
      else if (fmt === "txt") telecharger(base + ".txt", F.versTXTUnique(d.colonnes, d.lignes, (/^analyses/.test(d.source) ? "Résultat de l’analyse par l’IA" : "Observations du public — version protégée") + " — " + ((dossierActif() && dossierActif().nom) || d.source)), "text/plain;charset=utf-8");
      else if (fmt === "txt-zip") telecharger(base + "-txt.zip", new Blob([F.versTXTMultiples(d.colonnes, d.lignes)], { type: "application/zip" }));
      journal("Export " + fmt.toUpperCase() + " : " + d.lignes.length + " lignes (" + d.source + (d.nominatif ? ", nominatif confirmé" : "") + ")");
      toast("Export " + fmt.toUpperCase() + " téléchargé");
    })
  );

  /* =========================================================================
   * Installation et guides
   * ========================================================================= */
  const guidesCharges = {};
  /* Sommaire d’un guide : un clic amène directement au titre de la partie (sous le bandeau fixe),
     sans changer d’onglet ; la partie en cours de lecture est surlignée, comme dans la barre latérale. */
  function brancherSommaire(nav, zone) {
    const liens = [...nav.querySelectorAll("a[href^='#']")];
    const titre = (a) => document.getElementById(a.getAttribute("href").slice(1));
    const marquer = (a) => {
      liens.forEach((x) => x.classList.toggle("actif", x === a));
      const partie = a && a.closest("li.partie");
      nav.querySelectorAll("li.partie").forEach((li) => li.classList.toggle("ouverte", li === partie));
    };
    let recalages = [];
    for (const a of liens) {
      a.addEventListener("click", (e) => {
        const t = titre(a);
        if (!t) return;
        e.preventDefault();
        // Un nouveau clic annule les recalages du clic précédent (sinon ils ramèneraient au chapitre d’avant).
        recalages.forEach(clearTimeout);
        recalages = [];
        if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1");
        // Le titre s’arrête juste sous le bandeau fixe, quelle que soit sa hauteur (grand écran, téléphone).
        const entete = document.querySelector(".entete");
        const bas = entete ? entete.offsetHeight : 0;
        // Premier chapitre : retour tout en haut de l’application (bandeau, onglets et début du guide).
        const toutEnHaut = a === liens[0];
        window.scrollTo({
          top: toutEnHaut ? 0 : Math.max(0, t.getBoundingClientRect().top + window.scrollY - bas - 18),
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
        });
        t.focus({ preventScroll: true });
        marquer(a);
        // Les illustrations se chargent pendant le défilement et décalent le texte : on recale le titre.
        for (const delai of toutEnHaut ? [] : [700, 1400, 2400]) {
          recalages.push(setTimeout(() => {
            const ecart = t.getBoundingClientRect().top - bas - 18;
            if (Math.abs(ecart) > 4) window.scrollTo({ top: Math.max(0, window.scrollY + ecart), behavior: "auto" });
          }, delai));
        }
        const d = nav.querySelector("details");
        if (d && innerWidth <= 1100) d.open = false;
      });
    }
    if (!("IntersectionObserver" in window)) return;
    const visibles = new Map();
    const obs = new IntersectionObserver(
      (entrees) => {
        for (const en of entrees) visibles.set(en.target, en.isIntersecting);
        const premier = liens.find((a) => visibles.get(titre(a)));
        if (premier) marquer(premier);
      },
      { rootMargin: "-80px 0px -60% 0px" }
    );
    for (const a of liens) if (titre(a)) obs.observe(titre(a));
  }

  async function chargerGuide(fichier, cible, sommaire) {
    if (guidesCharges[fichier]) return;
    const zone = $(cible);
    try {
      const r = await fetch(fichier, { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const md = await r.text();
      zone.innerHTML = "";
      const titres = window.Markdown.rendre(md, zone, {
        decalageTitres: 1,
        surLienInterne: (lien) => activerOnglet(/INSTALLATION/i.test(lien) ? "installation" : "guide", true)
      });
      if (sommaire) {
        const nav = $(sommaire);
        nav.innerHTML = "";
        const ul = el("ul");
        // Numéro de partie dans une pastille carrée colorée (comme la barre latérale) ; sans numéro : pastille grise.
        // Sous-parties (niveau 3) : numérotées 4.1, 4.2… sous leur partie, dépliées quand la partie est lue.
        let liPartie = null, numPartie = "•", couleur = 0, iPartie = -1, iSous = 0;
        for (const t of titres.filter((x) => x.niveau === 2 || x.niveau === 3)) {
          if (t.niveau === 2) {
            iPartie += 1; iSous = 0; couleur = iPartie % 6;
            const m = String(t.texte).match(/^(\d+)\.\s*(.*)$/);
            numPartie = m ? m[1] : "•";
            const pastille = el("span", { classe: "num" + (m ? "" : " sans"), "aria-hidden": "true", texte: numPartie });
            liPartie = el("li", { classe: "partie" }, [el("a", { href: "#" + t.id, "aria-label": t.texte }, [pastille, el("span", { texte: m ? m[2] : t.texte })])]);
            ul.appendChild(liPartie);
          } else if (liPartie) {
            iSous += 1;
            const num = (numPartie === "•" ? "" : numPartie + ".") + iSous;
            let sous = liPartie.querySelector("ul");
            if (!sous) { sous = el("ul", { classe: "sous-parties" }); liPartie.appendChild(sous); }
            sous.appendChild(el("li", {}, [el("a", { href: "#" + t.id, "aria-label": t.texte }, [el("span", { classe: "num-sous", "aria-hidden": "true", texte: num }), el("span", { texte: t.texte })])]));
            const h = document.getElementById(t.id);
            if (h) { h.classList.add("titre-sous-partie", "couleur-" + couleur); h.dataset.num = num; }
          }
        }
        nav.appendChild(el("details", {}, [el("summary", { texte: "Chapitres" }), ul]));
        // Titres des parties : même pastille numérotée et même couleur que dans le sommaire.
        titres.filter((x) => x.niveau === 2).forEach((x, i) => {
          const h = document.getElementById(x.id);
          if (!h) return;
          const m = String(x.texte).match(/^(\d+)\.\s*/);
          h.classList.add("titre-partie", "couleur-" + (i % 6));
          if (!h.querySelector(".num")) h.prepend(el("span", { classe: "num" + (m ? "" : " sans"), "aria-hidden": "true", texte: m ? m[1] : "•" }));
          if (m) for (const n of h.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { n.nodeValue = n.nodeValue.replace(/^\s*\d+\.\s*/, ""); break; }
        });
        brancherSommaire(nav, zone);
      }
      guidesCharges[fichier] = true;
    } catch (e) {
      zone.textContent = "Guide introuvable (" + fichier + ") : " + e.message;
    }
  }

  async function chargerInstallation() {
    await chargerGuide("docs/GUIDE_INSTALLATION.md", "guide-installation", "sommaire-installation");
    await lireModelesInstalles();
    rendreDiagnostic();
    rendreCatalogue();
  }

  function rendreDiagnostic() {
    const zone = $("diag-contenu");
    zone.innerHTML = "";
    if (!diagnostic) {
      zone.appendChild(
        el("p", {
          classe: "note-normale",
          texte: kit.actif
            ? "Aucun diagnostic : il est produit automatiquement par le script de démarrage (demarrer.bat / demarrer.command / demarrer.sh). Relancez le kit avec ce script."
            : "Le diagnostic de l’ordinateur est disponible dans le kit local (le navigateur ne peut pas lire la configuration de la machine)."
        })
      );
      return;
    }
    const d = diagnostic;
    const rec = recommander(d);
    const lignes = [
      ["Système", d.systeme],
      ["Processeur", d.processeur],
      ["Mémoire vive", d.ram_go ? d.ram_go + " Go" : "inconnue"],
      ["Carte graphique", d.apple_silicon ? "puce Apple — mémoire unifiée" : d.gpu || "aucune détectée"],
      ["Mémoire vidéo", d.apple_silicon ? "partagée avec la mémoire vive" : d.vram_go ? d.vram_go + " Go" + (d.vram_source ? " (" + d.vram_source + ")" : "") : "inconnue ou aucune"],
      ["Espace disque libre", d.disque_libre_go ? d.disque_libre_go + " Go" : "inconnu"],
      [
        "Ollama",
        (d.ollama_integre ? "intégré au kit (aucune installation)" : d.ollama_installe ? "installé sur le poste" : "non installé") +
          (d.ollama_version ? ", version " + d.ollama_version : "") +
          (d.ollama_actif ? ", en fonctionnement" : d.ollama_installe || d.ollama_integre ? ", arrêté" : "")
      ],
      ["Modèles installés", (d.modeles || []).join(", ") || "aucun"],
      ["Diagnostic réalisé le", d.date]
    ];
    const tb = el("tbody");
    for (const [k, v] of lignes) tb.appendChild(el("tr", {}, [el("th", { scope: "row", texte: k }), el("td", { texte: String(v == null ? "" : v) })]));
    zone.appendChild(el("div", { classe: "tableau-conteneur" }, [el("table", {}, [tb])]));
    if (rec) {
      const installe = modelesInstalles.includes(rec.modele) || (d.modeles || []).includes(rec.modele);
      zone.appendChild(
        el("div", { classe: "encadre-conseil" }, [
          el("p", {}, [el("strong", { texte: "Modèle conseillé pour cet ordinateur : " + rec.modele }), " — " + rec.libelle + ". Taille " + rec.taille + " (" + rec.quantification + "), " + rec.duree + "."]),
          installe
            ? el("p", { texte: "✓ Ce modèle est installé." })
            : el("p", {}, [
                "Ce modèle n’est pas encore sur ce poste. ",
                el("button", { type: "button", classe: "petit principal", texte: "Le télécharger (" + rec.taille + ")", onclick: () => telechargerModele(rec.modele) })
              ])
        ])
      );
    }
  }

  /* ---------- Catalogue : télécharger, utiliser, supprimer un modèle ---------- */
  let modelesInstalles = [];
  let telechargementEnCours = null; // AbortController

  function urlOllama() {
    return IA() ? IA().etat.ollama.url.replace(/\/+$/, "") : "http://localhost:11434";
  }

  async function lireModelesInstalles() {
    try {
      const r = await fetch(urlOllama() + "/api/tags", { cache: "no-store" });
      const data = await r.json();
      const noms = (data.models || []).map((m) => m.name);
      // « ministral-3:latest » est la même chose que « ministral-3:8b ».
      if (noms.includes("ministral-3:latest") && !noms.includes("ministral-3:8b")) noms.push("ministral-3:8b");
      modelesInstalles = noms;
      return true;
    } catch (e) {
      modelesInstalles = [];
      return false;
    }
  }

  async function rendreCatalogue() {
    const zone = $("catalogue-modeles");
    if (!zone) return;
    const joignable = await lireModelesInstalles();
    const rec = recommander(diagnostic);
    const palierPoste = palierDe(diagnostic);
    const actuel = IA() ? IA().etat.ollama.modele : "";
    const libre = diagnostic && Number(diagnostic.disque_libre_go);
    $("modeles-intro").textContent = !joignable
      ? "L’IA locale ne répond pas : démarrez le kit avec « demarrer.bat » pour gérer les modèles."
      : (rec ? "Votre ordinateur : " + (diagnostic && diagnostic.gpu && Number(diagnostic.vram_go) > 0 ? diagnostic.gpu + " (" + String(diagnostic.vram_go).replace(".", ",") + " Go de mémoire vidéo)" : rec.libelle.charAt(0).toLowerCase() + rec.libelle.slice(1)) + ". Modèle conseillé : " + rec.modele + ". " : "Configuration de l’ordinateur inconnue (diagnostic absent) : choisissez selon la mémoire de votre carte graphique. ") +
        "Un modèle plus grand est plus précis mais plus lent ; s’il dépasse la mémoire de la carte graphique, il fonctionne quand même, beaucoup plus lentement.";
    zone.innerHTML = "";
    for (const p of PALIERS) {
      const bloc = el("div", { classe: "palier-modeles" + (p.id === palierPoste ? " palier-poste" : "") }, [
        el("h3", {}, [p.libelle, p.id === palierPoste ? el("span", { classe: "badge badge-ia", texte: "votre ordinateur" }) : null])
      ]);
      const grille = el("div", { classe: "grille-modeles" });
      for (const m of CATALOGUE.filter((x) => x.palier === p.id)) {
        const installe = modelesInstalles.includes(m.modele);
        const conseille = rec && rec.modele === m.modele;
        const tropGrand = palierPoste && ORDRE_PALIERS.indexOf(m.palier) > ORDRE_PALIERS.indexOf(palierPoste);
        const etiquettes = el("div", { classe: "etiquettes" }, [
          installe ? el("span", { classe: "etiquette ok", texte: "✓ installé" }) : null,
          m.inclus ? el("span", { classe: "etiquette", texte: "inclus dans le kit" }) : el("span", { classe: "etiquette", texte: "à télécharger" }),
          conseille ? el("span", { classe: "etiquette conseil", texte: "conseillé" }) : null,
          actuel === m.modele || (actuel === "ministral-3:latest" && m.modele === "ministral-3:8b") ? el("span", { classe: "etiquette ok", texte: "utilisé" }) : null
        ]);
        const actions = el("div", { classe: "boutons" });
        if (joignable && installe) {
          if (!(actuel === m.modele || (actuel === "ministral-3:latest" && m.modele === "ministral-3:8b"))) {
            actions.appendChild(el("button", { type: "button", classe: "petit principal", texte: "Utiliser", onclick: () => utiliserModele(m.modele) }));
          }
          actions.appendChild(el("button", { type: "button", classe: "petit doux", texte: "Supprimer", onclick: () => supprimerModele(m) }));
        } else if (joignable) {
          const manque = libre && libre < m.taille + 2;
          const b = el("button", {
            type: "button",
            classe: "petit" + (conseille ? " principal" : ""),
            texte: "Télécharger (" + m.taille.toLocaleString("fr-FR") + " Go)",
            onclick: () => telechargerModele(m.modele)
          });
          if (manque || telechargementEnCours) b.disabled = true;
          actions.appendChild(b);
          if (manque) actions.appendChild(el("span", { classe: "note-normale", texte: "Espace disque insuffisant (" + libre + " Go libres)." }));
        }
        grille.appendChild(
          el("div", { classe: "carte-modele" + (conseille ? " conseillee" : "") }, [
            el("strong", { texte: m.modele }),
            el("span", { classe: "meta", texte: m.editeur + " · " + m.taille.toLocaleString("fr-FR") + " Go · " + m.quantification }),
            el("span", { texte: m.note + (tropGrand ? " Trop grand pour votre carte graphique : fonctionnera lentement." : "") }),
            etiquettes,
            actions
          ])
        );
      }
      bloc.appendChild(grille);
      zone.appendChild(bloc);
    }
  }

  async function telechargerModele(nom) {
    const m = CATALOGUE.find((x) => x.modele === nom) || { taille: 0 };
    if (telechargementEnCours) {
      toast("Un téléchargement est déjà en cours.");
      return;
    }
    const ok = await confirmer({
      titre: "Télécharger le modèle " + nom,
      texte:
        "Le modèle (" + m.taille.toLocaleString("fr-FR") + " Go) va être téléchargé depuis la bibliothèque officielle d’Ollama, puis enregistré dans le dossier du kit. " +
        "Une connexion à Internet est nécessaire pendant le téléchargement (plusieurs minutes) ; aucune observation n’est envoyée. Ensuite, le modèle fonctionne hors ligne.",
      bouton: "Télécharger"
    });
    if (!ok) return;
    telechargementEnCours = new AbortController();
    $("progression-modele").hidden = false;
    $("remplissage-modele").style.width = "0%";
    $("texte-progression-modele").textContent = "Connexion à la bibliothèque des modèles…";
    rendreCatalogue();
    journal("Téléchargement du modèle " + nom + " lancé");
    try {
      const r = await fetch(urlOllama() + "/api/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: nom, stream: true }),
        signal: telechargementEnCours.signal
      });
      if (!r.ok || !r.body) throw new Error("l’IA locale a refusé le téléchargement (HTTP " + r.status + ")");
      const lecteur = r.body.getReader();
      const decodeur = new TextDecoder();
      let tampon = "";
      let fini = false;
      for (;;) {
        const { done, value } = await lecteur.read();
        if (done) break;
        tampon += decodeur.decode(value, { stream: true });
        const lignes = tampon.split("\n");
        tampon = lignes.pop();
        for (const l of lignes) {
          if (!l.trim()) continue;
          const e = JSON.parse(l);
          if (e.error) throw new Error(/dial|lookup|connect|network|timeout/i.test(e.error) ? "pas de connexion à Internet (ou accès bloqué par le réseau)" : e.error);
          if (e.total && e.completed) {
            const pct = Math.min(100, Math.round((100 * e.completed) / e.total));
            $("remplissage-modele").style.width = pct + "%";
            $("texte-progression-modele").textContent =
              "Téléchargement de " + nom + " : " + pct + " % (" + (e.completed / 1e9).toFixed(1) + " / " + (e.total / 1e9).toFixed(1) + " Go)";
          } else if (e.status) {
            $("texte-progression-modele").textContent = nom + " : " + ({ "pulling manifest": "préparation…", "verifying sha256 digest": "vérification de l’intégrité…", "writing manifest": "enregistrement…", success: "terminé" }[e.status] || e.status);
          }
          if (e.status === "success") fini = true;
        }
      }
      if (!fini) throw new Error("téléchargement interrompu");
      $("remplissage-modele").style.width = "100%";
      $("texte-progression-modele").textContent = "✓ " + nom + " est installé et vérifié.";
      journal("Modèle " + nom + " téléchargé");
      if (IA()) await IA().chargerModelesOllama(true);
      const utiliser = await confirmer({ titre: "Modèle installé", texte: "Le modèle " + nom + " est prêt. Voulez-vous l’utiliser dès maintenant pour l’anonymisation et l’analyse ?", bouton: "Utiliser ce modèle" });
      if (utiliser) utiliserModele(nom);
    } catch (e) {
      $("texte-progression-modele").textContent = e.name === "AbortError" ? "Téléchargement annulé." : "✗ Échec : " + (e.message || e) + ".";
      journal("Téléchargement du modèle " + nom + " : " + (e.name === "AbortError" ? "annulé" : "échec"));
    } finally {
      telechargementEnCours = null;
      rendreCatalogue();
    }
  }

  function utiliserModele(nom) {
    const ia = IA();
    if (!ia) return;
    const select = $("ollama-modele");
    const cible = [...select.options].some((o) => o.value === nom) ? nom : nom === "ministral-3:8b" ? "ministral-3:latest" : nom;
    select.value = cible;
    select.dispatchEvent(new Event("change"));
    toast("Modèle utilisé : " + nom);
    journal("Modèle choisi manuellement : " + nom);
    majEtat();
    majIndicateurLocal();
    rendreCatalogue();
  }

  async function supprimerModele(m) {
    const ok = await confirmer({
      titre: "Supprimer le modèle " + m.modele,
      texte:
        "Le modèle sera supprimé de ce poste et libérera environ " + m.taille.toLocaleString("fr-FR") + " Go." +
        (m.inclus ? " Ce modèle fait partie du kit livré : « autres-outils\\verifier-integrite.bat » signalera ses fichiers comme manquants." : "") +
        " Vous pourrez le télécharger à nouveau plus tard (Internet nécessaire).",
      bouton: "Supprimer"
    });
    if (!ok) return;
    const noms = m.modele === "ministral-3:8b" ? ["ministral-3:8b", "ministral-3:latest"] : [m.modele];
    for (const n of noms) {
      await fetch(urlOllama() + "/api/delete", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: n }) }).catch(() => null);
    }
    journal("Modèle supprimé : " + m.modele);
    if (IA()) await IA().chargerModelesOllama(true);
    toast("Modèle supprimé : " + m.modele);
    rendreCatalogue();
  }

  $("btn-actualiser-modeles").addEventListener("click", rendreCatalogue);
  $("btn-annuler-modele").addEventListener("click", () => telechargementEnCours && telechargementEnCours.abort());

  $("btn-tester-ollama").addEventListener("click", async () => {
    const ia = IA();
    if (!ia) return;
    const url = ia.etat.ollama.url.replace(/\/+$/, "");
    try {
      const r = await fetch(url + "/api/version");
      const v = await r.json();
      const noms = (await ia.chargerModelesOllama(true)) || [];
      toast("✓ Ollama " + v.version + " répond à " + url + " — " + noms.length + " modèle(s) de texte");
      ia.mettreAJourBadgeIA();
      majIndicateurLocal();
    } catch (e) {
      toast("✗ Ollama ne répond pas à " + url + " : voir « Dépannage » dans le guide.");
    }
  });

  async function chargerGuideUsage() {
    await chargerGuide("docs/GUIDE_USAGE_ANONYMISATION.md", "guide-usage", "sommaire-usage");
    await chargerGuide("docs/video/transcription.md", "transcription-video", null);
    if (!guidesCharges.video) {
      guidesCharges.video = true;
      let present = false;
      try {
        const r = await fetch("docs/video/video-sensibilisation.mp4", { method: "HEAD", cache: "no-cache" });
        present = r.ok;
      } catch (e) {
        present = false;
      }
      const video = $("video-sensibilisation");
      if (present) {
        video.src = "docs/video/video-sensibilisation.mp4";
        // Sous-titres : ajoutés seulement s’ils existent (fichier à produire).
        try {
          const st = await fetch("docs/video/video-sensibilisation.fr.vtt", { method: "HEAD", cache: "no-cache" });
          if (st.ok) {
            const piste = document.createElement("track");
            Object.assign(piste, { kind: "subtitles", src: "docs/video/video-sensibilisation.fr.vtt", srclang: "fr", label: "Français", default: true });
            video.appendChild(piste);
          }
        } catch (e) {
          /* pas de sous-titres */
        }
      }
      video.hidden = !present;
      $("video-absente").hidden = present;
      chapitresVideo(video, present);
    }
  }

  /* Chapitres de la vidéo : les séquences du plan (tableau « Début | Séquence | Contenu »),
     en liste numérotée sous le lecteur ; un clic place la vidéo au début de la séquence. */
  function chapitresVideo(video, present) {
    const plan = $("transcription-video");
    const lignes = [...plan.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => c.textContent.trim()))
      .filter((c) => /^\d+:\d{2}$/.test(c[0] || ""));
    if (!lignes.length || document.getElementById("chapitres-video")) return;
    const secondes = (s) => { const [m, x] = s.split(":").map(Number); return m * 60 + x; };
    const ul = el("ul");
    const liens = [];
    lignes.forEach((c, i) => {
      const a = el("button", { type: "button", classe: "chapitre-video", "aria-label": "Séquence " + (i + 1) + " : " + c[1] + ", à " + c[0] }, [
        el("span", { classe: "num", "aria-hidden": "true", texte: String(i + 1) }),
        el("span", { classe: "chapitre-video-titre", texte: c[1] }),
        el("span", { classe: "chapitre-video-temps", texte: c[0] })
      ]);
      a.debut = secondes(c[0]);
      a.disabled = !present;
      a.addEventListener("click", () => { video.currentTime = a.debut; video.play().catch(() => {}); video.focus(); });
      liens.push(a);
      ul.appendChild(el("li", {}, [a]));
    });
    const nav = el("nav", { id: "chapitres-video", classe: "chapitres-video", "aria-label": "Chapitres de la vidéo" }, [
      el("p", { classe: "chapitres-video-titre", texte: "Chapitres de la vidéo" + (present ? " — cliquez pour aller à la séquence" : "") }), ul
    ]);
    $("zone-video").appendChild(nav);
    video.addEventListener("timeupdate", () => {
      let actif = null;
      for (const a of liens) if (video.currentTime >= a.debut) actif = a;
      liens.forEach((a) => a.classList.toggle("actif", a === actif));
    });
    // Titres du plan détaillé : même présentation que les chapitres du guide.
    [...plan.querySelectorAll("h3")].forEach((h, i) => {
      if (h.querySelector(".num")) return;
      h.classList.add("titre-partie", "couleur-" + (i % 6));
      h.prepend(el("span", { classe: "num", "aria-hidden": "true", texte: String(i + 1) }));
    });
  }

  /* Impression : on ouvre la version mise en page du guide (couverture, sommaire, infographies,
     pagination A4) et on lance l’impression depuis celle-ci (docs/imprimer.js). */
  const GUIDES_IMPRIMABLES = { "guide-installation": "GUIDE_INSTALLATION", "guide-usage": "GUIDE_USAGE_ANONYMISATION" };
  document.querySelectorAll("[data-imprimer]").forEach((b) =>
    b.addEventListener("click", () => {
      const nom = GUIDES_IMPRIMABLES[b.dataset.imprimer];
      if (nom && window.open("docs/" + nom + ".html?imprimer=1", "_blank")) return;
      // Fenêtre bloquée : impression de la page de l’application, en repli.
      const cible = $(b.dataset.imprimer).closest("section");
      document.body.classList.add("impression-selective");
      cible.classList.add("a-imprimer");
      window.print();
      setTimeout(() => {
        document.body.classList.remove("impression-selective");
        cible.classList.remove("a-imprimer");
      }, 500);
    })
  );

  /* Violations de la politique de sécurité : une connexion non autorisée a été bloquée. */
  document.addEventListener("securitypolicyviolation", (ev) => {
    if (ev.violatedDirective && ev.violatedDirective.startsWith("connect-src")) {
      let hote = "";
      try {
        hote = new URL(ev.blockedURI).host;
      } catch (e) {
        hote = "adresse externe";
      }
      journal("Connexion sortante bloquée par la politique de sécurité : " + hote);
      toast("Connexion vers " + hote + " bloquée : le kit fonctionne hors ligne. Pour une IA externe, voir « Paramètres IA ».");
    }
  });

  /* =========================================================================
   * Démarrage
   * ========================================================================= */
  /* =========================================================================
   * Procès-verbal de synthèse des observations (remis au responsable du projet, puis finalisé)
   * ========================================================================= */
  const CLE_RAPPORT = "iales.rapport.infos";
  const RS = () => window.RapportSynthese;
  function infosRapportParDefaut() {
    const meta = (typeof OBSERVATIONS_REGISTRE !== "undefined" && OBSERVATIONS_REGISTRE.meta) || {};
    const dates = String(meta.periode || "").match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || [];
    return {
      objet: typeof TITRE_ENQUETE !== "undefined" ? TITRE_ENQUETE : "",
      dateDebut: dates.length === 2 && RS() ? RS().dateSaisie(dates[0]) : "",
      dateFin: dates.length === 2 && RS() ? RS().dateSaisie(dates[1]) : "",
      cadreJuridique: RS() ? RS().CADRE_DEFAUT : ""
    };
  }
  /** Reprise des fiches enregistrées par la version 3.3 (champs libres). */
  function migrerInfosRapport(i) {
    if (!RS()) return i;
    const ds = RS().dateSaisie;
    const periode = String(i.periode || "").match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || [];
    if (!i.dateDebut && periode.length === 2) [i.dateDebut, i.dateFin] = [ds(periode[0]), ds(periode[1])];
    if (i.arrete && !i.arreteNumero && !i.arreteDate) {
      const d = String(i.arrete).match(/\d{1,2}\/\d{1,2}\/\d{4}/);
      if (d) i.arreteDate = ds(d[0]);
      const n = String(i.arrete).match(/n°\s*([\w./-]+)/i);
      if (n) i.arreteNumero = n[1];
    }
    if (i.designation && !i.decisionNumero) {
      const n = String(i.designation).match(/E\s?\d{8}\s?\/\s?\d{2,3}/i);
      if (n) i.decisionNumero = n[0].replace(/\s+/g, "");
      const d = String(i.designation).match(/\d{1,2}\/\d{1,2}\/\d{4}/);
      if (d && !i.decisionDate) i.decisionDate = ds(d[0]);
      const t = String(i.designation).match(/tribunal administratif de\s+([^,;\d]+)/i);
      if (t && !i.tribunal) i.tribunal = t[1].trim();
    }
    if (i.lieux && !i.permanences) i.permanences = i.lieux;
    if (i.dateRapport && !/^\d{4}-\d{2}-\d{2}$/.test(i.dateRapport)) i.dateRapport = ds(i.dateRapport);
    for (const k of ["periode", "arrete", "designation", "lieux"]) delete i[k];
    return i;
  }
  const infosRapport = (() => {
    try {
      return migrerInfosRapport(Object.assign(infosRapportParDefaut(), JSON.parse(localStorage.getItem(CLE_RAPPORT) || "{}")));
    } catch (e) {
      return infosRapportParDefaut();
    }
  })();
  function enregistrerInfosRapport() {
    try {
      localStorage.setItem(CLE_RAPPORT, JSON.stringify(infosRapport));
    } catch (e) {
      /* stockage indisponible */
    }
  }

  /* Profil du commissaire enquêteur (donnees/profil-ce.json) : saisi à l'installation ou dans la fiche,
     il pré-remplit le groupe « Commissaire enquêteur » de chaque enquête (page de garde, pied de page). */
  const CHAMPS_PROFIL = ["civilite", "commissaire", "qualite", "adresse", "telephone", "courriel", "coordonneesCouverture"];
  let minuterieProfil = null;
  function enregistrerProfilCE() {
    if (!kit.actif) return;
    clearTimeout(minuterieProfil);
    minuterieProfil = setTimeout(() => {
      const p = { saisiLe: new Date().toISOString().slice(0, 10) };
      for (const k of CHAMPS_PROFIL) p[k] = infosRapport[k] == null ? (k === "coordonneesCouverture" ? false : "") : infosRapport[k];
      Stockage.ecrire("profil-ce.json", p).catch(() => {});
    }, 800);
  }
  async function appliquerProfilCE() {
    if (!kit.actif) return;
    let p = null;
    try {
      p = await Stockage.lire("profil-ce.json");
    } catch (e) {
      return;
    }
    if (!p || typeof p !== "object") {
      // Pas encore de profil : celui de la fiche (s'il est rempli) devient le profil.
      if (infosRapport.commissaire) enregistrerProfilCE();
      return;
    }
    let change = false;
    for (const k of CHAMPS_PROFIL) {
      const vide = k === "coordonneesCouverture" ? infosRapport[k] == null : !String(infosRapport[k] || "").trim();
      if (vide && p[k] != null && p[k] !== "") {
        infosRapport[k] = p[k];
        change = true;
        const champ = $("rf-" + k);
        if (champ) {
          if (k === "coordonneesCouverture") champ.checked = Boolean(p[k]);
          else champ.value = p[k];
        }
      }
    }
    if (change) {
      enregistrerInfosRapport();
      majControleRapport();
    }
  }

  /** Formulaire construit à partir de la définition unique des champs (js/rapport.js). */
  (function construireFicheEnquete() {
    const zone = $("rapport-champs");
    if (!zone || !RS()) return;
    const groupes = new Map();
    for (const c of RS().CHAMPS) {
      if (!groupes.has(c.groupe)) {
        const fs = el("fieldset", { classe: "groupe-fiche" }, [el("legend", { texte: c.groupe })]);
        const grille = el("div", { classe: "grille-2" });
        fs.appendChild(grille);
        zone.appendChild(fs);
        groupes.set(c.groupe, grille);
      }
      const id = "rf-" + c.cle;
      let champ;
      if (c.type === "zone") champ = el("textarea", { id, rows: "2" });
      else if (c.type === "choix") {
        champ = el("select", { id });
        for (const v of c.choix) champ.appendChild(el("option", { value: v, texte: v === "" ? "—" : v === "oui" ? "Oui" : v === "non" ? "Non" : v }));
      } else if (c.type === "case") champ = el("input", { id, type: "checkbox" });
      else champ = el("input", { id, type: c.type === "date" ? "date" : c.type === "tel" ? "tel" : c.type === "courriel" ? "email" : "text", autocomplete: "off" });
      if (c.aide && champ.tagName !== "SELECT" && c.type !== "case") champ.setAttribute("placeholder", c.aide);
      if (c.type === "case") champ.checked = Boolean(infosRapport[c.cle]);
      else champ.value = infosRapport[c.cle] || "";
      const maj = () => {
        infosRapport[c.cle] = c.type === "case" ? champ.checked : champ.value.trim();
        enregistrerInfosRapport();
        if (CHAMPS_PROFIL.includes(c.cle)) enregistrerProfilCE();
        majControleRapport();
      };
      champ.addEventListener(c.type === "case" || c.type === "choix" || c.type === "date" ? "change" : "input", maj);
      const bloc =
        c.type === "case"
          ? el("div", { classe: "champ champ-large" }, [el("label", { classe: "case", for: id }, [champ, " " + c.libelle])])
          : el("div", { classe: "champ" + (c.type === "zone" ? " champ-large" : "") }, [
              el("label", { for: id }, [c.libelle, c.requis ? el("span", { classe: "requis", title: "obligatoire", texte: " *" }) : null]),
              champ
            ]);
      groupes.get(c.groupe).appendChild(bloc);
    }
  })();

  /* Fiche de l'enquête remplie à partir des pièces (arrêté d'ouverture, décision du TA) : lecture sur le poste,
     repérage par règles, complément facultatif par l'IA locale, puis reprise des valeurs cochées par le CE. */
  (function brancherPiecesEnquete() {
    const DE = window.DocumentsEnquete;
    const bouton = $("btn-fiche-pieces");
    if (!bouton || !DE || !RS()) return;
    const entree = $("fiche-pieces-fichiers");
    const etatP = $("fiche-pieces-etat");
    const CHAMPS = RS().CHAMPS;
    const DEF = Object.fromEntries(CHAMPS.map((c) => [c.cle, c]));
    // Champs dont la pièce « propriétaire » fait foi en cas de valeurs différentes.
    const DE_LA_DECISION = new Set(["tribunal", "decisionNumero", "decisionDate", "civilite", "commissaire", "qualite"]);
    const NOM_TYPE = { arrete: "arrêté", decision: "décision du TA", courrier: "courrier du CE", autre: "document" };
    // Source qui fait foi pour chaque rubrique : la décision pour la désignation, le courrier du CE pour les
    // réunions publiques, l'arrêté (ou un autre document) pour le reste.
    const prioritaire = (type, cle) =>
      type === "decision" ? DE_LA_DECISION.has(cle) : type === "courrier" ? cle === "reunionsPubliques" : !DE_LA_DECISION.has(cle);
    bouton.addEventListener("click", () => entree.click());
    entree.addEventListener("change", async () => {
      const fichiers = [...entree.files];
      entree.value = "";
      if (!fichiers.length) return;
      bouton.disabled = true;
      const propositions = {}; // cle → { valeur, source, prioritaire }
      const proposer = (cle, valeur, source, prioritaire) => {
        if (!DEF[cle] || valeur == null || !String(valeur).trim()) return;
        const p = propositions[cle];
        if (!p || (prioritaire && !p.prioritaire)) propositions[cle] = { valeur: String(valeur).trim(), source, prioritaire };
      };
      const erreurs = [];
      let iaNote = "";
      try {
        for (const f of fichiers) {
          etatP.textContent = "Lecture de « " + f.name + " »…";
          let texte;
          try {
            texte = await DE.texteDocument(new Uint8Array(await f.arrayBuffer()), f.name);
          } catch (e) {
            erreurs.push(f.name + " : " + e.message);
            continue;
          }
          const { type, valeurs } = DE.reperer(texte);
          for (const [cle, v] of Object.entries(valeurs)) proposer(cle, v, NOM_TYPE[type] + " (repéré)", prioritaire(type, cle));
          if ($("fiche-pieces-ia").checked && window.AnalyseIA && window.AnalyseIA.extraireFicheEnquete) {
            const manquants = (DE.CHAMPS_IA[type] || []).filter((c) => !valeurs[c] && !(propositions[c] && propositions[c].prioritaire));
            if (manquants.length) {
              etatP.textContent = "IA locale : lecture de « " + f.name + " » (" + NOM_TYPE[type] + ")… cela peut prendre une à deux minutes.";
              try {
                const ia = await window.AnalyseIA.extraireFicheEnquete(texte, manquants);
                for (const [cle, v] of Object.entries(ia)) proposer(cle, v, NOM_TYPE[type] + " (IA locale, à relire)", false);
              } catch (e) {
                iaNote = "IA locale indisponible (" + e.message + ") : seules les informations repérées automatiquement sont proposées.";
              }
            }
          }
        }
      } finally {
        bouton.disabled = false;
      }
      const cles = CHAMPS.map((c) => c.cle).filter((k) => propositions[k]);
      etatP.textContent = (cles.length ? cles.length + " information(s) trouvée(s)." : "Aucune information reconnue.") + (erreurs.length ? " " + erreurs.join(" ; ") : "") + (iaNote ? " " + iaNote : "");
      if (!cles.length) {
        if (erreurs.length) toast("Lecture impossible : " + erreurs[0]);
        return;
      }
      const champsDialogue = {};
      const retenu = await ouvrirDialogue("Informations trouvées dans les pièces de l’enquête", (corps, boutonsD, fermer) => {
        corps.appendChild(el("p", { texte: "Relisez chaque valeur proposée (vous pouvez la corriger), puis cochez celles à reprendre dans la fiche. Une valeur déjà saisie n’est remplacée que si vous cochez sa ligne." }));
        if (iaNote) corps.appendChild(el("p", { classe: "aide", texte: iaNote }));
        const tbody = el("tbody");
        for (const k of cles) {
          const def = DEF[k];
          const p = propositions[k];
          const actuel = infosRapport[k] == null ? "" : String(infosRapport[k]);
          let champ;
          if (def.type === "zone" || p.valeur.length > 70 || p.valeur.includes("\n")) champ = el("textarea", { rows: String(Math.min(5, Math.max(2, p.valeur.split("\n").length))) });
          else if (def.type === "choix") {
            champ = el("select");
            for (const v of def.choix) champ.appendChild(el("option", { value: v, texte: v === "" ? "—" : v === "oui" ? "Oui" : v === "non" ? "Non" : v }));
          } else champ = el("input", { type: def.type === "date" ? "date" : "text" });
          champ.value = p.valeur;
          champ.setAttribute("aria-label", def.libelle + " — valeur proposée");
          const caseR = el("input", { type: "checkbox", "aria-label": "Reprendre : " + def.libelle });
          caseR.checked = !actuel.trim() || actuel.trim() === p.valeur;
          champsDialogue[k] = { champ, caseR };
          const affActuel = !actuel.trim() ? "—" : def.type === "date" && RS().dateSaisie ? actuel : actuel;
          tbody.appendChild(
            el("tr", { classe: actuel.trim() && actuel.trim() !== p.valeur ? "pieces-diff" : "" }, [
              el("td", {}, [caseR]),
              el("th", { scope: "row", texte: def.libelle }),
              el("td", { classe: "pieces-actuel", texte: affActuel.length > 160 ? affActuel.slice(0, 160) + "…" : affActuel }),
              el("td", {}, [champ]),
              el("td", { classe: "pieces-source", texte: p.source })
            ])
          );
        }
        corps.appendChild(
          el("div", { classe: "tableau-conteneur" }, [
            el("table", { classe: "tableau pieces-tableau" }, [
              el("thead", {}, [el("tr", {}, [el("th", { texte: "Reprendre" }), el("th", { texte: "Rubrique" }), el("th", { texte: "Actuellement" }), el("th", { texte: "Valeur proposée" }), el("th", { texte: "Source" })])]),
              tbody
            ])
          ])
        );
        boutonsD.append(
          boutonDialogue("Annuler", "doux", () => fermer(null)),
          boutonDialogue("Tout cocher", "doux", () => Object.values(champsDialogue).forEach((x) => (x.caseR.checked = true))),
          boutonDialogue("Reprendre les valeurs cochées", "principal", () => fermer(true))
        );
      });
      if (!retenu) return;
      let n = 0;
      let profil = false;
      for (const [k, { champ, caseR }] of Object.entries(champsDialogue)) {
        if (!caseR.checked) continue;
        const v = champ.value.trim();
        if (!v) continue;
        infosRapport[k] = v;
        const f = $("rf-" + k);
        if (f) f.value = v;
        if (CHAMPS_PROFIL.includes(k)) profil = true;
        n++;
      }
      enregistrerInfosRapport();
      if (profil) enregistrerProfilCE();
      majControleRapport();
      journal("Fiche de l’enquête : " + n + " information(s) reprise(s) depuis les pièces (" + fichiers.length + " fichier(s))");
      toast(n + " information(s) reprise(s) dans la fiche de l’enquête. Vérifiez le contrôle avant communication (2.4).");
      etatP.textContent = n + " information(s) reprise(s) dans la fiche.";
    });
  })();

  function statsRapport() {
    if (!IA() || !IA().donneesRapport || !RS()) return null;
    const d = IA().donneesRapport($("rapport-source").value);
    return { d, s: RS().calculer(Object.assign({}, d, { infos: infosRapport })) };
  }
  let dernierControle = [];
  let minuterieControle = null;
  function majControleRapport() {
    clearTimeout(minuterieControle);
    minuterieControle = setTimeout(rendreControleRapport, 150);
  }
  function rendreControleRapport() {
    const zone = $("rapport-controle");
    const st = statsRapport();
    if (!zone || !st) return;
    dernierControle = RS().controler(infosRapport, st.s);
    if (dossier && dossier.mode === "parcellaire" && Object.keys(dossier.resultats).length) {
      dernierControle.unshift({
        niveau: "alerte",
        champ: "",
        message: "Dossier traité en profil « enquête parcellaire » : les analyses peuvent citer des noms de propriétaires. Relisez le procès-verbal avant toute diffusion ; ne le publiez pas en ligne sans anonymisation."
      });
    }
    const n = (niv) => dernierControle.filter((c) => c.niveau === niv).length;
    for (const c of RS().CHAMPS) {
      const champ = $("rf-" + c.cle);
      if (champ) champ.setAttribute("aria-invalid", dernierControle.some((x) => x.champ === c.cle && x.niveau === "erreur") ? "true" : "false");
    }
    zone.textContent = "";
    const titre = n("erreur")
      ? "✗ " + n("erreur") + " élément(s) à corriger avant communication — le procès-verbal porterait la mention « document provisoire »"
      : "✓ Fiche complète" + (n("alerte") ? " — " + n("alerte") + " point(s) d’attention" : " et cohérente");
    zone.className = "controle-rapport " + (n("erreur") ? "ko" : n("alerte") ? "attention" : "ok");
    const icones = { erreur: "✗", alerte: "⚠", info: "ℹ", ok: "✓" };
    const ordre = { erreur: 0, alerte: 1, info: 2, ok: 3 };
    const liste = el("ul", { classe: "liste-controle" });
    for (const c of [...dernierControle].sort((a, b) => ordre[a.niveau] - ordre[b.niveau])) {
      const li = el("li", { classe: "ctl-" + c.niveau }, [el("span", { classe: "icone", "aria-hidden": "true", texte: icones[c.niveau] }), " " + c.message]);
      if (c.champ && $("rf-" + c.champ)) {
        li.classList.add("cliquable");
        li.title = "Aller au champ";
        li.addEventListener("click", () => {
          $("rf-" + c.champ).closest("details").open = true;
          $("rf-" + c.champ).focus();
        });
      }
      liste.appendChild(li);
    }
    const details = el("details", n("erreur") ? { open: "" } : {}, [el("summary", { texte: titre + " (contrôles des données de l’enquête publique)" }), liste]);
    zone.appendChild(details);
  }
  function majResumeRapport() {
    if (!IA() || !IA().donneesRapport) return;
    const d = IA().donneesRapport($("rapport-source").value);
    const n = d.entrees.length;
    const a = Object.keys(d.analyses).length;
    const zone = $("rapport-resume");
    rendreControleRapport();
    rendreQuestionsMO();
    if (!n) {
      zone.textContent = "Aucune contribution dans ce dossier de travail. Si l’enquête n’a reçu aucune observation du public, vous pouvez établir un procès-verbal de synthèse sans observation : complétez la fiche de l’enquête (groupe « Déroulement de l’enquête »), ajoutez si besoin vos questions au responsable du projet, puis utilisez les boutons du procès-verbal. Sinon, importez et traitez d’abord les observations (onglet 1 « Importer et anonymiser »).";
      return;
    }
    zone.textContent =
      n + " contributions, dont " + a + " analysées (" + Math.round((100 * a) / n) + " %) · synthèse globale : " + (d.synthese ? "disponible" : "non réalisée") +
      (a < n ? " — le procès-verbal sera établi, mais les positions et questions des contributions non analysées n’y figureront pas : lancez « Analyser les observations restantes » dans l’onglet 2 « Dépouiller »." : " — dépouillement complet.");
  }
  // Raccourci « Importer les observations » en tête de l'onglet : va à la carte d'import.
  $("btn-aller-import").addEventListener("click", () => {
    const h = $("titre-import");
    const bas = (document.querySelector(".entete") || { offsetHeight: 0 }).offsetHeight;
    window.scrollTo({ top: Math.max(0, h.getBoundingClientRect().top + window.scrollY - bas - 18), behavior: "smooth" });
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  });
  $("rapport-source").addEventListener("change", majResumeRapport);
  $("bloc-questions-mo").addEventListener("toggle", rendreQuestionsMO);

  async function empreinteDonnees(d) {
    try {
      const contenu = JSON.stringify([d.entrees.map((e) => [e.id, e.texte]), d.analyses, d.synthese]);
      const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(contenu));
      return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
    } catch (e) {
      return "";
    }
  }
  /* ---------- Questions au maître d’ouvrage : sélection du commissaire enquêteur ---------- */
  const CLE_QUESTIONS = "iales.rapport.questions";
  const selectionsQuestions = (() => {
    try {
      return JSON.parse(localStorage.getItem(CLE_QUESTIONS) || "{}") || {};
    } catch (e) {
      return {};
    }
  })();
  function selectionQuestions(src) {
    const s = selectionsQuestions[src] || (selectionsQuestions[src] = { exclues: [], ajoutees: [] });
    s.exclues = s.exclues || [];
    s.ajoutees = s.ajoutees || [];
    return s;
  }
  function enregistrerSelectionQuestions() {
    try {
      localStorage.setItem(CLE_QUESTIONS, JSON.stringify(selectionsQuestions));
    } catch (e) {
      /* stockage indisponible */
    }
  }
  /** Questions relevées (dédoublonnées, par thème) et prioritaires de la synthèse, pour la source choisie. */
  function questionsRelevees() {
    const st = statsRapport();
    if (!st) return { src: "", liste: [] };
    const liste = RS().regrouperQuestions(st.s).map((q) => ({ cle: RS().cleQuestion(q.texte), texte: q.texte, theme: q.theme, refs: q.refs }));
    const prio = (st.d.synthese && st.d.synthese.questions_prioritaires) || [];
    return { src: st.d.source, liste: prio.map((q) => ({ cle: RS().cleQuestion(q, true), texte: q, theme: "Questions prioritaires (synthèse générale)", refs: [] })).concat(liste) };
  }
  function rendreQuestionsMO() {
    const zone = $("liste-questions-mo");
    if (!zone || !RS() || !RS().cleQuestion) return;
    const { src, liste } = questionsRelevees();
    if (!src) return;
    const sel = selectionQuestions(src);
    const exclues = new Set(sel.exclues);
    const retenues = liste.filter((q) => !exclues.has(q.cle)).length;
    $("titre-questions-mo").textContent =
      "Questions au maître d’ouvrage — " + retenues + " transmise" + (retenues > 1 ? "s" : "") + " sur " + liste.length + (sel.ajoutees.length ? " + " + sel.ajoutees.length + " du commissaire enquêteur" : "");
    const etat =
      "Questions transmises au maître d’ouvrage : " +
      (liste.length && retenues === liste.length ? "toutes (" + retenues + ")" : retenues + " sur " + liste.length) +
      (sel.ajoutees.length ? ", plus " + sel.ajoutees.length + " du commissaire enquêteur" : "") +
      ".";
    document.querySelectorAll("[data-etat-questions]").forEach((e) => (e.textContent = etat));
    zone.innerHTML = "";
    if (!liste.length && !sel.ajoutees.length) {
      zone.appendChild(el("p", { classe: "aide", texte: "Aucune question relevée pour l’instant : lancez l’analyse des contributions (onglet « Dépouillement par l’IA »)." }));
    }
    let theme = null;
    for (const q of liste) {
      if (q.theme !== theme) {
        theme = q.theme;
        // Case du thème : transmettre ou écarter toutes les questions du thème.
        const duTheme = liste.filter((y) => y.theme === theme);
        const nRet = duTheme.filter((y) => !exclues.has(y.cle)).length;
        const caseTheme = el("input", { type: "checkbox" });
        caseTheme.checked = nRet === duTheme.length;
        caseTheme.indeterminate = nRet > 0 && nRet < duTheme.length;
        caseTheme.addEventListener("change", () => {
          const cles = new Set(duTheme.map((y) => y.cle));
          sel.exclues = sel.exclues.filter((k) => !cles.has(k));
          if (!caseTheme.checked) sel.exclues.push(...cles);
          enregistrerSelectionQuestions();
          rendreQuestionsMO();
        });
        zone.appendChild(el("label", { classe: "case theme-questions" }, [caseTheme, el("span", { texte: theme + " — " + nRet + " / " + duTheme.length })]));
      }
      const caseEl = el("input", { type: "checkbox" });
      caseEl.checked = !exclues.has(q.cle);
      caseEl.addEventListener("change", () => {
        sel.exclues = sel.exclues.filter((k) => k !== q.cle);
        if (!caseEl.checked) sel.exclues.push(q.cle);
        enregistrerSelectionQuestions();
        rendreQuestionsMO();
      });
      zone.appendChild(
        el("label", { classe: "case" }, [
          caseEl,
          el("span", {}, [q.texte, q.refs.length ? el("span", { classe: "precision", texte: "Contribution" + (q.refs.length > 1 ? "s" : "") + " : " + RS().plages(q.refs).join(", ") }) : null])
        ])
      );
    }
    if (sel.ajoutees.length) {
      zone.appendChild(el("p", { classe: "theme-questions", texte: "Vos questions" }));
      sel.ajoutees.forEach((q, i) => {
        zone.appendChild(
          el("div", { classe: "question-ajoutee" }, [
            el("span", { texte: q.texte }),
            boutonPetit("Retirer", () => {
              sel.ajoutees.splice(i, 1);
              enregistrerSelectionQuestions();
              rendreQuestionsMO();
            }, "doux")
          ])
        );
      });
    }
    rendrePVFinal();
  }
  function toutesQuestions(retenir) {
    const { src, liste } = questionsRelevees();
    if (!src) return;
    selectionQuestions(src).exclues = retenir ? [] : liste.map((q) => q.cle);
    enregistrerSelectionQuestions();
    rendreQuestionsMO();
  }
  $("btn-questions-tout").addEventListener("click", () => toutesQuestions(true));
  document.querySelectorAll("[data-choisir-questions]").forEach((b) =>
    b.addEventListener("click", () => {
      const d = $("bloc-questions-mo");
      d.open = true;
      d.scrollIntoView({ behavior: "smooth", block: "start" });
    })
  );
  $("btn-questions-rien").addEventListener("click", () => toutesQuestions(false));
  $("btn-question-ajout").addEventListener("click", () => {
    const texte = $("question-ajout").value.trim();
    const src = $("rapport-source").value === "dossier" ? "dossier" : "registre";
    if (!texte) return;
    selectionQuestions(src).ajoutees.push({ texte });
    $("question-ajout").value = "";
    enregistrerSelectionQuestions();
    rendreQuestionsMO();
  });

  /**
   * Rapport HTML. partie : "complet", "rapport" ou "annexes" ; noms : { rapport, annexes } (fichiers liés,
   * ou null pour des références sans lien entre fichiers, cas du PDF).
   */
  async function produireRapport(format, partie, noms, etape) {
    if (!RS() || !IA() || !IA().donneesRapport) throw new Error("module de rapport indisponible");
    const src = $("rapport-source").value;
    const d = IA().donneesRapport(src);
    const sansObservation = !d.entrees.length; // enquête sans aucune observation du public : PV « néant »
    const n = noms || {};
    const html = RS().construire(
      Object.assign({}, d, {
        libelleSource: src === "dossier" ? "Dossier du commissaire enquêteur — version traitée (pseudonymisée ou anonymisée)" : "Registre d’enquête anonymisé (démonstration)",
        infos: Object.assign({}, infosRapport),
        options: { textesIntegraux: $("rapport-textes").checked, pvParTheme: $("rapport-pv-themes").checked },
        outil: { version: (window.VERSION_KIT || {}).numero, genereLe: new Date().toISOString() },
        empreinte: await empreinteDonnees(d),
        partie: partie || "complet",
        lienAnnexes: n.lien === false ? null : n.annexes,
        lienRapport: n.lien === false ? null : n.rapport,
        nomAnnexes: n.annexes,
        nomRapport: n.rapport,
        selectionQuestions: selectionQuestions(d.source),
        etape: etape === "finalise" || etape === "fin" ? etape : "remise",
        sansObservation,
        reponses: etape === "finalise" ? pvFinal(d.source).reponses : undefined,
        finalisation: etape === "finalise" ? pvFinal(d.source) : undefined
      })
    );
    if (partie !== "annexes")
      journal((etape === "finalise" ? "Procès-verbal de synthèse finalisé établi" + (pvFinal(d.source).valide ? " (validé)" : " (projet non validé)") : etape === "fin" ? "Procès-verbal de fin d’enquête établi" : "Procès-verbal de synthèse établi") + " — " + (format || "HTML") + (partie === "rapport" ? " avec document annexe" : "") + " (" + (src === "dossier" ? "dossier" : "registre") + ", " + d.entrees.length + " contributions, " + Object.keys(d.analyses).length + " analysées)");
    return html;
  }
  /** Classeur Excel d'analyse : tableau de bord, graphiques, tableaux croisés dynamiques, questions retenues. */
  async function telechargerClasseur(source) {
    if (!window.Classeur || !RS() || !IA() || !IA().donneesRapport) throw new Error("module indisponible");
    const src = source === "dossier" ? "dossier" : "registre";
    const d = IA().donneesRapport(src);
    if (!d.entrees.length) throw new Error("aucune contribution dans cette source");
    const s = RS().calculer(Object.assign({}, d, { infos: infosRapport }));
    const sel = selectionQuestions(src);
    const exclues = new Set(sel.exclues);
    const prio = (d.synthese && d.synthese.questions_prioritaires) || [];
    const questions = prio
      .map((q) => ({ texte: q, theme: "Questions prioritaires (synthèse générale)", refs: [], retenue: !exclues.has(RS().cleQuestion(q, true)) }))
      .concat(RS().regrouperQuestions(s).map((q) => ({ texte: q.texte, theme: q.theme, refs: RS().plages(q.refs), retenue: !exclues.has(RS().cleQuestion(q.texte)) })))
      .concat(sel.ajoutees.map((q) => ({ texte: q.texte, theme: "Questions du commissaire enquêteur", refs: [], retenue: true, ajoutee: true })));
    const octets = window.Classeur.construire(s, d, {
      objet: infosRapport.objet || "",
      questions,
      version: (window.VERSION_KIT || {}).numero,
      genereLe: new Date().toISOString(),
      empreinte: await empreinteDonnees(d),
      libelleSource: src === "dossier" ? "Dossier du commissaire enquêteur — version traitée" : "Registre d’enquête anonymisé (démonstration)"
    });
    telecharger("analyse-observations-" + src + "-" + dateFichier() + ".xlsx", new Blob([octets], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    journal("Classeur Excel d’analyse établi (" + src + ", " + d.entrees.length + " contributions, " + Object.keys(d.analyses).length + " analysées)");
    toast("Classeur Excel enregistré dans vos téléchargements.");
  }
  $("btn-classeur").addEventListener("click", (ev) => avecBouton(ev.currentTarget, () => telechargerClasseur($("rapport-source").value)));

  /* Courriel d'accompagnement du procès-verbal au maître d'ouvrage : texte pré-rempli à partir de la fiche,
     à copier ou à ouvrir dans la messagerie du poste (rien n'est envoyé par Observ'IA). */
  function texteCourrielMO(etape) {
    const fin = etape === "fin";
    const nomPV = fin ? "procès-verbal de fin d’enquête" : "procès-verbal de synthèse";
    const inf = infosRapport;
    const val = (k, defaut) => (inf[k] && String(inf[k]).trim()) || defaut;
    const dateL = (iso) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
      return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
    };
    // Questions transmises : celles retenues dans la sélection, plus celles du commissaire enquêteur.
    let nQ = null;
    try {
      const { src, liste } = questionsRelevees();
      const sel = selectionQuestions(src);
      const exclues = new Set(sel.exclues);
      nQ = liste.filter((q) => !exclues.has(q.cle)).length + sel.ajoutees.length;
    } catch (e) {
      /* statistiques indisponibles */
    }
    // Échéance : 15 jours après la remise (date du procès-verbal), sinon à compléter.
    let echeance = "[date]";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(inf.dateRapport || ""));
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3] + 15);
      echeance = d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    }
    const objet = val("objet", "[objet de l’enquête]").replace(/\s+/g, " ");
    const nom = val("commissaire", "[Prénom Nom]");
    const qualiteCE = inf.civilite === "Madame" ? "Commissaire enquêtrice" : "Commissaire enquêteur";
    const contact = [val("telephone", ""), val("courriel", "")].filter(Boolean).join(" — ");
    const questions =
      nQ === 0
        ? "Il ne comporte pas de question appelant une réponse de votre part ; vous pouvez néanmoins me faire part de vos observations éventuelles."
        : "Il comporte " + (nQ == null ? "[nombre]" : nQ) + " question" + (nQ === 1 ? "" : "s") + " auxquelles je vous invite à répondre.";
    const corps = [
      "Madame, Monsieur,",
      "",
      "L’enquête publique « " + objet.replace(/\.$/, "") + " » s’est achevée le " + (dateL(inf.dateFin) || "[date de clôture]") + ". Conformément à l’article R.123-18 du code de l’environnement, je vous transmets ci-joint le " + nomPV + (fin ? " (synthèse des observations écrites et orales du public). " : " des observations écrites et orales du public. ") + questions,
      "",
      "Vous disposez d’un délai de quinze jours, soit jusqu’au " + echeance + ", pour me faire parvenir vos observations éventuelles dans un mémoire en réponse.",
      "",
      "Afin de faciliter le traitement de vos réponses, je vous remercie de bien vouloir :",
      "- répondre directement dans le document Word joint, dans la colonne « Réponse du maître d’ouvrage », en face de chaque question ;",
      "- ne pas modifier la structure des tableaux : ne pas supprimer, fusionner ni renuméroter de lignes, et ne pas reformuler les questions ;",
      "- pour une réponse longue ou illustrée, indiquer dans la colonne un renvoi vers une annexe (« voir annexe 2 ») et joindre cette annexe ;",
      "- me retourner deux fichiers : le document Word complété (format .docx) et sa version PDF datée et signée, qui constituera votre mémoire en réponse officiel.",
      "",
      "Il n’est donc pas nécessaire de rédiger un mémoire séparé : le document joint, complété et signé, en tient lieu.",
      "",
      "Je reste à votre disposition pour tout renseignement.",
      "",
      "Veuillez agréer, Madame, Monsieur, l’expression de mes salutations distinguées.",
      "",
      nom,
      qualiteCE,
      contact,
      "",
      "Pièces jointes : " + nomPV + " (format Word et format PDF)"
    ]
      .filter((l, i, tab) => !(l === "" && tab[i - 1] === "" ))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
    return { objet: "Enquête publique « " + objet.replace(/\.$/, "") + " » — " + (fin ? "Procès-verbal de fin d’enquête" : "Procès-verbal de synthèse des observations du public"), corps, nQ, nomPV };
  }
  for (const b of document.querySelectorAll("[data-courriel-mo]"))
    b.addEventListener("click", () => {
      const { objet, corps, nQ, nomPV } = texteCourrielMO(b.dataset.courrielMo);
      ouvrirDialogue("Courriel d’accompagnement — " + nomPV, (zone, boutons, fermer) => {
        zone.appendChild(el("p", { texte: "Ce texte accompagne l’envoi du " + nomPV + ". Il demande au maître d’ouvrage de répondre directement dans le Word, pour que ses réponses puissent être importées dans le PV finalisé (carte 4). Relisez-le et adaptez-le avant l’envoi : Observ’IA n’envoie rien lui-même." }));
        const mo = infosRapport.maitreOuvrage ? " Destinataire : " + infosRapport.maitreOuvrage + "." : "";
        if (nQ == null || /\[/.test(objet + corps)) zone.appendChild(el("p", { classe: "aide", texte: "Les éléments entre crochets [ ] sont à compléter (ou renseignez la fiche de l’enquête : objet, clôture, date du procès-verbal, vos coordonnées)." + mo }));
        else if (mo) zone.appendChild(el("p", { classe: "aide", texte: mo.trim() }));
        const champObjet = el("input", { type: "text", id: "courriel-objet" });
        champObjet.value = objet;
        const champCorps = el("textarea", { id: "courriel-corps", rows: "16" });
        champCorps.value = corps;
        zone.append(
          el("div", { classe: "champ" }, [el("label", { for: "courriel-objet", texte: "Objet" }), champObjet]),
          el("div", { classe: "champ" }, [el("label", { for: "courriel-corps", texte: "Message" }), champCorps])
        );
        const copier = boutonDialogue("Copier le message", "doux", async () => {
          const texte = "Objet : " + champObjet.value + "\n\n" + champCorps.value;
          try {
            await navigator.clipboard.writeText(texte);
          } catch (e) {
            champCorps.select();
            document.execCommand("copy");
          }
          copier.textContent = "✓ Copié";
        });
        const messagerie = boutonDialogue("Ouvrir dans ma messagerie", "principal", () => {
          window.location.href = "mailto:?subject=" + encodeURIComponent(champObjet.value) + "&body=" + encodeURIComponent(champCorps.value);
        });
        boutons.append(boutonDialogue("Fermer", "doux", () => fermer(null)), copier, messagerie);
      });
    });

  /** Les deux documents (rapport + annexes) ou le document unique, selon l'option. */
  async function produireDocuments(format, ext, lien, etape) {
    const vide = IA() && IA().donneesRapport && !IA().donneesRapport($("rapport-source").value).entrees.length;
    if (vide || !$("rapport-annexes-separees").checked) return [{ nom: nomRapport(ext, etape), html: await produireRapport(format, "complet", null, etape) }];
    const noms = { rapport: nomRapport(ext, etape), annexes: nomRapport(ext, etape).replace(/\.\w+$/, "-annexes." + ext), lien };
    return [
      { nom: noms.rapport, html: await produireRapport(format, "rapport", noms, etape) },
      { nom: noms.annexes, html: await produireRapport(format, "annexes", noms, etape) }
    ];
  }
  /** Avertit si la fiche comporte des erreurs : le document serait « provisoire ». */
  async function accordExport(etape) {
    rendreControleRapport();
    if (IA() && IA().donneesRapport && !IA().donneesRapport($("rapport-source").value).entrees.length) {
      const ok = await confirmer({
        titre: "Procès-verbal sans observation du public",
        texte: "La source choisie ne contient aucune contribution. Si l’enquête n’a effectivement reçu aucune observation du public, le document établi constate l’absence d’observation et reprend le cadre et le déroulement de l’enquête, ainsi que vos éventuelles questions au responsable du projet. Si vous avez des observations à traiter, annulez et importez-les d’abord (onglet 1 « Importer et anonymiser »).",
        caseACocher: "L’enquête n’a reçu aucune observation du public",
        bouton: "Établir le procès-verbal"
      });
      if (!ok) return false;
    }
    if (etape === "finalise" && !pvFinal(sourcePV()).valide) {
      const ok = await confirmer({
        titre: "Procès-verbal finalisé non validé",
        texte: "Vous n’avez pas encore validé le procès-verbal de synthèse finalisé. Le document portera la mention « Projet — en attente de validation du commissaire enquêteur ». Produire quand même ce projet ?",
        bouton: "Produire le projet"
      });
      if (!ok) return false;
    }
    const n = dernierControle.filter((c) => c.niveau === "erreur").length;
    if (!n) return true;
    return confirmer({
      titre: "Fiche de l’enquête incomplète",
      texte: n + " élément(s) obligatoire(s) manquent ou sont incohérents (voir la liste des contrôles). Le procès-verbal sera marqué « document provisoire » sur sa page de garde. Produire quand même ce document de travail ?",
      bouton: "Produire le document provisoire"
    });
  }
  const nomRapport = (ext, etape) => (etape === "finalise" ? "proces-verbal-synthese-finalise-" : etape === "fin" ? "proces-verbal-fin-enquete-" : "proces-verbal-synthese-") + dateFichier() + "." + ext;
  /* Aperçu dans une grande fenêtre intégrée à Observ'IA (cadre de la page) : rien n'est ouvert dans un
     nouvel onglet, rien n'est téléchargé, quel que soit le navigateur. Plusieurs documents (PV + annexes) :
     un sélecteur permet de passer de l'un à l'autre. */
  function apercuDocuments(docs, libelle) {
    if (!docs || !docs.length) return;
    let cadre = null;
    ouvrirDialogue("Aperçu — " + libelle, (corps, boutons, fermer) => {
      dialogue.classList.add("dialogue-apercu");
      cadre = el("iframe", { classe: "cadre-apercu", title: "Aperçu du document" });
      const afficher = (i) => {
        cadre.srcdoc = docs[i].html;
      };
      if (docs.length > 1) {
        const choix = el("select", { "aria-label": "Document affiché" });
        docs.forEach((d, i) => {
          const o = el("option", { texte: i === 0 ? libelle : "Annexes — contributions" });
          o.value = String(i);
          choix.appendChild(o);
        });
        choix.addEventListener("change", () => afficher(+choix.value));
        corps.appendChild(el("div", { classe: "champ apercu-choix" }, [el("span", { classe: "libelle", texte: "Document affiché" }), choix]));
      }
      corps.appendChild(cadre);
      afficher(0);
      const fermerApercu = () => {
        dialogue.classList.remove("dialogue-apercu");
        fermer(null);
      };
      dialogue.addEventListener("close", () => dialogue.classList.remove("dialogue-apercu"), { once: true });
      boutons.append(
        boutonDialogue("Fermer", "doux", fermerApercu),
        boutonDialogue("🖨 Imprimer / enregistrer en PDF", "principal", () => {
          try {
            cadre.contentWindow.focus();
            cadre.contentWindow.print();
          } catch (e) {
            toast("Impression impossible : " + e.message);
          }
        })
      );
    });
  }
  async function avecBouton(bouton, travail) {
    const libelle = bouton.textContent;
    bouton.disabled = true;
    bouton.textContent = "Préparation…";
    try {
      await travail();
    } catch (e) {
      toast("Document impossible : " + e.message);
    } finally {
      bouton.disabled = false;
      bouton.textContent = libelle;
    }
  }
  /** Boutons d'export (aperçu, HTML, Word, PDF) du PV remis (préfixe « rapport ») et du PV finalisé (« pvf »). */
  function brancherExports(prefixe, etape) {
    const libelle = etape === "finalise" ? "PV finalisé" : etape === "fin" ? "PV de fin d’enquête" : "Procès-verbal";
    $("btn-" + prefixe + "-ouvrir").addEventListener("click", async () => {
      try {
        const docs = await produireDocuments("aperçu", "html", false, etape);
        apercuDocuments(docs, libelle);
      } catch (e) {
        toast("Document impossible : " + e.message);
      }
    });
    $("btn-" + prefixe + "-telecharger").addEventListener("click", (ev) =>
      avecBouton(ev.currentTarget, async () => {
        if (!(await accordExport(etape))) return;
        const docs = await produireDocuments("HTML", "html", undefined, etape);
        for (const doc of docs) telecharger(doc.nom, doc.html, "text/html;charset=utf-8");
        if (docs.length > 1) toast(libelle + " et annexes enregistrés dans vos téléchargements : gardez les deux fichiers dans le même dossier (liens entre eux).");
      })
    );
    $("btn-" + prefixe + "-word").addEventListener("click", (ev) =>
      avecBouton(ev.currentTarget, async () => {
        if (!window.ExportDOCX) throw new Error("module Word indisponible");
        if (!(await accordExport(etape))) return;
        const docs = await produireDocuments("Word", "docx", undefined, etape);
        for (const doc of docs) {
          const octets = await window.ExportDOCX.versDOCX(doc.html, { rasteriser: window.ExportDOCX.rasteriserNavigateur });
          telecharger(doc.nom, new Blob([octets], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
        }
        toast(docs.length > 1 ? libelle + " et annexes Word enregistrés : gardez les deux fichiers dans le même dossier (liens entre eux)." : "Document Word enregistré dans vos téléchargements.");
      })
    );
    $("btn-" + prefixe + "-pdf").addEventListener("click", (ev) =>
      avecBouton(ev.currentTarget, async () => {
        if (!(await accordExport(etape))) return;
        // PDF : les liens d'un fichier à l'autre ne sont pas fiables ; le PV cite le nom du document annexe.
        const docs = await produireDocuments("PDF", "pdf", false, etape);
        if (kit.actif) {
          try {
            const pdfs = [];
            for (const doc of docs) {
              const versPDF = async (html) => {
                const r = await fetch("api/pdf", { method: "POST", headers: { "Content-Type": "text/html; charset=utf-8", "X-Kit": "1" }, body: html });
                if (!(r.ok && (r.headers.get("Content-Type") || "").includes("application/pdf"))) throw new Error("PDF indisponible");
                return new Uint8Array(await r.arrayBuffer());
              };
              let octets = await versPDF(doc.html);
              // Seconde passe : les numéros de page du sommaire, lus dans les signets du premier PDF.
              if (doc.html.includes('data-page-de="')) {
                try {
                  const r2 = window.RapportSynthese.insererPages(doc.html, window.RapportSynthese.pagesDepuisPDF(octets));
                  if (r2.trouves) octets = await versPDF(r2.html);
                } catch (e) {
                  /* sommaire sans numéros de page */
                }
              }
              pdfs.push({ nom: doc.nom, blob: new Blob([octets], { type: "application/pdf" }) });
            }
            for (const p of pdfs) telecharger(p.nom, p.blob);
            toast(pdfs.length > 1 ? libelle + " et annexes PDF enregistrés dans vos téléchargements." : "PDF enregistré dans vos téléchargements.");
            return;
          } catch (e) {
            /* repli ci-dessous */
          }
        }
        // Repli (version en ligne, ou ni Edge ni Chrome sur le poste) : impression par le navigateur.
        apercuDocuments(docs, libelle);
        toast("Dans l’aperçu : « Imprimer / enregistrer en PDF », puis choisissez « Enregistrer au format PDF »" + (docs.length > 1 ? " (pour le procès-verbal puis pour les annexes)." : "."));
      })
    );
  }
  brancherExports("rapport", "remise");
  brancherExports("pvf", "finalise");
  brancherExports("pvm", "fin");

  /* ---------- Procès-verbal de synthèse finalisé : mémoire en réponse, appréciations, validation ---------- */
  var pvFinals = null; // chargé à la première utilisation (la fonction peut servir avant cette ligne)
  function chargerPV() {
    if (!pvFinals) {
      try {
        pvFinals = JSON.parse(localStorage.getItem("iales.pv.finalise") || "{}") || {};
      } catch (e) {
        pvFinals = {};
      }
    }
    return pvFinals;
  }
  const sourcePV = () => ($("rapport-source").value === "dossier" ? "dossier" : "registre");
  function pvFinal(src) {
    const tous = chargerPV();
    const p = tous[src] || (tous[src] = {});
    p.reponses = p.reponses || {};
    return p;
  }
  function enregistrerPV() {
    try {
      localStorage.setItem("iales.pv.finalise", JSON.stringify(chargerPV()));
    } catch (e) {
      /* stockage indisponible */
    }
  }
  /** Questions du PV dans l'ordre et la numérotation du document remis au maître d'ouvrage. */
  function questionsDuPV() {
    const st = statsRapport();
    if (!st || !RS().questionsPV) return null;
    const q = RS().questionsPV(st.s, st.d.synthese && (st.d.synthese.bilan || (st.d.synthese.themes || []).length) ? st.d.synthese : null, selectionQuestions(st.d.source));
    return { src: st.d.source, liste: q.prioritaires.concat(q.questions) };
  }
  /** Toute modification après validation retire la validation. */
  function modifierPV(p) {
    if (p.valide) {
      p.valide = false;
      p.dateValidation = "";
      toast("Modification après validation : le procès-verbal finalisé devra être validé de nouveau.");
    }
    enregistrerPV();
    majValidationPV();
  }
  /* Signalement automatique (sans IA) : réponse absente, très courte ou simple renvoi. */
  function signalAutoPV(r) {
    const t = String((r && r.reponse) || "").trim();
    if (!t) return null;
    if (/^(cf\.?|voir|se reporter|sans objet|non concerné|néant|pas de réponse|ras\b)/i.test(t) && t.length < 160) return { statut: "partielle", motif: "simple renvoi ou mention sans réponse développée" };
    if (t.length < 60) return { statut: "partielle", motif: "réponse très courte" };
    return null;
  }
  const aVerifierPV = (r) => !!(r && String(r.reponse || "").trim() && (signalAutoPV(r) || (r.verifIA && r.verifIA.statut !== "complete")));
  function etatQuestionPV(r) {
    const rep = !!String((r && r.reponse) || "").trim();
    return { rep, app: !!String((r && r.appreciation) || "").trim(), exa: !!(r && r.examinee), ver: aVerifierPV(r) };
  }
  function majValidationPV() {
    const info = questionsDuPV();
    if (!info) return;
    const p = pvFinal(info.src);
    const total = info.liste.length;
    const etats = info.liste.map((q) => etatQuestionPV(p.reponses[q.cle]));
    const examinees = etats.filter((e) => e.exa).length;
    const repondues = etats.filter((e) => e.rep).length;
    const appreciees = etats.filter((e) => e.app).length;
    const averifier = etats.filter((e) => e.ver).length;
    const pc = (n) => (total ? Math.round((100 * n) / total) : 0) + " %";
    $("pv-n-rep").textContent = repondues + " / " + total;
    $("pv-b-rep").style.width = pc(repondues);
    $("pv-n-exa").textContent = examinees + " / " + total;
    $("pv-b-exa").style.width = pc(examinees);
    $("pv-n-app").textContent = String(appreciees);
    $("pv-n-ver").textContent = String(averifier);
    $("pv-resume").textContent = total
      ? (total - repondues) + " question" + (total - repondues > 1 ? "s" : "") + " sans réponse du maître d’ouvrage · " + (total - examinees) + " restant à examiner" + (averifier ? " · " + averifier + " réponse" + (averifier > 1 ? "s" : "") + " à vérifier" : "") + "."
      : "Aucune question retenue pour l’instant : choisissez d’abord les questions du procès-verbal (carte ci-dessus).";
    const caseV = $("pv-valider");
    caseV.checked = !!p.valide;
    caseV.disabled = !total || (!p.valide && examinees < total);
    $("pv-validation-etat").textContent = p.valide
      ? "Validé le " + new Date(p.dateValidation + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) + "."
      : examinees < total
        ? "Cochez « Examinée » pour chaque question avant de valider (" + (total - examinees) + " restante" + (total - examinees > 1 ? "s" : "") + ")."
        : "Toutes les questions sont examinées : vous pouvez valider.";
  }

  /* Liste compacte : une ligne par question, une seule question ouverte à la fois. */
  var pvOuverte = null; // clé de la question ouverte
  var pvOrdre = []; // clés affichées, dans l'ordre
  function filtreQuestionPV(q, r) {
    const e = etatQuestionPV(r);
    const f = $("pv-filtre").value;
    if (f === "a_traiter" && e.exa) return false;
    if (f === "sans_reponse" && e.rep) return false;
    if (f === "avec_reponse" && !e.rep) return false;
    if (f === "a_verifier" && !e.ver) return false;
    if (f === "examinees" && !e.exa) return false;
    const th = $("pv-theme").value;
    if (th && q.theme !== th) return false;
    const m = $("pv-recherche").value.trim().toLowerCase();
    if (m && !(q.texte + " " + ((r && r.reponse) || "") + " " + ((r && r.appreciation) || "")).toLowerCase().includes(m)) return false;
    return true;
  }
  const marquePV = (oui, titre) => el("span", { classe: "pv-marque" + (oui ? " oui" : ""), title: titre, texte: oui ? "✓" : "—" });
  function cellulesLignePV(tr, q, r) {
    const e = etatQuestionPV(r);
    const sig = signalAutoPV(r) || (r && r.verifIA && r.verifIA.statut !== "complete" ? r.verifIA : null);
    tr.classList.toggle("examinee", e.exa);
    tr.classList.toggle("a-verifier", e.ver);
    const c = tr.children;
    c[2].replaceChildren(marquePV(e.rep, e.rep ? "Réponse reçue" : "Pas de réponse"));
    c[3].replaceChildren(marquePV(e.app, e.app ? "Appréciation rédigée" : "Pas d’appréciation"));
    c[4].replaceChildren(sig ? el("span", { classe: "pv-alerte", title: sig.motif || "", texte: "⚠ " + (sig.statut === "hors_sujet" ? "hors sujet ?" : "à vérifier") }) : r && r.verifIA && e.rep ? el("span", { classe: "pv-ok", title: r.verifIA.motif || "", texte: "✓ complète" }) : document.createTextNode(""));
    c[5].replaceChildren(marquePV(e.exa, e.exa ? "Examinée" : "Non examinée"));
  }
  function rendrePVFinal() {
    const zone = $("pv-liste-reponses");
    if (!zone || !RS() || !RS().questionsPV) return;
    const info = questionsDuPV();
    if (!info) return;
    const p = pvFinal(info.src);
    $("pv-date-memoire").value = p.dateMemoire || "";
    // Thèmes proposés dans le filtre
    const selTh = $("pv-theme");
    const themes = [...new Set(info.liste.map((q) => q.theme))];
    const choix = selTh.value;
    selTh.replaceChildren(el("option", { value: "", texte: "Tous les thèmes" }), ...themes.map((t) => el("option", { value: t, texte: t })));
    selTh.value = themes.includes(choix) ? choix : "";
    zone.innerHTML = "";
    pvOrdre = [];
    const visibles = info.liste.filter((q) => filtreQuestionPV(q, p.reponses[q.cle]));
    if (!info.liste.length) {
      majValidationPV();
      return;
    }
    if (!visibles.length) {
      zone.appendChild(el("p", { classe: "note-normale", texte: "Aucune question ne correspond à ce filtre." }));
      majValidationPV();
      return;
    }
    const table = el("table", { classe: "pv-table" }, [
      el("thead", {}, [el("tr", {}, [
        el("th", { scope: "col", texte: "N°" }), el("th", { scope: "col", texte: "Question" }), el("th", { scope: "col", texte: "Réponse MO" }),
        el("th", { scope: "col", texte: "Appréciation" }), el("th", { scope: "col", texte: "Vérification" }), el("th", { scope: "col", texte: "Examinée" })
      ])])
    ]);
    const corps = el("tbody", {});
    table.appendChild(corps);
    let theme = null;
    for (const q of visibles) {
      if (q.theme !== theme) {
        theme = q.theme;
        const duTheme = info.liste.filter((x) => x.theme === theme);
        const rep = duTheme.filter((x) => etatQuestionPV(p.reponses[x.cle]).rep).length;
        const exa = duTheme.filter((x) => etatQuestionPV(p.reponses[x.cle]).exa).length;
        corps.appendChild(el("tr", { classe: "pv-theme-ligne" }, [el("td", { colspan: "6" }, [
          el("strong", { texte: theme }),
          el("span", { texte: " · " + duTheme.length + " question" + (duTheme.length > 1 ? "s" : "") + " · " + rep + " réponse" + (rep > 1 ? "s" : "") + " · " + exa + " examinée" + (exa > 1 ? "s" : "") })
        ])]));
      }
      const r = p.reponses[q.cle] || (p.reponses[q.cle] = {});
      pvOrdre.push(q.cle);
      const tr = el("tr", { classe: "pv-ligne", tabindex: "0", "data-cle": q.cle, "aria-expanded": "false" }, [
        el("td", { classe: "pv-num", texte: q.num }),
        el("td", { classe: "pv-q", texte: q.texte.length > 160 ? q.texte.slice(0, 157) + "…" : q.texte }),
        el("td", {}), el("td", {}), el("td", {}), el("td", {})
      ]);
      cellulesLignePV(tr, q, r);
      const basculer = () => ouvrirQuestionPV(pvOuverte === q.cle ? null : q.cle);
      tr.addEventListener("click", basculer);
      tr.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          basculer();
        }
      });
      corps.appendChild(tr);
    }
    zone.appendChild(el("div", { classe: "tableau-conteneur" }, [table]));
    majValidationPV();
    if (pvOuverte && pvOrdre.includes(pvOuverte)) ouvrirQuestionPV(pvOuverte, true);
    else pvOuverte = null;
  }
  /** Ouvre (ou ferme, cle = null) l'éditeur d'une question, sous sa ligne. */
  function ouvrirQuestionPV(cle, sansDefiler) {
    const zone = $("pv-liste-reponses");
    zone.querySelectorAll("tr.pv-detail").forEach((d) => d.remove());
    zone.querySelectorAll("tr.pv-ligne.ouverte").forEach((l) => (l.classList.remove("ouverte"), l.setAttribute("aria-expanded", "false")));
    pvOuverte = cle;
    if (!cle) return;
    const info = questionsDuPV();
    const q = info && info.liste.find((x) => x.cle === cle);
    const tr = zone.querySelector('tr.pv-ligne[data-cle="' + (window.CSS && CSS.escape ? CSS.escape(cle) : cle) + '"]');
    if (!q || !tr) return;
    const p = pvFinal(info.src);
    const r = p.reponses[q.cle] || (p.reponses[q.cle] = {});
    tr.classList.add("ouverte");
    tr.setAttribute("aria-expanded", "true");
    const champ = (c, libelle, aide) => {
      const ta = el("textarea", { rows: "6", placeholder: aide });
      ta.value = r[c] || "";
      ta.addEventListener("change", () => {
        const v = ta.value.trim();
        if (v === (r[c] || "")) return;
        r[c] = v;
        if (c === "reponse") delete r.verifIA; // la vérification portait sur l'ancienne réponse
        modifierPV(p);
        cellulesLignePV(tr, q, r);
        majSignalPV();
      });
      return el("label", { classe: "champ" }, [el("span", { classe: "libelle", texte: libelle }), ta]);
    };
    const signal = el("p", { classe: "pv-signal" });
    const majSignalPV = () => {
      const s = signalAutoPV(r) || (r.verifIA && r.verifIA.statut !== "complete" ? r.verifIA : null);
      signal.hidden = !s;
      signal.textContent = s ? "⚠ À vérifier : " + (s.motif || (s.statut === "hors_sujet" ? "la réponse ne semble pas porter sur la question" : "réponse partielle")) + (r.verifIA && s === r.verifIA ? " (signalement de l’IA locale, à confirmer par vous)" : "") : "";
    };
    majSignalPV();
    const caseE = el("input", { type: "checkbox" });
    caseE.checked = !!r.examinee;
    caseE.addEventListener("change", () => {
      r.examinee = caseE.checked;
      modifierPV(p);
      cellulesLignePV(tr, q, r);
    });
    const i = pvOrdre.indexOf(cle);
    const bPrec = el("button", { type: "button", classe: "doux", texte: "‹ Précédente" });
    bPrec.disabled = i <= 0;
    bPrec.addEventListener("click", () => ouvrirQuestionPV(pvOrdre[i - 1]));
    const bSuiv = el("button", { type: "button", classe: "doux", texte: "Suivante ›" });
    bSuiv.disabled = i >= pvOrdre.length - 1;
    bSuiv.addEventListener("click", () => ouvrirQuestionPV(pvOrdre[i + 1]));
    const bExa = el("button", { type: "button", classe: "principal", texte: "✓ Examinée — question suivante ›" });
    bExa.addEventListener("click", () => {
      document.activeElement && document.activeElement.blur && document.activeElement.blur(); // enregistre le champ en cours
      r.examinee = true;
      modifierPV(p);
      const suivante = prochaineAPVTraiter(cle);
      pvOuverte = suivante;
      rendrePVFinal();
      if (!suivante) toast("Toutes les questions affichées sont examinées.");
    });
    const bFermer = el("button", { type: "button", classe: "doux", texte: "Fermer" });
    bFermer.addEventListener("click", () => ouvrirQuestionPV(null));
    const detail = el("tr", { classe: "pv-detail" }, [el("td", { colspan: "6" }, [
      el("div", { classe: "pv-editeur" }, [
        el("p", { classe: "pv-question-complete" }, [el("strong", { texte: q.num + " — " }), q.texte]),
        signal,
        el("div", { classe: "grille-2" }, [
          champ("reponse", "Réponse du maître d’ouvrage", "Collée depuis le mémoire en réponse, ou importée du Word"),
          champ("appreciation", "Appréciation du commissaire enquêteur", "Votre commentaire sur la réponse (facultatif)")
        ]),
        el("div", { classe: "pv-editeur-pied" }, [
          el("label", { classe: "case" }, [caseE, el("span", { texte: "Examinée" })]),
          el("div", { classe: "boutons" }, [bPrec, bSuiv, bFermer, bExa])
        ])
      ])
    ])]);
    tr.after(detail);
    if (!sansDefiler) tr.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  /** Prochaine question non examinée parmi celles affichées, après « apres » (ou depuis le début). */
  function prochaineAPVTraiter(apres) {
    const info = questionsDuPV();
    if (!info) return null;
    const p = pvFinal(info.src);
    const nonExa = (c) => !(p.reponses[c] || {}).examinee;
    const i = apres ? pvOrdre.indexOf(apres) : -1;
    return pvOrdre.slice(i + 1).find(nonExa) || pvOrdre.slice(0, Math.max(0, i)).find(nonExa) || null;
  }
  ["pv-filtre", "pv-theme"].forEach((id) => $(id).addEventListener("change", () => rendrePVFinal()));
  $("pv-recherche").addEventListener("input", () => {
    clearTimeout(rendrePVFinal.minuterie);
    rendrePVFinal.minuterie = setTimeout(rendrePVFinal, 250);
  });
  $("btn-pv-suivante").addEventListener("click", () => {
    let c = prochaineAPVTraiter(pvOuverte);
    if (!c) {
      // Rien à traiter dans l'affichage : on repart de toutes les questions.
      const info = questionsDuPV();
      const p = info && pvFinal(info.src);
      const reste = info && info.liste.find((q) => !(p.reponses[q.cle] || {}).examinee);
      if (!reste) return toast("Toutes les questions sont examinées : vous pouvez valider le procès-verbal finalisé.");
      $("pv-filtre").value = "toutes";
      $("pv-theme").value = "";
      $("pv-recherche").value = "";
      c = reste.cle;
    }
    pvOuverte = c;
    rendrePVFinal();
  });
  $("btn-pv-examiner").addEventListener("click", async () => {
    const info = questionsDuPV();
    if (!info) return;
    const p = pvFinal(info.src);
    const cibles = info.liste.filter((q) => {
      const e = etatQuestionPV(p.reponses[q.cle]);
      return e.rep && !e.exa;
    });
    if (!cibles.length) return toast("Aucune question avec réponse ne reste à examiner.");
    const ok = await confirmer({
      titre: "Marquer examinées " + cibles.length + " question" + (cibles.length > 1 ? "s" : ""),
      texte: cibles.length + " question" + (cibles.length > 1 ? "s ont" : " a") + " une réponse du maître d’ouvrage sans être marquée" + (cibles.length > 1 ? "s" : "") + " « Examinée ». Faites-le seulement si vous avez déjà relu ces réponses (par exemple dans le Word renvoyé). Les questions sans réponse ne sont pas concernées.",
      caseACocher: "J’ai relu ces réponses",
      bouton: "Marquer examinées"
    });
    if (!ok) return;
    for (const q of cibles) (p.reponses[q.cle] || (p.reponses[q.cle] = {})).examinee = true;
    modifierPV(p);
    journal("PV finalisé : " + cibles.length + " question(s) avec réponse marquées examinées");
    rendrePVFinal();
  });
  /* Repérage des réponses à vérifier par l'IA locale (Ollama uniquement : les réponses ne quittent pas le poste). */
  var pvVerifArret = null;
  $("btn-pv-verifier").addEventListener("click", async () => {
    const info = questionsDuPV();
    if (!info) return;
    const AI = window.AnalyseIA;
    if (!AI || !AI.verifierReponseMO) return toast("IA locale indisponible.");
    const p = pvFinal(info.src);
    const cibles = info.liste.filter((q) => {
      const r = p.reponses[q.cle] || {};
      return String(r.reponse || "").trim() && !signalAutoPV(r) && !r.verifIA;
    });
    if (!cibles.length) return toast("Aucune réponse à vérifier : les réponses présentes ont déjà été examinées par l’IA locale (ou sont signalées automatiquement).");
    pvVerifArret = new AbortController();
    $("btn-pv-verifier").disabled = true;
    $("btn-pv-verifier-stop").hidden = false;
    $("pv-progression").hidden = false;
    let faites = 0;
    let signalees = 0;
    try {
      for (const q of cibles) {
        if (pvVerifArret.signal.aborted) break;
        $("pv-progression-texte").textContent = "Vérification par l’IA locale : " + faites + " / " + cibles.length + " réponse" + (cibles.length > 1 ? "s" : "") + " · question " + q.num + "…";
        $("pv-progression-remplissage").style.width = Math.round((100 * faites) / cibles.length) + "%";
        const r = p.reponses[q.cle];
        try {
          r.verifIA = await AI.verifierReponseMO(q.texte, r.reponse, pvVerifArret.signal);
        } catch (e) {
          if (e && e.name === "AbortError") break;
          throw e;
        }
        if (r.verifIA.statut !== "complete") signalees++;
        faites++;
        enregistrerPV(); // n'est pas une modification du PV : la validation est conservée
        const tr = $("pv-liste-reponses").querySelector('tr.pv-ligne[data-cle="' + (window.CSS && CSS.escape ? CSS.escape(q.cle) : q.cle) + '"]');
        if (tr) cellulesLignePV(tr, q, r);
        majValidationPV();
      }
      toast(faites + " réponse" + (faites > 1 ? "s" : "") + " vérifiée" + (faites > 1 ? "s" : "") + " par l’IA locale" + (signalees ? " · " + signalees + " à vérifier (filtre « Réponses à vérifier »)" : " · aucune signalée") + (faites < cibles.length ? " · interrompu : relancez pour reprendre" : "") + ".");
      journal("PV finalisé : " + faites + " réponse(s) vérifiée(s) par l’IA locale, " + signalees + " signalée(s)");
    } catch (e) {
      toast("Vérification impossible : " + e.message);
    } finally {
      pvVerifArret = null;
      $("btn-pv-verifier").disabled = false;
      $("btn-pv-verifier-stop").hidden = true;
      $("pv-progression").hidden = true;
      rendrePVFinal();
    }
  });
  $("btn-pv-verifier-stop").addEventListener("click", () => pvVerifArret && pvVerifArret.abort());
  $("pv-date-memoire").addEventListener("change", () => {
    const p = pvFinal(sourcePV());
    p.dateMemoire = $("pv-date-memoire").value;
    modifierPV(p);
  });
  $("pv-valider").addEventListener("change", () => {
    const p = pvFinal(sourcePV());
    p.valide = $("pv-valider").checked;
    p.dateValidation = p.valide ? new Date().toISOString().slice(0, 10) : "";
    enregistrerPV();
    journal(p.valide ? "Procès-verbal de synthèse finalisé validé par le commissaire enquêteur" : "Validation du procès-verbal finalisé retirée");
    majValidationPV();
  });
  $("btn-pv-importer").addEventListener("click", () => $("pv-fichier-memoire").click());
  $("pv-fichier-memoire").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    try {
      if (!window.Formats || !window.Formats.lireZIP) throw new Error("module de lecture indisponible");
      const zip = window.Formats.lireZIP(new Uint8Array(await f.arrayBuffer()));
      const brut = await zip.lire("word/document.xml");
      if (!brut) throw new Error("ce fichier n’est pas un document Word (.docx)");
      const lues = RS().reponsesDepuisDocumentXML(new TextDecoder("utf-8").decode(brut));
      const info = questionsDuPV();
      if (!info) throw new Error("aucune question dans le procès-verbal");
      const p = pvFinal(info.src);
      const parCle = new Map(info.liste.map((q) => [q.cle, q]));
      const parNum = new Map(info.liste.map((q) => [q.num, q]));
      let importees = 0;
      let inconnues = 0;
      for (const l of lues) {
        // D'abord le texte de la question (robuste si la sélection a changé), sinon le numéro.
        const q = parCle.get(RS().cleQuestion(l.question, /^P/.test(l.num))) || parNum.get(l.num);
        if (!q) {
          inconnues++;
          continue;
        }
        const r = p.reponses[q.cle] || (p.reponses[q.cle] = {});
        if (l.reponse.trim()) {
          r.reponse = l.reponse.trim();
          importees++;
        }
        if (l.appreciation && l.appreciation.trim() && !r.appreciation) r.appreciation = l.appreciation.trim();
      }
      if (!lues.length) throw new Error("aucun tableau « Réponse du maître d’ouvrage » trouvé dans ce document");
      modifierPV(p);
      rendrePVFinal();
      journal("Mémoire en réponse importé (" + importees + " réponse(s))");
      toast(importees + " réponse" + (importees > 1 ? "s" : "") + " importée" + (importees > 1 ? "s" : "") + (inconnues ? " · " + inconnues + " ligne(s) non reconnue(s) : vérifiez la sélection des questions" : "") + ". Relisez-les, puis cochez « Examinée ».");
    } catch (e) {
      toast("Import impossible : " + e.message);
    }
  });

  /** Interventions orales (onglet « Réunions publiques ») ajoutées au dossier de travail, comme des observations
      à traiter : elles passent par l’anonymisation ou la pseudonymisation avant toute analyse. */
  async function ajouterObservations(obs, source) {
    if (!dossier) {
      dossier = { version: 1, cree: new Date().toISOString(), source, mode: modeChoisi(), options: {}, observations: [], resultats: {}, sondage: [], compteur: 0 };
      table = new A.Correspondance();
      phrasePasse = null;
    }
    const vues = new Set(dossier.observations.map((o) => o.reference));
    const nouvelles = obs.filter((o) => !vues.has(o.reference));
    dossier.observations.push(...nouvelles);
    await sauverDossier();
    journal("Réunion publique : " + nouvelles.length + " intervention(s) versée(s) au dossier");
    majAvertissementMode();
    afficherImport();
    rendreRapport();
    return { ajoutees: nouvelles.length, deja: obs.length - nouvelles.length };
  }

  window.Kit = { apercuDocuments, confirmer, confirmer2Etapes, saisir, dialogueAbonnement, miroir, journal, entreesDossierPourAnalyse, activerOnglet, Stockage, toast, telecharger, ajouterObservations, choisirDossierVersement, verserDansDossier, ouvrirDossierTravail, estLocal: () => kit.actif };

  /* Menu ☰ (téléphone et tablette en portrait) : la barre latérale s’ouvre par-dessus le contenu. */
  (() => {
    const b = $("btn-menu");
    if (!b) return;
    const ouvrir = (oui) => {
      document.documentElement.classList.toggle("menu-ouvert", oui);
      b.setAttribute("aria-expanded", String(oui));
      b.setAttribute("aria-label", oui ? "Fermer le menu" : "Ouvrir le menu");
      b.textContent = oui ? "✕" : "☰";
    };
    b.addEventListener("click", () => ouvrir(!document.documentElement.classList.contains("menu-ouvert")));
    $("liste-onglets").addEventListener("click", (e) => {
      if (e.target.closest("[role=tab]")) ouvrir(false);
    });
    document.addEventListener("click", (e) => {
      if (document.documentElement.classList.contains("menu-ouvert") && !e.target.closest(".onglets, #btn-menu")) ouvrir(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.documentElement.classList.contains("menu-ouvert")) {
        ouvrir(false);
        b.focus();
      }
    });
  })();


  /* =========================================================================
   * Dossiers de travail : un dossier par enquête (ou par fichier d'observations), choisi dans le bandeau.
   * Le dossier actif occupe les emplacements habituels (dossier.json, analyses-dossier.json, fiche…) ;
   * les autres sont rangés chacun dans « dossier-sauve-<id>.json » (dossier « donnees » du kit).
   * Passer d'un dossier à l'autre range l'actif, installe l'autre, puis recharge la page.
   * ========================================================================= */
  const REGISTRE_DOSSIERS = "dossiers.json";
  const FICHIERS_DOSSIER = ["dossier.json", "correspondance.enc", "analyses-dossier.json", "synthese-dossier.json"];
  const LOCAUX_DOSSIER = ["iales.rapport.infos", "iales.rapport.questions", "iales.pv.finalise"];
  const ID_EXEMPLE = "exemple";
  var registreDossiers = null; // var : lisible (null) même avant cette ligne
  const nouvelId = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const nomSauvegarde = (id) => "dossier-sauve-" + id + ".json";
  const dossierActif = () => registreDossiers && registreDossiers.liste.find((d) => d.id === registreDossiers.actif);

  /** État résumé d'un dossier (pour la liste) à partir de son dossier.json et de ses analyses. */
  function etatDossier(dos, analyses) {
    const n = dos && dos.observations ? dos.observations.length : 0;
    const traitees = dos && dos.resultats ? Object.keys(dos.resultats).length : 0;
    const analysees = analyses ? Object.keys(analyses).length : 0;
    return { n, traitees, analysees };
  }
  function libelleEtat(d) {
    if (d.id === ID_EXEMPLE) return "données fictives, pour s’entraîner";
    const e = d.etat || {};
    if (!e.n) return "vide — importez les observations (onglet 1)";
    const morceaux = [e.n + " observation" + (e.n > 1 ? "s" : "")];
    morceaux.push(e.traitees >= e.n ? "protégées" : e.traitees ? e.traitees + " protégée" + (e.traitees > 1 ? "s" : "") : "non protégées");
    if (e.analysees) morceaux.push(e.analysees + " analysée" + (e.analysees > 1 ? "s" : ""));
    return morceaux.join(" · ");
  }
  async function enregistrerRegistreDossiers() {
    await Stockage.ecrire(REGISTRE_DOSSIERS, registreDossiers);
  }
  function majEtatActif() {
    const d = dossierActif();
    if (!d || d.id === ID_EXEMPLE) return;
    d.etat = etatDossier(dossier, IA() ? IA().analysesDe("dossier") : null);
    if (dossier && dossier.source && (!d.fichier || /^Nouveau dossier/.test(d.nom))) {
      d.fichier = dossier.source;
      if (/^Nouveau dossier/.test(d.nom)) d.nom = dossier.source.replace(/\.[a-z0-9]+$/i, "");
    }
  }

  /** Lecture (ou création, à la première ouverture) de la liste des dossiers. */
  async function chargerRegistreDossiers() {
    if (!kit.actif) return;
    try {
      registreDossiers = await Stockage.lire(REGISTRE_DOSSIERS);
    } catch (e) {
      registreDossiers = null;
    }
    if (!registreDossiers || !Array.isArray(registreDossiers.liste) || !registreDossiers.liste.length) {
      // Reprise de l'existant : le dossier en cours devient le premier de la liste, à côté de l'exemple fictif.
      const liste = [];
      const actifExemple = $("rapport-source").value === "registre" || !dossier;
      if (dossier) liste.push({ id: nouvelId(), nom: (dossier.source || "Mon dossier").replace(/\.[a-z0-9]+$/i, ""), fichier: dossier.source || "", cree: dossier.cree || new Date().toISOString() });
      liste.push({ id: ID_EXEMPLE, nom: "Exemple fictif (registre de démonstration)", cree: new Date().toISOString() });
      registreDossiers = { version: 1, actif: actifExemple ? ID_EXEMPLE : liste[0].id, liste };
      // Le dossier non actif garde une copie de la fiche et des choix actuels.
      const inactif = liste.find((d) => d.id !== registreDossiers.actif);
      if (inactif) {
        const locaux = {};
        for (const k of LOCAUX_DOSSIER) locaux[k] = localStorage.getItem(k);
        const fichiers = {};
        if (inactif.id !== ID_EXEMPLE) for (const f of FICHIERS_DOSSIER) fichiers[f] = await Stockage.lire(f).catch(() => null);
        await Stockage.ecrire(nomSauvegarde(inactif.id), { fichiers, locaux });
        if (registreDossiers.actif === ID_EXEMPLE && dossier) {
          inactif.etat = etatDossier(dossier, IA() ? IA().analysesDe("dossier") : null);
          for (const f of FICHIERS_DOSSIER) await Stockage.supprimer(f).catch(() => {});
          dossier = null;
          table = null;
        }
      }
      majEtatActif();
      await enregistrerRegistreDossiers();
      journal("Dossiers de travail : liste créée (" + liste.length + " dossier(s)).");
    }
    // Le procès-verbal et l'export suivent le dossier choisi.
    $("rapport-source").value = registreDossiers.actif === ID_EXEMPLE ? "registre" : "dossier";
    majEtatActif();
    rendreMenuDossiers();
    // Le dépouillement aussi : plus de choix séparé de la source dans l'onglet 2.
    synchroniserDepouillement(true);
    majAvancement();
    reprendreImportEnAttente();
    new MutationObserver(() => {
      if (!$("panneau-analyse").hidden) synchroniserDepouillement(false);
    }).observe($("panneau-analyse"), { attributes: true, attributeFilter: ["hidden"] });
  }
  let derniereSourceDepouillement = "";
  /** Onglet 2 « Dépouiller » : analyse le dossier de travail (ou l'exemple fictif), sans choix séparé. */
  function synchroniserDepouillement(force) {
    if (!registreDossiers || !IA() || !IA().changerSource) return;
    const exemple = registreDossiers.actif === ID_EXEMPLE;
    const liste = exemple ? null : entreesDossierPourAnalyse();
    const cle = exemple ? "registre" : "dossier:" + liste.length;
    if (force || cle !== derniereSourceDepouillement) {
      derniereSourceDepouillement = cle;
      if (exemple) IA().changerSource("registre");
      else IA().changerSource("dossier", liste);
    }
    const champ = $("source-analyse").closest(".champ");
    if (champ) {
      $("source-analyse").hidden = true;
      let info = $("analyse-source-dossier");
      if (!info) {
        info = el("p", { id: "analyse-source-dossier", classe: "dossier-rappel" });
        champ.appendChild(info);
      }
      const actif = dossierActif();
      info.innerHTML = "";
      info.append(
        "📁 ",
        el("strong", { texte: actif ? actif.nom : "—" }),
        exemple ? " — observations fictives, déjà anonymisées" : " — " + liste.length + " observation" + (liste.length > 1 ? "s" : "") + " protégée" + (liste.length > 1 ? "s" : "") + " à analyser",
        el("br"),
        el("span", {
          classe: "precision",
          texte: !exemple && !liste.length ? "Aucune observation protégée : importez et traitez d’abord les observations (onglet 1). " + "Pour un autre dossier, changez « Dossier de travail » en haut de l’écran." : "Pour un autre dossier, changez « Dossier de travail » en haut de l’écran."
        })
      );
    }
  }

  function rendreMenuDossiers() {
    const bloc = $("bloc-dossier-travail");
    if (!bloc) return;
    bloc.hidden = !registreDossiers;
    if (!registreDossiers) return;
    const sel = $("dossier-travail");
    sel.innerHTML = "";
    const tries = registreDossiers.liste.slice().sort((a, b) => (a.id === ID_EXEMPLE) - (b.id === ID_EXEMPLE) || String(b.cree).localeCompare(String(a.cree)));
    for (const d of tries) {
      const o = el("option", { texte: d.nom + " — " + libelleEtat(d) });
      o.value = d.id;
      sel.appendChild(o);
    }
    const plus = el("option", { texte: "➕ Nouveau dossier (autre enquête, autre fichier)…" });
    plus.value = "__nouveau";
    sel.appendChild(plus);
    sel.value = registreDossiers.actif;
    const actif = dossierActif();
    $("btn-dossier-renommer").disabled = !actif || actif.id === ID_EXEMPLE;
    $("btn-dossier-supprimer").disabled = !actif || actif.id === ID_EXEMPLE;
    $("btn-purger-dossier").disabled = !actif || actif.id === ID_EXEMPLE;
    for (const n of document.querySelectorAll("[data-nom-dossier]")) n.textContent = actif ? actif.nom : "—";
    // Procès-verbal (2.1) : le choix des contributions suit le dossier de travail.
    const champSource = $("rapport-source").closest(".champ");
    if (champSource) {
      $("rapport-source").hidden = true;
      let info = $("rapport-source-dossier");
      if (!info) {
        info = el("p", { id: "rapport-source-dossier", classe: "dossier-rappel" });
        champSource.appendChild(info);
      }
      info.innerHTML = "";
      info.append("📁 ", el("strong", { texte: actif ? actif.nom : "—" }), el("br"), el("span", { classe: "precision", texte: "Pour un autre dossier, changez « Dossier de travail » en haut de l’écran." }));
    }
  }

  /** Range le dossier actif dans sa sauvegarde, installe le dossier « id », puis recharge la page. */
  async function basculerDossier(id, nouveau) {
    await viderSauvegardes();
    await sauverDossier();
    const actif = dossierActif();
    majEtatActif();
    const fichiers = {};
    for (const f of FICHIERS_DOSSIER) fichiers[f] = actif && actif.id === ID_EXEMPLE ? null : await Stockage.lire(f).catch(() => null);
    const locaux = {};
    for (const k of LOCAUX_DOSSIER) locaux[k] = localStorage.getItem(k);
    if (actif) await Stockage.ecrire(nomSauvegarde(actif.id), { fichiers, locaux });
    let cible = { fichiers: {}, locaux: {} };
    if (!nouveau) {
      try {
        cible = (await Stockage.lire(nomSauvegarde(id))) || cible;
      } catch (e) {
        throw new Error("dossier « " + id + " » illisible : " + e.message);
      }
    }
    for (const f of FICHIERS_DOSSIER) {
      const v = cible.fichiers ? cible.fichiers[f] : null;
      if (v == null) await Stockage.supprimer(f).catch(() => {});
      else await Stockage.ecrire(f, v);
    }
    for (const k of LOCAUX_DOSSIER) {
      const v = cible.locaux ? cible.locaux[k] : null;
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    }
    // La sauvegarde du dossier désormais actif n'a plus lieu d'être (pas de double copie des données).
    await Stockage.supprimer(nomSauvegarde(id)).catch(() => {});
    registreDossiers.actif = id;
    await enregistrerRegistreDossiers();
    journal("Dossier de travail : passage à un autre dossier.");
    await viderSauvegardes();
    location.reload();
  }

  async function nouveauDossier() {
    const nom = await demanderNomDossier("Nouveau dossier de travail", "Nouveau dossier");
    if (nom == null) return false;
    const d = { id: nouvelId(), nom: nom || "Nouveau dossier", cree: new Date().toISOString(), etat: { n: 0, traitees: 0, analysees: 0 } };
    registreDossiers.liste.push(d);
    await basculerDossier(d.id, true);
    return true;
  }
  function demanderNomDossier(titre, valeur) {
    return ouvrirDialogue(titre, (corps, boutons, fermer) => {
      corps.appendChild(el("p", { texte: "Donnez au dossier un nom qui vous parle, par exemple celui de l’enquête (commune, projet). Vous pourrez le changer plus tard." }));
      const champ = el("input", { type: "text", id: "nom-dossier-saisi", "aria-label": "Nom du dossier" });
      champ.value = valeur || "";
      corps.appendChild(el("div", { classe: "champ" }, [el("label", { for: "nom-dossier-saisi", texte: "Nom du dossier" }), champ]));
      boutons.append(boutonDialogue("Annuler", "doux", () => fermer(null)), boutonDialogue("Valider", "principal", () => fermer(champ.value.trim())));
      champ.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          fermer(champ.value.trim());
        }
      });
    });
  }
  /* Réunions publiques : les interventions vont dans un dossier réel choisi (jamais dans l'exemple fictif). */
  function choisirDossierVersement(n, nomPropose) {
    const reels = registreDossiers ? registreDossiers.liste.filter((d) => d.id !== ID_EXEMPLE).sort((a, b) => String(b.cree).localeCompare(String(a.cree))) : [];
    const actif = dossierActif();
    return ouvrirDialogue("Verser au dossier", (corps, boutons, fermer) => {
      corps.appendChild(
        el("p", {
          texte: n + " intervention" + (n > 1 ? "s" : "") + " de la réunion publique " + (n > 1 ? "seront ajoutées" : "sera ajoutée") +
            " comme observations du public. Dans quel dossier ?"
        })
      );
      const sel = el("select", { id: "versement-dossier" });
      for (const d of reels) {
        const o = el("option", { texte: d.nom + (actif && actif.id === d.id ? " (dossier ouvert)" : "") + " — " + libelleEtat(d) });
        o.value = d.id;
        sel.appendChild(o);
      }
      const plus = el("option", { texte: "➕ Créer un nouveau dossier…" });
      plus.value = "__nouveau";
      sel.appendChild(plus);
      sel.value = actif && actif.id !== ID_EXEMPLE ? actif.id : reels.length ? reels[0].id : "__nouveau";
      corps.appendChild(el("div", { classe: "champ" }, [el("label", { for: "versement-dossier", texte: "Dossier de l’enquête" }), sel]));
      const nom = el("input", { type: "text", id: "versement-nom", "aria-label": "Nom du nouveau dossier" });
      nom.value = nomPropose || "Nouveau dossier";
      const blocNom = el("div", { classe: "champ" }, [el("label", { for: "versement-nom", texte: "Nom du nouveau dossier (par exemple celui de l’enquête)" }), nom]);
      corps.appendChild(blocNom);
      const majNom = () => (blocNom.hidden = sel.value !== "__nouveau");
      sel.addEventListener("change", majNom);
      majNom();
      corps.appendChild(
        el("p", {
          classe: "note",
          texte: "Elles devront ensuite être anonymisées ou pseudonymisées (onglet 1) avant le dépouillement. L’exemple fictif ne peut pas recevoir d’interventions réelles."
        })
      );
      boutons.append(
        boutonDialogue("Annuler", "doux", () => fermer(null)),
        boutonDialogue("Verser au dossier", "principal", () => fermer({ id: sel.value, nom: nom.value.trim() }))
      );
    });
  }
  async function verserDansDossier(choix, obs, source) {
    const actif = dossierActif();
    if (!registreDossiers || (actif && choix.id === actif.id && actif.id !== ID_EXEMPLE)) {
      const r = await ajouterObservations(obs, source);
      if (registreDossiers) {
        majEtatActif();
        await enregistrerRegistreDossiers();
        rendreMenuDossiers();
      }
      return Object.assign(r, { id: actif ? actif.id : null, nom: actif ? actif.nom : "dossier de travail", actif: true });
    }
    let d;
    let sauvegarde = null;
    if (choix.id === "__nouveau") {
      d = { id: nouvelId(), nom: choix.nom || "Nouveau dossier", cree: new Date().toISOString(), etat: { n: 0, traitees: 0, analysees: 0 } };
      registreDossiers.liste.push(d);
    } else {
      d = registreDossiers.liste.find((x) => x.id === choix.id);
      if (!d || d.id === ID_EXEMPLE) throw new Error("dossier introuvable");
      sauvegarde = await Stockage.lire(nomSauvegarde(d.id)).catch(() => null);
    }
    sauvegarde = sauvegarde || { fichiers: {}, locaux: {} };
    sauvegarde.fichiers = sauvegarde.fichiers || {};
    sauvegarde.locaux = sauvegarde.locaux || {};
    let dos = sauvegarde.fichiers["dossier.json"];
    if (typeof dos === "string") dos = JSON.parse(dos);
    if (!dos) dos = { version: 1, cree: new Date().toISOString(), source, mode: modeChoisi(), options: {}, observations: [], resultats: {}, sondage: [], compteur: 0 };
    const vues = new Set(dos.observations.map((o) => o.reference));
    const nouvelles = obs.filter((o) => !vues.has(o.reference));
    dos.observations.push(...nouvelles);
    sauvegarde.fichiers["dossier.json"] = dos;
    await Stockage.ecrire(nomSauvegarde(d.id), sauvegarde);
    d.etat = Object.assign({ traitees: 0, analysees: 0 }, d.etat, { n: dos.observations.length });
    if (!d.fichier) d.fichier = source;
    await enregistrerRegistreDossiers();
    rendreMenuDossiers();
    journal("Réunion publique : " + nouvelles.length + " intervention(s) versée(s) dans un autre dossier de travail");
    return { ajoutees: nouvelles.length, deja: obs.length - nouvelles.length, id: d.id, nom: d.nom, actif: false };
  }
  async function ouvrirDossierTravail(id) {
    if (!registreDossiers || id === registreDossiers.actif) return;
    await basculerDossier(id, false);
  }

  function brancherMenuDossiers() {
    const sel = $("dossier-travail");
    if (!sel) return;
    sel.addEventListener("change", async () => {
      const v = sel.value;
      if (v === registreDossiers.actif) return;
      if (v === "__nouveau") {
        sel.value = registreDossiers.actif;
        await nouveauDossier();
        return;
      }
      const cible = registreDossiers.liste.find((d) => d.id === v);
      const ok = await confirmer({
        titre: "Changer de dossier de travail",
        texte: "Ouvrir le dossier « " + (cible ? cible.nom : v) + " » ? Le dossier en cours est enregistré tel quel ; toute l’application (anonymisation, dépouillement, fiche de l’enquête, procès-verbal, export) passera sur le dossier choisi.",
        bouton: "Ouvrir ce dossier"
      });
      if (!ok) {
        sel.value = registreDossiers.actif;
        return;
      }
      sel.disabled = true;
      try {
        await basculerDossier(v, false);
      } catch (e) {
        sel.disabled = false;
        sel.value = registreDossiers.actif;
        toast("Changement de dossier impossible : " + e.message);
      }
    });
    $("btn-dossier-renommer").addEventListener("click", async () => {
      const d = dossierActif();
      if (!d || d.id === ID_EXEMPLE) return;
      const nom = await demanderNomDossier("Renommer le dossier", d.nom);
      if (!nom) return;
      d.nom = nom;
      await enregistrerRegistreDossiers();
      rendreMenuDossiers();
      toast("Dossier renommé.");
    });
    $("btn-dossier-nouveau").addEventListener("click", () => nouveauDossier().catch((e) => toast("Nouveau dossier impossible : " + e.message)));
    $("btn-dossier-supprimer").addEventListener("click", async () => {
      const d = dossierActif();
      if (!d || d.id === ID_EXEMPLE) return;
      const ok = await confirmer({
        titre: "Supprimer le dossier « " + d.nom + " »",
        texte: "Les observations de ce dossier (originales et protégées), leur analyse, la fiche de l’enquête, les questions et les réponses du maître d’ouvrage seront effacées de ce poste, sans retour possible. Exportez d’abord ce que vous voulez garder (onglet Procès-verbal, carte 1).",
        caseACocher: "J’ai exporté ce que je voulais garder",
        bouton: "Supprimer définitivement"
      });
      if (!ok) return;
      registreDossiers.liste = registreDossiers.liste.filter((x) => x.id !== d.id);
      const suivant = registreDossiers.liste.filter((x) => x.id !== ID_EXEMPLE).sort((a, b) => String(b.cree).localeCompare(String(a.cree)))[0] || registreDossiers.liste.find((x) => x.id === ID_EXEMPLE);
      // Le dossier supprimé est vidé des emplacements actifs, sans être rangé.
      for (const f of FICHIERS_DOSSIER) await Stockage.supprimer(f).catch(() => {});
      for (const k of LOCAUX_DOSSIER) localStorage.removeItem(k);
      registreDossiers.actif = null;
      journal("Dossier de travail supprimé.");
      if (suivant) {
        const cible = (await Stockage.lire(nomSauvegarde(suivant.id)).catch(() => null)) || { fichiers: {}, locaux: {} };
        for (const f of FICHIERS_DOSSIER) if (cible.fichiers && cible.fichiers[f] != null) await Stockage.ecrire(f, cible.fichiers[f]);
        for (const k of LOCAUX_DOSSIER) if (cible.locaux && cible.locaux[k] != null) localStorage.setItem(k, cible.locaux[k]);
        await Stockage.supprimer(nomSauvegarde(suivant.id)).catch(() => {});
        registreDossiers.actif = suivant.id;
      }
      await enregistrerRegistreDossiers();
      await viderSauvegardes();
      location.reload();
    });
  }
  brancherMenuDossiers();

  (async () => {
    await detecterKit();
    appliquerProfilCE();
    $("bandeau-vitrine").hidden = kit.actif;
    if (kit.actif && kit.info && kit.info.dossier_synchronise) {
      const s = kit.info.dossier_synchronise;
      const a = $("alerte-synchro");
      a.hidden = false;
      a.append(
        el("strong", { texte: "Le kit est installé dans un dossier synchronisé avec " + s + "." }),
        " Les observations, y compris les noms et adresses avant traitement, sont alors copiées sur les serveurs de " + s +
          ", et la synchronisation bloque les enregistrements (erreur « 503 », modifications perdues). Quittez le kit, déplacez le dossier « " +
          (kit.info.dossier_kit || "du kit") + " » vers un dossier non synchronisé, par exemple C:\\Kit Campus IAles, puis relancez demarrer.bat."
      );
    }
    if (kit.actif) {
      try {
        diagnostic = await Stockage.lire("diagnostic.json");
      } catch (e) {
        diagnostic = null;
      }
      try {
        const j = await Stockage.lire("journal.log");
        if (j) lignesJournal = j.split("\n").filter(Boolean).slice(-3000);
        $("journal-anon").textContent = lignesJournal.slice(-200).join("\n");
      } catch (e) {
        /* journal absent */
      }
      try {
        dossier = await Stockage.lire(DOSSIER);
        if (dossier) {
          table = dossier.options && dossier.options.tableConservee ? null : new A.Correspondance({ compteur: dossier.compteur || 0 });
          if (dossier.mode) document.querySelectorAll("input[name=mode-traitement]").forEach((r) => (r.checked = r.value === dossier.mode));
        }
      } catch (e) {
        toast("Dossier de travail illisible : " + e.message);
      }
      for (const src of ["registre", "dossier"]) {
        try {
          const a = await Stockage.lire("analyses-" + src + ".json");
          if (a && IA()) IA().chargerAnalyses(src, a);
          const sy = await Stockage.lire("synthese-" + src + ".json").catch(() => null);
          if (sy && IA() && IA().chargerSynthese) IA().chargerSynthese(src, sy);
        } catch (e) {
          /* rien */
        }
      }
    }
    try {
      await chargerRegistreDossiers();
    } catch (e) {
      toast("Liste des dossiers illisible : " + e.message);
    }
    majAvertissementMode();
    afficherImport();
    rendreRapport();
    activerOnglet((location.hash || "#accueil").slice(1));
  })();


  /* =========================================================================
   * Mise à jour : comparaison avec la dernière version publiée
   * ========================================================================= */
  // Seule adresse Internet consultée par le kit lui-même (fichier public, aucune donnée envoyée).
  const URL_MANIFESTE = "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/manifeste.json";
  const CLE_MAJ = "iales.maj";
  const etatMaj = (() => {
    try {
      return Object.assign({ auto: true, date: null, publiee: null }, JSON.parse(localStorage.getItem(CLE_MAJ) || "{}"));
    } catch (e) {
      return { auto: true, date: null, publiee: null };
    }
  })();
  const sauverEtatMaj = () => {
    try {
      localStorage.setItem(CLE_MAJ, JSON.stringify(etatMaj));
    } catch (e) {
      /* stockage indisponible */
    }
  };
  function comparerVersions(a, b) {
    const pa = String(a).split(".").map((x) => parseInt(x, 10) || 0);
    const pb = String(b).split(".").map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  const versionInstallee = () => (window.VERSION_KIT || {}).numero || "0";

  function afficherMiseAJour() {
    const v = window.VERSION_KIT || { numero: "?", date: "" };
    $("maj-installee").textContent = v.numero + (v.date ? " (" + new Date(v.date).toLocaleDateString("fr-FR") + ")" : "");
    $("maj-auto").checked = etatMaj.auto;
    $("maj-date").textContent = etatMaj.date ? new Date(etatMaj.date).toLocaleString("fr-FR") : "jamais";
    const m = etatMaj.publiee;
    const dd = $("maj-publiee");
    const message = $("maj-message");
    const retard = m && comparerVersions(m.version, versionInstallee()) > 0;
    $("pastille-maj").hidden = !retard;
    $("maj-procedure").hidden = !(retard && kit.actif) || majEnCours;
    // Installation depuis l’application : kit Windows lancé par demarrer.bat (serveur Node.js ou PowerShell).
    const auto = kit.actif && kit.info && kit.info.plateforme === "win32";
    $("btn-installer-maj").hidden = !auto;
    // Bouton aussi en haut de la page, sous le message ; la procédure à la main n’apparaît que sans bouton ou après un échec.
    $("maj-installer-haut").hidden = !(retard && auto) || majEnCours;
    $("maj-a-la-main").hidden = auto && !majSecours;
    if (retard && kit.actif && !auto) $("maj-a-la-main").open = true;
    dd.className = m ? (retard ? "en-retard" : "a-jour") : "";
    dd.textContent = m ? m.version + (m.date ? " (" + new Date(m.date).toLocaleDateString("fr-FR") + ")" : "") : "non vérifiée";
    if (!kit.actif) {
      message.className = "encadre-conseil";
      message.textContent = "Vous utilisez la version en ligne : elle est toujours la dernière publiée. La mise à jour ne concerne que le kit installé sur un poste (dossier copié depuis la clé USB).";
    } else if (!m) {
      message.className = "encadre-conseil";
      message.textContent = "Cliquez sur « Vérifier maintenant » (connexion Internet nécessaire).";
    } else if (retard) {
      message.className = "encadre-alerte";
      message.textContent = auto
        ? "Une nouvelle version (" + m.version + ") est disponible : cliquez sur « Installer la mise à jour maintenant », juste en dessous."
        : "Une nouvelle version (" + m.version + ") est disponible. Suivez la procédure « Installer à la main » ci-dessous.";
    } else {
      message.className = "encadre-conseil";
      message.textContent = "✓ Votre kit est à jour : vous disposez de la dernière version publiée.";
    }
    const zone = $("maj-nouveautes");
    zone.hidden = !(retard && m.nouveautes);
    if (retard && m.nouveautes && window.Markdown) {
      zone.innerHTML = "";
      window.Markdown.rendre("### Nouveautés de la version " + m.version + "\n\n" + m.nouveautes, zone, {});
    }
  }

  async function verifierMiseAJour(manuel) {
    const bouton = $("btn-verifier-maj");
    bouton.disabled = true;
    try {
      const r = await fetch(URL_MANIFESTE + "?t=" + Date.now(), { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) throw new Error("réponse " + r.status);
      const m = await r.json();
      if (!m || typeof m.version !== "string" || !/^\d+(\.\d+){1,3}$/.test(m.version)) throw new Error("manifeste illisible");
      etatMaj.publiee = { version: m.version, date: m.date || "", nouveautes: typeof m.nouveautes === "string" ? m.nouveautes.slice(0, 8000) : "" };
      etatMaj.date = new Date().toISOString();
      sauverEtatMaj();
      const retard = comparerVersions(m.version, versionInstallee()) > 0;
      if (retard) journal("Mise à jour disponible : version " + m.version);
      if (manuel || retard) toast(retard ? "Nouvelle version " + m.version + " disponible — onglet « Mise à jour »." : "Votre kit est à jour.");
    } catch (e) {
      if (manuel) {
        const message = $("maj-message");
        message.className = "encadre-alerte";
        message.textContent = "Vérification impossible (" + e.message + "). Le poste est peut-être sans Internet : réessayez plus tard ou demandez le paquet de mise à jour au référent.";
        bouton.disabled = false;
        return;
      }
    }
    bouton.disabled = false;
    afficherMiseAJour();
  }
  $("btn-verifier-maj").addEventListener("click", () => verifierMiseAJour(true));

  /* Mise à jour lancée depuis l’application : le serveur ouvre la fenêtre « Mise à jour du kit »,
     qui arrête le kit, installe la nouvelle version dans un nouveau dossier puis la démarre.
     Cette page attend le retour du kit, puis se recharge sur la nouvelle version. */
  var majEnCours = false; // « var » : lu par afficherMiseAJour(), qui peut être appelée avant cette ligne
  var majSecours = false; // après un échec du bouton : la procédure à la main est proposée
  $("btn-installer-maj-haut").addEventListener("click", () => $("btn-installer-maj").click());
  function suiviMaj(texte, classe) {
    const s = $("maj-suivi");
    s.hidden = false;
    s.className = (classe || "encadre-conseil") + " maj-suivi";
    s.textContent = texte;
  }
  $("btn-installer-maj").addEventListener("click", async () => {
    const m = etatMaj.publiee;
    if (!m) return;
    const ok = await confirmer({
      titre: "Installer la version " + m.version,
      texte:
        "Le kit va s’arrêter quelques minutes. Une fenêtre « Mise à jour du kit » s’ouvre et montre l’avancement : " +
        "la version " + m.version + " est préparée dans un nouveau dossier, à côté de l’actuel ; vos données y sont copiées et " +
        "l’IA intégrée y est déplacée. La nouvelle version démarre ensuite toute seule et cette page se recharge. " +
        "L’ancien dossier n’est pas supprimé. Pensez à terminer une analyse en cours avant de continuer.",
      bouton: "Installer maintenant"
    });
    if (!ok) return;
    const bouton = $("btn-installer-maj");
    bouton.disabled = true;
    try {
      const r = await fetch("api/maj/installer", { method: "POST", headers: { "X-Kit": "1" } });
      const e = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(e.erreur || "réponse " + r.status);
    } catch (e) {
      bouton.disabled = false;
      suiviMaj("La mise à jour n’a pas pu être lancée (" + e.message + "). Utilisez la procédure « Installer à la main » ci-dessous.", "encadre-alerte");
      majSecours = true;
      $("maj-a-la-main").hidden = false;
      $("maj-a-la-main").open = true;
      return;
    }
    majEnCours = true;
    journal("Mise à jour vers la version " + m.version + " lancée depuis l’application.");
    $("maj-procedure").hidden = true;
    $("maj-installer-haut").hidden = true;
    suiviMaj("⏳ Mise à jour en cours. Suivez l’avancement dans la fenêtre « Mise à jour du kit » (barre des tâches). Ne fermez pas cette page : elle se rechargera sur la version " + m.version + ".");
    const debut = Date.now();
    let arrete = false;
    const attendre = async () => {
      let e = null;
      try {
        const r = await fetch("api/etat", { cache: "no-store" });
        if (r.ok) e = await r.json();
      } catch (err) {}
      if (!e) arrete = true;
      if (e && e.version && comparerVersions(e.version, versionInstallee()) > 0) {
        suiviMaj("✓ Version " + e.version + " installée et démarrée : rechargement…", "encadre-conseil");
        setTimeout(() => location.reload(), 1200);
        return;
      }
      if (e && arrete && Date.now() - debut > 20000) {
        // Le kit est revenu sans changer de version : la mise à jour a échoué et l’ancienne version a redémarré.
        majEnCours = false;
        majSecours = true;
        suiviMaj("La mise à jour n’a pas abouti : votre version " + versionInstallee() + " a redémarré, intacte. Le message d’erreur est affiché dans la fenêtre « Mise à jour du kit ».", "encadre-alerte");
        bouton.disabled = false;
        afficherMiseAJour();
        return;
      }
      if (Date.now() - debut > 30 * 60000) {
        suiviMaj("La nouvelle version tarde à démarrer. Regardez la fenêtre « Mise à jour du kit », puis ouvrez l’application par son icône « Observ’IA » du Bureau.", "encadre-alerte");
        return;
      }
      if (arrete) suiviMaj("⏳ Installation en cours (le kit est arrêté pendant l’opération). Suivez l’avancement dans la fenêtre « Mise à jour du kit ».");
      setTimeout(attendre, 3000);
    };
    setTimeout(attendre, 3000);
  });

  /* Raccourci « Observ’IA » sur le Bureau (créé au premier démarrage ; bouton pour le recréer). */
  async function etatRaccourci() {
    const zone = $("raccourci-bureau");
    if (!kit.actif || !kit.info || kit.info.plateforme !== "win32") { zone.hidden = true; return; }
    zone.hidden = false;
    try {
      const e = await (await fetch("api/raccourci", { cache: "no-store" })).json();
      if (e.possible === false) { zone.hidden = true; return; }
      $("raccourci-etat").textContent = e.existe && e.a_jour
        ? "✓ L’icône « Observ’IA » est sur votre Bureau : un double-clic ouvre directement l’application."
        : e.existe
          ? "L’icône du Bureau ouvre une autre version de l’application. Cliquez pour qu’elle ouvre celle-ci."
          : "Pas encore d’icône sur le Bureau : cliquez pour l’y mettre ; un double-clic ouvrira ensuite directement l’application.";
      $("btn-raccourci").textContent = e.existe ? (e.a_jour ? "Recréer l’icône du Bureau" : "Mettre l’icône du Bureau à jour") : "Mettre l’icône de l’application sur le Bureau";
    } catch (err) {
      $("raccourci-etat").textContent = "État du raccourci illisible.";
    }
  }
  $("btn-raccourci").addEventListener("click", async () => {
    const b = $("btn-raccourci");
    b.disabled = true;
    try {
      const r = await fetch("api/raccourci", { method: "POST", headers: { "X-Kit": "1" } });
      const e = await r.json();
      if (!r.ok || !e.ok) throw new Error(e.message || e.erreur || "réponse " + r.status);
      toast("Icône « Observ’IA » " + (e.message === "raccourci mis à jour" ? "mise à jour" : "ajoutée") + " sur le Bureau : un double-clic ouvre l’application.");
      journal("Raccourci du Bureau : " + e.message);
    } catch (err) {
      toast("Raccourci impossible : " + err.message);
    }
    b.disabled = false;
    etatRaccourci();
  });
  $("maj-auto").addEventListener("change", (ev) => {
    etatMaj.auto = ev.target.checked;
    sauverEtatMaj();
  });
  // Vérification automatique : au plus une fois par jour, uniquement dans le kit.
  setTimeout(() => {
    afficherMiseAJour();
    if (!kit.actif || !etatMaj.auto) return;
    if (etatMaj.date && Date.now() - new Date(etatMaj.date).getTime() < 24 * 3600 * 1000) return;
    verifierMiseAJour(false);
  }, 4000);

  /* Surveillance : si le kit est arrêté (fenêtre fermée, arreter.bat) alors que la page reste ouverte,
     on le signale clairement au lieu de laisser apparaître des erreurs d’IA incompréhensibles. */
  let kitArreteSignale = false;
  setInterval(async () => {
    if (!kit.actif || majEnCours) return;
    let vivant = false;
    try {
      vivant = (await fetch("api/etat", { cache: "no-store" })).ok;
    } catch (e) {
      vivant = false;
    }
    const b = $("badge-local");
    if (!vivant && !kitArreteSignale) {
      kitArreteSignale = true;
      b.textContent = "✗ Kit arrêté — relancez demarrer.bat";
      b.className = "badge badge-erreur";
      toast("Le kit a été arrêté. Fermez cet onglet et double-cliquez sur « demarrer.bat » pour le relancer.");
    } else if (vivant && kitArreteSignale) {
      kitArreteSignale = false;
      majBadgeLocal();
    }
  }, 20000);

  document.addEventListener("analyse:etat", () => {
    // Premier lancement : modèle adapté à l’ordinateur (diagnostic), sauf choix manuel du CE.
    const rec = recommander(diagnostic);
    if (rec && IA() && IA().appliquerRecommandation(rec.modele)) journal("Modèle choisi selon le diagnostic : " + rec.modele);
    majEtat();
    majIndicateurLocal();
  });
})();
