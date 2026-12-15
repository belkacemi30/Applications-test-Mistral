"use strict";
/* =========================================================================
 * Questions juridiques : première analyse par l'IA LOCALE (Ollama), recherches
 * préparées sur Légifrance, textes de référence, cas vécus de la compagnie.
 * La question reste sur ce poste (l'IA externe n'est pas utilisée ici) ; les
 * liens Légifrance ne s'ouvrent que sur un clic du commissaire enquêteur.
 * ========================================================================= */
(function () {
  const $ = (id) => document.getElementById(id);
  const K = () => window.Kit;
  const FICHIER = "questions-juridiques.json";
  const LEGIFRANCE = "https://www.legifrance.gouv.fr/search/all?tab_selection=all&searchField=ALL&query=";
  const JURISPRUDENCE = "https://www.legifrance.gouv.fr/search/cetat?tab_selection=cetat&searchField=ALL&query=";
  const CODE = (id) => "https://www.legifrance.gouv.fr/codes/texte_lc/" + id + "/";
  const ENV = "LEGITEXT000006074220";
  const CRPA = "LEGITEXT000031366350";
  const PATRIMOINE = "LEGITEXT000006074236";
  const EXPRO = "LEGITEXT000006074224";
  const URBA = "LEGITEXT000006074075";

  const TEXTES = [
    {
      theme: "Enquête publique environnementale",
      liens: [
        ["Code de l’environnement (texte intégral)", CODE(ENV)],
        ["Art. L.123-1 à L.123-18 : champ, déroulement, rapport et conclusions", "art L123-1 code de l'environnement"],
        ["Art. R.123-1 à R.123-27 : procédure de l’enquête", "art R123-1 code de l'environnement"],
        ["Art. R.123-17 : réunion d’information et d’échange avec le public", "article R123-17 code de l'environnement"],
        ["Art. R.123-18 et R.123-19 : clôture, procès-verbal de synthèse, rapport", "article R123-19 code de l'environnement"]
      ]
    },
    {
      theme: "Autres procédures de participation",
      liens: [
        ["Art. L.123-19 : participation du public par voie électronique", "article L123-19 code de l'environnement"],
        ["Art. L.181-10-1 : consultation parallélisée (autorisation environnementale)", "article L181-10-1 code de l'environnement"],
        ["Art. R.181-35 à R.181-38-1 : déroulement de la consultation", "article R181-36 code de l'environnement"],
        ["Code de l’expropriation (enquête préalable à la DUP)", CODE(EXPRO)],
        ["Code de l’urbanisme (documents d’urbanisme)", CODE(URBA)]
      ]
    },
    {
      theme: "Accès aux documents et données personnelles",
      liens: [
        ["Code des relations entre le public et l’administration (texte intégral)", CODE(CRPA)],
        ["Art. L.311-1 à L.311-9 CRPA : droit d’accès aux documents administratifs", "article L311-1 code des relations entre le public et l'administration"],
        ["Art. L.312-1-2 CRPA : publication de documents comportant des données personnelles", "article L312-1-2 code des relations entre le public et l'administration"],
        ["RGPD (règlement (UE) 2016/679), EUR-Lex", "https://eur-lex.europa.eu/eli/reg/2016/679/oj"],
        ["CADA : fiche « Enquête publique »", "https://www.cada.fr/administration/enquete-publique"]
      ]
    },
    {
      theme: "Archives",
      liens: [
        ["Code du patrimoine (texte intégral)", CODE(PATRIMOINE)],
        ["Art. L.211-1 et L.211-4 : archives publiques", "article L211-4 code du patrimoine"],
        ["Art. L.212-2 : élimination des archives publiques", "article L212-2 code du patrimoine"]
      ]
    }
  ];
  const CAS = [{ fichier: "docs/cas-vecus/CAS_01_ENREGISTREMENT_AUDIO_REUNION_PUBLIQUE.md", titre: "Cas n° 1 — Enregistrement audio d’une réunion publique (consultation L.181-10-1) : communication, mise en ligne, effet du compte rendu" }];

  const CONSIGNE =
    "Tu es un assistant de recherche juridique pour des commissaires enquêteurs en France (enquêtes publiques, consultations du public, " +
    "code de l'environnement, code de l'expropriation, code de l'urbanisme, CRPA, RGPD, code du patrimoine). " +
    "Réponds en français, avec prudence. Ne cite un article ou une décision que si tu en es sûr ; sinon, dis-le dans « points_a_verifier ». " +
    "N'invente jamais de numéro de décision ni de date. Distingue ce que disent les textes de ce qui relève de l'interprétation ou des bonnes pratiques. " +
    "Réponds UNIQUEMENT par un objet JSON de la forme : " +
    '{"reponse_courte":"2 à 4 phrases","analyse":["paragraphe",...],"textes":[{"reference":"art. L.123-13 du code de l\'environnement","objet":"ce que prévoit ce texte, en une phrase"}],' +
    '"jurisprudence":[{"reference":"juridiction, date, numéro (seulement si certain)","apport":"..."}],"points_a_verifier":["..."],"recherches":["requête courte pour Légifrance",...]}';

  let historique = [];
  let charge = false;
  let enCours = null;

  const el = (balise, classe, texte) => {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte != null) e.textContent = texte;
    return e;
  };
  /** Paragraphe avec le gras « **…** » des réponses de l'IA rendu sans HTML brut. */
  function riche(balise, classe, s) {
    const e = el(balise, classe);
    String(s)
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1$2")
      .split(/\*\*(.+?)\*\*/)
      .forEach((morceau, i) => e.appendChild(i % 2 ? el("strong", "", morceau) : document.createTextNode(morceau)));
    return e;
  }
  function lien(texte, cible) {
    const a = el("a", "", texte);
    a.href = /^https?:/.test(cible) ? cible : LEGIFRANCE + encodeURIComponent(cible);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  function etatMsg(t, c) {
    $("jur-etat").textContent = t;
    $("jur-etat").className = "retour " + (c || "");
  }
  /** Données personnelles visibles dans la question (contrôle simple, non exhaustif). */
  function donneesPersonnelles(q) {
    const motifs = [];
    if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(q)) motifs.push("une adresse électronique");
    if (/(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/.test(q)) motifs.push("un numéro de téléphone");
    if (/\b(M\.|Mme|Monsieur|Madame)\s+[A-ZÉÈ][a-zéèëï-]+/.test(q)) motifs.push("un nom de personne");
    return motifs;
  }
  function liste(arr) {
    return (Array.isArray(arr) ? arr : []).filter((x) => x != null && String(typeof x === "object" ? x.reference || "" : x).trim());
  }

  function rendreReponse(entree, zone) {
    zone.textContent = "";
    const r = entree.reponse || {};
    const bloc = el("div", "jur-reponse");
    bloc.appendChild(el("p", "jur-avertissement", "Réponse proposée par l’IA locale (" + (entree.modele || "modèle local") + ") le " + new Date(entree.date).toLocaleString("fr-FR") + " — à vérifier sur Légifrance avant tout usage."));
    if (r.reponse_courte) {
      bloc.appendChild(el("h3", "", "En bref"));
      bloc.appendChild(riche("p", "jur-bref", r.reponse_courte));
    }
    const analyse = liste(r.analyse);
    if (analyse.length) {
      bloc.appendChild(el("h3", "", "Analyse"));
      analyse.forEach((p) => bloc.appendChild(riche("p", "", p)));
    }
    const textes = liste(r.textes);
    if (textes.length) {
      bloc.appendChild(el("h3", "", "Textes cités — à vérifier"));
      const ul = el("ul", "jur-liste");
      for (const t of textes) {
        const li = el("li");
        li.appendChild(lien(String(t.reference), String(t.reference)));
        if (t.objet) li.appendChild(riche("span", "", " — " + t.objet));
        ul.appendChild(li);
      }
      bloc.appendChild(ul);
    }
    const juris = liste(r.jurisprudence);
    if (juris.length) {
      bloc.appendChild(el("h3", "", "Jurisprudence citée — à vérifier"));
      const ul = el("ul", "jur-liste");
      for (const j of juris) {
        const li = el("li");
        const a = lien(String(j.reference), String(j.reference));
        a.href = JURISPRUDENCE + encodeURIComponent(String(j.reference));
        li.appendChild(a);
        if (j.apport) li.appendChild(riche("span", "", " — " + j.apport));
        ul.appendChild(li);
      }
      bloc.appendChild(ul);
    }
    const points = liste(r.points_a_verifier);
    if (points.length) {
      bloc.appendChild(el("h3", "", "Points à vérifier"));
      const ul = el("ul", "jur-liste");
      points.forEach((p) => ul.appendChild(riche("li", "", p)));
      bloc.appendChild(ul);
    }
    const recherches = liste(r.recherches);
    if (recherches.length) {
      bloc.appendChild(el("h3", "", "Recherches proposées sur Légifrance"));
      const p = el("p", "jur-recherches");
      recherches.forEach((q) => p.appendChild(lien(String(q) + " ↗", String(q))));
      bloc.appendChild(p);
    }
    zone.appendChild(bloc);
  }

  function rendreHistorique() {
    const zone = $("jur-historique");
    zone.textContent = "";
    if (!historique.length) {
      zone.appendChild(el("p", "aide", "Aucune question pour l’instant. Elles sont conservées sur ce poste."));
      $("jur-exporter").disabled = true;
      return;
    }
    $("jur-exporter").disabled = false;
    historique
      .slice()
      .reverse()
      .forEach((h) => {
        const d = el("details", "jur-ancienne");
        const s = el("summary", "", new Date(h.date).toLocaleDateString("fr-FR") + " — " + (h.question.length > 140 ? h.question.slice(0, 140) + "…" : h.question));
        d.appendChild(s);
        const q = el("p", "jur-question-rappel", h.question);
        d.appendChild(q);
        const z = el("div");
        rendreReponse(h, z);
        d.appendChild(z);
        const suppr = el("button", "doux", "Supprimer cette question");
        suppr.type = "button";
        suppr.addEventListener("click", async () => {
          historique = historique.filter((x) => x !== h);
          await sauver();
          rendreHistorique();
        });
        d.appendChild(suppr);
        zone.appendChild(d);
      });
  }
  async function sauver() {
    try {
      await K().Stockage.ecrire(FICHIER, { questions: historique });
    } catch (e) {
      K().toast("Questions juridiques : " + e.message);
    }
  }

  function rendreTextes() {
    const zone = $("jur-textes");
    zone.textContent = "";
    for (const g of TEXTES) {
      const b = el("div", "jur-groupe");
      b.appendChild(el("h3", "", g.theme));
      const ul = el("ul", "jur-liste");
      for (const [t, c] of g.liens) {
        const li = el("li");
        li.appendChild(lien(t + " ↗", c));
        ul.appendChild(li);
      }
      b.appendChild(ul);
      zone.appendChild(b);
    }
  }
  function rendreCas() {
    const zone = $("jur-cas");
    zone.textContent = "";
    for (const c of CAS) {
      const d = el("details", "jur-cas");
      d.appendChild(el("summary", "", c.titre));
      const corps = el("div", "guide-contenu");
      d.appendChild(corps);
      const numCas = CAS.indexOf(c) + 1;
      // Chargé tout de suite (et non à l’ouverture) : ses parties figurent dans le menu « Chapitres ».
      (async () => {
        try {
          const r = await fetch(c.fichier, { cache: "no-cache" });
          if (!r.ok) throw new Error("HTTP " + r.status);
          window.Markdown.rendre(await r.text(), corps, { decalageTitres: 2 });
          corps.querySelectorAll("a[href^='http']").forEach((a) => {
            a.target = "_blank";
            a.rel = "noopener noreferrer";
          });
          // Parties du cas (« 1. Les faits »…) : sous-chapitres numérotés C1.1, C1.2… comme dans le guide.
          let k = 0;
          corps.querySelectorAll("h4").forEach((h) => {
            k += 1;
            const tn = [...h.childNodes].find((x) => x.nodeType === 3 && x.nodeValue.trim());
            if (tn) tn.nodeValue = tn.nodeValue.replace(/^\s*\d+\.\s*/, "");
            h.classList.add("jur-cas-partie");
            if (!h.id) h.id = "cas-" + numCas + "-p" + k;
            h.dataset.numCas = "C" + numCas + "." + k;
          });
          document.dispatchEvent(new CustomEvent("kit:chapitres-maj", { detail: "juridique" }));
        } catch (e) {
          corps.textContent = "Cas introuvable : " + e.message;
        }
      })();
      zone.appendChild(d);
    }
  }

  $("jur-legifrance").addEventListener("click", () => ouvrirRecherche(LEGIFRANCE));
  $("jur-jurisprudence").addEventListener("click", () => ouvrirRecherche(JURISPRUDENCE));
  function ouvrirRecherche(base) {
    const q = $("jur-question").value.trim();
    if (!q) return K().toast("Saisissez d’abord quelques mots");
    const motifs = donneesPersonnelles(q);
    if (motifs.length) return etatMsg("La question semble contenir " + motifs.join(", ") + " : retirez-les avant de chercher sur Internet.", "retour-erreur");
    // Requête courte : les mots significatifs suffisent au moteur de Légifrance.
    const mots = q
      .replace(/[«»"“”?!.,;:()]/g, " ")
      .split(/\s+/)
      .filter((m) => m.length > 3 || /^[LRD]\.?\d/.test(m))
      .slice(0, 12)
      .join(" ");
    window.open(base + encodeURIComponent(mots), "_blank", "noopener,noreferrer");
  }

  $("jur-demander").addEventListener("click", async () => {
    if (enCours) {
      enCours.abort();
      return;
    }
    const q = $("jur-question").value.trim();
    if (q.length < 15) return K().toast("Décrivez la situation en une ou deux phrases");
    const motifs = donneesPersonnelles(q);
    if (motifs.length) return etatMsg("La question semble contenir " + motifs.join(", ") + " : décrivez la situation sans identifier personne, puis relancez.", "retour-erreur");
    const IA = window.AnalyseIA;
    if (!IA || !IA.ollamaPret || !IA.ollamaPret()) return etatMsg("L’IA locale n’est pas prête : vérifiez « Votre IA locale » sur l’Accueil (Ollama et un modèle).", "retour-erreur");
    enCours = new AbortController();
    $("jur-demander").textContent = "Interrompre";
    etatMsg("Analyse en cours par l’IA locale… (une à quelques minutes selon l’ordinateur)");
    $("jur-reponse").textContent = "";
    try {
      const reponse = await IA.appelLocal(
        [
          { role: "system", content: CONSIGNE },
          { role: "user", content: "Question du commissaire enquêteur :\n" + q }
        ],
        { maxTokens: 2000, signal: enCours.signal }
      );
      const entree = { date: new Date().toISOString(), question: q, modele: IA.etat && IA.etat.ollama ? IA.etat.ollama.modele : "", reponse };
      historique.push(entree);
      if (historique.length > 200) historique = historique.slice(-200);
      await sauver();
      rendreReponse(entree, $("jur-reponse"));
      rendreHistorique();
      etatMsg("✓ Analyse terminée. Vérifiez chaque texte cité sur Légifrance.", "retour-ok");
    } catch (e) {
      etatMsg(e.name === "AbortError" ? "Analyse interrompue." : "✗ Analyse impossible : " + e.message, "retour-erreur");
    } finally {
      enCours = null;
      $("jur-demander").textContent = "Analyser avec l’IA locale";
    }
  });

  $("jur-exporter").addEventListener("click", () => {
    const lignes = ["# Questions juridiques — kit du commissaire enquêteur", "", "> Réponses proposées par une IA locale : pistes de recherche à vérifier sur Légifrance, pas des avis juridiques.", ""];
    for (const h of historique) {
      const r = h.reponse || {};
      lignes.push("## " + new Date(h.date).toLocaleDateString("fr-FR") + " — question", "", h.question, "");
      if (r.reponse_courte) lignes.push("**En bref.** " + r.reponse_courte, "");
      liste(r.analyse).forEach((p) => lignes.push(String(p), ""));
      const t = liste(r.textes);
      if (t.length) lignes.push("**Textes cités (à vérifier)**", "", ...t.map((x) => "- " + x.reference + (x.objet ? " — " + x.objet : "")), "");
      const j = liste(r.jurisprudence);
      if (j.length) lignes.push("**Jurisprudence citée (à vérifier)**", "", ...j.map((x) => "- " + x.reference + (x.apport ? " — " + x.apport : "")), "");
      const p = liste(r.points_a_verifier);
      if (p.length) lignes.push("**Points à vérifier**", "", ...p.map((x) => "- " + x), "");
    }
    K().telecharger("questions-juridiques.md", lignes.join("\n"), "text/markdown;charset=utf-8");
  });

  async function afficher() {
    if (charge) return;
    charge = true;
    rendreTextes();
    rendreCas();
    try {
      const lu = await K().Stockage.lire(FICHIER);
      if (lu && Array.isArray(lu.questions)) historique = lu.questions;
    } catch (e) {
      /* historique absent */
    }
    rendreHistorique();
  }

  window.Juridique = { afficher, _test: { donneesPersonnelles } };
})();
