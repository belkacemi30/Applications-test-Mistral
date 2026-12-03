#!/usr/bin/env python3
"""Génération des guides HTML autonomes et imprimables du kit (charte Campus IAlès).

Chaque guide Markdown de docs/ devient docs/<NOM>.html :
  - page de couverture (photo d'Alès, logo IAlès, titre, version) ;
  - sommaire numéroté ;
  - contenu mis en forme (encadrés, tableaux, infographies SVG intégrées) ;
  - impression A4 professionnelle : marges, pied de page « Campus IAlès — titre · page x / y »,
    aucun tableau, encadré ou infographie coupé entre deux pages.
Le fichier est AUTONOME : photo, logo et infographies sont intégrés (aucune ressource externe).
Seul docs/imprimer.js (même dossier) ajoute le bouton « Imprimer / PDF » ; sans lui, Ctrl+P suffit.
Aucun HTML du Markdown n'est interprété : tout le texte est échappé.
"""
import base64
import html
import re
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOCS = RACINE / "docs"

GUIDES = {
    "GUIDE_INSTALLATION": ("Guide d’installation", "Mettre en place et utiliser le kit, sans rien installer", "Commissaires enquêteurs"),
    "GUIDE_USAGE_ANONYMISATION": ("Guide d’usage", "Pseudonymisation et anonymisation des observations du public", "Commissaires enquêteurs"),
    "GRILLE_MODELES": ("Grille des modèles d’IA", "Choisir le modèle local adapté à l’ordinateur", "Référents techniques"),
    "RAPPORT_ANONYMISATION": ("Rapport d’anonymisation", "Registre de démonstration et module d’anonymisation du kit", "Référents et délégués à la protection des données"),
}


def _data_uri(chemin, type_mime):
    return "data:" + type_mime + ";base64," + base64.b64encode(chemin.read_bytes()).decode("ascii")


def _svg_integre(nom, prefixe):
    """SVG intégré, identifiants préfixés pour éviter les collisions entre infographies d'une même page."""
    f = DOCS / "infographies" / (nom + ".svg")
    if not f.exists():
        return None
    s = f.read_text(encoding="utf-8")
    s = re.sub(r"<\?xml[^>]*\?>", "", s).strip()
    ids = set(re.findall(r'\bid="([^"]+)"', s))
    for i in ids:
        s = re.sub(r'\bid="' + re.escape(i) + '"', 'id="' + prefixe + i + '"', s)
        s = s.replace("url(#" + i + ")", "url(#" + prefixe + i + ")")
    s = re.sub(r'aria-labelledby="([^"]+)"', lambda m: 'aria-labelledby="' + " ".join(prefixe + x for x in m.group(1).split()) + '"', s)
    return s.replace("<svg ", '<svg width="100%" preserveAspectRatio="xMidYMid meet" ', 1)


def en_ligne(texte):
    """Gras, italique, code, liens — tout est échappé ; seuls http(s) et liens relatifs sont conservés."""
    sortie, pos = [], 0
    motif = re.compile(r"(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))")
    for m in motif.finditer(texte):
        sortie.append(html.escape(texte[pos:m.start()]))
        s = m.group(0)
        if m.group(1):
            sortie.append("<code>" + html.escape(s[1:-1]) + "</code>")
        elif m.group(2):
            sortie.append("<strong>" + en_ligne(s[2:-2]) + "</strong>")
        elif m.group(3):
            sortie.append("<em>" + en_ligne(s[1:-1]) + "</em>")
        else:
            lib, href = re.match(r"^\[([^\]]+)\]\(([^)\s]+)\)$", s).groups()
            if re.match(r"^https?://", href):
                sortie.append(f'<a class="externe" href="{html.escape(href)}" rel="noopener noreferrer">{html.escape(lib)}</a>'
                              f'<span class="url"> ({html.escape(href)})</span>')
            elif re.match(r"^[\w./-]+$", href):
                sortie.append(f'<a href="{html.escape(re.sub(r"[.]md$", ".html", href))}">{html.escape(lib)}</a>')
            else:
                sortie.append(html.escape(lib))
        pos = m.end()
    sortie.append(html.escape(texte[pos:]))
    return "".join(sortie)


def _ident(t):
    return "sec-" + re.sub(r"[^a-z0-9]+", "-", re.sub(r"[`*]", "", t).lower()).strip("-")[:60]


def md_vers_html(md, prefixe_svg="ig"):
    """Markdown (sous-ensemble des guides) → (HTML, titres h2, titre h1)."""
    lignes = md.replace("\r\n", "\n").split("\n")
    h, i, sommaire, titre1, n_fig = [], 0, [], "", 0
    est_liste = lambda l: re.match(r"^(\s*)([-*+]|\d+[.)])\s+", l)
    est_tableau = lambda l: re.match(r"^\s*\|.*\|\s*$", l)
    while i < len(lignes):
        l = lignes[i]
        if not l.strip():
            i += 1
            continue
        m = re.match(r"^\s*<!--\s*infographie:\s*([a-z0-9-]+)\s*(?:\|\s*(.*?))?\s*-->\s*$", l)
        if m:
            n_fig += 1
            svg = _svg_integre(m.group(1), f"{prefixe_svg}{n_fig}-")
            if svg:
                legende = m.group(2) or ""
                h.append(f'<figure class="infographie">{svg}'
                         + (f"<figcaption>Figure {n_fig} — {html.escape(legende)}</figcaption>" if legende else "") + "</figure>")
            i += 1
            continue
        if l.lstrip().startswith("<!--"):
            while i < len(lignes) and "-->" not in lignes[i]:
                i += 1
            i += 1
            continue
        if l.startswith("```"):
            bloc = []
            i += 1
            while i < len(lignes) and not lignes[i].startswith("```"):
                bloc.append(lignes[i])
                i += 1
            i += 1
            h.append("<pre><code>" + html.escape("\n".join(bloc)) + "</code></pre>")
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", l)
        if m:
            n, t = len(m.group(1)), m.group(2)
            if n == 1 and not titre1:
                titre1 = t
                i += 1
                continue
            ident = _ident(t)
            if n == 2:
                sommaire.append((ident, t))
                num = re.match(r"^(\d+|Annexe)[.)]?\s*[—-]?\s*(.*)$", t)
                if num:
                    h.append(f'<h2 id="{ident}"><span class="num">{html.escape(num.group(1))}</span>{en_ligne(num.group(2))}</h2>')
                else:
                    h.append(f'<h2 id="{ident}">{en_ligne(t)}</h2>')
            else:
                h.append(f'<h{n} id="{ident}">{en_ligne(t)}</h{n}>')
            i += 1
            continue
        if re.match(r"^\s*(---|\*\*\*)\s*$", l):
            h.append("<hr>")
            i += 1
            continue
        if l.lstrip().startswith(">"):
            bloc = []
            while i < len(lignes) and lignes[i].lstrip().startswith(">"):
                bloc.append(re.sub(r"^\s*>\s?", "", lignes[i]))
                i += 1
            h.append('<aside class="encadre">' + md_vers_html("\n".join(bloc), prefixe_svg + "q")[0] + "</aside>")
            continue
        if est_tableau(l) and i + 1 < len(lignes) and re.match(r"^\s*\|?\s*:?-{2,}", lignes[i + 1]):
            cel = lambda x: [c.strip() for c in x.strip().strip("|").split("|")]
            entete = cel(l)
            i += 2
            corps = []
            while i < len(lignes) and est_tableau(lignes[i]):
                corps.append(cel(lignes[i]))
                i += 1
            h.append('<div class="tableau"><table><thead><tr>' + "".join(f'<th scope="col">{en_ligne(c)}</th>' for c in entete)
                     + "</tr></thead><tbody>"
                     + "".join("<tr>" + "".join(f"<td>{en_ligne(c)}</td>" for c in r) + "</tr>" for r in corps) + "</tbody></table></div>")
            continue
        if est_liste(l):
            ordonnee = bool(re.match(r"^\s*\d+[.)]", l))
            base = len(l) - len(l.lstrip())
            items = []
            while i < len(lignes) and (est_liste(lignes[i]) or (lignes[i].startswith(" ") and lignes[i].strip() and items)):
                x = lignes[i]
                r = len(x) - len(x.lstrip())
                mm = re.match(r"^(\s*)([-*+]|\d+[.)])\s+(.*)$", x)
                if mm and r <= base + 1:
                    items.append([mm.group(3), []])
                elif mm:
                    items[-1][1].append(mm.group(3))
                else:
                    items[-1][0] += " " + x.strip()
                i += 1
            balise = "ol" if ordonnee else "ul"

            def item(t):
                case = re.match(r"^\[( |x)\]\s+(.*)$", t)
                if case:
                    return f'<li class="case"><span class="carre">{"✓" if case.group(1) == "x" else ""}</span>{en_ligne(case.group(2))}'
                return "<li>" + en_ligne(t)

            h.append(f"<{balise}>" + "".join(
                item(t) + ("<ul>" + "".join(f"<li>{en_ligne(s)}</li>" for s in sous) + "</ul>" if sous else "") + "</li>"
                for t, sous in items) + f"</{balise}>")
            continue
        para = []
        while i < len(lignes) and lignes[i].strip() and not re.match(r"^(#{1,6})\s|^```|^\s*<!--", lignes[i]) and not est_liste(lignes[i]) \
                and not lignes[i].lstrip().startswith(">") and not est_tableau(lignes[i]):
            para.append(lignes[i].strip())
            i += 1
        h.append("<p>" + en_ligne(" ".join(para)) + "</p>")
    return "\n".join(h), sommaire, titre1


STYLE = """
:root{--nuit:#0E2747;--ardoise:#334155;--texte:#1F2937;--doux:#64748B;--bord:#D7DEE8;--pastel:#DCE8F7;--pastel-clair:#F4F7FB;--vert:#0B7A55;--vert-clair:#E7F3EE;color-scheme:light}
*{box-sizing:border-box}
html{background:#E9EDF2}
body{margin:0;font-family:"Segoe UI",-apple-system,Roboto,Arial,sans-serif;color:var(--texte);line-height:1.6;font-size:15.5px}
.page{width:210mm;max-width:100%;margin:24px auto;background:#fff;box-shadow:0 6px 28px rgba(15,23,42,.14)}
.barre{position:sticky;top:0;z-index:5;display:flex;justify-content:center;gap:12px;padding:10px;background:rgba(14,39,71,.94);color:#fff;font-size:14px}
.barre button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:8px 16px;background:#fff;color:var(--nuit);cursor:pointer}
.couverture{position:relative;min-height:297mm;display:flex;flex-direction:column;color:#fff;background:var(--nuit)}
.couverture .photo{height:118mm;background-size:cover;background-position:30% 62%;position:relative}
.couverture .photo::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,39,71,.05) 0%,rgba(14,39,71,.35) 60%,var(--nuit) 100%)}
.couverture .logo{position:absolute;left:18mm;top:14mm;z-index:2;background:#fff;border-radius:12px;padding:8px 14px;height:22mm;box-shadow:0 6px 24px rgba(0,0,0,.25)}
.couverture .corps{padding:10mm 18mm 0;flex:1}
.couverture .association{margin:0;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#BFD3EE;font-weight:600}
.couverture .devise{margin:4px 0 0;font-size:15px;color:#DCE8F7}
.couverture h1{margin:20mm 0 4mm;font-size:40px;line-height:1.15;letter-spacing:-.01em}
.couverture .sous-titre{margin:0;font-size:19px;color:#DCE8F7;max-width:150mm}
.couverture .filet{width:28mm;height:4px;background:#7FB9A3;border-radius:2px;margin:9mm 0}
.couverture dl{display:grid;grid-template-columns:auto 1fr;gap:3px 16px;margin:0;font-size:14px}
.couverture dt{color:#9FB6D3}
.couverture dd{margin:0}
.couverture .pied-couv{padding:8mm 18mm 10mm;font-size:11px;color:#9FB6D3;border-top:1px solid rgba(255,255,255,.15)}
.sommaire{padding:16mm 18mm 10mm}
.sommaire h2{font-size:22px;color:var(--nuit);margin:0 0 6mm;border:0;padding:0}
.sommaire ol{list-style:none;margin:0;padding:0;counter-reset:s}
.sommaire li{display:flex;align-items:baseline;gap:10px;padding:7px 0;border-bottom:1px dotted var(--bord);font-size:15.5px}
.sommaire li a{color:var(--texte);text-decoration:none}
.sommaire .n{display:inline-block;min-width:26px;height:26px;border-radius:13px;background:var(--pastel);color:var(--nuit);font-weight:700;font-size:13px;text-align:center;line-height:26px}
.contenu{padding:6mm 18mm 16mm}
.contenu h2{display:flex;align-items:center;gap:12px;margin:12mm 0 4mm;font-size:22px;color:var(--nuit);padding-bottom:3mm;border-bottom:2px solid var(--pastel)}
.contenu h2 .num{flex:none;min-width:34px;height:34px;padding:0 8px;border-radius:17px;background:var(--nuit);color:#fff;font-size:15px;line-height:34px;text-align:center}
.contenu h3{margin:7mm 0 2mm;font-size:17px;color:var(--nuit)}
.contenu p{margin:0 0 3mm}
.contenu ul,.contenu ol{margin:0 0 4mm;padding-left:22px}
.contenu li{margin:0 0 1.5mm}
.contenu li.case{list-style:none;margin-left:-22px;display:flex;gap:10px;align-items:baseline}
.carre{flex:none;width:15px;height:15px;border:1.5px solid var(--ardoise);border-radius:3px;display:inline-block;font-size:11px;line-height:13px;text-align:center}
.contenu a{color:#1D4E89}
.encadre{margin:4mm 0 6mm;padding:4mm 5mm;background:var(--pastel-clair);border-left:4px solid var(--nuit);border-radius:0 10px 10px 0}
.encadre p:last-child{margin-bottom:0}
.tableau{margin:3mm 0 6mm;border:1px solid var(--bord);border-radius:10px;overflow:hidden}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:8px 10px;text-align:left;vertical-align:top;border-bottom:1px solid var(--bord)}
thead th{background:var(--nuit);color:#fff;font-weight:600}
tbody tr:nth-child(even) td{background:var(--pastel-clair)}
code{font-family:Consolas,"Cascadia Mono",monospace;font-size:.9em;background:#EEF2F7;padding:1px 5px;border-radius:4px}
pre{background:#0F1F36;color:#E2E8F0;padding:4mm 5mm;border-radius:10px;white-space:pre-wrap;word-break:break-word;font-size:13.5px}
pre code{background:none;color:inherit;padding:0}
.infographie{margin:5mm 0 7mm;padding:4mm;border:1px solid var(--bord);border-radius:12px;background:#fff}
.infographie svg{display:block;width:100%;height:auto}
.infographie figcaption{margin-top:2mm;font-size:12.5px;color:var(--doux);text-align:center;font-style:italic}
.url{display:none;color:var(--doux);font-size:.85em}
.fin{margin:12mm 18mm 14mm;padding-top:4mm;border-top:1px solid var(--bord);font-size:12px;color:var(--doux)}
@media (max-width:820px){.page{margin:0;width:100%}.couverture{min-height:auto}.couverture h1{font-size:30px;margin-top:10mm}.contenu,.sommaire{padding-left:16px;padding-right:16px}}
@page{size:A4;margin:16mm 15mm 18mm 15mm;@bottom-left{font:9pt "Segoe UI",Arial,sans-serif;color:#64748B}@bottom-right{content:"page " counter(page) " / " counter(pages);font:9pt "Segoe UI",Arial,sans-serif;color:#64748B}}
@page couverture{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
@media print{
 html,body{background:#fff}
 body{font-size:10.5pt}
 .barre{display:none}
 .page{width:auto;margin:0;box-shadow:none}
 .couverture{page:couverture;height:297mm;min-height:297mm;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .sommaire{padding:0 0 4mm;break-after:page}
 .contenu{padding:0}
 .contenu h2{margin-top:9mm;break-after:avoid;font-size:16pt}
 .contenu h3{break-after:avoid}
 .tableau,.infographie,.encadre,pre,figure,li.case{break-inside:avoid}
 thead{display:table-header-group}
 tr{break-inside:avoid}
 p{orphans:3;widows:3}
 a{color:inherit;text-decoration:none}
 .url{display:inline}
 .contenu h2 .num,thead th,tbody tr:nth-child(even) td,.encadre,.sommaire .n,pre{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .fin{margin:8mm 0 0}
}
.titre-courant{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
"""


def page_guide(nom, md, version, date):
    titre, sous_titre, public = GUIDES.get(nom, (nom.replace("_", " ").title(), "", ""))
    contenu, sommaire, _ = md_vers_html(md, prefixe_svg=nom.lower()[:4])
    titre_css = titre.replace("\\", "").replace('"', "")
    photo = _data_uri(RACINE / "assets" / "ales-gardon.jpg", "image/jpeg")
    logo = _data_uri(RACINE / "assets" / "logo-iales.png", "image/png")
    lignes_sommaire = "".join(
        f'<li><span class="n">{html.escape(re.match(r"^(\d+|A)", t).group(1) if re.match(r"^(\d+|Annexe)", t) else "•")}</span>'
        f'<a href="#{i}">{html.escape(re.sub(r"^(\d+|Annexe)[.)]?\s*[—-]?\s*", "", re.sub(r"[`*]", "", t)))}</a></li>'
        for i, t in sommaire)
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="no-referrer">
<title>{html.escape(titre)} — Campus IAlès · kit Analyse des observations {html.escape(version)}</title>
<style>{STYLE}</style>
<style>@page{{@bottom-left{{content:"Campus IAlès — {titre_css}"}}}}</style>
</head>
<body>
<div class="barre"><span>{html.escape(titre)} — version {html.escape(version)}</span><button type="button" id="btn-imprimer">Imprimer / enregistrer en PDF</button></div>
<div class="page">
<section class="couverture" aria-label="Couverture">
  <div class="photo" style="background-image:url('{photo}')" role="img" aria-label="Alès, le Gardon et son vieux pont"></div>
  <img class="logo" src="{logo}" alt="Logo IAlès — Campus IA, Université populaire">
  <div class="corps">
    <p class="association">Campus IAlès en Occitanie</p>
    <p class="devise">« IAlès » – Université populaire de l’intelligence artificielle</p>
    <h1>{html.escape(titre)}</h1>
    <p class="sous-titre">{html.escape(sous_titre)}</p>
    <div class="filet"></div>
    <dl>
      <dt>Application</dt><dd>Kit « Analyse des observations » — poste de travail local du commissaire enquêteur</dd>
      <dt>Public</dt><dd>{html.escape(public)}</dd>
      <dt>Version</dt><dd>{html.escape(version)} — {html.escape(date)}</dd>
    </dl>
  </div>
  <div class="pied-couv">Photo : Alès, le Gardon et son vieux pont — Krzysztof Golik, CC BY-SA 4.0, Wikimedia Commons. Document autonome : il fonctionne sans Internet.</div>
</section>
<h1 class="titre-courant">{html.escape(titre)}</h1>
<nav class="sommaire" aria-label="Sommaire"><h2>Sommaire</h2><ol>{lignes_sommaire}</ol></nav>
<main class="contenu">
{contenu}
</main>
<p class="fin">Campus IAlès en Occitanie — « IAlès » – Université populaire de l’intelligence artificielle · Kit « Analyse des observations » {html.escape(version)} · Données personnelles : traitement local par défaut, RGPD.</p>
</div>
<script src="imprimer.js"></script>
</body>
</html>
"""


def generer_guides(noms=None):
    version = (RACINE / "VERSION").read_text(encoding="utf-8").strip()
    m = re.search(r'date:\s*"(\d{4})-(\d{2})-(\d{2})"', (RACINE / "js" / "version.js").read_text(encoding="utf-8"))
    date = f"{m.group(3)}/{m.group(2)}/{m.group(1)}" if m else ""
    faits = []
    for nom in noms or GUIDES:
        md = (DOCS / f"{nom}.md").read_text(encoding="utf-8")
        (DOCS / f"{nom}.html").write_text(page_guide(nom, md, version, date), encoding="utf-8")
        faits.append(nom + ".html")
    print("✓ Guides HTML autonomes générés : " + ", ".join(faits))
    return faits


if __name__ == "__main__":
    generer_guides()
