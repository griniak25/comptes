// v6
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
var CLE = 'nos-comptes', session = { qui: '', code: '', script: '' }, etat = null, defaire = null, envoi = null, edition = null, aClasser = null, moisSolde = '', toutVoir = false, toutTrier = false;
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
      body: JSON.stringify(Object.assign({ action: action, code: session.code, qui: session.qui }, donnees))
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
  majSolde(); majPaiements();
  majMois($('mois').value);
  if ($('categorie').options.length < 2) r.categories.forEach(function (c) { $('categorie').add(new Option(c, c)); });
  majListe(); majPuces(); majEffet();
}
// Une ancienne dépense peut être dans un mois qu'on ne propose plus : on l'ajoute le temps de la modifier.
function majMois(choisi) {
  var s = $('mois'); s.textContent = '';
  etat.mois.forEach(function (m) { s.add(new Option(m.nom, m.cle, false, choisi ? m.cle === choisi : m.actuel)); });
  if (choisi && s.value !== choisi) { if (edition && edition.moisCle === choisi) s.add(new Option(edition.mois, choisi, false, true)); else s.value = moisCourant(); }
}
function majSolde() {
  var r = etat, s = r.soldes && r.soldes.length ? r.soldes : null;
  $('soldeActions').hidden = !s;
  if (!s) { // script Google pas encore mis à jour
    var t = r.titre.toLowerCase(); $('soldeTitre').textContent = t.charAt(0).toUpperCase() + t.slice(1);
    compter(r.aVirer); $('soldeSens').textContent = r.sens; return;
  }
  if (!s.some(function (m) { return m.cle === moisSolde; })) moisSolde = r.soldeAffiche;
  var m = s.filter(function (x) { return x.cle === moisSolde; })[0];
  $('soldeTitre').textContent = 'À virer à fin ' + m.nom;
  compter(Math.abs(m.reste)); $('soldeSens').textContent = !m.reste ? 'Vous êtes quittes' : m.reste > 0 ? 'Alex doit à Laura' : 'Laura doit à Alex';
  var boite = $('moisSolde'); boite.textContent = ''; boite.hidden = s.length < 2;
  s.forEach(function (x) {
    var b = bouton(new Date(x.cle + '-15T12:00').toLocaleDateString('fr-FR', { month: 'short' }), function () { moisSolde = x.cle; setTimeout(majSolde); });
    b.setAttribute('aria-pressed', x.cle === moisSolde); b.setAttribute('aria-label', 'Fin ' + x.nom); boite.appendChild(b);
  });
  $('ouvrirVirement').hidden = !m.reste;
  $('ouvrirVirementTexte').textContent = (m.reste > 0 ? 'Alex' : 'Laura') === session.qui ? "J'ai fait le virement" : "J'ai reçu le virement";
  $('soldeActions').hidden = !m.reste && s.length < 2;
}
function bouton(texte, action, classe) {
  var b = document.createElement('button'), t = document.createElement('span'); b.type = 'button'; t.textContent = texte; b.appendChild(t);
  if (classe) b.className = classe;
  b.addEventListener('click', action); return tactile(b);
}
function element(balise, texte, classe) { var e = document.createElement(balise); e.textContent = texte; if (classe) e.className = classe; return e; }
function majListe() {
  var ul = $('liste'), touchable = etat.recentes.some(function (d) { return d.ligne; }); ul.textContent = '';
  var moisPrec = '';
  etat.recentes.slice(0, toutVoir ? 99 : 6).forEach(function (d) {
    var li = element('li', '', 'depense'), payeur = d.laura ? 'Laura' : 'Alex', dans = document.createElement(d.ligne ? 'button' : 'div');
    var perso = d.pour === 'Perso' || d.pour === payeur, quoi = element('span', '', 'quoi'), combien = element('span', '', 'combien');
    var cat = /^([^A-Za-zÀ-ÿ0-9]+)\s(.+)$/.exec(d.categorie) || [0, '•', d.categorie]; // « 🛒 Courses » : l'emoji à part
    if (d.mois && d.mois !== moisPrec) { moisPrec = d.mois; ul.appendChild(element('li', d.mois.charAt(0).toUpperCase() + d.mois.slice(1).replace(/ \d+$/, ''), 'mois')); }
    quoi.appendChild(element('b', d.nom)); quoi.appendChild(element('small', cat[2] + (perso ? ', perso' : d.pour && d.pour !== 'Les deux' ? ', pour ' + d.pour : '')));
    combien.appendChild(element('span', euros.format(d.laura + d.alex), 'somme par-' + payeur)); combien.appendChild(element('small', payeur));
    dans.appendChild(element('span', cat[1], 'vignette')); dans.appendChild(quoi); dans.appendChild(combien); li.appendChild(dans);
    if (d.ligne) { dans.type = 'button'; dans.addEventListener('click', function () { setTimeout(function () { editer(d); }); }); tactile(dans); }
    ul.appendChild(li);
  });
  $('titreListe').hidden = ul.hidden = !etat.recentes.length; $('aideListe').hidden = !touchable;
  $('voirPlus').hidden = toutVoir || etat.recentes.length <= 6;
}

/* ---- Paiements Apple Pay à trier ---- */
function majPaiements() {
  var liste = etat.aTrier || [], ul = $('paiements'); ul.textContent = '';
  $('applePay').hidden = !etat.aTrier || !(iphone || DEMO);
  $('trier').hidden = !liste.length; $('trierNombre').textContent = liste.length;
  $('trierPlus').hidden = toutTrier || liste.length <= 3; $('trierPlusTexte').textContent = 'Voir les ' + (liste.length - 3) + ' autres';
  liste.slice(0, toutTrier ? 99 : 3).forEach(function (p) {
    var li = document.createElement('li'), haut = element('div', '', 'ligne'), gestes = element('div', '', 'gestes');
    haut.appendChild(element('b', p.nom)); haut.appendChild(element('span', euros.format(p.montant), 'somme'));
    li.appendChild(haut); li.appendChild(element('small', quand(p.quand)));
    gestes.appendChild(bouton('Nous deux', function () { trier(p, ''); })); gestes.appendChild(bouton(session.qui === 'Laura' ? 'Moi seule' : 'Moi seul', function () { trier(p, 'Perso'); }));
    gestes.appendChild(bouton('Modifier', function () { setTimeout(function () { quitterEdition(); aClasser = p.id; remplir({ nom: p.nom, montant: p.montant, payeur: session.qui, pour: p.pour, moisCle: moisDe(p.quand), categorie: p.categorie, note: '' }); }); }, 'discret'));
    var x = bouton('✕', function () { ignorer(p); }, 'discret'); x.setAttribute('aria-label', 'Ignorer ' + p.nom); gestes.appendChild(x);
    li.appendChild(gestes); ul.appendChild(li);
  });
}
function quand(t) {
  var d = new Date(t), auj = new Date(), hier = new Date(Date.now() - 864e5), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return (d.toDateString() === auj.toDateString() ? "Aujourd'hui" : d.toDateString() === hier.toDateString() ? 'Hier' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })) + ' à ' + h;
}
function moisDe(t) { var d = new Date(t), cle = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); return etat.mois.some(function (m) { return m.cle === cle; }) ? cle : moisCourant(); }
function remettre(p) { return serveur('paiement', { commercant: p.nom, montant: p.montant }).then(function () { return serveur('charger'); }); }
function trier(p, pour) {
  agir(function () { return serveur('ajouter', { depense: { id: 'trier-' + p.id, nom: p.nom, montant: p.montant, payeur: session.qui, pour: pour, mois: moisDe(p.quand), categorie: p.categorie, note: '', paiement: p.id } }); }, function (r) {
    var a = r.ajout; dire('Ajouté : ' + a.nom + ', ' + euros.format(a.montant) + (pour ? ', perso.' : ', partagé.'), false, function () { return serveur('annuler', { ajout: a }).then(function () { return remettre(p); }); });
  });
}
function ignorer(p) { agir(function () { return serveur('ignorer', { id: p.id }); }, function () { dire('Paiement ignoré : ' + p.nom + '.', false, function () { return remettre(p); }); }); }
// Une action à la fois, avec le même traitement des erreurs partout.
function agir(demande, reussi) {
  if (envoi) return; envoi = true; document.body.classList.add('occupe');
  return demande().then(function (r) { afficher(r); memoriser(); vibrer(MOTIF.reussi); reussi(r); }).catch(function (e) {
    if (e.codeRefuse) return ouvrirPorte(e.message);
    dire(texteErreur(e), true); var coupure = !e.prevu; setTimeout(function () { rafraichir(true).then(function (recu) { // l'action a pu passer même sans réponse
      if (recu && coupure && !envoi) dire("La connexion a coupé pendant l'envoi. La page est à jour : vérifie si c'est passé avant de réessayer.", true);
    }); });
  }).then(function () { envoi = null; document.body.classList.remove('occupe'); majEffet(); });
}
function nouvelId() { return 'm' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }

/* ---- Modifier ou supprimer une dépense ---- */
function editer(d) {
  if (d.laura && d.alex) return dire('Vous avez payé cette dépense à deux : modifie-la dans le tableau.', true);
  aClasser = essai = null; edition = d; edition.idSuppr = nouvelId();
  remplir({ nom: d.nom, montant: d.laura + d.alex, payeur: d.laura ? 'Laura' : 'Alex', pour: d.pour, moisCle: d.moisCle, mois: d.mois, categorie: d.categorieChoisie ? d.categorie : '', note: d.note });
  $('editionTexte').textContent = 'Tu modifies « ' + d.nom + ' »'; $('edition').hidden = $('supprimer').hidden = false; dire('');
}
function quitterEdition() { edition = aClasser = essai = null; $('edition').hidden = $('supprimer').hidden = true; vider(); }
function remplir(d) {
  var autre = d.payeur === 'Laura' ? 'Alex' : 'Laura';
  $('montant').value = Math.abs(d.montant).toFixed(2).replace('.', ',').replace(/,00$/, ''); $('nom').value = d.nom; $('note').value = d.note || '';
  $('remboursement').checked = d.montant < 0; $('categorie').value = d.categorie || '';
  document.querySelector('[name=payeur][value="' + d.payeur + '"]').checked = true;
  document.querySelector('[name=pour][value="' + (d.pour === 'Perso' || d.pour === d.payeur ? 'perso' : d.pour === autre ? 'autre' : 'deux') + '"]').checked = true;
  majMois(d.moisCle);
  $('plus').open = !!(d.categorie || d.note || d.montant < 0);
  majPuces(); majEffet(); $('formulaire').scrollIntoView({ block: 'start' });
}
function original(d) { return { id: nouvelId(), nom: d.nom, montant: d.laura + d.alex, payeur: d.laura ? 'Laura' : 'Alex', pour: d.pour === 'Les deux' ? '' : d.pour, mois: d.moisCle, categorie: d.categorieChoisie ? d.categorie : '', note: d.note }; }
function supprimer() {
  var d = edition; if (!d) return;
  agir(function () { return serveur('supprimer', { ligne: d.ligne, avant: d, id: d.idSuppr }); }, function () {
    quitterEdition(); dire('Supprimé : ' + d.nom + ', ' + euros.format(d.laura + d.alex) + '.', false, function () { return serveur('ajouter', { depense: original(d) }); });
  });
}

/* ---- Virement ---- */
function ouvrirVirement() {
  var m = etat.soldes.filter(function (x) { return x.cle === moisSolde; })[0], de = m.reste > 0 ? 'Alex' : 'Laura';
  $('virementTitre').textContent = 'Virement ' + sensVirement(de); $('virementTexte').textContent = 'Règle vos comptes jusqu\'à fin ' + m.nom + '. Corrige le montant si le virement était arrondi.';
  $('virementMontant').value = Math.abs(m.reste).toFixed(2).replace('.', ','); $('virementErreur').hidden = true;
  // Envoi resté sans réponse : on garde le même identifiant, pour ne jamais noter deux fois le même virement.
  if (!virement || virement.de !== de || virement.mois !== m.cle) virement = { id: nouvelId(), de: de, mois: m.cle };
  $('virement').showModal();
}
var virement = null;
function sensVirement(de) { return de === 'Alex' ? "d'Alex à Laura" : 'de Laura à Alex'; }
function noterVirement() {
  if (envoi) return;
  var n = enNombre($('virementMontant').value);
  if (!n) { $('virementErreur').textContent = "Ce montant n'est pas valable."; $('virementErreur').hidden = false; vibrer(MOTIF.erreur); return; }
  var v = Object.assign({ montant: n }, virement);
  $('virement').close();
  agir(function () { return serveur('virer', { virement: v }); }, function (r) {
    virement = null; dire('Virement noté : ' + euros.format(r.virement.montant) + ' ' + sensVirement(v.de) + '.', false, function () { return serveur('annulerVirement', { virement: r.virement }); }); window.scrollTo(0, 0);
  });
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
// « retour » : ce qu'il faut faire si on touche Annuler dans le message.
function dire(texte, erreur, retour) {
  if (erreur) vibrer(MOTIF.erreur);
  defaire = retour || null;
  var m = $('message'); m.hidden = !texte; if (!texte) return;
  m.className = 'message' + (erreur ? ' erreur' : ''); m.setAttribute('role', erreur ? 'alert' : 'status');
  m.querySelector('span').textContent = texte; m.querySelector('button').hidden = !retour;
  if (m.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
}

/* ---- Formulaire ---- */
function lireMontant() { return enNombre($('montant').value); }
function enNombre(t) {
  var n = parseFloat(t.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.'));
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
  if (!envoi && !$('valider').classList.contains('fait')) $('validerTexte').textContent = (edition ? 'Enregistrer' : 'Ajouter') + (n ? ' ' + euros.format(moins ? -n : n) : '');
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
  if (!essai || essai.empreinte !== empreinte) essai = { empreinte: empreinte, id: nouvelId() };
  d.id = essai.id;
  var e0 = edition, garde = aClasser, b = $('valider');
  if (garde && !e0) d.paiement = garde;
  b.disabled = true; $('validerTexte').textContent = e0 ? 'Enregistrement…' : 'Ajout en cours…'; dire('');
  agir(function () { return e0 ? serveur('modifier', { ligne: e0.ligne, avant: e0, depense: d }) : serveur('ajouter', { depense: d }); }, function (r) {
    essai = null; quitterEdition();
    b.classList.add('fait'); $('validerTexte').textContent = e0 ? 'Enregistré ✓' : 'Ajouté ✓';
    setTimeout(function () { b.classList.remove('fait'); majEffet(); }, 1400);
    var i = e0 ? r.recentes.map(function (x) { return x.ligne; }).indexOf(e0.ligne) : 0, li = $('liste').querySelectorAll('.depense')[i];
    if (li) li.classList.add('nouveau');
    if (e0) dire('Modifié : ' + d.nom + ', ' + euros.format(d.montant) + '.', false, function () { return serveur('modifier', { ligne: e0.ligne, avant: r.recentes[i], depense: original(e0) }); });
    else dire('Ajouté : ' + r.ajout.nom + ', ' + euros.format(r.ajout.montant) + '. ' + r.ajout.categorie, false, function () { return serveur('annuler', { ajout: r.ajout }); });
  }).then(function () { b.disabled = false; });
}
var essai = null;
function moisCourant() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
function vider() {
  if (etat) majMois('');
  $('plus').open = false;
  $('montant').value = $('nom').value = $('note').value = $('categorie').value = ''; $('remboursement').checked = false;
  document.querySelector('[name=pour][value=deux]').checked = true;
  document.querySelector('[name=payeur][value="' + session.qui + '"]').checked = true;
  if (document.activeElement) document.activeElement.blur();
  majPuces(); majEffet(); window.scrollTo(0, 0);
}
tactile($('message').querySelector('button')).addEventListener('click', function () { var f = defaire; if (f) agir(f, function () { dire("C'est annulé."); }); });
[['quitterEdition', quitterEdition], ['supprimer', supprimer], ['voirPlus', function () { toutVoir = true; setTimeout(majListe); }], ['trierPlus', function () { toutTrier = true; setTimeout(majPaiements); }], ['validerVirement', noterVirement], ['fermerVirement', function () { $('virement').close(); }]]
  .forEach(function (x) { tactile($(x[0])).addEventListener('click', function () { x[1](); }); });
$('ouvrirVirement').appendChild(Object.assign(document.createElement('span'), { id: 'ouvrirVirementTexte' })); tactile($('ouvrirVirement')).addEventListener('click', ouvrirVirement);
$('formVirement').addEventListener('submit', function (ev) { ev.preventDefault(); $('virementMontant').blur(); });
function copier(id, texte) {
  $(id).addEventListener('click', function () {
    var b = this, avant = b.dataset.texte || (b.dataset.texte = b.textContent);
    navigator.clipboard.writeText(texte()).then(function () { b.textContent = 'Copié ✓'; }, function () { b.textContent = 'Copie impossible'; }).then(function () { setTimeout(function () { b.textContent = avant; }, 2500); });
  });
}
// Le code va dans un champ à part : dans l'adresse, il a été refusé lors d'un essai réel.
copier('copierLien', function () { return 'https://script.google.com/macros/s/' + session.script + '/exec?action=paiement&qui=' + session.qui; });
copier('copierCode', function () { return session.code; });

/* ---- Apparence : le choix reste sur ce téléphone, saison.js l'applique ---- */
function majApparence() {
  var choix = Apparence.lire();
  document.querySelector('[name=apparence][value="' + choix + '"]').checked = true;
  $('aideApparence').textContent = choix === 'auto' ? 'Suit le réglage de ton téléphone.' : 'Seulement sur ce téléphone.';
}
[].forEach.call(document.getElementsByName('apparence'), function (i) { i.addEventListener('change', function () { Apparence.choisir(this.value); majApparence(); }); });
majApparence();

/* ---- Données de démonstration ---- */
var demo = (function () {
  var c = moisCourant(), n = 3, e = { ok: true, soldeAffiche: c, soldes: [{ cle: c, nom: 'ce mois-ci', reste: 120 }], titre: '', aVirer: 120, sens: '', partAlex: .5,
    categories: ['🛒 Courses', '🍔 Restos et livraisons', '🎡 Loisirs', '📦 Divers'], mois: [{ cle: c, nom: 'ce mois-ci', actuel: true }],
    suggestions: ['Carrefour', 'Essence', 'Péage', 'Mcdo', 'Lidl', 'Sushi'], aTrier: [{ id: 'pay_demo', nom: 'Boulangerie', pour: '', categorie: '', montant: 7.4, quand: Date.now() - 36e5 }],
    recentes: [{ ligne: 1, nom: 'Exemple de courses', laura: 0, alex: 42.5, pour: '', categorie: '🛒 Courses', note: '', moisCle: c, mois: 'ce mois-ci' }] };
  var copie = function () { return JSON.parse(JSON.stringify(e)); };
  var ligne = function (d, l) { return { ligne: l, nom: d.nom, laura: d.payeur === 'Laura' ? d.montant : 0, alex: d.payeur === 'Alex' ? d.montant : 0, pour: d.pour, categorie: d.categorie || '📦 Divers', categorieChoisie: !!d.categorie, note: d.note, moisCle: c, mois: 'ce mois-ci' }; };
  return { charger: copie,
    ajouter: function (q) { var x = ligne(q.depense, n++); e.recentes.unshift(x); e.aTrier = e.aTrier.filter(function (p) { return p.id !== q.depense.paiement; }); var r = copie(); r.ajout = { ligne: x.ligne, nom: x.nom, montant: q.depense.montant, categorie: x.categorie }; return r; },
    annuler: function () { e.recentes.shift(); return copie(); },
    modifier: function (q) { e.recentes = e.recentes.map(function (x) { return x.ligne === q.ligne ? ligne(q.depense, q.ligne) : x; }); return copie(); },
    supprimer: function (q) { e.recentes = e.recentes.filter(function (x) { return x.ligne !== q.ligne; }); return copie(); },
    ignorer: function () { e.aTrier = []; return copie(); }, paiement: function (q) { e.aTrier = [{ id: 'pay_demo', nom: q.commercant, pour: '', categorie: '', montant: q.montant, quand: Date.now() }]; return { ok: true }; },
    virer: function (q) { e.soldes[0].reste = 0; var r = copie(); r.virement = q.virement; return r; }, annulerVirement: function () { e.soldes[0].reste = 120; return copie(); } };
})();

/* ---- Démarrage : dernier état connu tout de suite, puis mise à jour ---- */
function rafraichir(discret) {
  var haut = document.querySelector('.solde-bas'); haut.classList.add('ancien');
  return serveur('charger').then(function (r) { afficher(r); memoriser(); haut.classList.remove('ancien'); derniere = Date.now(); return true; }).catch(function (e) {
    if (e.codeRefuse) return ouvrirPorte(e.message);
    if (!etat) $('soldeTitre').textContent = 'Solde indisponible';
    if (!discret) dire(texteErreur(e), true);
  });
}
var derniere = 0, m = DEMO ? {} : lire();
if (['Laura', 'Alex'].indexOf(m.qui) < 0 || !m.code || !m.script) { session.qui = m.qui || ''; ouvrirPorte(); }
else { session = { qui: m.qui, code: m.code, script: m.script }; ouvrirApp(); if (m.etat) afficher(m.etat); rafraichir(); }
// En revenant sur l'appli après une minute, tout se remet à jour (sauf pendant une modification).
document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('app').hidden && !envoi && !edition && derniere && Date.now() - derniere > 60000) rafraichir(); });
if ('serviceWorker' in navigator && !DEMO) {
  // Nouvelle version installée : on recharge tout de suite, sauf si une saisie est en cours.
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!envoi && !edition && !$('montant').value && !$('nom').value && !$('virement').open && $('porte').hidden) location.reload();
  });
  navigator.serviceWorker.register('sw.js');
}
})();
