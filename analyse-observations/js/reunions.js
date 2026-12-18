"use strict";
/* =========================================================================
 * Réunions publiques : enregistrement audio, transcription LOCALE, découpage
 * en interventions, versement au dossier pour anonymisation.
 *
 * Règles :
 *  - le son ne quitte jamais ce poste : il reste en mémoire, puis est enregistré
 *    par le commissaire enquêteur dans un dossier de son choix ;
 *  - la transcription n'utilise qu'un moteur installé sur ce poste (localhost) :
 *    toute autre adresse est refusée, même si une IA externe est autorisée ;
 *  - les interventions versées au dossier passent par l'anonymisation ou la
 *    pseudonymisation, comme les observations écrites.
 * ========================================================================= */
(function () {
  const $ = (id) => document.getElementById(id);
  const K = () => window.Kit;
  const FICHIER = "reunions.json";
  let DUREE_PARTIE = 300; // secondes : le son est transcrit par parties de 5 minutes (modifiable pour les tests)
  const TAUX = 16000; // fréquence attendue par Whisper
  const ANNONCE =
    "Cette réunion est enregistrée (son uniquement) dans le seul but d’établir un compte rendu fidèle. " +
    "L’enregistrement ne sera pas diffusé ni mis en ligne. Il sera remis à l’autorité organisatrice avec mon rapport, " +
    "qui en décidera la conservation. Vous n’êtes pas tenus de vous présenter avant de prendre la parole. " +
    "Pour toute question sur vos données : [contact de l’autorité organisatrice / DPO].";
  const ROLES = [
    { id: "public", libelle: "Public" },
    { id: "mo", libelle: "Maître d’ouvrage" },
    { id: "ce", libelle: "Commissaire enquêteur" },
    { id: "autre", libelle: "Autre (élu, service…)" }
  ];
  // Phrases que Whisper « invente » sur les silences ou la musique.
  const HALLUCINATIONS = /^(sous-titr(es|age)|merci d['’]avoir regardé|abonnez-vous|amara\.org|\.\.\.$)/i;

  let etat = { reunions: [], courante: null };
  let charge = false;
  let minuterieSauvegarde = null;
  // Son de la réunion courante : en mémoire uniquement.
  const son = { complet: null, parties: [], nom: "", sauve: true };
  let enreg = null;
  let transcriptionEnCours = null;

  /* ---------- Outils ---------- */
  const deuxChiffres = (n) => String(n).padStart(2, "0");
  function horodatage(s) {
    s = Math.max(0, Math.round(s || 0));
    return deuxChiffres(Math.floor(s / 3600)) + ":" + deuxChiffres(Math.floor((s % 3600) / 60)) + ":" + deuxChiffres(s % 60);
  }
  function dateLisible(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
  }
  function estAdresseLocale(u) {
    try {
      const url = new URL(u);
      const h = url.hostname.replace(/^\[|\]$/g, "");
      return /^https?:$/.test(url.protocol) && (h === "localhost" || h === "127.0.0.1" || h === "::1");
    } catch (e) {
      return false;
    }
  }
  function courante() {
    return etat.reunions.find((r) => r.id === etat.courante) || null;
  }
  function nouvelleReunion() {
    const r = {
      id: "r" + Date.now().toString(36),
      date: new Date().toISOString().slice(0, 10),
      heure: "",
      lieu: "",
      participants: "",
      annonce: ANNONCE,
      annonceLue: false,
      duree: 0,
      segments: [],
      texte: "",
      progression: null,
      interventions: [],
      versees: [],
      compteRendu: ""
    };
    etat.reunions.push(r);
    etat.courante = r.id;
    return r;
  }
  function sauver() {
    clearTimeout(minuterieSauvegarde);
    minuterieSauvegarde = setTimeout(() => {
      K()
        .Stockage.ecrire(FICHIER, etat)
        .catch((e) => K().toast("Réunions : " + e.message));
    }, 400);
  }
  function etatSon(texte, classe) {
    $("reu-etat-son").textContent = texte;
    $("reu-etat-son").className = "retour " + (classe || "");
  }
  function etatTranscription(texte, classe) {
    $("reu-etat-transcription").textContent = texte;
    $("reu-etat-transcription").className = "retour " + (classe || "");
  }

  /* ---------- Fiche de la réunion ---------- */
  function remplirChoix() {
    const s = $("reu-choix");
    s.textContent = "";
    for (const r of etat.reunions) {
      const o = document.createElement("option");
      o.value = r.id;
      o.textContent = (dateLisible(r.date) || "Date à préciser") + (r.lieu ? " — " + r.lieu : "") + (r.versees.length ? " (versée au dossier)" : "");
      s.appendChild(o);
    }
    s.value = etat.courante;
  }
  function remplirFiche() {
    const r = courante();
    $("reu-date").value = r.date || "";
    $("reu-heure").value = r.heure || "";
    $("reu-lieu").value = r.lieu || "";
    $("reu-participants").value = r.participants || "";
    $("reu-annonce").value = r.annonce || "";
    $("reu-annonce-lue").checked = Boolean(r.annonceLue);
    $("reu-texte").value = r.texte || "";
    $("reu-cr").value = r.compteRendu || "";
    etatCR("");
    rendreInterventions();
    if (r.progression && r.progression.fait < r.progression.total)
      etatTranscription("Transcription interrompue à " + r.progression.fait + " / " + r.progression.total + " parties : rouvrez le même son et relancez, elle reprendra là.", "retour-erreur");
    else etatTranscription(r.segments.length ? "Transcription disponible (" + r.segments.length + " segments)." : "");
  }
  const CHAMPS = { "reu-date": "date", "reu-heure": "heure", "reu-lieu": "lieu", "reu-participants": "participants", "reu-annonce": "annonce" };
  for (const [id, cle] of Object.entries(CHAMPS)) {
    $(id).addEventListener("input", () => {
      courante()[cle] = $(id).value;
      sauver();
      if (cle === "date" || cle === "lieu") remplirChoix();
    });
  }
  $("reu-annonce-lue").addEventListener("change", () => {
    courante().annonceLue = $("reu-annonce-lue").checked;
    sauver();
  });
  $("reu-texte").addEventListener("input", () => {
    courante().texte = $("reu-texte").value;
    sauver();
  });
  $("reu-choix").addEventListener("change", async () => {
    if (!(await quitterSon())) {
      $("reu-choix").value = etat.courante;
      return;
    }
    etat.courante = $("reu-choix").value;
    sauver();
    remplirFiche();
    majBoutons();
  });
  $("reu-nouvelle").addEventListener("click", async () => {
    if (!(await quitterSon())) return;
    nouvelleReunion();
    sauver();
    remplirChoix();
    remplirFiche();
    majBoutons();
  });
  $("reu-supprimer").addEventListener("click", async () => {
    if (enreg) return K().toast("Arrêtez d’abord l’enregistrement");
    const ok = await K().confirmer({
      titre: "Supprimer cette réunion",
      texte:
        "La fiche, la transcription et le découpage de cette réunion seront supprimés du kit. Le fichier audio que vous avez enregistré sur le poste n’est pas touché, " +
        "et les interventions déjà versées restent dans le dossier. Rappel : l’enregistrement est une archive publique, ne le détruisez pas sans l’accord de l’autorité organisatrice.",
      bouton: "Supprimer"
    });
    if (!ok) return;
    etat.reunions = etat.reunions.filter((r) => r.id !== etat.courante);
    if (!etat.reunions.length) nouvelleReunion();
    etat.courante = etat.reunions[etat.reunions.length - 1].id;
    oublierSon();
    sauver();
    remplirChoix();
    remplirFiche();
    majBoutons();
  });

  /* ---------- Son en mémoire ---------- */
  function oublierSon() {
    if ($("reu-lecteur").src) URL.revokeObjectURL($("reu-lecteur").src);
    $("reu-lecteur").removeAttribute("src");
    son.complet = null;
    son.parties = [];
    son.nom = "";
    son.sauve = true;
    $("reu-lecteur-bloc").hidden = true;
    etatSon("");
  }
  async function quitterSon() {
    if (enreg) {
      K().toast("Arrêtez d’abord l’enregistrement");
      return false;
    }
    if (son.complet && !son.sauve) {
      const ok = await K().confirmer({
        titre: "Enregistrement non sauvegardé",
        texte: "Le son de cette réunion n’a pas été enregistré sur le poste : il sera perdu. Continuer quand même ?",
        bouton: "Continuer sans l’enregistrer"
      });
      if (!ok) return false;
    }
    oublierSon();
    return true;
  }
  function presenterSon(blob, nom, sauve) {
    if ($("reu-lecteur").src) URL.revokeObjectURL($("reu-lecteur").src);
    son.complet = blob;
    son.nom = nom;
    son.sauve = sauve;
    $("reu-lecteur").src = URL.createObjectURL(blob);
    $("reu-lecteur-bloc").hidden = false;
    majBoutons();
  }
  function nomFichierSon(ext) {
    const r = courante();
    const lieu = (r.lieu || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    return "reunion-publique-" + (r.date || "sans-date") + (lieu ? "-" + lieu : "") + "." + ext;
  }
  $("reu-sauver-audio").addEventListener("click", async () => {
    if (!son.complet) return;
    const ext = /ogg/.test(son.complet.type) ? "ogg" : /webm/.test(son.complet.type) ? "webm" : (son.nom.split(".").pop() || "webm");
    const nom = son.nom || nomFichierSon(ext);
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: nom });
        const w = await h.createWritable();
        await w.write(son.complet);
        await w.close();
        son.sauve = true;
        etatSon("✓ Fichier audio enregistré sur ce poste (« " + h.name + " »). Conservez-le en lieu sûr et remettez-le à l’autorité organisatrice avec le rapport.", "retour-ok");
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    K().telecharger(nom, son.complet);
    son.sauve = true;
    etatSon("✓ Fichier audio enregistré dans votre dossier « Téléchargements » (« " + nom + " »). Déplacez-le en lieu sûr.", "retour-ok");
  });
  $("reu-ouvrir").addEventListener("click", () => $("reu-fichier").click());
  $("reu-fichier").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f || !(await quitterSon())) return;
    presenterSon(f, f.name, true);
    etatSon("Fichier ouvert : « " + f.name + " » (" + (f.size / 1048576).toFixed(1) + " Mo). Il reste sur ce poste.", "retour-ok");
  });

  /* ---------- Enregistrement ---------- */
  function ecoule() {
    if (!enreg) return 0;
    return enreg.cumul + (enreg.enPause ? 0 : (performance.now() - enreg.depart) / 1000);
  }
  function typeAudio() {
    const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"];
    return types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
  }
  function demarrerPartie() {
    const debut = ecoule();
    const opts = enreg.type ? { mimeType: enreg.type, audioBitsPerSecond: 32000 } : {};
    const rec = new MediaRecorder(enreg.flux, opts);
    const morceaux = [];
    rec.ondataavailable = (e) => e.data && e.data.size && morceaux.push(e.data);
    const fini = new Promise((ok) => (rec.onstop = ok)).then(() => {
      if (morceaux.length) son.parties.push({ blob: new Blob(morceaux, { type: rec.mimeType || enreg.type }), debut });
    });
    rec.start();
    enreg.partiel = rec;
    enreg.partieDebut = debut;
    enreg.finsParties.push(fini);
  }
  function avantDeQuitter(ev) {
    ev.preventDefault();
    ev.returnValue = "";
  }
  function surveillerNiveau() {
    if (!enreg || !enreg.analyseur) return;
    const t = new Float32Array(enreg.analyseur.fftSize);
    enreg.analyseur.getFloatTimeDomainData(t);
    let s = 0;
    for (const x of t) s += x * x;
    const niveau = Math.min(1, Math.sqrt(s / t.length) * 4);
    $("reu-niveau").style.width = (enreg.enPause ? 0 : Math.round(niveau * 100)) + "%";
    enreg.cadre = requestAnimationFrame(surveillerNiveau);
  }
  $("reu-demarrer").addEventListener("click", async () => {
    if (!K().estLocal()) return K().toast("L’enregistrement n’est disponible que dans le kit local (sur votre ordinateur).");
    if (!navigator.mediaDevices || !window.MediaRecorder) return K().toast("Ce navigateur ne permet pas d’enregistrer : utilisez Edge, Chrome ou Firefox récents.");
    const r = courante();
    if (!r.annonceLue) {
      const ok = await K().confirmer({
        titre: "Annonce d’enregistrement",
        texte: "Avez-vous lu l’annonce au public (enregistrement du son, finalité, non-diffusion, possibilité de ne pas se présenter) ?",
        bouton: "Oui, l’annonce est lue : démarrer"
      });
      if (!ok) return;
      r.annonceLue = true;
      $("reu-annonce-lue").checked = true;
      sauver();
    }
    if (!(await quitterSon())) return;
    let flux;
    try {
      flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      return etatSon("Micro inaccessible : " + (e.name === "NotAllowedError" ? "autorisez le micro pour cette page (icône à gauche de l’adresse)." : e.message), "retour-erreur");
    }
    const type = typeAudio();
    enreg = { flux, type, cumul: 0, depart: performance.now(), enPause: false, finsParties: [], morceaux: [] };
    enreg.continu = new MediaRecorder(flux, type ? { mimeType: type, audioBitsPerSecond: 48000 } : {});
    enreg.continu.ondataavailable = (e) => e.data && e.data.size && enreg.morceaux.push(e.data);
    enreg.finContinu = new Promise((ok) => (enreg.continu.onstop = ok));
    enreg.continu.start(10000);
    demarrerPartie();
    try {
      enreg.ctx = new AudioContext();
      enreg.analyseur = enreg.ctx.createAnalyser();
      enreg.analyseur.fftSize = 1024;
      enreg.ctx.createMediaStreamSource(flux).connect(enreg.analyseur);
      surveillerNiveau();
    } catch (e) {
      /* indicateur de niveau facultatif */
    }
    try {
      if (navigator.wakeLock) enreg.veille = await navigator.wakeLock.request("screen");
    } catch (e) {
      /* mise en veille non bloquée : sans importance */
    }
    enreg.minuteur = setInterval(() => {
      $("reu-compteur").textContent = horodatage(ecoule());
      if (!enreg.enPause && ecoule() - enreg.partieDebut >= DUREE_PARTIE) {
        const ancien = enreg.partiel;
        demarrerPartie();
        ancien.stop();
      }
    }, 500);
    window.addEventListener("beforeunload", avantDeQuitter);
    $("onglet-reunions").classList.add("enregistre");
    etatSon("● Enregistrement en cours. Vous pouvez changer d’onglet : l’enregistrement continue. N’oubliez pas d’annoncer la fin.", "retour-ok");
    majBoutons();
  });
  $("reu-pause").addEventListener("click", () => {
    if (!enreg) return;
    if (enreg.enPause) {
      enreg.continu.resume();
      enreg.partiel.resume();
      enreg.depart = performance.now();
      enreg.enPause = false;
      etatSon("● Enregistrement repris.", "retour-ok");
    } else {
      enreg.continu.pause();
      enreg.partiel.pause();
      enreg.cumul = ecoule();
      enreg.enPause = true;
      etatSon("❚❚ Enregistrement en pause (la pause n’est pas enregistrée).");
    }
    majBoutons();
  });
  $("reu-arreter").addEventListener("click", async () => {
    if (!enreg) return;
    const e = enreg;
    const duree = ecoule();
    clearInterval(e.minuteur);
    cancelAnimationFrame(e.cadre);
    if (e.enPause) {
      e.continu.resume();
      e.partiel.resume();
    }
    e.continu.stop();
    e.partiel.stop();
    await Promise.all([e.finContinu].concat(e.finsParties));
    e.flux.getTracks().forEach((t) => t.stop());
    if (e.ctx) e.ctx.close().catch(() => {});
    if (e.veille) e.veille.release().catch(() => {});
    window.removeEventListener("beforeunload", avantDeQuitter);
    $("onglet-reunions").classList.remove("enregistre");
    $("reu-niveau").style.width = "0";
    enreg = null;
    son.parties.sort((a, b) => a.debut - b.debut);
    const parties = son.parties;
    const blob = new Blob(e.morceaux, { type: e.continu.mimeType || e.type || "audio/webm" });
    presenterSon(blob, "", false);
    son.parties = parties;
    const r = courante();
    r.duree = Math.round(duree);
    r.progression = null;
    sauver();
    etatSon("■ Enregistrement terminé (" + horodatage(duree) + "). Enregistrez maintenant le fichier audio sur ce poste : il n’est pour l’instant qu’en mémoire.", "retour-erreur");
    majBoutons();
  });

  /* ---------- Transcription locale ---------- */
  const CLE_MOTEUR = "iales.transcription";
  function lireMoteur() {
    let c = {};
    try {
      c = JSON.parse(localStorage.getItem(CLE_MOTEUR) || "{}");
    } catch (e) {
      c = {};
    }
    return { type: c.type || "whispercpp", url: c.url || "http://127.0.0.1:8910", modele: c.modele || "" };
  }
  function ecrireMoteur() {
    const c = { type: $("reu-moteur-type").value, url: $("reu-moteur-url").value.trim(), modele: $("reu-moteur-modele").value.trim() };
    try {
      localStorage.setItem(CLE_MOTEUR, JSON.stringify(c));
    } catch (e) {
      /* réglage non conservé */
    }
    return c;
  }
  ["reu-moteur-type", "reu-moteur-url", "reu-moteur-modele"].forEach((id) => $(id).addEventListener("change", ecrireMoteur));
  function base(c) {
    let u = c.url.replace(/\/+$/, "");
    if (c.type === "openai") u = u.replace(/\/v1$/, "");
    return u;
  }
  function verifierMoteur(c) {
    if (!estAdresseLocale(c.url)) throw new Error("adresse refusée : le moteur de transcription doit être sur ce poste (http://127.0.0.1:… ou http://localhost:…). Le son ne doit jamais partir en ligne.");
  }
  $("reu-moteur-tester").addEventListener("click", async () => {
    const c = ecrireMoteur();
    try {
      verifierMoteur(c);
      const r = await fetch(base(c) + (c.type === "openai" ? "/v1/models" : "/"), { cache: "no-store" });
      if (!r.ok) throw new Error("réponse " + r.status);
      etatTranscription("✓ Moteur de transcription joignable à " + base(c) + ".", "retour-ok");
    } catch (e) {
      etatTranscription("✗ Moteur injoignable (" + e.message + "). Installez ou démarrez la transcription avec le bouton ci-dessus (ou voir le guide d’usage, « Réunions publiques »).", "retour-erreur");
    }
  });

  async function decoder(blob) {
    const ctx = new AudioContext({ sampleRate: TAUX });
    try {
      const b = await ctx.decodeAudioData(await blob.arrayBuffer());
      const mono = new Float32Array(b.length);
      for (let c = 0; c < b.numberOfChannels; c++) {
        const d = b.getChannelData(c);
        for (let i = 0; i < d.length; i++) mono[i] += d[i] / b.numberOfChannels;
      }
      return mono;
    } finally {
      ctx.close().catch(() => {});
    }
  }
  function enWav(pcm) {
    const buf = new ArrayBuffer(44 + pcm.length * 2);
    const v = new DataView(buf);
    const ecrire = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    ecrire(0, "RIFF");
    v.setUint32(4, 36 + pcm.length * 2, true);
    ecrire(8, "WAVE");
    ecrire(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, TAUX, true);
    v.setUint32(28, TAUX * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    ecrire(36, "data");
    v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) {
      const s = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }
  function silencieux(pcm) {
    let s = 0;
    for (let i = 0; i < pcm.length; i += 16) s += pcm[i] * pcm[i];
    return Math.sqrt(s / Math.max(1, pcm.length / 16)) < 0.002;
  }
  /** Nombre d’échantillons de silence en tête de partie (moins 0,3 s de marge) : Whisper saute parfois
   *  toute la première prise de parole quand le son commence par plusieurs secondes de silence. */
  function silenceDeTete(pcm) {
    const fen = Math.round(TAUX * 0.05);
    for (let i = 0; i + fen <= pcm.length; i += fen) {
      let s = 0;
      for (let j = i; j < i + fen; j += 4) s += pcm[j] * pcm[j];
      if (Math.sqrt(s / (fen / 4)) >= 0.01) return Math.max(0, i - Math.round(TAUX * 0.3));
    }
    return 0;
  }
  async function envoyer(c, wav, signal) {
    const fd = new FormData();
    fd.append("file", wav, "partie.wav");
    fd.append("language", "fr");
    fd.append("response_format", "verbose_json");
    fd.append("temperature", "0");
    let url = base(c) + "/inference";
    if (c.type === "openai") {
      fd.append("model", c.modele || "Systran/faster-whisper-large-v3");
      url = base(c) + "/v1/audio/transcriptions";
    }
    const r = await fetch(url, { method: "POST", body: fd, signal });
    if (!r.ok) throw new Error("le moteur a répondu " + r.status);
    const d = await r.json();
    const segs = Array.isArray(d.segments) && d.segments.length
      ? d.segments.map((s) => {
          const brut = String(s.text || "");
          // Segment commencé au milieu d’un mot (pas d’espace initial) : il est recollé au précédent.
          const seg = { debut: Number(s.start) || 0, fin: Number(s.end) || 0, texte: brut.trim() };
          if (c.type === "whispercpp" && brut && !/^\s/.test(brut)) seg.colle = true;
          return seg;
        })
      : [{ debut: 0, fin: 0, texte: String(d.text || "").trim() }];
    return segs.filter((s) => s.texte && !HALLUCINATIONS.test(s.texte));
  }
  /** Texte de travail : un paragraphe par prise de parole présumée.
   *  Coupure : silence d’au moins 0,8 s après une fin de phrase, silence d’au moins 1,5 s,
   *  ou paragraphe déjà long (1 min 30 en fin de phrase, 2 min 30 au plus). */
  const FIN_PHRASE = /[.?!…]["»)\]]?\s*$/;
  function texteDepuisSegments(segs) {
    const paras = [];
    let cour = null;
    let fin = -1;
    let precedent = "";
    for (const s of segs) {
      const pause = s.debut - fin;
      const phrase = FIN_PHRASE.test(precedent);
      const duree = cour ? s.debut - cour.debut : 0;
      const couper = !cour || (!s.colle && (pause >= 1.5 || (pause >= 0.8 && phrase) || (duree >= 90 && phrase) || duree >= 150));
      if (couper) {
        cour = { debut: s.debut, mots: [] };
        paras.push(cour);
      }
      if (s.colle && cour.mots.length) cour.mots[cour.mots.length - 1] += s.texte;
      else cour.mots.push(s.texte);
      fin = s.fin || s.debut;
      precedent = s.texte;
    }
    return paras.map((p) => "[" + horodatage(p.debut) + "] " + p.mots.join(" ")).join("\n\n");
  }
  /** Parties à transcrire : celles de l'enregistrement, ou le fichier ouvert découpé en tranches de 5 minutes. */
  async function* parties() {
    if (son.parties.length) {
      for (const p of son.parties) yield { charger: () => decoder(p.blob), debut: p.debut };
      return;
    }
    const pcm = await decoder(son.complet);
    const n = DUREE_PARTIE * TAUX;
    for (let i = 0; i < pcm.length; i += n) yield { charger: async () => pcm.subarray(i, i + n), debut: i / TAUX };
  }
  async function nombreParties() {
    if (son.parties.length) return son.parties.length;
    return null; // connu après décodage
  }
  $("reu-transcrire").addEventListener("click", async () => {
    const r = courante();
    if (!son.complet) return K().toast("Enregistrez la réunion ou ouvrez un fichier audio d’abord");
    const c = ecrireMoteur();
    try {
      verifierMoteur(c);
    } catch (e) {
      return etatTranscription("✗ " + e.message, "retour-erreur");
    }
    const cle = (son.nom || "enregistrement") + ":" + son.complet.size;
    const reprise = r.progression && r.progression.cle === cle && r.progression.fait < r.progression.total ? r.progression.fait : 0;
    if (!reprise && r.texte.trim()) {
      const ok = await K().confirmer({ titre: "Remplacer la transcription", texte: "Une transcription existe déjà pour cette réunion (avec vos corrections éventuelles). La remplacer ?", bouton: "Remplacer" });
      if (!ok) return;
    }
    if (!reprise) r.segments = [];
    const ctrl = new AbortController();
    transcriptionEnCours = ctrl;
    majBoutons();
    $("reu-jauge-bloc").hidden = false;
    $("reu-texte").readOnly = true;
    etatTranscription(son.parties.length ? "Transcription en cours…" : "Lecture du fichier audio…");
    let k = 0;
    let dureeSon = 0;
    try {
      const total0 = await nombreParties();
      const liste = [];
      for await (const p of parties()) liste.push(p);
      const total = total0 || liste.length;
      r.progression = { cle, fait: reprise, total };
      for (k = reprise; k < liste.length; k++) {
        if (ctrl.signal.aborted) break;
        etatTranscription("Transcription sur ce poste : partie " + (k + 1) + " / " + total + "…");
        $("reu-jauge").style.width = Math.round((k / total) * 100) + "%";
        const pcm = await liste[k].charger();
        dureeSon = Math.max(dureeSon, liste[k].debut + pcm.length / TAUX);
        if (!silencieux(pcm)) {
          const tete = silenceDeTete(pcm);
          const decalage = liste[k].debut + tete / TAUX;
          const segs = await envoyer(c, enWav(tete ? pcm.subarray(tete) : pcm), ctrl.signal);
          for (const s of segs) r.segments.push(Object.assign({}, s, { debut: s.debut + decalage, fin: s.fin + decalage }));
        }
        r.progression.fait = k + 1;
        r.texte = texteDepuisSegments(r.segments);
        $("reu-texte").value = r.texte;
        sauver();
      }
      $("reu-jauge").style.width = "100%";
      if (r.progression.fait >= total) etatTranscription("✓ Transcription terminée (" + horodatage(r.duree || dureeSon || liste.length * DUREE_PARTIE) + " de son). Relisez-la, corrigez-la, puis découpez-la en interventions (étape 4).", "retour-ok");
      else etatTranscription("Transcription interrompue à " + r.progression.fait + " / " + total + " parties. Relancez pour reprendre.", "retour-erreur");
    } catch (e) {
      if (e.name === "AbortError") etatTranscription("Transcription interrompue. Relancez pour reprendre.", "retour-erreur");
      else if (e instanceof TypeError) etatTranscription("✗ Moteur de transcription injoignable à " + base(c) + ". Installez ou démarrez la transcription avec le bouton en haut de cette étape, puis relancez : la transcription reprendra là où elle s’est arrêtée.", "retour-erreur");
      else if (/decode|EncodingError/i.test(e.name + e.message)) etatTranscription("✗ Fichier audio illisible ou trop long pour être lu en une fois. Découpez-le en parties d’une heure (par exemple avec Audacity) ou importez une transcription.", "retour-erreur");
      else etatTranscription("✗ Transcription impossible : " + e.message, "retour-erreur");
    } finally {
      transcriptionEnCours = null;
      $("reu-texte").readOnly = false;
      sauver();
      majBoutons();
    }
  });
  $("reu-transcrire-stop").addEventListener("click", () => transcriptionEnCours && transcriptionEnCours.abort());

  /* ---------- Import d'une transcription faite ailleurs (sur ce poste) ---------- */
  function lireSousTitres(t) {
    const segs = [];
    const re = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})[^\n]*\n([\s\S]*?)(?=\n\s*\n|$)/g;
    let m;
    while ((m = re.exec(t))) {
      const sec = (h, mi, s, ms) => +h * 3600 + +mi * 60 + +s + +ms / 1000;
      const texte = m[9].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (texte) segs.push({ debut: sec(m[1], m[2], m[3], m[4]), fin: sec(m[5], m[6], m[7], m[8]), texte });
    }
    return segs;
  }
  $("reu-importer-texte").addEventListener("click", () => $("reu-fichier-texte").click());
  $("reu-fichier-texte").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    const r = courante();
    if (r.texte.trim()) {
      const ok = await K().confirmer({ titre: "Remplacer la transcription", texte: "Une transcription existe déjà pour cette réunion. La remplacer par « " + f.name + " » ?", bouton: "Remplacer" });
      if (!ok) return;
    }
    const t = (await f.text()).replace(/\r\n?/g, "\n");
    const segs = /-->/.test(t) ? lireSousTitres(t) : [];
    r.segments = segs;
    r.progression = null;
    r.texte = segs.length ? texteDepuisSegments(segs) : t.trim();
    $("reu-texte").value = r.texte;
    sauver();
    etatTranscription("✓ Transcription importée (« " + f.name + " »). Relisez-la, puis découpez-la en interventions.", "retour-ok");
    majBoutons();
  });

  /* ---------- Interventions ---------- */
  function decouper(texte) {
    return texte
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const m = /^\[(\d{1,2}):(\d{2}):(\d{2})\]\s*/.exec(p);
        const corps = m ? p.slice(m[0].length) : p;
        const role = /^(MO|maître d['’]ouvrage)\s*[:—-]/i.test(corps) ? "mo" : /^(CE|commissaire)\s*[:—-]/i.test(corps) ? "ce" : "public";
        return {
          debut: m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null,
          texte: corps.replace(/^(MO|CE|maître d['’]ouvrage|commissaire enquêteur|public)\s*[:—-]\s*/i, ""),
          role,
          auteur: "",
          verser: role === "public" && corps.length >= 40
        };
      });
  }
  const sansHorodatage = (x) => String(x || "").replace(/\[\d{1,2}:\d{2}:\d{2}\]/g, "").replace(/\s+/g, "");
  function etatDecoupage(t, c) {
    $("reu-decoupage-etat").textContent = t || "";
    $("reu-decoupage-etat").className = "retour " + (c || "");
  }
  $("reu-decouper").addEventListener("click", async () => {
    const r = courante();
    if (!r.texte.trim()) return K().toast("Pas encore de transcription (étape 3)");
    // Transcription d’un seul tenant mais horodatée mot à mot : les paragraphes sont recalculés aux pauses.
    if (!/\n\s*\n/.test(r.texte) && (r.segments || []).length > 1) {
      const recalcule = texteDepuisSegments(r.segments);
      if (/\n\s*\n/.test(recalcule)) {
        let ok = sansHorodatage(recalcule) === sansHorodatage(r.texte);
        if (!ok)
          ok = await K().confirmer({
            titre: "Recalculer les paragraphes",
            texte: "La transcription est d’un seul tenant. Observ’IA peut la recouper aux pauses de l’enregistrement, mais vos corrections du texte seraient perdues. Recalculer quand même ? (Sinon, ajoutez vous-même les coupures avec « ✂ Couper ici ».)",
            bouton: "Recalculer"
          });
        if (ok) {
          r.texte = recalcule;
          $("reu-texte").value = r.texte;
        }
      }
    }
    if (r.interventions.length) {
      const ok = await K().confirmer({ titre: "Refaire le découpage", texte: "Le découpage actuel (rôles, noms, cases cochées) sera remplacé.", bouton: "Refaire" });
      if (!ok) return;
    }
    r.interventions = decouper(r.texte);
    sauver();
    rendreInterventions();
    const n = r.interventions.length;
    if (n > 1) etatDecoupage("✓ " + n + " interventions trouvées. Vérifiez qui parle dans chacune (ou « ✦ Proposer qui parle »), puis versez celles du public.", "retour-ok");
    else
      etatDecoupage("Une seule intervention : la transcription ne contient aucune coupure. Placez le curseur à chaque changement d’orateur dans la transcription, cliquez sur « ✂ Couper ici », puis découpez de nouveau.", "retour-attention");
  });
  /* Coupure manuelle au curseur (au début du mot en cours). */
  $("reu-couper").addEventListener("click", () => {
    const ta = $("reu-texte");
    const r = courante();
    if (!r || !ta.value.trim()) return K().toast("Pas encore de transcription");
    let pos = ta.selectionStart;
    if (pos == null || pos <= 0 || pos >= ta.value.length) return K().toast("Placez d’abord le curseur dans la transcription, là où quelqu’un d’autre prend la parole");
    while (pos > 0 && !/\s/.test(ta.value[pos - 1])) pos--;
    const avant = ta.value.slice(0, pos).replace(/\s+$/, "");
    const apres = ta.value.slice(pos).replace(/^\s+/, "");
    if (!avant || !apres) return K().toast("Placez le curseur à l’intérieur du texte");
    ta.value = avant + "\n\n" + apres;
    r.texte = ta.value;
    sauver();
    ta.focus();
    ta.setSelectionRange(avant.length + 2, avant.length + 2);
    etatDecoupage("Coupure ajoutée. " + (r.interventions.length ? "Cliquez sur « Découper » pour mettre à jour la liste des interventions." : "Ajoutez les autres, puis cliquez sur « Découper »."), "");
  });

  /* ---------- Qui parle ? Proposition de l’IA locale, à vérifier ---------- */
  const CONSIGNE_ROLES =
    "Tu aides un commissaire enquêteur à relire la transcription d'une réunion publique d'enquête publique. " +
    "Pour chaque intervention numérotée, indique qui parle le plus probablement : " +
    '"public" (habitant, association, riverain : questions, avis, inquiétudes, « Monsieur le commissaire »), ' +
    '"mo" (maître d\'ouvrage, porteur du projet, bureau d\'études : « notre projet », « nous avons prévu », réponses techniques), ' +
    '"ce" (commissaire enquêteur : ouverture, règles de la réunion, « je donne la parole », registre, permanences, clôture), ' +
    '"autre" (élu ou service de l\'État qui s\'exprime en tant que tel). En cas de doute entre public et autre, choisis public. ' +
    'Indique aussi "nom" : le nom que la personne qui parle donne D\'ELLE-MÊME dans cette intervention (« je m\'appelle Jean Martin », « Jean Martin, habitant de… », « pour l\'association X, Marie Durand »), ' +
    'avec l\'association ou l\'organisme qu\'elle représente s\'il est précisé (« Marie Durand, association X ») — rien d\'autre : ni adresse, ni lieu d\'habitation, ni qualité ; chaîne vide si elle ne se présente pas. Ne mets JAMAIS le nom d\'une personne dont on parle ou à qui on s\'adresse. ' +
    'Réponds UNIQUEMENT par un objet JSON : {"roles":[{"n":1,"role":"public","nom":"","indice":"quelques mots qui justifient"}]}';
  var rolesEnCours = null; // var : lue par majBoutons() avant cette ligne
  $("reu-roles").addEventListener("click", async () => {
    if (rolesEnCours) return rolesEnCours.abort();
    const r = courante();
    if (!r || !r.interventions.length) return K().toast("Découpez d’abord la transcription");
    const IA = window.AnalyseIA;
    if (!IA || !IA.ollamaPret || !IA.ollamaPret()) return etatDecoupage("L’IA locale n’est pas prête : vérifiez « Votre IA locale » sur l’Accueil.", "retour-erreur");
    const cibles = r.interventions.map((it, i) => ({ it, i })).filter((x) => !x.it.roleManuel);
    if (!cibles.length) return etatDecoupage("Vous avez déjà indiqué qui parle dans chaque intervention.", "");
    rolesEnCours = new AbortController();
    $("reu-roles").textContent = "Interrompre";
    const PAQUET = 8;
    let faites = 0;
    let noms = 0;
    try {
      for (let k = 0; k < cibles.length; k += PAQUET) {
        const lot = cibles.slice(k, k + PAQUET);
        etatDecoupage("L’IA locale lit les interventions " + (k + 1) + " à " + (k + lot.length) + " sur " + cibles.length + "… (tout reste sur ce poste)");
        // Contexte : l’intervention qui précède le paquet aide à repérer une réponse.
        const lignes = lot.map(({ it, i }) => "Intervention " + (i + 1) + " : " + it.texte.replace(/\s+/g, " ").slice(0, 700));
        const res = await IA.appelLocal(
          [
            { role: "system", content: CONSIGNE_ROLES },
            { role: "user", content: lignes.join("\n\n") }
          ],
          { maxTokens: 120 + 60 * lot.length, signal: rolesEnCours.signal }
        );
        const roles = (res && Array.isArray(res.roles) ? res.roles : []).filter((x) => x && ROLES.some((ro) => ro.id === x.role));
        for (const x of roles) {
          const c = lot.find(({ i }) => i + 1 === Number(x.n));
          if (!c || c.it.roleManuel) continue;
          c.it.role = x.role;
          c.it.roleIA = String(x.indice || "").slice(0, 120) || "proposé par l’IA locale";
          c.it.verser = x.role === "public" && c.it.texte.trim().length >= 40;
          const nom = String(x.nom || "").replace(/\s+/g, " ").trim().slice(0, 80);
          // Nom proposé seulement s’il figure vraiment dans le texte (pas d’invention) et si vous n’en avez pas saisi.
          const nomSimple = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (nom && (!c.it.auteur || c.it.auteurIA) && nomSimple(c.it.texte).includes(nomSimple(nom.split(",")[0].trim()))) {
            c.it.auteur = nom;
            c.it.auteurIA = true;
            noms++;
          }
          faites++;
        }
        sauver();
        if ($("reu-liste-interventions")) rendreListeInterventions();
        else rendreInterventions();
      }
      etatDecoupage("✓ Proposition faite pour " + faites + " intervention(s), marquées « ✦ IA »" + (noms ? ", dont " + noms + " nom(s) déclaré(s) repéré(s)" : "") + ". Vérifiez-les : l’IA ne reconnaît pas les voix, elle devine d’après le contenu.", "retour-ok");
    } catch (e) {
      etatDecoupage(e.name === "AbortError" ? "Proposition interrompue (les interventions déjà traitées sont conservées)." : "✗ Proposition impossible : " + e.message, "retour-erreur");
    } finally {
      rolesEnCours = null;
      $("reu-roles").textContent = "✦ Proposer qui parle (IA locale)";
      majBoutons();
    }
  });
  /* ---------- Liste compacte des interventions : tableau de bord, filtres, une seule ouverte ---------- */
  const reuVue = { filtre: "tous", recherche: "", intervenant: "", ouverte: -1 };
  const cleNom = (s) => String(s || "").split(",")[0].trim().toLowerCase();
  const aVerifier = (it) => Boolean(it.roleIA) && !it.roleManuel;
  const libelleRole = (id) => (ROLES.find((x) => x.id === id) || { libelle: id }).libelle;
  function el(tag, props, enfants) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "classe") e.className = v;
      else if (k === "texte") e.textContent = v;
      else e.setAttribute(k, v);
    }
    for (const c of enfants || []) if (c) e.appendChild(c);
    return e;
  }
  function filtreIntervention(it) {
    const f = reuVue.filtre;
    if (f === "a_verifier" && !aVerifier(it)) return false;
    if (f === "cochees" && !it.verser) return false;
    if (["public", "mo", "ce", "autre"].includes(f) && it.role !== f) return false;
    if (f === "nommees" && !String(it.auteur || "").trim()) return false;
    if (reuVue.intervenant && cleNom(it.auteur) !== reuVue.intervenant) return false;
    const q = reuVue.recherche.trim().toLowerCase();
    return !q || (it.texte + " " + (it.auteur || "")).toLowerCase().includes(q);
  }
  function majBordInterventions() {
    const r = courante();
    const bord = $("reu-bord");
    if (!bord || !r) return;
    const its = r.interventions;
    const n = (f) => its.filter(f).length;
    const pub = n((it) => it.role === "public");
    const verif = n(aVerifier);
    const jauge = (cls, lib, val, detail) =>
      el("div", { classe: "pv-jauge " + cls }, [el("span", { classe: "pv-jauge-lib", texte: lib }), el("strong", { texte: String(val) }), detail ? el("span", { classe: "precision", texte: detail }) : null]);
    bord.replaceChildren(
      jauge("", "Interventions", its.length, its.filter((it) => it.debut != null).length ? "durée : " + horodatage(Math.max(...its.map((it) => it.debut || 0))) : ""),
      jauge("pv-j-exa", "Public", pub, n((it) => it.verser) + " cochée(s) pour versement"),
      jauge("pv-j-app", "Maître d’ouvrage · CE · autre", n((it) => it.role === "mo") + " · " + n((it) => it.role === "ce") + " · " + n((it) => it.role === "autre"), ""),
      jauge("pv-j-ver", "Rôles à vérifier", verif, verif ? "proposés par l’IA, non confirmés" : "aucun")
    );
  }
  function rendreInterventions() {
    const r = courante();
    const zone = $("reu-interventions");
    zone.textContent = "";
    reuVue.ouverte = -1;
    if (!r.interventions.length) {
      zone.appendChild(el("p", { classe: "aide", texte: "Aucune intervention pour l’instant : transcrivez la réunion, relisez le texte, puis cliquez sur « Découper »." }));
      majBoutons();
      return;
    }
    const filtre = el("select", { id: "reu-filtre" });
    for (const [v, l] of [["tous", "Toutes les interventions"], ["a_verifier", "Rôles à vérifier (✦ IA)"], ["public", "Public"], ["mo", "Maître d’ouvrage"], ["ce", "Commissaire enquêteur"], ["autre", "Autre (élu, service…)"], ["cochees", "Cochées pour versement"], ["nommees", "Avec un nom déclaré"]])
      filtre.appendChild(el("option", { value: v, texte: l }));
    filtre.value = reuVue.filtre;
    filtre.addEventListener("change", () => {
      reuVue.filtre = filtre.value;
      reuVue.ouverte = -1;
      rendreListeInterventions();
    });
    const intervenant = el("select", { id: "reu-intervenant" });
    remplirIntervenants(intervenant);
    intervenant.addEventListener("change", () => {
      reuVue.intervenant = intervenant.value;
      reuVue.ouverte = -1;
      rendreListeInterventions();
    });
    const recherche = el("input", { type: "search", id: "reu-recherche", placeholder: "Mot de l’intervention ou nom déclaré", autocomplete: "off" });
    recherche.value = reuVue.recherche;
    recherche.addEventListener("input", () => {
      reuVue.recherche = recherche.value;
      reuVue.ouverte = -1;
      rendreListeInterventions();
    });
    const bouton = (cls, texte, action, titre) => {
      const b = el("button", { type: "button", classe: cls, texte });
      if (titre) b.title = titre;
      b.addEventListener("click", action);
      return b;
    };
    const visibles = () => courante().interventions.map((it, i) => ({ it, i })).filter((x) => filtreIntervention(x.it));
    zone.append(
      el("div", { id: "reu-bord", classe: "pv-bord" }),
      el("div", { classe: "pv-outils reu-outils" }, [
        el("div", { classe: "champ" }, [el("label", { for: "reu-filtre", texte: "Afficher" }), filtre]),
        el("div", { classe: "champ" }, [el("label", { for: "reu-intervenant", texte: "Intervenant (nom déclaré)" }), intervenant]),
        el("div", { classe: "champ" }, [el("label", { for: "reu-recherche", texte: "Rechercher" }), recherche])
      ]),
      el("div", { classe: "boutons" }, [
        bouton("principal", "▶ Intervention suivante à vérifier", () => ouvrirSuivanteAVerifier(-1)),
        bouton("doux", "✓ Confirmer les rôles proposés (liste affichée)", async () => {
          const cibles = visibles().filter((x) => aVerifier(x.it));
          if (!cibles.length) return K().toast("Aucun rôle proposé par l’IA à confirmer dans la liste affichée");
          const ok = await K().confirmer({ titre: "Confirmer les rôles proposés", texte: cibles.length + " rôle(s) proposé(s) par l’IA locale seront considérés comme vérifiés par vous. Vous les avez relus ?", bouton: "Confirmer " + cibles.length + " rôle(s)" });
          if (!ok) return;
          for (const { it } of cibles) {
            it.roleManuel = true;
            delete it.roleIA;
            delete it.auteurIA;
          }
          sauver();
          rendreListeInterventions();
        }),
        bouton("doux", "⤓ Regrouper les prises de parole d’un même orateur", async () => {
          const r = courante();
          const n = regrouperConsecutives(r.interventions, true);
          if (!n) return K().toast("Aucune intervention consécutive du même orateur à regrouper");
          const ok = await K().confirmer({
            titre: "Regrouper les prises de parole",
            texte:
              n + " intervention(s) seront rattachées à l’intervention qui précède, quand le rôle est le même et que la suivante ne se présente pas sous un autre nom (par exemple trois phrases du commissaire coupées par des pauses). " +
              "Attention : deux personnes du public qui parlent l’une après l’autre sans se présenter seraient réunies ; vérifiez ensuite, et coupez au besoin avec « ✂ Couper ici » puis « Découper ».",
            bouton: "Regrouper"
          });
          if (!ok) return;
          regrouperConsecutives(r.interventions, false);
          sauver();
          reuVue.ouverte = -1;
          rendreListeInterventions();
          etatDecoupage("✓ " + n + " regroupement(s) : " + r.interventions.length + " interventions.", "retour-ok");
        }, "Réunit les interventions qui se suivent avec le même rôle, sauf si la suivante se présente sous un autre nom"),
        bouton("doux", "☑ Cocher toutes les interventions du public", () => {
          for (const it of courante().interventions) it.verser = it.role === "public" && it.texte.trim().length > 0;
          sauver();
          rendreListeInterventions();
        }, "Coche les interventions du public et décoche les autres"),
        bouton("doux", "☐ Tout décocher", () => {
          for (const it of courante().interventions) it.verser = false;
          sauver();
          rendreListeInterventions();
        })
      ]),
      el("p", { classe: "aide", texte: "Cliquez sur une intervention pour l’ouvrir : une seule est ouverte à la fois. « Confirmé — suivante à vérifier » enchaîne la relecture des rôles proposés par l’IA." }),
      el("div", { id: "reu-liste-interventions", classe: "pv-liste-reponses" })
    );
    rendreListeInterventions();
  }
  /** Rattache chaque intervention à la précédente si même rôle et pas d’autre nom déclaré.
   *  simuler : compte seulement. Renvoie le nombre de rattachements. */
  function regrouperConsecutives(its, simuler) {
    let n = 0;
    for (let i = its.length - 1; i > 0; i--) {
      const a = its[i - 1];
      const b = its[i];
      // Même rôle, et la suite ne se présente pas sous un autre nom (une suite sans nom continue la prise de parole).
      if (a.role !== b.role || (cleNom(b.auteur) && cleNom(b.auteur) !== cleNom(a.auteur))) continue;
      n++;
      if (simuler) continue;
      a.texte = a.texte.replace(/\s+$/, "") + " " + b.texte.replace(/^\s+/, "");
      a.verser = a.verser || b.verser;
      if (b.roleIA && !a.roleIA && !a.roleManuel) a.roleIA = b.roleIA;
      its.splice(i, 1);
    }
    return n;
  }
  /** Liste des personnes qui se sont présentées, avec leur nombre de prises de parole. */
  function remplirIntervenants(sel) {
    const r = courante();
    if (!sel || !r) return;
    const compte = new Map();
    for (const it of r.interventions) {
      const k = cleNom(it.auteur);
      if (!k) continue;
      const e = compte.get(k) || { nom: String(it.auteur).split(",")[0].trim(), n: 0 };
      e.n++;
      compte.set(k, e);
    }
    const tri = [...compte.entries()].sort((a, b) => b[1].n - a[1].n || a[1].nom.localeCompare(b[1].nom, "fr"));
    sel.replaceChildren(el("option", { value: "", texte: compte.size ? "Tous (" + compte.size + " personne(s) nommée(s))" : "Aucun nom déclaré" }));
    for (const [k, e] of tri) sel.appendChild(el("option", { value: k, texte: e.nom + " — " + e.n + " intervention" + (e.n > 1 ? "s" : "") }));
    if (!compte.has(reuVue.intervenant)) reuVue.intervenant = "";
    sel.value = reuVue.intervenant;
  }
  function rendreListeInterventions() {
    const r = courante();
    const zone = $("reu-liste-interventions");
    if (!zone || !r) return;
    remplirIntervenants($("reu-intervenant"));
    majBordInterventions();
    majBoutons();
    zone.textContent = "";
    const visibles = r.interventions.map((it, i) => ({ it, i })).filter((x) => filtreIntervention(x.it));
    if (!visibles.length) {
      zone.appendChild(el("p", { classe: "note-normale", texte: "Aucune intervention ne correspond à ce filtre." }));
      return;
    }
    const corps = el("tbody", {});
    const table = el("table", { classe: "pv-table reu-table" }, [
      el("thead", {}, [el("tr", {}, [el("th", { scope: "col", texte: "N° · heure" }), el("th", { scope: "col", texte: "Qui parle" }), el("th", { scope: "col", texte: "Intervention" }), el("th", { scope: "col", texte: "Verser" })])]),
      corps
    ]);
    for (const { it, i } of visibles) {
      const cb = el("input", { type: "checkbox", "aria-label": "Verser l’intervention " + (i + 1) + " au dossier" });
      cb.checked = Boolean(it.verser);
      cb.addEventListener("click", (e) => e.stopPropagation());
      cb.addEventListener("change", () => {
        it.verser = cb.checked;
        sauver();
        majBordInterventions();
        majBoutons();
      });
      const role = el("td", { classe: "reu-cell-role" }, [el("span", { texte: libelleRole(it.role) })]);
      if (aVerifier(it)) role.appendChild(el("span", { classe: "reu-role-ia", texte: "✦ IA", title: "Rôle proposé par l’IA locale, à vérifier : " + it.roleIA }));
      const extrait = it.texte.replace(/\s+/g, " ");
      const tr = el("tr", { classe: "pv-ligne reu-ligne" + (aVerifier(it) ? "" : " examinee") + (it.role === "public" ? " reu-public" : ""), tabindex: "0", "data-i": String(i), "aria-expanded": "false" }, [
        el("td", { classe: "pv-num", texte: (i + 1) + (it.debut != null ? " · " + horodatage(it.debut) : "") }),
        role,
        el("td", { classe: "pv-q" }, [
          it.auteur ? el("strong", { classe: "reu-nom", texte: it.auteur + (it.auteurIA ? " ✦" : "") + " — ", title: it.auteurIA ? "Nom proposé par l’IA locale, à vérifier" : "Nom déclaré" }) : null,
          document.createTextNode(extrait.length > 150 ? extrait.slice(0, 147) + "…" : extrait)
        ]),
        el("td", {}, [cb])
      ]);
      const basculer = () => ouvrirIntervention(reuVue.ouverte === i ? -1 : i);
      tr.addEventListener("click", basculer);
      tr.addEventListener("keydown", (e) => {
        if (e.target !== tr) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          basculer();
        }
      });
      corps.appendChild(tr);
    }
    zone.appendChild(el("div", { classe: "tableau-conteneur" }, [table]));
    if (reuVue.ouverte >= 0) ouvrirIntervention(reuVue.ouverte, true);
  }
  function ouvrirSuivanteAVerifier(depuis) {
    const r = courante();
    const k = r.interventions.findIndex((it, i) => i > depuis && aVerifier(it));
    if (k < 0) {
      ouvrirIntervention(-1);
      return K().toast(r.interventions.some(aVerifier) ? "Plus de rôle à vérifier après celle-ci" : "✓ Tous les rôles sont vérifiés");
    }
    if (!filtreIntervention(r.interventions[k])) {
      reuVue.filtre = "a_verifier";
      reuVue.recherche = "";
      if ($("reu-filtre")) $("reu-filtre").value = "a_verifier";
      if ($("reu-recherche")) $("reu-recherche").value = "";
      reuVue.ouverte = k;
      rendreListeInterventions();
      return;
    }
    ouvrirIntervention(k);
  }
  /** Ouvre (ou ferme, i = -1) l’éditeur d’une intervention, sous sa ligne. */
  function ouvrirIntervention(i, sansDefiler) {
    const zone = $("reu-liste-interventions");
    if (!zone) return;
    zone.querySelectorAll("tr.pv-detail").forEach((d) => d.remove());
    zone.querySelectorAll("tr.reu-ligne.ouverte").forEach((l) => (l.classList.remove("ouverte"), l.setAttribute("aria-expanded", "false")));
    reuVue.ouverte = i;
    const r = courante();
    const it = r.interventions[i];
    const tr = i >= 0 && zone.querySelector('tr.reu-ligne[data-i="' + i + '"]');
    if (!it || !tr) {
      reuVue.ouverte = -1;
      return;
    }
    tr.classList.add("ouverte");
    tr.setAttribute("aria-expanded", "true");
    const role = el("select", { "aria-label": "Qui parle (intervention " + (i + 1) + ")" });
    for (const ro of ROLES) role.appendChild(el("option", { value: ro.id, texte: ro.libelle }));
    role.value = it.role;
    const auteur = el("input", { type: "text", placeholder: "Nom déclaré (facultatif)", "aria-label": "Nom déclaré par l’intervenant " + (i + 1) });
    auteur.value = it.auteur || "";
    if (it.auteurIA) auteur.title = "Nom proposé par l’IA locale : vérifiez-le (ou effacez-le)";
    const cb = el("input", { type: "checkbox" });
    cb.checked = Boolean(it.verser);
    const appliquerRole = () => {
      if (it.role !== role.value || aVerifier(it)) {
        it.role = role.value;
        it.verser = it.role === "public" && it.texte.trim().length > 0;
        cb.checked = it.verser;
      }
      it.roleManuel = true;
      delete it.roleIA;
      delete it.auteurIA;
    };
    role.addEventListener("change", () => {
      appliquerRole();
      sauver();
      rafraichirLigne();
    });
    auteur.addEventListener("input", () => {
      it.auteur = auteur.value;
      delete it.auteurIA;
      sauver();
    });
    auteur.addEventListener("change", () => rafraichirLigne());
    cb.addEventListener("change", () => {
      it.verser = cb.checked;
      sauver();
      rafraichirLigne();
    });
    function rafraichirLigne() {
      majBordInterventions();
      majBoutons();
      const l = zone.querySelector('tr.reu-ligne[data-i="' + i + '"]');
      if (!l) return;
      l.classList.toggle("examinee", !aVerifier(it));
      l.classList.toggle("reu-public", it.role === "public");
      const c = l.querySelector(".reu-cell-role");
      c.replaceChildren(el("span", { texte: libelleRole(it.role) }));
      if (aVerifier(it)) c.appendChild(el("span", { classe: "reu-role-ia", texte: "✦ IA", title: "Rôle proposé par l’IA locale, à vérifier : " + it.roleIA }));
      const lc = l.querySelector('input[type="checkbox"]');
      if (lc) lc.checked = Boolean(it.verser);
      const q = l.querySelector(".pv-q");
      const ex = it.texte.replace(/\s+/g, " ");
      if (q) q.replaceChildren(...[it.auteur ? el("strong", { classe: "reu-nom", texte: it.auteur + (it.auteurIA ? " ✦" : "") + " — " }) : null, document.createTextNode(ex.length > 150 ? ex.slice(0, 147) + "…" : ex)].filter(Boolean));
      remplirIntervenants($("reu-intervenant"));
    }
    const bouton = (cls, texte, action) => {
      const b = el("button", { type: "button", classe: cls, texte });
      b.addEventListener("click", action);
      return b;
    };
    const editeur = el("div", { classe: "pv-editeur" }, [
      aVerifier(it) ? el("p", { classe: "pv-signal", texte: "✦ Rôle proposé par l’IA locale : « " + libelleRole(it.role) + " » — " + it.roleIA + "." + (it.auteurIA ? " Nom déclaré repéré : « " + it.auteur + " »." : "") + " Vérifiez." }) : null,
      el("p", { classe: "pv-question-complete reu-texte-complet", texte: it.texte }),
      el("div", { classe: "reu-intervention-tete" }, [el("strong", { texte: "Qui parle :" }), role, auteur, el("label", { classe: "case" }, [cb, document.createTextNode(" Verser au dossier")])]),
      el("div", { classe: "pv-editeur-pied" }, [
        el("div", { classe: "boutons" }, [
          bouton("doux", "‹ Précédente", () => ouvrirIntervention(Math.max(0, i - 1))),
          bouton("doux", "Suivante ›", () => ouvrirIntervention(Math.min(r.interventions.length - 1, i + 1))),
          i < r.interventions.length - 1
            ? bouton("doux", "⤓ Fusionner avec la suivante", async () => {
                const suiv = r.interventions[i + 1];
                const ok = await K().confirmer({ titre: "Fusionner deux interventions", texte: "L’intervention n° " + (i + 2) + " sera ajoutée à la fin de la n° " + (i + 1) + " (même orateur). Les numéros suivants seront décalés d’un rang.", bouton: "Fusionner" });
                if (!ok) return;
                it.texte = it.texte.replace(/\s+$/, "") + " " + suiv.texte.replace(/^\s+/, "");
                if (!it.auteur && suiv.auteur) it.auteur = suiv.auteur;
                r.interventions.splice(i + 1, 1);
                sauver();
                reuVue.ouverte = i;
                rendreListeInterventions();
              })
            : null,
          bouton("doux", "Fermer", () => ouvrirIntervention(-1))
        ]),
        bouton("principal", "✓ Confirmé — suivante à vérifier ›", () => {
          appliquerRole();
          sauver();
          rafraichirLigne();
          ouvrirSuivanteAVerifier(i);
        })
      ])
    ]);
    const detail = el("tr", { classe: "pv-detail" }, [el("td", { colspan: "4" }, [editeur])]);
    tr.after(detail);
    if (!sansDefiler) tr.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  $("reu-verser").addEventListener("click", async () => {
    const r = courante();
    if (!r.date) return K().toast("Indiquez la date de la réunion (étape 1)");
    const choisies = r.interventions.map((it, i) => ({ it, i })).filter((x) => x.it.verser && x.it.texte.trim());
    if (!choisies.length) return K().toast("Aucune intervention cochée");
    const quand = dateLisible(r.date);
    const objet = "Intervention orale — réunion publique du " + quand + (r.lieu ? " (" + r.lieu + ")" : "");
    const obs = choisies.map(({ it, i }) => ({
      reference: "RP-" + r.date.replace(/-/g, "") + "-" + String(i + 1).padStart(2, "0"),
      date: quand,
      auteur: it.auteur.trim(),
      objet,
      lieu: "",
      texte: it.texte.trim(),
      canal: "Réunion publique (oral)"
    }));
    const nommees = choisies.filter(({ it }) => String(it.auteur || "").trim()).length;
    const nomsIA = choisies.filter(({ it }) => it.auteurIA).length;
    if (nommees) {
      const ok = await K().confirmer({
        titre: "Noms déclarés",
        texte:
          nommees + " intervention(s) sur " + choisies.length + " portent un nom déclaré" + (nomsIA ? " (dont " + nomsIA + " proposé(s) par l’IA, non vérifié(s))" : "") +
          ". Ces noms seront remplacés par des pseudonymes (ou supprimés) à l’étape « 1 Importer et anonymiser », avant toute analyse. Vérifiez aussi les fonctions qui désignent une seule personne (« le maire de… »).",
        bouton: "Continuer le versement"
      });
      if (!ok) return;
    }
    const choix = await K().choisirDossierVersement(obs.length, "Réunion publique du " + quand);
    if (!choix) return;
    try {
      const res = await K().verserDansDossier(choix, obs, "Réunion publique du " + quand);
      r.versees = Array.from(new Set(r.versees.concat(obs.map((o) => o.reference))));
      clearTimeout(minuterieSauvegarde);
      await K().Stockage.ecrire(FICHIER, etat);
      remplirChoix();
      K().toast("✓ " + res.ajoutees + " intervention(s) versée(s) dans « " + res.nom + " »" + (res.deja ? " — " + res.deja + " déjà présente(s), non dupliquée(s)" : ""));
      if (res.actif) {
        const aller = await K().confirmer({
          titre: "Interventions versées",
          texte: "Les interventions sont dans le dossier « " + res.nom + " ». Passer maintenant à l’anonymisation ?",
          bouton: "Aller à « 1 Importer et anonymiser »"
        });
        if (aller) K().activerOnglet("anonymiser", true);
      } else {
        const ouvrir = await K().confirmer({
          titre: "Interventions versées",
          texte: "Les interventions sont dans le dossier « " + res.nom + " », qui n’est pas le dossier ouvert. Ouvrir ce dossier maintenant pour les anonymiser ? (Le dossier en cours est enregistré tel quel.)",
          bouton: "Ouvrir « " + res.nom + " »"
        });
        if (ouvrir) await K().ouvrirDossierTravail(res.id);
      }
    } catch (e) {
      K().toast("Versement impossible : " + e.message);
    }
  });

  /* ---------- Projet de compte rendu (IA locale, par tranches) ---------- */
  const CONSIGNE_CR =
    "Tu aides un commissaire enquêteur à rédiger le compte rendu d'une réunion publique d'enquête publique, à partir d'un extrait de transcription. " +
    "Chaque ligne indique l'horodatage, le rôle de l'intervenant et, s'il s'est présenté, son nom déclaré. " +
    "Règles : style neutre et factuel, au passé ; résume, ne cite pas mot à mot ; ne nomme une personne QUE si son nom figure comme « nom déclaré » " +
    "(sinon écris « un participant ») ; n'invente rien ; ignore les échanges sans rapport avec le projet. " +
    "Chaque intervention du public porte une référence entre parenthèses (P1, P2…) : mets dans « echanges » UNE entrée par référence P présente dans l'extrait, " +
    "SANS EN OUBLIER AUCUNE, avec cette référence dans « ref », même pour un simple avis ou une intervention restée sans réponse (« reponse » vide). " +
    "« presentation » : résumé de la présentation du projet par le maître d'ouvrage s'il y en a une dans l'extrait (sinon chaîne vide). " +
    "« sujets » : les thèmes abordés, avec le nombre d'interventions du public qui s'y rapportent. " +
    "« engagements » : les engagements pris en séance par le maître d'ouvrage (à confirmer par écrit). " +
    'Réponds UNIQUEMENT par un objet JSON : {"presentation":"","sujets":[{"theme":"thème court","interventions":1,"resume":"une ou deux phrases"}],' +
    '"echanges":[{"ref":"P1","horodatage":"hh:mm:ss","intervenant":"un participant, association ou organisme, ou nom déclaré","question":"intervention du public résumée",' +
    '"reponse":"réponse du maître d\'ouvrage ou du commissaire enquêteur, résumée, ou chaîne vide","par":"maître d\'ouvrage, commissaire enquêteur ou chaîne vide"}],' +
    '"engagements":["engagement du maître d\'ouvrage"],"autres":["autre point notable"]}';
  const CONSIGNE_SANS_ASSOCIATIONS =
    " Ne nomme pas non plus les associations ni les organismes : écris « une association » ou « un organisme ».";
  let crEnCours = null;
  /** Noms déclarés de la réunion (nom complet, et nom de famille seul s’il est assez long). */
  function nomsDeclares(r) {
    const noms = new Set();
    for (const it of r.interventions || []) {
      const n = String(it.auteur || "").split(",")[0].replace(/\s+/g, " ").trim();
      if (n.length < 3) continue;
      noms.add(n);
      const mots = n.split(" ");
      if (mots.length > 1 && mots[mots.length - 1].length >= 4) noms.add(mots[mots.length - 1]);
    }
    return [...noms].sort((a, b) => b.length - a.length);
  }
  function masquerNoms(texte, noms, remplacement) {
    let s = String(texte || "");
    for (const n of noms) {
      // Nom complet : sans tenir compte des majuscules ; nom de famille seul : avec sa majuscule
      // (« Blanc », « Fictif » ne doivent pas effacer « blanc », « fictif »).
      const drapeaux = /\s/.test(n) ? "giu" : "gu";
      s = s.replace(new RegExp("(^|[^\\p{L}])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}])", drapeaux), "$1" + remplacement);
    }
    return s;
  }

  function lignesPourCR(r, citerNoms) {
    const its = r.interventions.length ? r.interventions : decouper(r.texte || "");
    const libelle = Object.fromEntries(ROLES.map((x) => [x.id, x.libelle]));
    const noms = citerNoms ? [] : nomsDeclares(r);
    let p = 0;
    return its.map((it) => "[" + horodatage(it.debut || 0) + "] " + (it.role === "public" ? "(P" + ++p + ") " : "") + libelle[it.role] + (citerNoms && it.auteur ? " — nom déclaré : " + it.auteur : "") + " : " + (citerNoms ? it.texte : masquerNoms(it.texte, noms, "[nom masqué]")));
  }
  const CONSIGNE_SANS_NOMS =
    " IMPORTANT : ce compte rendu ne doit contenir AUCUN nom de personne du public : écris toujours « un participant » (ou « une participante »), " +
    "même si un nom est prononcé dans la transcription. Tu peux nommer une association ou un organisme.";
  function tranches(lignes, max) {
    const res = [];
    let cour = "";
    for (const l of lignes) {
      if (cour && cour.length + l.length > max) {
        res.push(cour);
        cour = "";
      }
      cour += (cour ? "\n" : "") + l.slice(0, max);
    }
    if (cour) res.push(cour);
    return res;
  }
  /** Heure « 18 h 31 » : heure de début de la réunion + décalage dans l’enregistrement (ou horodatage seul). */
  function heureReunion(r, sec) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(r.heure || "");
    if (!m) return horodatage(sec || 0);
    const t = (+m[1] * 60 + +m[2]) * 60 + Math.round(sec || 0);
    return Math.floor(t / 3600) % 24 + " h " + String(Math.floor((t % 3600) / 60)).padStart(2, "0");
  }
  const cellule = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").replace(/\|/g, "/").trim();
  function secondes(h) {
    const m = /(\d{1,2}):(\d{2}):(\d{2})/.exec(h || "");
    return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null;
  }
  /** Chiffres de la page de garde du compte rendu. */
  function statsCR(r, parts) {
    const its = r.interventions || [];
    const echanges = parts.flatMap((p) => p.echanges || []).filter((e) => e && e.question);
    return {
      prises: its.length,
      public: its.filter((it) => it.role === "public").length,
      questions: echanges.length,
      reponses: echanges.filter((e) => String(e.reponse || "").trim()).length
    };
  }
  /** Projet de compte rendu en Markdown, en sept parties (modifiable avant export). */
  function assemblerCR(r, parts, opts) {
    opts = opts || {};
    const quand = dateLisible(r.date) || "[date]";
    const its = r.interventions || [];
    const L = ["# Compte rendu de la réunion publique du " + quand + (r.lieu ? " — " + r.lieu : ""), ""];
    L.push("## 1. Cadre de la réunion", "");
    L.push("Conformément à l’article R.123-17 du code de l’environnement, le commissaire enquêteur a organisé une réunion d’information et d’échange avec le public pendant l’enquête publique.", "");
    L.push("| Élément | Précision |", "| --- | --- |");
    L.push("| **Date et lieu** | " + cellule(quand + (r.heure ? " à " + r.heure.replace(":", " h ") : "") + (r.lieu ? ", " + r.lieu : "")) + " |");
    L.push("| **Annonce de la réunion** | [à compléter : avis d’enquête, affichage, site internet, presse] |");
    L.push("| **À la tribune** | [à compléter : commissaire enquêteur ; pour le maître d’ouvrage…] |");
    L.push("| **Participants** | " + (r.participants ? "environ " + cellule(r.participants) + " personnes" : "[à compléter]") + " |");
    L.push("| **Enregistrement** | " + (r.annonceLue ? "Enregistrement sonore annoncé en ouverture, " : "Enregistrement sonore ") + "conservé sur le poste du commissaire enquêteur, à la seule fin de la rédaction du présent compte rendu. |", "");
    // 2. Déroulement, à partir des rôles des interventions
    const premier = (role) => its.find((it) => it.role === role && it.debut != null);
    const dernier = [...its].reverse().find((it) => it.role === "ce" && it.debut != null);
    const nPublic = its.filter((it) => it.role === "public").length;
    const seq = [];
    const ce1 = premier("ce");
    if (ce1) seq.push([ce1.debut, "Ouverture par le commissaire enquêteur : objet de l’enquête, règles de la réunion" + (r.annonceLue ? ", annonce de l’enregistrement" : "") + "."]);
    const mo1 = premier("mo");
    if (mo1) seq.push([mo1.debut, "Présentation du projet par le maître d’ouvrage."]);
    const pu1 = premier("public");
    if (pu1) seq.push([pu1.debut, "Échanges avec le public : " + nPublic + " intervention" + (nPublic > 1 ? "s" : "") + "."]);
    if (dernier && dernier !== ce1) seq.push([dernier.debut, "Clôture par le commissaire enquêteur."]);
    seq.sort((a, b) => a[0] - b[0]);
    L.push("## 2. Déroulement", "");
    if (seq.length) {
      L.push("| Heure | Séquence |", "| --- | --- |");
      for (const [s, x] of seq) L.push("| **" + heureReunion(r, s) + "** | " + cellule(x) + " |");
    } else L.push("[à compléter]");
    L.push("");
    // 3. Présentation
    const pres = parts.map((p) => String(p.presentation || "").trim()).filter(Boolean).join(" ");
    L.push("## 3. Présentation du projet par le maître d’ouvrage", "", pres || "[à compléter]", "");
    // 4. Thèmes
    const themes = new Map();
    for (const p of parts) for (const s of p.sujets || []) {
      if (!s || !s.theme) continue;
      const k = String(s.theme).trim().toLowerCase();
      if (!themes.has(k)) themes.set(k, { theme: String(s.theme).trim(), n: 0, resumes: [] });
      const e = themes.get(k);
      e.n += Number(s.interventions) || 0;
      if (s.resume) e.resumes.push(String(s.resume).trim());
    }
    L.push("## 4. Thèmes abordés", "");
    if (themes.size) {
      L.push("| Thème | Interventions | Synthèse |", "| --- | --- | --- |");
      for (const e of themes.values()) L.push("| **" + cellule(e.theme) + "** | " + (e.n || "—") + " | " + cellule(e.resumes.join(" ")) + " |");
    } else L.push("[à compléter]");
    L.push("");
    // 5. Questions et réponses
    // Une ligne par intervention du public (référence P1, P2… donnée à l’IA) : aucune n’est oubliée.
    const recues = parts.flatMap((p) => p.echanges || []).filter((e) => e && e.question);
    const parRef = new Map();
    for (const e of recues) {
      const k = String(e.ref || "").toUpperCase().replace(/\s+/g, "");
      if (/^P\d+$/.test(k) && !parRef.has(k)) parRef.set(k, e);
    }
    const publics = its.filter((it) => it.role === "public");
    const noms = opts.citerNoms ? [] : nomsDeclares(r);
    const echanges = [];
    publics.forEach((it, k) => {
      const e = parRef.get("P" + (k + 1));
      if (e) echanges.push(Object.assign({}, e, { debut: it.debut }));
      else {
        const brut = masquerNoms(String(it.texte || "").replace(/\s+/g, " ").trim(), noms, "un participant");
        echanges.push({ debut: it.debut, intervenant: opts.citerNoms && it.auteur ? it.auteur : "", question: "[à résumer] " + (brut.length > 220 ? brut.slice(0, 219) + "…" : brut), reponse: "" });
      }
    });
    if (!publics.length) for (const e of recues) echanges.push(e);
    L.push("## 5. Questions et observations du public, réponses apportées", "");
    if (echanges.length) {
      L.push("| Heure | Intervenant | Question ou observation | Réponse apportée en séance |", "| --- | --- | --- | --- |");
      for (const e of echanges) {
        let qui = cellule(e.intervenant).replace(/\*/g, "");
        if (opts.citerAssociations === false && /association|collectif|comit|syndicat|f[ée]d[ée]ration/i.test(qui)) qui = "Une association";
        else if (opts.citerAssociations === false && qui && !/^un(e)? participant/i.test(qui) && !opts.citerNoms) qui = "Un participant";
        if (!qui || /^un(e)? participant/i.test(qui)) qui = "Un participant";
        qui = qui.charAt(0).toUpperCase() + qui.slice(1);
        const s = e.debut != null ? e.debut : secondes(e.horodatage);
        const rep = cellule(e.reponse);
        L.push("| " + (s != null ? heureReunion(r, s) : cellule(e.horodatage)) + " | " + qui + " | " + cellule(e.question) + " | " + (rep ? rep + (e.par ? " — _" + cellule(e.par).replace(/'/g, "’").replace(/^./, (c) => c.toUpperCase()) + "_" : "") : "**Sans réponse en séance**") + " |");
      }
    } else L.push("[à compléter]");
    L.push("");
    if (!opts.citerNoms)
      L.push("_Conformément aux règles de protection des données personnelles, les personnes du public ne sont pas nommées" + (opts.citerAssociations === false ? "." : " ; seules les associations et organismes qui se sont exprimés en tant que tels sont cités.") + "_", "");
    // 6. Points à approfondir
    const points = echanges.filter((e) => !String(e.reponse || "").trim()).map((e) => cellule(e.question).replace(/[.\s]+$/, "") + " (restée sans réponse en séance).");
    for (const p of parts) for (const x of p.engagements || []) if (x) points.push("Engagement du maître d’ouvrage : " + cellule(x) + " — à confirmer par écrit.");
    for (const p of parts) for (const x of p.autres || []) if (x) points.push(cellule(x));
    L.push("## 6. Points à approfondir", "");
    if (points.length) points.forEach((x) => L.push("- " + x));
    else L.push("Aucun point particulier relevé.");
    L.push("", "_Ces points pourront être repris dans le procès-verbal de synthèse remis au maître d’ouvrage en fin d’enquête._", "");
    // 7. Clôture
    L.push("## 7. Clôture", "");
    L.push("Le commissaire enquêteur a clos la réunion à " + (dernier ? heureReunion(r, dernier.debut + 30) : "[heure]") + ", après avoir rappelé les modalités de dépôt des observations jusqu’à la clôture de l’enquête.", "");
    const fiche = ficheEnquete();
    const ceNom = [fiche.civilite, fiche.commissaire].filter((x) => x && String(x).trim()).join(" ");
    L.push("Fait à " + (fiche.lieuRapport || "[lieu]") + ", le " + aujourdhuiLong() + ".", "", "Le commissaire enquêteur,", "", ceNom || "[nom]", "");
    // Annexe : interventions versées au dossier
    const versees = (r.versees || []).slice().sort();
    if (versees.length) {
      L.push("## Annexe — Interventions du public versées au dossier d’enquête", "");
      L.push("Les interventions orales du public ont été versées au dossier d’enquête comme observations, sous les références suivantes ; elles sont pseudonymisées à l’étape « 1 Importer et anonymiser » avant leur dépouillement.", "");
      L.push("| Référence | Heure |", "| --- | --- |");
      for (const ref of versees) {
        const n = parseInt(String(ref).split("-").pop(), 10);
        const it = its[n - 1];
        L.push("| **" + cellule(ref) + "** | " + (it && it.debut != null ? heureReunion(r, it.debut) : "—") + " |");
      }
      L.push("");
    }
    L.push("_Projet établi par le commissaire enquêteur à partir de l’enregistrement sonore de la réunion, avec l’aide d’une IA fonctionnant sur son poste (Observ’IA, Campus IAlès). À relire, compléter et valider par le commissaire enquêteur._");
    return L.join("\n");
  }
  $("reu-cr").addEventListener("input", () => {
    courante().compteRendu = $("reu-cr").value;
    sauver();
    majBoutons();
  });
  function etatCR(t, c) {
    $("reu-cr-etat").textContent = t;
    $("reu-cr-etat").className = "retour " + (c || "");
  }
  $("reu-cr-rediger").addEventListener("click", async () => {
    if (crEnCours) return crEnCours.abort();
    const r = courante();
    if (!(r.texte || "").trim()) return K().toast("Pas encore de transcription (étape 3)");
    const IA = window.AnalyseIA;
    if (!IA || !IA.ollamaPret || !IA.ollamaPret()) return etatCR("L’IA locale n’est pas prête : vérifiez « Votre IA locale » sur l’Accueil.", "retour-erreur");
    if ((r.compteRendu || "").trim()) {
      const ok = await K().confirmer({ titre: "Remplacer le projet", texte: "Un projet de compte rendu existe déjà (avec vos corrections éventuelles). Le remplacer ?", bouton: "Remplacer" });
      if (!ok) return;
    }
    const citerNoms = Boolean($("reu-cr-noms") && $("reu-cr-noms").checked);
    const citerAssociations = !$("reu-cr-associations") || $("reu-cr-associations").checked;
    const blocs = tranches(lignesPourCR(r, citerNoms), 7000);
    crEnCours = new AbortController();
    $("reu-cr-rediger").textContent = "Interrompre";
    const parts = [];
    try {
      for (let i = 0; i < blocs.length; i++) {
        etatCR("Rédaction par l’IA locale : partie " + (i + 1) + " / " + blocs.length + "… (une à quelques minutes par partie)");
        parts.push(
          await IA.appelLocal(
            [
              { role: "system", content: CONSIGNE_CR + (citerNoms ? "" : CONSIGNE_SANS_NOMS) + (citerAssociations ? "" : CONSIGNE_SANS_ASSOCIATIONS) },
              { role: "user", content: "Extrait " + (i + 1) + " / " + blocs.length + " de la transcription :\n" + blocs[i] }
            ],
            { maxTokens: 2500, signal: crEnCours.signal }
          )
        );
      }
      r.compteRendu = assemblerCR(r, parts, { citerNoms, citerAssociations });
      r.crStats = statsCR(r, parts);
      // Sécurité : aucun nom déclaré ne reste dans un compte rendu « sans noms ».
      if (!citerNoms) r.compteRendu = masquerNoms(r.compteRendu, nomsDeclares(r), "un participant").replace(/\[nom masqué\]/g, "un participant");
      $("reu-cr").value = r.compteRendu;
      sauver();
      etatCR("✓ Projet rédigé. Relisez-le : vérifiez les réponses attribuées au maître d’ouvrage et complétez les mentions [à compléter].", "retour-ok");
    } catch (e) {
      etatCR(e.name === "AbortError" ? "Rédaction interrompue." : "✗ Rédaction impossible : " + e.message, "retour-erreur");
    } finally {
      crEnCours = null;
      $("reu-cr-rediger").textContent = "Rédiger un projet de compte rendu (IA locale)";
      majBoutons();
    }
  });
  function nomCR(ext) {
    const r = courante();
    return "compte-rendu-reunion-publique-" + (r.date || "sans-date") + "." + ext;
  }
  $("reu-cr-texte").addEventListener("click", () => K().telecharger(nomCR("md"), courante().compteRendu || "", "text/markdown;charset=utf-8"));
  /** Fiche de l’enquête du dossier de travail (mêmes informations que le procès-verbal). */
  function ficheEnquete() {
    try {
      return JSON.parse(localStorage.getItem("iales.rapport.infos") || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function aujourdhuiLong() {
    return new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  }
  /** Document complet du compte rendu (page de garde + corps), à partir du projet relu. */
  function documentCR(r) {
    if (!window.Markdown || !window.RapportSynthese || !window.RapportSynthese.compteRenduReunion) throw new Error("module de mise en page indisponible");
    const fiche = ficheEnquete();
    const div = document.createElement("div");
    window.Markdown.rendre(r.compteRendu || "", div, {});
    div.querySelectorAll("h1").forEach((h) => h.remove());
    // Tableaux : style du procès-verbal ; question sans réponse surlignée.
    let questions = 0;
    let reponses = 0;
    div.querySelectorAll("table").forEach((tab) => {
      tab.classList.add("tableau");
      if (tab.rows.length > 14) tab.classList.add("long");
      const titre = (() => {
        let e = (tab.closest(".tableau-conteneur") || tab).previousElementSibling;
        while (e && e.tagName !== "H2") e = e.previousElementSibling;
        return e ? e.textContent : "";
      })();
      if (/^\s*5\./.test(titre))
        tab.querySelectorAll("tbody tr").forEach((tr) => {
          questions++;
          if (/Sans réponse en séance/i.test(tr.textContent)) tr.querySelectorAll("td").forEach((td) => (td.style.background = "#FFF4E5"));
          else reponses++;
        });
    });
    // Signature : « Fait à… », « Le commissaire enquêteur, », nom.
    const ps = Array.from(div.querySelectorAll("p"));
    const iSig = ps.findIndex((p) => /^Le commissaire enquêteur,?$/i.test(p.textContent.trim()));
    const ce = [fiche.civilite, fiche.commissaire].filter((x) => x && String(x).trim()).join(" ");
    if (iSig >= 0) {
      const bloc = document.createElement("div");
      bloc.className = "signature";
      const avant = ps[iSig - 1] && /^Fait à/i.test(ps[iSig - 1].textContent.trim()) ? ps[iSig - 1] : null;
      const apres = ps[iSig + 1] || null;
      ps[iSig].parentNode.insertBefore(bloc, avant || ps[iSig]);
      if (avant) {
        avant.textContent = avant.textContent.replace("[lieu]", fiche.lieuRapport || "[lieu]").replace("[date]", aujourdhuiLong());
        bloc.appendChild(avant);
      }
      bloc.appendChild(ps[iSig]);
      if (apres) {
        if (apres.textContent.trim() === "[nom]" && ce) apres.textContent = ce;
        apres.className = "nom";
        bloc.appendChild(apres);
      }
    }
    // L’annexe commence sur une nouvelle page.
    let corps = "";
    let annexe = "";
    let dansAnnexe = false;
    for (const n of Array.from(div.childNodes)) {
      if (n.nodeType === 1 && n.tagName === "H2" && /^Annexe/i.test(n.textContent.trim())) dansAnnexe = true;
      const h = n.nodeType === 1 ? n.outerHTML : n.nodeType === 3 ? n.textContent : "";
      if (dansAnnexe) annexe += h;
      else corps += h;
    }
    const fin = (() => {
      const der = (r.interventions || []).filter((it) => it.debut != null).slice(-1)[0];
      return der ? heureReunion(r, der.debut + 30) : "";
    })();
    const its = r.interventions || [];
    return window.RapportSynthese.compteRenduReunion({
      infos: fiche,
      reunion: { date: r.date, heure: r.heure, heureFin: fin, lieu: r.lieu, participants: r.participants },
      chiffres: [
        [its.length, "prises de parole"],
        [its.filter((it) => it.role === "public").length, "interventions du public"],
        [questions, "questions et observations"],
        [reponses, "réponses en séance"]
      ],
      corpsHTML: corps,
      annexeHTML: annexe,
      fait: { lieu: fiche.lieuRapport || "", date: aujourdhuiLong() }
    });
  }
  $("reu-cr-apercu").addEventListener("click", () => {
    try {
      K().apercuDocuments([{ html: documentCR(courante()), nom: nomCR("html") }], "Compte rendu de la réunion publique");
    } catch (e) {
      K().toast("Aperçu impossible : " + e.message);
    }
  });
  $("reu-cr-pdf").addEventListener("click", async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    let html;
    try {
      html = documentCR(courante());
      if (!K().estLocal()) throw new Error("hors kit");
      const r = await fetch("api/pdf", { method: "POST", headers: { "Content-Type": "text/html; charset=utf-8", "X-Kit": "1" }, body: html });
      if (!(r.ok && (r.headers.get("Content-Type") || "").includes("application/pdf"))) throw new Error("PDF indisponible");
      K().telecharger(nomCR("pdf"), new Blob([new Uint8Array(await r.arrayBuffer())], { type: "application/pdf" }));
      K().toast("PDF du compte rendu enregistré dans vos téléchargements.");
    } catch (e) {
      if (html) {
        K().apercuDocuments([{ html, nom: nomCR("html") }], "Compte rendu de la réunion publique");
        K().toast("Dans l’aperçu : « Imprimer / enregistrer en PDF », puis « Enregistrer au format PDF ».");
      } else K().toast("PDF impossible : " + e.message);
    } finally {
      b.disabled = false;
    }
  });
  $("reu-cr-word").addEventListener("click", async () => {
    try {
      if (!window.ExportDOCX) throw new Error("module Word indisponible");
      const octets = await window.ExportDOCX.versDOCX(documentCR(courante()), {});
      K().telecharger(nomCR("docx"), new Blob([octets], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      K().toast("Compte rendu Word enregistré dans vos téléchargements.");
    } catch (e) {
      K().toast("Export Word impossible : " + e.message);
    }
  });

  /* ---------- Transcription intégrée au kit (Whisper installé en un clic, Windows) ---------- */
  let suiviIntegre = null;
  function enMo(o) {
    return Math.round((o || 0) / 1048576).toLocaleString("fr-FR") + " Mo";
  }
  async function majIntegre() {
    clearTimeout(suiviIntegre);
    const bloc = $("reu-integre");
    if (!(K() && K().estLocal())) return (bloc.hidden = true);
    let e;
    try {
      const r = await fetch("api/transcription", { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      e = await r.json();
    } catch (err) {
      return (bloc.hidden = true); // serveur d’une version antérieure : réglage manuel seulement
    }
    const texte = $("reu-integre-texte");
    const installer = $("reu-integre-installer");
    const demarrer = $("reu-integre-demarrer");
    const inst = e.installation;
    const enCours = inst && !["termine", "erreur"].includes(inst.etat);
    bloc.hidden = !e.possible && !e.actif;
    installer.hidden = true;
    demarrer.hidden = true;
    $("reu-integre-jauge-bloc").hidden = !enCours;
    if (e.actif) {
      texte.className = "retour retour-ok";
      texte.textContent = "✓ Transcription prête, sur ce poste (Whisper). Le son ne quitte pas l’ordinateur.";
    } else if (enCours) {
      texte.className = "retour";
      const pc = inst.total ? Math.floor((100 * inst.fait) / inst.total) : 0;
      $("reu-integre-jauge").style.width = pc + "%";
      texte.textContent =
        inst.message + (inst.etat === "telechargement" ? " " + enMo(inst.fait) + " sur " + enMo(inst.total) + " (" + pc + " %)." : "") +
        " Vous pouvez continuer à utiliser le kit pendant ce temps.";
      suiviIntegre = setTimeout(majIntegre, 1500);
    } else if (e.installe) {
      texte.className = "retour";
      texte.textContent = "Transcription installée, en cours de démarrage (chargement du modèle, jusqu’à une minute)…";
      demarrer.hidden = false;
      suiviIntegre = setTimeout(majIntegre, 3000);
    } else if (e.possible) {
      const erreur = inst && inst.etat === "erreur";
      texte.className = "retour" + (erreur ? " retour-erreur" : "");
      texte.textContent = erreur
        ? "✗ " + inst.message
        : "Pour transcrire, installez une fois pour toutes le moteur de transcription Whisper sur ce poste : un clic, environ 600 Mo à télécharger (10 à 20 minutes selon la connexion). Aucune commande à saisir.";
      installer.textContent = erreur ? "Reprendre l’installation" : "Installer la transcription sur ce poste";
      installer.hidden = false;
    }
    if (e.actif && !transcriptionEnCours) {
      // Le moteur intégré est le réglage par défaut : on y revient si l’adresse enregistrée ne répond pas.
      const m = lireMoteur();
      if (m.type !== "whispercpp" || m.url.replace(/\/+$/, "") !== "http://127.0.0.1:" + e.port) {
        try {
          await fetch(base(m) + (m.type === "openai" ? "/v1/models" : "/"), { cache: "no-store" });
        } catch (err) {
          $("reu-moteur-type").value = "whispercpp";
          $("reu-moteur-url").value = "http://127.0.0.1:" + e.port;
          ecrireMoteur();
        }
      }
    }
  }
  async function lancerIntegre(action) {
    try {
      const r = await fetch("api/transcription/" + action, { method: "POST", headers: { "X-Kit": "1" } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erreur || "HTTP " + r.status);
    } catch (e) {
      K().toast("Transcription : " + e.message);
    }
    setTimeout(majIntegre, 800);
  }
  $("reu-integre-installer").addEventListener("click", async () => {
    const ok = await K().confirmer({
      titre: "Installer la transcription sur ce poste",
      texte:
        "Le kit va télécharger le programme officiel whisper.cpp (GitHub, 21 Mo) et son modèle de reconnaissance vocale (Hugging Face, 547 Mo), " +
        "contrôler chaque fichier, puis les installer dans le dossier du kit. Seuls ces deux fichiers publics sont téléchargés : aucune donnée n’est envoyée. " +
        "Ensuite, la transcription fonctionnera sans Internet et démarrera avec le kit.",
      bouton: "Installer"
    });
    if (ok) lancerIntegre("installer");
  });
  $("reu-integre-demarrer").addEventListener("click", () => lancerIntegre("demarrer"));

  /* ---------- État des boutons ---------- */
  function majBoutons() {
    const local = K() && K().estLocal();
    const enCours = Boolean(enreg);
    $("reu-indicateur").textContent = local ? "Son conservé sur ce poste" : "Kit local requis";
    $("reu-demarrer").disabled = enCours || !local;
    $("reu-pause").disabled = !enCours;
    $("reu-pause").textContent = enreg && enreg.enPause ? "▶ Reprendre" : "❚❚ Pause";
    $("reu-arreter").disabled = !enCours;
    $("reu-ouvrir").disabled = enCours || Boolean(transcriptionEnCours);
    $("reu-transcrire").disabled = enCours || !son.complet || Boolean(transcriptionEnCours);
    $("reu-transcrire-stop").hidden = !transcriptionEnCours;
    $("reu-jauge-bloc").hidden = !transcriptionEnCours && !(courante() && courante().progression);
    const r = courante();
    $("reu-verser").disabled = !r || !r.interventions.some((it) => it.verser);
    $("reu-roles").disabled = !r || !r.interventions.length || (!rolesEnCours && !(window.AnalyseIA && window.AnalyseIA.ollamaPret && window.AnalyseIA.ollamaPret()));
    const cr = Boolean(r && (r.compteRendu || "").trim());
    $("reu-cr-word").disabled = !cr;
    $("reu-cr-pdf").disabled = !cr;
    $("reu-cr-apercu").disabled = !cr;
    $("reu-cr-texte").disabled = !cr;
  }

  async function afficher() {
    if (!charge) {
      charge = true;
      try {
        const lu = await K().Stockage.lire(FICHIER);
        if (lu && Array.isArray(lu.reunions)) etat = lu;
      } catch (e) {
        K().toast("Réunions : lecture impossible (" + e.message + ")");
      }
      if (!etat.reunions.length) nouvelleReunion();
      if (!courante()) etat.courante = etat.reunions[etat.reunions.length - 1].id;
      const m = lireMoteur();
      $("reu-moteur-type").value = m.type;
      $("reu-moteur-url").value = m.url;
      $("reu-moteur-modele").value = m.modele;
      remplirChoix();
      remplirFiche();
    }
    majIntegre();
    majBoutons();
  }

  window.Reunions = { afficher, _test: { decouper, texteDepuisSegments, silenceDeTete, regrouperConsecutives, masquerNoms, documentCR: (r) => documentCR(r || courante()), lireSousTitres, estAdresseLocale, enWav, horodatage, assemblerCR, tranches, dureePartie: (s) => (DUREE_PARTIE = s) } };
})();
