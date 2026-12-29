// Couleurs de la saison en cours, en clair ou en sombre. Chargé avant l'affichage, pour éviter un changement de couleur visible.
// Pour voir une autre saison : ajouter ?demo&saison=ete à l'adresse (hiver, printemps, ete, automne).
(function () {
  'use strict';
  var CLE = 'nos-comptes-apparence', choix = 'auto', telephone = matchMedia('(prefers-color-scheme: dark)');
  try { choix = localStorage.getItem(CLE) || 'auto'; } catch (e) {}
  if (choix !== 'clair' && choix !== 'sombre') choix = 'auto';
  var forcee = /[?&]saison=(hiver|printemps|ete|automne)\b/.exec(location.search), page = document.documentElement;
  function saison(d) { var j = (d.getMonth() + 1) * 100 + d.getDate(); return j < 321 || j >= 1221 ? 'hiver' : j < 621 ? 'printemps' : j < 922 ? 'ete' : 'automne'; }
  function appliquer() {
    page.dataset.saison = forcee ? forcee[1] : saison(new Date());
    page.dataset.mode = choix === 'auto' ? (telephone.matches ? 'sombre' : 'clair') : choix;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(page).getPropertyValue('--bandeau').trim();
  }
  appliquer();
  telephone.addEventListener('change', appliquer);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) appliquer(); });
  window.Apparence = {
    lire: function () { return choix; },
    choisir: function (c) { choix = c; try { if (c === 'auto') localStorage.removeItem(CLE); else localStorage.setItem(CLE, c); } catch (e) {} appliquer(); }
  };
})();
