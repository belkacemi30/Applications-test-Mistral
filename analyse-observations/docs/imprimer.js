"use strict";
/* Bouton « Imprimer / enregistrer en PDF » des guides autonomes ; impression automatique avec ?imprimer=1
   (bouton « Imprimer / PDF » de l’application). Fichier externe : compatible avec la politique de sécurité du kit. */
(function () {
  var b = document.getElementById("btn-imprimer");
  if (b) b.addEventListener("click", function () { window.print(); });
  if (/[?&]imprimer=1(&|$)/.test(location.search)) {
    window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 300); });
  }
})();
