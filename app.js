(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
var CLE = 'nos-comptes', session = { qui: '', code: '', script: '' }, etat = null, dernierAjout = null, envoi = null;
// Démo sans rien enregistrer : ouvrir la page avec ?demo, ou le fichier directement sur l'ordinateur.
var DEMO = location.protocol === 'file:' || /[?&]demo\b/.test(location.search);

/* ---- Vibrations ----
   Android : navigator.vibrate, avec un motif par situation.
   iPhone : Safari ne connaît pas navigator.vibrate. Seul un vrai toucher sur un interrupteur natif fait vibrer,
   une petite impulsion par toucher. On pose donc une étiquette invisible, reliée à un interrupteur, sur chaque bouton. */
var INTERRUPTEUR = !navigator.vibrate && 'switch' in HTMLInputElement.prototype;
function vibrer(motif) { if (navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) try { navigator.vibrate(motif); } catch (e) {} }
var MOTIF = { toucher: 10, reussi: [14, 70, 28], erreur: [45, 60, 45] };
function tactile(el, action) {
  if (!INTERRUPTEUR) { el.addEventListener('click', function () { vibrer(MOTIF.toucher); }); return el; }
  var couche = document.createElement('label'), i = document.createElement('input');
  couche.className = 'tic'; couche.setAttribute('aria-hidden', 'true');
  i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
  // Le toucher est transmis à l'interrupteur : ce second clic ne doit pas relancer le bouton.
  i.addEventListener('click', function (ev) { ev.stopPropagation(); });
  if (action) couche.addEventListener('click', action);
  couche.appendChild(i); el.classList.add('tactile'); el.appendChild(couche);
  return el;
}

/* ---- Dialogue avec Google Sheets ---- */
function serveur(action, donnees) {
  var reponse;
  if (DEMO) reponse = new Promise(function (ok) { setTimeout(function () { ok(demo[action](donnees)); }, 350); });
  else {
    var arret = new AbortController(), minuteur = setTimeout(function () { arret.abort(); }, 40000);
    // « text/plain » évite la requête de contrôle CORS, à laquelle Apps Script ne sait pas répondre.
    reponse = fetch('https://script.google.com/macros/s/' + session.script + '/exec', {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', signal: arret.signal,
      body: JSON.stringify(Object.assign({ action: action, code: session.code }, donnees))
    }).then(function (r) { return r.json(); }).finally(function () { clearTimeout(minuteur); });
  }
  return reponse.then(function (r) {
    if (r && r.ok) return r;
    var e = new Error((r && r.erreur) || "Google Sheets n'a pas répondu. Réessaie.");
    e.codeRefuse = !!(r && r.codeRefuse); e.prevu = true;
    throw e;
  });
}
function texteErreur(e) {
  if (e.prevu) return e.message;
  return navigator.onLine === false ? "Tu es hors connexion. Rien n'est perdu : réessaie dès que le réseau revient." : "Google Sheets ne répond pas. Rien n'est perdu : réessaie dans un instant.";
}

/* ---- Mémoire de ce téléphone ---- */
function lire() { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch (e) { return {}; } }
function memoriser() {
  if (DEMO) return;
  try { localStorage.setItem(CLE, JSON.stringify({ qui: session.qui, code: session.code, script: session.script, etat: etat })); } catch (e) {}
}

/* ---- Première ouverture ---- */
var invite = null, installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
var iphone = /iPhone|iPad|iPod/.test(navigator.userAgent), android = /Android/.test(navigator.userAgent);
window.addEventListener('beforeinstallprompt', function (ev) { ev.preventDefault(); invite = ev; $('installer').hidden = false; });
$('installer').addEventListener('click', function () { if (invite) { invite.prompt(); invite = null; this.hidden = true; } });
function ouvrirPorte(erreur) {
  $('app').hidden = true; $('porte').hidden = false;
  $('installation').hidden = installee || DEMO || !(iphone || android);
  $('commentInstaller').textContent = iphone ? "Dans Safari : bouton Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite l'icône et connecte-toi là-bas."
    : "Dans Chrome : menu ⋮, puis « Ajouter à l'écran d'accueil ». Ouvre ensuite l'icône et connecte-toi là-bas.";
  var r = document.querySelector('[name=moi][value="' + session.qui + '"]'); if (r) r.checked = true;
  if (session.script && !$('lien').value) $('lien').value = 'https://script.google.com/macros/s/' + session.script + '/exec';
  $('lien').required = !DEMO;
  $('erreurPorte').hidden = !erreur; $('erreurPorte').textContent = erreur || '';
}
function identifiant(lien) {
  if (/\/dev(\?|#|$)/.test(lien)) return { erreur: 'Ce lien finit par /dev. Il faut celui du déploiement, qui finit par /exec.' };
  var m = /^https:\/\/script\.google\.com\/(?:[^?#]*\/)?s\/([\w-]{20,})\/exec/.exec(lien.trim());
  return m ? { id: m[1] } : { erreur: 'Ce lien ne ressemble pas à celui du script. Il commence par https://script.google.com/ et finit par /exec.' };
}
$('formPorte').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var qui = document.querySelector('[name=moi]:checked'); if (!qui) return;
  var s = DEMO ? { id: 'demo' } : identifiant($('lien').value);
  if (s.erreur) return ouvrirPorte(s.erreur);
  session = { qui: qui.value, code: $('code').value.trim(), script: s.id };
  $('entrer').disabled = true; $('entrer').textContent = 'Vérification…';
  serveur('charger').then(function (r) {
    ouvrirApp(); afficher(r); memoriser();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  }).catch(function (e) {
    ouvrirPorte(e.prevu || navigator.onLine === false ? texteErreur(e) : "Le script ne répond pas. Vérifie le lien, puis que la nouvelle version du code est bien déployée, avec l'accès « Tout le monde ».");
  }).then(function () { $('entrer').disabled = false; $('entrer').textContent = 'Entrer'; });
});
$('changer').addEventListener('click', function () { $('code').value = session.code; ouvrirPorte(); });

/* ---- Affichage ---- */
function ouvrirApp() {
  $('porte').hidden = true; $('app').hidden = false;
  $('changer').textContent = session.qui; $('changer').setAttribute('aria-label', 'Tu es ' + session.qui + '. Changer de personne');
  document.querySelector('[name=payeur][value="' + session.qui + '"]').checked = true;
  majEffet();
}
function afficher(r) {
  if (r.suggestions === undefined && etat) r.suggestions = etat.suggestions;
  etat = r;
  var t = r.titre.toLowerCase(); $('soldeTitre').textContent = t.charAt(0).toUpperCase() + t.slice(1);
  compter(r.aVirer); $('soldeSens').textContent = r.sens;
  var choisi = $('mois').value; $('mois').textContent = '';
  r.mois.forEach(function (m) { $('mois').add(new Option(m.nom, m.cle, false, choisi ? m.cle === choisi : m.actuel)); });
  if ($('categorie').options.length < 2) r.categories.forEach(function (c) { $('categorie').add(new Option(c, c)); });
  var ul = $('liste'); ul.textContent = '';
  r.recentes.forEach(function (d) {
    var li = document.createElement('li'), payeur = d.laura ? 'Laura' : 'Alex';
    var mot = function (balise, texte, classe) { var e = document.createElement(balise); e.textContent = texte; if (classe) e.className = classe; li.appendChild(e); };
    var perso = d.pour === 'Perso' || d.pour === payeur;
    mot('b', d.nom); mot('span', euros.format(d.laura + d.alex), 'somme par-' + payeur);
    mot('small', d.categorie + (perso ? ' · perso' : d.pour && d.pour !== 'Les deux' ? ' · pour ' + d.pour : '')); mot('small', payeur + (d.mois ? ', ' + d.mois : ''));
    ul.appendChild(li);
  });
  $('titreListe').hidden = ul.hidden = !r.recentes.length;
  majPuces(); majEffet();
}
// Le montant glisse de l'ancienne valeur à la nouvelle.
var affiche = null, tour = 0;
function compter(cible) {
  var depart = affiche, debut = performance.now(), moi = ++tour; affiche = cible;
  if (depart === null || depart === cible || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { $('soldeMontant').textContent = euros.format(cible); return; }
  (function pas(t) {
    if (moi !== tour) return;
    var p = Math.min(1, Math.max(0, (t - debut) / 600)), k = 1 - Math.pow(1 - p, 3);
    $('soldeMontant').textContent = euros.format(p < 1 ? depart + (cible - depart) * k : cible);
    if (p < 1) requestAnimationFrame(pas);
  })(debut);
}
function dire(texte, erreur, annulable) {
  if (erreur) vibrer(MOTIF.erreur);
  var m = $('message'); m.hidden = !texte; if (!texte) return;
  m.className = 'message' + (erreur ? ' erreur' : ''); m.setAttribute('role', erreur ? 'alert' : 'status');
  m.querySelector('span').textContent = texte; m.querySelector('button').hidden = !annulable;
  if (m.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
}

/* ---- Formulaire ---- */
function lireMontant() {
  var n = parseFloat($('montant').value.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.'));
  return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}
function valeur(nom) { return document.querySelector('[name=' + nom + ']:checked').value; }
function simple(t) { return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function majPuces() {
  var tape = simple($('nom').value.trim()), boite = $('puces'); boite.textContent = '';
  ((etat && etat.suggestions) || []).filter(function (s) { var k = simple(s); return !tape || (k.indexOf(tape) >= 0 && k !== tape); })
    .slice(0, 10).forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = s;
      b.addEventListener('click', function () { $('nom').value = s; setTimeout(majPuces); }); // après le clic, sinon la vibration se perd
      boite.appendChild(tactile(b));
    });
}
function majEffet() {
  var payeur = valeur('payeur'), autre = payeur === 'Laura' ? 'Alex' : 'Laura', pour = valeur('pour'), n = lireMontant();
  var moi = session.qui;
  document.body.dataset.payeur = payeur;
  $('lblPerso').textContent = payeur === moi ? 'Moi seul' + (moi === 'Laura' ? 'e' : '') : payeur + ' seul' + (payeur === 'Laura' ? 'e' : '');
  $('lblAutre').textContent = autre === moi ? 'Moi' : autre;
  var moins = $('remboursement').checked, part = etat ? (autre === 'Alex' ? etat.partAlex : 1 - etat.partAlex) : .5;
  var du = pour === 'deux' ? n * part : pour === 'autre' ? n : 0, texte = '';
  if (pour === 'perso') texte = 'Dépense perso : rien à rembourser.';
  else if (n) {
    var doit = moins ? payeur : autre, recoit = moins ? autre : payeur;
    texte = doit === moi ? 'Tu devras ' + euros.format(du) + ' à ' + recoit + '.' : doit + ' te devra ' + euros.format(du) + '.';
  }
  else if (pour === 'deux') texte = etat && etat.partAlex !== .5 ? 'Partagé : ' + Math.round(100 * etat.partAlex) + ' % pour Alex, ' + Math.round(100 - 100 * etat.partAlex) + ' % pour Laura.' : 'Partagé moitié-moitié.';
  else texte = autre === moi ? 'Payé pour toi : tu rembourseras tout.' : 'Payé pour ' + autre + ', qui remboursera tout.';
  $('effet').textContent = texte;
  if (!envoi && !$('valider').classList.contains('fait')) $('validerTexte').textContent = n ? 'Ajouter ' + euros.format(moins ? -n : n) : 'Ajouter';
  $('montant').style.width = Math.max(4, Math.min(9, ($('montant').value || '0,00').length + .4)) + 'ch';
}
[].forEach.call(document.querySelectorAll('.seg'), function (s) {
  var r = s.querySelector('input');
  tactile(s, function () { if (!r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } });
});
$('montant').addEventListener('input', majEffet);
$('nom').addEventListener('input', majPuces);
$('formulaire').addEventListener('change', majEffet);
$('formulaire').addEventListener('submit', function (ev) { ev.preventDefault(); });
$('montant').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); $('nom').focus(); } });
$('nom').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); this.blur(); } });
tactile($('valider')).addEventListener('click', envoyer);
function envoyer() {
  if (envoi) return;
  var n = lireMontant(), nom = $('nom').value.trim();
  if (!n) { dire('Il manque le montant.', true); $('montant').focus(); return; }
  if (!nom) { dire('Il manque le nom de la dépense.', true); $('nom').focus(); return; }
  var payeur = valeur('payeur'), pour = valeur('pour');
  var d = { nom: nom, montant: $('remboursement').checked ? -n : n, payeur: payeur, pour: pour === 'deux' ? '' : pour === 'perso' ? 'Perso' : payeur === 'Laura' ? 'Alex' : 'Laura',
    mois: $('mois').value || moisCourant(), categorie: $('categorie').value, note: $('note').value.trim() };
  // Même contenu renvoyé après une coupure : même identifiant, donc jamais de doublon.
  var empreinte = JSON.stringify(d);
  if (!essai || essai.empreinte !== empreinte) essai = { empreinte: empreinte, id: 'm' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) };
  d.id = essai.id;
  envoi = true; $('valider').disabled = true; $('validerTexte').textContent = 'Ajout en cours…'; dire('');
  serveur('ajouter', { depense: d }).then(function (r) {
    essai = null; dernierAjout = r.ajout; afficher(r); memoriser(); vider(); vibrer(MOTIF.reussi);
    var b = $('valider'), li = $('liste').firstElementChild;
    b.classList.add('fait'); $('validerTexte').textContent = 'Ajouté ✓';
    setTimeout(function () { b.classList.remove('fait'); majEffet(); }, 1400);
    if (li) { li.classList.add('nouveau'); requestAnimationFrame(function () { requestAnimationFrame(function () { li.classList.remove('nouveau'); }); }); }
    dire('Ajouté : ' + r.ajout.nom + ', ' + euros.format(r.ajout.montant) + '. ' + r.ajout.categorie, false, true);
  }).catch(function (e) { if (e.codeRefuse) ouvrirPorte(e.message); else dire(texteErreur(e), true); })
    .then(function () { envoi = null; $('valider').disabled = false; majEffet(); });
}
var essai = null;
function moisCourant() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
function vider() {
  var m = etat && etat.mois.filter(function (x) { return x.actuel; })[0]; if (m) $('mois').value = m.cle;
  $('plus').open = false;
  $('montant').value = $('nom').value = $('note').value = $('categorie').value = ''; $('remboursement').checked = false;
  document.querySelector('[name=pour][value=deux]').checked = true;
  document.querySelector('[name=payeur][value="' + session.qui + '"]').checked = true;
  if (document.activeElement) document.activeElement.blur();
  majPuces(); majEffet(); window.scrollTo(0, 0);
}
tactile($('message').querySelector('button')).addEventListener('click', function () {
  var b = this; if (!dernierAjout || b.disabled) return; b.disabled = true;
  serveur('annuler', { ajout: dernierAjout }).then(function (r) { afficher(r); memoriser(); dire('Dépense retirée.'); dernierAjout = null; })
    .catch(function (e) { dire(texteErreur(e), true); }).then(function () { b.disabled = false; });
});

/* ---- Données de démonstration ---- */
var demo = (function () {
  var e = { ok: true, titre: 'À VIRER À FIN DÉCEMBRE 2026', aVirer: 120, sens: 'Alex ➜ Laura', partAlex: .5,
    categories: ['🛒 Courses', '🍔 Restos et livraisons', '🎡 Loisirs', '📦 Divers'], mois: [{ cle: moisCourant(), nom: 'ce mois-ci', actuel: true }],
    suggestions: ['Carrefour', 'Essence', 'Péage', 'Mcdo', 'Lidl', 'Sushi'],
    recentes: [{ nom: 'Exemple de courses', laura: 0, alex: 42.5, pour: '', categorie: '🛒 Courses', mois: 'démo' }] };
  var copie = function () { return JSON.parse(JSON.stringify(e)); };
  return { charger: copie,
    ajouter: function (q) { var d = q.depense, x = { nom: d.nom, laura: d.payeur === 'Laura' ? d.montant : 0, alex: d.payeur === 'Alex' ? d.montant : 0, pour: d.pour, categorie: d.categorie || '📦 Divers', mois: 'démo' }; e.recentes.unshift(x); var r = copie(); r.ajout = { ligne: 1, nom: d.nom, montant: d.montant, categorie: x.categorie }; return r; },
    annuler: function () { e.recentes.shift(); return copie(); } };
})();

/* ---- Démarrage : dernier état connu tout de suite, puis mise à jour ---- */
function rafraichir() {
  var haut = document.querySelector('.solde-bas'); haut.classList.add('ancien');
  return serveur('charger').then(function (r) { afficher(r); memoriser(); haut.classList.remove('ancien'); derniere = Date.now(); }).catch(function (e) {
    if (e.codeRefuse) return ouvrirPorte(e.message);
    if (!etat) $('soldeTitre').textContent = 'Solde indisponible';
    dire(texteErreur(e), true);
  });
}
var derniere = 0, m = DEMO ? {} : lire();
if (['Laura', 'Alex'].indexOf(m.qui) < 0 || !m.code || !m.script) { session.qui = m.qui || ''; ouvrirPorte(); }
else { session = { qui: m.qui, code: m.code, script: m.script }; ouvrirApp(); if (m.etat) afficher(m.etat); rafraichir(); }
// En revenant sur l'appli après cinq minutes, le solde se remet à jour.
document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('app').hidden && !envoi && derniere && Date.now() - derniere > 300000) rafraichir(); });
if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js');
})();
