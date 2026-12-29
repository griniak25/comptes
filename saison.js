// Couleurs et dessin de la saison en cours. Chargé avant l'affichage, pour éviter un changement de couleur visible.
// Pour voir une autre saison : ajouter ?demo&saison=ete à l'adresse (hiver, printemps, ete, automne).
(function () {
  'use strict';
  var forcee = /[?&]saison=(hiver|printemps|ete|automne)\b/.exec(location.search);
  function saison(d) { var j = (d.getMonth() + 1) * 100 + d.getDate(); return j < 321 || j >= 1221 ? 'hiver' : j < 621 ? 'printemps' : j < 922 ? 'ete' : 'automne'; }
  function appliquer() {
    document.documentElement.dataset.saison = forcee ? forcee[1] : saison(new Date());
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bandeau').trim();
  }
  appliquer();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquer);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) appliquer(); });
})();
