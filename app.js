// v11
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
var CLE = 'nos-comptes', session = { qui: '', code: '', script: '' }, etat = null, defaire = null, envoi = null, edition = null, aClasser = null, moisSolde = '', toutTrier = false;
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
  ['ecran', 'virement'].forEach(function (d) { if ($(d).open) $(d).close(); }); $('barre').hidden = true;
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
  $('porte').hidden = true; $('app').hidden = $('barre').hidden = false; $('quiEstLa').textContent = 'Ce téléphone est celui ' + (session.qui === 'Alex' ? "d'Alex" : 'de Laura');
  $('changer').textContent = session.qui; $('changer').setAttribute('aria-label', 'Tu es ' + session.qui + '. Changer de personne');
  document.querySelector('[name=payeur][value="' + session.qui + '"]').checked = true;
  majEffet();
}
// « saufPage » : page dont la réponse contient déjà les nouvelles données.
function afficher(r, saufPage) {
  if (r.suggestions === undefined && etat) r.suggestions = etat.suggestions;
  var pareil = JSON.stringify(etat) === JSON.stringify(r); etat = r;
  // Script Google pas à jour : on cache ce qu'il ne sait pas faire.
  var ecrans = r.version >= 7; $('pourquoi').hidden = $('formRecherche').hidden = $('finListe').hidden = !ecrans; $('ouvrirDetail').disabled = !ecrans; $('ouvrirJournal').hidden = !(r.version >= 8);
  ['bilan', 'charges'].forEach(function (p) { document.querySelector('[data-onglet=' + p + ']').hidden = !ecrans; });
  // Rien de nouveau depuis moins d'une minute : inutile de redemander le bilan ou les charges.
  Object.keys(aJour).forEach(function (p) { if (!pareil || Date.now() - aJour[p] > 60000) delete aJour[p]; }); if (saufPage) aJour[saufPage] = Date.now();
  majSolde(); majPaiements();
  majMois($('mois').value);
  if ($('categorie').options.length < 2) r.categories.forEach(function (c) { $('categorie').add(new Option(c, c)); });
  majListe(); majPuces(); majEffet(); actualiserPage();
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
  var ul = $('liste'); ul.textContent = ''; lister(ul, etat.recentes, editer);
  ul.hidden = !etat.recentes.length; $('aideListe').hidden = !etat.recentes.some(function (d) { return d.ligne; });
}
// Des dépenses en cartes, regroupées par mois. « toucher » : ce qu'on fait si on touche une ligne modifiable.
function lister(ul, depenses, toucher, avecAnnee) {
  var moisPrec = '';
  depenses.forEach(function (d) {
    var qui = d.laura && d.alex ? 'Laura et Alex' : d.laura ? 'Laura' : 'Alex', perso = d.pour === 'Perso' || d.pour === qui, cat = categorie(d.categorie);
    if (d.mois && d.mois !== moisPrec) { moisPrec = d.mois; ul.appendChild(element('li', majuscule(avecAnnee ? d.mois : sansAnnee(d.mois)), 'mois')); }
    ul.appendChild(carte(cat, d.nom, [cat.nom + (perso ? ', perso' : d.pour && d.pour !== 'Les deux' ? ', pour ' + d.pour : ''), d.fixe ? 'charge fixe' : '', avecAnnee ? d.note : ''].filter(String).join(', '),
      euros.format(d.laura + d.alex), qui, 'par-' + qui.split(' ')[0], d.ligne && toucher ? function () { toucher(d); } : null));
  });
}
function carte(cat, nom, sous, somme, sousSomme, classe, action) {
  var li = element('li', '', 'depense'), dans = document.createElement(action ? 'button' : 'div'), quoi = element('span', '', 'quoi'), combien = element('span', '', 'combien');
  quoi.appendChild(element('b', nom)); quoi.appendChild(element('small', sous)); combien.appendChild(element('span', somme, 'somme ' + (classe || ''))); combien.appendChild(element('small', sousSomme));
  dans.appendChild(element('span', cat.emoji, 'vignette')); dans.appendChild(quoi); dans.appendChild(combien); li.appendChild(dans);
  if (action) { dans.type = 'button'; dans.addEventListener('click', function () { setTimeout(action); }); tactile(dans); }
  return li;
}
function categorie(c) { var m = /^([^A-Za-zÀ-ÿ0-9]+)\s(.+)$/.exec(c || ''); return { emoji: m ? m[1] : '•', nom: m ? m[2] : c || 'Sans catégorie' }; } // « 🛒 Courses » : l'emoji à part
function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
function sansAnnee(t) { return t.replace(/ \d+$/, ''); }

/* ---- Paiements Apple Pay à trier ---- */
function majPaiements() {
  var liste = etat.aTrier || [], ul = $('paiements'); ul.textContent = '';
  $('ouvrirApplePay').hidden = !etat.aTrier || !(iphone || DEMO);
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
  if (envoi) return;
  if (d.laura && d.alex) return dire('Vous avez payé cette dépense à deux : modifie-la dans le tableau.', true);
  if ($('montant').value || $('nom').value) brouillon = lireSaisie(); // saisie commencée à l'accueil : on la remettra
  aClasser = essai = null; edition = d; edition.idSuppr = nouvelId();
  remplir({ nom: d.nom, montant: d.laura + d.alex, payeur: d.laura ? 'Laura' : 'Alex', pour: d.pour, moisCle: d.moisCle, mois: d.mois, categorie: d.categorieChoisie ? d.categorie : '', note: d.note });
  $('supprimer').hidden = false; dire('');
  var e = ouvrirEcran('Corriger une dépense'); e.appendChild($('formulaire')); e.scrollTop = 0;
}
var brouillon = null;
function lireSaisie() {
  return { montant: $('montant').value, nom: $('nom').value, note: $('note').value, categorie: $('categorie').value, mois: $('mois').value, moins: $('remboursement').checked,
    payeur: valeur('payeur'), pour: valeur('pour'), ouvert: $('plus').open, aClasser: aClasser, essai: essai };
}
function remettreSaisie(s) {
  $('montant').value = s.montant; $('nom').value = s.nom; $('note').value = s.note; $('categorie').value = s.categorie; $('remboursement').checked = s.moins; $('plus').open = s.ouvert;
  document.querySelector('[name=payeur][value="' + s.payeur + '"]').checked = document.querySelector('[name=pour][value="' + s.pour + '"]').checked = true;
  aClasser = s.aClasser; essai = s.essai; majMois(s.mois); majPuces(); majEffet();
}
function quitterEdition() {
  edition = aClasser = essai = null; $('supprimer').hidden = true; vider();
  if (brouillon) { remettreSaisie(brouillon); brouillon = null; }
  if ($('ecran').contains($('formulaire'))) $('ecran').close();
}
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
    virement = null; dire('Virement noté : ' + euros.format(r.virement.montant) + ' ' + sensVirement(v.de) + '.', false, function () { return serveur('annulerVirement', { virement: r.virement }); }, true); window.scrollTo(0, 0);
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
function dire(texte, erreur, retour, durable) {
  if (erreur) vibrer(MOTIF.erreur);
  defaire = retour || null;
  var m = $('message'); m.hidden = !texte; if (!texte) return;
  m.className = 'message' + (erreur ? ' erreur' : ''); m.setAttribute('role', erreur ? 'alert' : 'status');
  m.querySelector('span').textContent = texte; m.querySelector('button').hidden = !retour;
  // Dans la feuille « Corriger », il s'affiche en tête de la feuille ; ailleurs, en haut de l'écran.
  var feuille = $('ecran').open && $('ecran').contains($('formulaire')); (feuille ? $('ecranContenu') : $('app')).prepend(m); if (feuille) $('ecranContenu').scrollTop = 0;
  // Une bonne nouvelle s'efface seule. Une erreur ou un virement restent jusqu'à l'action suivante.
  clearTimeout(minuterie); aOublier = !!(erreur || durable); if (!aOublier) minuterie = setTimeout(function () { m.hidden = true; }, 9000);
}
// Une erreur lue ne sert plus dès qu'on reprend la saisie ou qu'on change de page.
function oublier() { if (aOublier) $('message').hidden = true; }
var minuterie = 0, aOublier = false;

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
$('formulaire').addEventListener('input', oublier);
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
  majPuces(); majEffet(); if (onglet === 'accueil') window.scrollTo(0, 0);
}
tactile($('message').querySelector('button')).addEventListener('click', function () { var f = defaire; if (f) agir(f, function () { dire("C'est annulé."); }); });
[['supprimer', supprimer], ['trierPlus', function () { toutTrier = true; setTimeout(majPaiements); }], ['validerVirement', noterVirement], ['fermerVirement', function () { $('virement').close(); }]]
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
function ouvrirApplePay() {
  ouvrirEcran('Apple Pay').appendChild($('aideApplePay').content.cloneNode(true));
  copier('copierLien', function () { return 'https://script.google.com/macros/s/' + session.script + '/exec?action=paiement&qui=' + session.qui; });
  copier('copierCode', function () { return session.code; });
}

/* ==== Pages ==== */
var aJour = {}, onglet = 'accueil', hauteurs = {};
function aller(nom) {
  if (nom === onglet) return window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  hauteurs[onglet] = window.scrollY; onglet = nom; oublier();
  [].forEach.call(document.querySelectorAll('.onglet'), function (p) { p.hidden = p.id !== 'p-' + nom; });
  majBarre(); window.scrollTo(0, hauteurs[nom] || 0);
  if (nom === 'bilan') cadrerBilan();
  actualiserPage();
}
function majBarre() { [].forEach.call($('barre').children, function (b) { if (b.dataset.onglet === onglet) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); }
// Recharge la page affichée si les comptes ont changé depuis. Jamais pendant qu'une feuille est ouverte : elle le fera en se fermant.
function actualiserPage() {
  if ($('ecran').open || aJour[onglet]) return;
  aJour[onglet] = Date.now();
  if (onglet === 'bilan') ouvrirBilan();
  if (onglet === 'charges') ouvrirCharges();
  if (onglet === 'depenses' && $('resultats').firstChild) chercher();
}
[].forEach.call($('barre').children, function (b) { tactile(b).addEventListener('click', function () { setTimeout(function () { aller(b.dataset.onglet); }); }); });
majBarre();

/* ==== Écrans ==== */
var rond = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
function ouvrirEcran(titre, retour) {
  rangerFormulaire();
  $('ecranTitre').textContent = titre; $('ecranRetour').hidden = !retour; $('ecranRetour').onclick = retour || null;
  var e = $('ecranContenu'); e.textContent = ''; e.jeton = (e.jeton || 0) + 1;
  if (!$('ecran').open) $('ecran').showModal();
  e.scrollTop = 0; return e;
}
function ajouterA(parent) { [].slice.call(arguments, 1).forEach(function (x) { if (x) parent.appendChild(x); }); return parent; }
// Charge les données d'un écran ; si on l'a quitté entre-temps, la réponse est ignorée.
function remplirEcran(e, action, donnees, montrer) {
  var moi = e.jeton = (e.jeton || 0) + 1;
  if (!e.firstChild) e.appendChild(element('p', 'Chargement…', 'attente')); else e.classList.add('ancien'); // déjà rempli : on garde l'affichage en attendant
  serveur(action, donnees).then(function (r) { if (moi === e.jeton) { e.classList.remove('ancien'); e.textContent = ''; montrer(r); } }).catch(function (x) {
    if (moi !== e.jeton) return; e.classList.remove('ancien');
    if (x.codeRefuse) { return ouvrirPorte(x.message); }
    e.textContent = ''; vibrer(MOTIF.erreur);
    ajouterA(e, bandeau(texteErreur(x), true), bouton('Réessayer', function () { setTimeout(function () { remplirEcran(e, action, donnees, montrer); }); }, 'action second'));
  });
}
function bandeau(texte, erreur, annuler) {
  var m = element('div', '', 'message' + (erreur ? ' erreur' : '')); m.setAttribute('role', erreur ? 'alert' : 'status');
  return ajouterA(m, element('span', texte), annuler && bouton('Annuler', annuler));
}
function nomMois(cle) { return new Date(cle + '-15T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); }

/* ---- D'où vient le solde ---- */
function ouvrirDetailSolde() {
  var e = ouvrirEcran("D'où vient ce solde");
  remplirEcran(e, 'detail', { mois: moisSolde }, function (r) {
    var sens = r.reste < 0 ? -1 : 1, doit = sens > 0 ? 'Alex' : 'Laura', autre = sens > 0 ? 'Laura' : 'Alex';
    var signe = function (n) { n = Math.round(n * sens * 100) / 100; return (n < 0 ? '− ' : '+ ') + euros.format(Math.abs(n)); };
    var haut = element('div', '', 'panneau');
    ajouterA(haut, element('p', r.reste ? doit + ' doit à ' + autre : 'Vous êtes quittes'), element('p', euros.format(Math.abs(r.reste)), 'grand'), element('p', 'à fin ' + r.nom, 'doux'));
    var liste = element('div', '', 'addition');
    r.groupes.forEach(function (g) {
      var paye = function (verbe) { return 'Laura ' + verbe + ' ' + euros.format(g.laura) + ', Alex ' + euros.format(g.alex); };
      var titre = { avant: 'Reste à fin ' + sansAnnee(g.nom || ''), charges: 'Charges fixes', partage: 'Dépenses partagées', autre: "Payé pour l'autre", virements: 'Virements déjà faits', ecart: 'Autre différence' }[g.type];
      var sous = { avant: 'Pas encore réglé', charges: paye('paie'), partage: paye('a payé'), autre: 'Remboursé en entier', virements: g.lignes && g.lignes.length > 1 ? g.lignes.length + ' virements' : 'Un virement', ecart: 'À vérifier dans le tableau' }[g.type];
      var ligne = g.lignes ? document.createElement('summary') : element('div', '', 'seule');
      ajouterA(ligne, element('b', titre), element('span', signe(g.du), 'nombre'), element('small', sous));
      if (!g.lignes) return liste.appendChild(ligne);
      var ul = document.createElement('ul');
      g.lignes.slice().sort(function (a, b) { return Math.abs(b.du || b.montant) - Math.abs(a.du || a.montant); }).forEach(function (l) {
        var li = document.createElement('li');
        if (g.type === 'virements') ajouterA(li, element('span', l.de + ' ➜ ' + (l.de === 'Alex' ? 'Laura' : 'Alex')), element('span', euros.format(l.montant), 'nombre'), l.date && element('small', new Date(l.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })));
        else ajouterA(li, element('span', l.nom), element('span', signe(l.du), 'nombre'), element('small', (l.laura && l.alex ? 'Laura ' + euros.format(l.laura) + ', Alex ' + euros.format(l.alex) : (l.laura ? 'Laura' : 'Alex') + ' a payé ' + euros.format(l.laura + l.alex)) + (l.pour ? ', pour ' + l.pour : '')));
        ul.appendChild(li);
      });
      liste.appendChild(ajouterA(document.createElement('details'), ligne, ul));
    });
    liste.appendChild(ajouterA(element('div', '', 'total'), element('span', r.reste ? doit + ' doit' : 'Quittes'), element('span', euros.format(Math.abs(r.reste)))));
    var part = r.partAlex === .5 ? 'Vous partagez moitié-moitié.' : 'Vous partagez ' + Math.round(100 * r.partAlex) + ' % pour Alex, ' + Math.round(100 - 100 * r.partAlex) + ' % pour Laura.';
    ajouterA(e, haut, liste, element('p', part + ' Avec un +, ' + doit + ' doit cette somme à ' + autre + ". Avec un −, c'est l'inverse. Les dépenses perso n'y sont pas.", 'aide'));
  });
}

/* ---- Bilan du mois ---- */
function ouvrirBilan() {
  var e = $('bilanContenu');
  remplirEcran(e, 'bilan', {}, function (r) {
    var mois = r.bilan, choisi = mois.map(function (m) { return m.cle; }).indexOf(moisBilan), zone = document.createElement('div'), barres = element('div', '', 'mois-barres'), total = function (m) { return m.laura + m.alex; };
    var max = Math.max.apply(null, mois.map(total)) || 1;
    if (choisi < 0) choisi = mois.length - 1;
    mois.forEach(function (m, i) {
      var b = document.createElement('button'), barre = document.createElement('i'), janvier = /-01$/.test(m.cle); b.type = 'button';
      barre.style.height = Math.max(3, Math.round(92 * total(m) / max)) + 'px';
      ajouterA(b, barre, element('span', janvier ? "'" + m.cle.slice(2, 4) : m.nom.charAt(0).toUpperCase(), janvier ? 'an' : ''));
      b.setAttribute('aria-label', m.nom + ' : ' + rond.format(total(m))); b.addEventListener('click', function () { choisi = i; moisBilan = i === mois.length - 1 ? '' : m.cle; setTimeout(montrer); }); barres.appendChild(tactile(b));
    });
    var graphe = ajouterA(element('div', '', 'panneau'), barres);
    ajouterA(e, graphe, zone);
    function montrer() {
      [].forEach.call(barres.children, function (b, i) { b.setAttribute('aria-pressed', i === choisi); });
      var m = mois[choisi], avant = mois[choisi - 1], douze = mois.slice(Math.max(0, choisi - 12), choisi), t = total(m), moyenne = function (f) { return douze.reduce(function (s, x) { return s + f(x); }, 0) / (douze.length || 1); };
      var ecart = avant ? t - total(avant) : 0, compare = douze.length >= 3;
      zone.textContent = '';
      var haut = ajouterA(element('div', '', 'panneau'), element('p', majuscule(m.nom)), element('p', euros.format(t), 'grand'));
      if (choisi === mois.length - 1) haut.appendChild(element('p', 'Mois en cours, pas encore complet.', 'doux'));
      if (avant) haut.appendChild(element('p', Math.abs(ecart) < 1 ? 'Pareil qu\'en ' + sansAnnee(avant.nom) + '.' : rond.format(Math.abs(ecart)) + (ecart > 0 ? ' de plus' : ' de moins') + " qu'en " + sansAnnee(avant.nom) + (compare ? '. Moyenne des ' + douze.length + ' mois précédents : ' + rond.format(moyenne(total)) + '.' : '.'), 'doux'));
      if (t > 0) {
        var partage = element('div', '', 'partage'), trait = document.createElement('div'), L = element('i', '', 'L'), A = element('i', '', 'A');
        L.style.width = 100 * Math.max(0, m.laura) / t + '%'; A.style.width = 100 * Math.max(0, m.alex) / t + '%';
        ajouterA(partage, ajouterA(trait, L, A), ajouterA(document.createElement('div'), element('span', 'Laura ' + rond.format(m.laura)), element('span', 'Alex ' + rond.format(m.alex)))); haut.appendChild(partage);
      }
      var postes = r.categories.map(function (c, k) { return { cat: categorie(c), somme: m.cats[k], habitude: moyenne(function (x) { return x.cats[k]; }) }; });
      var avec = postes.filter(function (p) { return p.somme; }).sort(function (a, b) { return b.somme - a.somme; }), sans = postes.filter(function (p) { return !p.somme && compare && p.habitude >= 20; }).sort(function (a, b) { return b.habitude - a.habitude; });
      var ul = element('ul', '', 'postes'), plus = avec.length ? Math.max(avec[0].somme, 1) : 1;
      avec.forEach(function (p) {
        var d = p.somme - p.habitude, jauge = element('div', '', 'jauge'), i = document.createElement('i'); i.style.width = Math.max(0, 100 * p.somme / plus) + '%';
        var texte = !compare ? '' : p.habitude < 1 ? 'Rien d\'habitude' : Math.abs(d) < Math.max(8, p.habitude * .1) ? 'Comme d\'habitude' : rond.format(Math.abs(d)) + (d > 0 ? ' de plus' : ' de moins') + ' que d\'habitude';
        ul.appendChild(ajouterA(document.createElement('li'), element('span', p.cat.emoji, 'vignette'), element('b', p.cat.nom), element('span', euros.format(p.somme), 'nombre'), element('small', texte), ajouterA(jauge, i)));
      });
      ajouterA(zone, haut, element('h3', 'Par catégorie'), ajouterA(element('div', '', 'panneau'), avec.length ? ul : element('p', 'Rien de noté ce mois-ci.')));
      if (sans.length) zone.appendChild(element('p', 'Rien ce mois-ci en ' + sans.map(function (p) { return p.cat.nom + ' (' + rond.format(p.habitude) + ' d\'habitude)'; }).join(', ') + '.', 'aide'));
      if (m.perso) zone.appendChild(ajouterA(element('div', '', 'panneau'), element('p', 'Tes dépenses perso : ' + euros.format(m.perso)), element('p', 'À part, hors du total. Toi seul' + (session.qui === 'Laura' ? 'e' : '') + ' les vois ici.', 'doux')));
      if (compare) zone.appendChild(element('p', '« D\'habitude » : la moyenne des ' + douze.length + ' mois précédents.', 'aide'));
    }
    zone.className = 'ecran-zone'; montrer(); cadrerBilan();
  });
}
var moisBilan = '';
function cadrerBilan() { var b = document.querySelector('.mois-barres [aria-pressed=true]'), z = b && b.parentNode; if (b) z.scrollLeft = b.offsetLeft - z.offsetLeft - z.clientWidth / 2; }

/* ---- Charges fixes ---- */
var charges = null, essaiCharge = null;
function ouvrirCharges() { remplirEcran($('chargesContenu'), 'charges', {}, function (r) { charges = r; montrerCharges(); }); }
function montrerCharges(message) {
  var e = $('chargesContenu'), par = function (etats) { return charges.charges.filter(function (c) { return etats.indexOf(c.etat) >= 0; }); };
  var encours = par(['encours', 'incomplete']), somme = function (qui) { return encours.reduce(function (t, c) { return t + (c.etat === 'encours' && c.payeur === qui && c.pour !== 'Perso' && c.pour !== qui ? c.montant : 0); }, 0); };
  e.textContent = '';
  if (message) { e.appendChild(message); if (onglet === 'charges') window.scrollTo(0, 0); }
  ajouterA(e, ajouterA(element('div', '', 'panneau'), element('p', 'En commun, chaque mois'), element('p', euros.format(somme('Laura') + somme('Alex')), 'grand'), element('p', 'Laura paie ' + euros.format(somme('Laura')) + ', Alex ' + euros.format(somme('Alex')) + '.', 'doux')),
    bouton('Ajouter une charge', function () { setTimeout(function () { formulaireCharge(null); }); }, 'action'));
  [['En cours', encours], ['À venir', par(['avenir'])], ['Terminées', par(['terminee'])]].forEach(function (s) {
    if (!s[1].length) return;
    var ul = element('ul', '', 'liste');
    s[1].slice().sort(function (a, b) { return b.montant - a.montant; }).forEach(function (c) {
      var perso = c.pour === 'Perso' || c.pour === c.payeur, quand = c.etat === 'incomplete' ? 'sans date de début, pas comptée' : c.etat === 'avenir' ? 'dès ' + nomMois(c.debut) : c.fin ? "jusqu'à fin " + nomMois(c.fin) : '';
      ul.appendChild(carte(categorie(c.categorie), c.nom, [perso ? 'Perso' : c.pour && c.pour !== 'Les deux' ? 'Pour ' + c.pour : '', quand].filter(String).join(', ') || categorie(c.categorie).nom, euros.format(c.montant), c.payeur, 'par-' + c.payeur, c.etat === 'terminee' ? null : function () { formulaireCharge(c); }));
    });
    ajouterA(e, element('h3', s[0]), ul);
  });
}
function champ(texte, e) { var l = element('label', '', 'groupe'); return ajouterA(l, element('span', texte, 'intitule'), e); }
function saisie(valeur, montant) { var i = element('input', '', 'champ' + (montant ? ' montant' : '')); i.value = valeur || ''; i.autocomplete = 'off'; if (montant) { i.inputMode = 'decimal'; i.maxLength = 9; i.placeholder = '0,00'; } else i.maxLength = 60; return i; }
function menu(options, valeur) { var s = element('select', '', 'champ'); options.forEach(function (o) { s.add(new Option(o[1], o[0], false, o[0] === valeur)); }); return s; }
function segments(titre, nom, options, valeur, change) {
  var f = document.createElement('fieldset'), z = element('div', '', 'choix'); ajouterA(f, element('legend', titre), z);
  options.forEach(function (o) {
    var s = element('div', '', 'seg'), l = document.createElement('label'), i = document.createElement('input'); i.type = 'radio'; i.name = nom; i.value = o[0]; i.checked = o[0] === valeur;
    ajouterA(z, ajouterA(s, ajouterA(l, i, element('span', o[1])))); tactile(s, function () { if (!i.checked) { i.checked = true; change && change(); } }); i.addEventListener('change', function () { change && change(); });
  });
  f.lire = function () { var c = z.querySelector(':checked'); return c ? c.value : ''; };
  f.nommer = function (v, t) { z.querySelector('[value="' + v + '"]').nextSibling.textContent = t; };
  return f;
}
function formulaireCharge(c) {
  var e = ouvrirEcran(c ? c.nom : 'Nouvelle charge'), autreDe = function (q) { return q === 'Laura' ? 'Alex' : 'Laura'; };
  var suite = c && charges.charges.some(function (x) { return x !== c && x.nom.toLowerCase() === c.nom.toLowerCase() && x.debut > c.debut; });
  var nom = saisie(''), montant = saisie(c ? c.montant.toFixed(2).replace('.', ',') : '', true), cat = menu([['', "Automatique, d'après le nom"]].concat(etat.categories.map(function (x) { return [x, x]; })), '');
  var payeur = segments('Payée par', 'chPayeur', [['Laura', 'Laura'], ['Alex', 'Alex']], c ? c.payeur : session.qui, maj);
  var pour = segments('Pour qui ?', 'chPour', [['deux', 'Nous deux'], ['perso', ''], ['autre', '']], !c || !c.pour || c.pour === 'Les deux' ? 'deux' : c.pour === 'Perso' || c.pour === c.payeur ? 'perso' : 'autre', maj);
  var avenir = c && c.etat === 'avenir'; // pas encore commencée : on peut déplacer son début
  var mois = charges.moisCharges.filter(function (m) { return !c || (m.cle >= (avenir ? charges.courant : c.debut) && (!c.fin || m.cle <= c.fin)); }), courant = avenir ? c.debut : charges.courant;
  var depuis = menu(mois.map(function (m) { return [m.cle, majuscule(m.nom) + (m.actuel ? ' (ce mois-ci)' : '')]; }), courant), aide = element('p', '', 'aide');
  depuis.addEventListener('change', maj);
  function maj() {
    var p = payeur.lire(), a = autreDe(p); pour.nommer('perso', p === session.qui ? 'Moi seul' + (p === 'Laura' ? 'e' : '') : p + ' seul' + (p === 'Laura' ? 'e' : '')); pour.nommer('autre', a === session.qui ? 'Moi' : a);
    aide.textContent = !c || !c.debut || avenir || depuis.value === c.debut ? '' : "Jusqu'à fin " + mois.concat(charges.moisCharges).map(function (m) { return m.cle; }).concat([c.debut]).filter(function (k) { return k < depuis.value; }).sort().slice(-1).map(nomMois)[0] + ', rien ne change : ' + euros.format(c.montant) + ' par mois.';
  }
  maj();
  var erreur = element('div', ''), zone = element('div', '', 'panneau formulaire');
  var valider = bouton(c ? 'Enregistrer le changement' : 'Ajouter la charge', function () {
    var p = payeur.lire(), q = pour.lire(), x = { nom: c ? c.nom : nom.value.trim(), montant: enNombre(montant.value), payeur: p, pour: q === 'deux' ? '' : q === 'perso' ? 'Perso' : autreDe(p), categorie: c ? '' : cat.value, debut: depuis.value };
    if (!x.nom) return refuser('Il manque le nom de la charge.'); if (!x.montant) return refuser("Le montant n'est pas valable.");
    var pourAvant = c && (c.pour === 'Les deux' ? '' : c.pour === c.payeur ? 'Perso' : c.pour);
    if (c && x.montant === c.montant && x.payeur === c.payeur && x.pour === pourAvant && (!avenir || x.debut === c.debut)) return refuser("Rien n'a changé.");
    envoyerCharge(c ? 'changerCharge' : 'ajouterCharge', c ? { ligne: c.ligne, avant: c } : {}, x, c ? 'Changement noté : ' + c.nom + ', ' + euros.format(x.montant) + ' dès ' + nomMois(x.debut) + '.' : 'Ajoutée : ' + x.nom + ', ' + euros.format(x.montant) + ' par mois dès ' + nomMois(x.debut) + '.');
  }, 'action');
  ajouterA(zone, !c && champ('Nom', nom), champ('Montant par mois, en euros', montant), payeur, pour, !c && champ('Catégorie', cat), champ(avenir ? 'Commence en' : 'À partir de', depuis), aide, valider);
  ajouterA(e, erreur, zone);
  if (avenir) e.appendChild(bouton('Supprimer cette charge', function () { envoyerCharge('supprimerCharge', { ligne: c.ligne, avant: c }, null, 'Supprimée : ' + c.nom + '.'); }, 'action danger'));
  else if (c && c.fin && !suite) ajouterA(e, element('p', "Elle s'arrête fin " + nomMois(c.fin) + '.', 'aide'), bouton('Finalement, la garder', function () { envoyerCharge('arreterCharge', { ligne: c.ligne, avant: c, fin: '' }, null, c.nom + ' continue.'); }, 'action second'));
  else if (c && !c.fin && c.debut) {
    var fin = menu(charges.moisCharges.filter(function (m) { return m.cle >= c.debut; }).map(function (m) { return [m.cle, 'Fin ' + m.nom + (m.actuel ? ' (ce mois-ci)' : '')]; }), charges.courant);
    ajouterA(e, element('h3', 'Arrêter cette charge'), ajouterA(element('div', '', 'panneau formulaire'), champ('Dernier mois compté', fin), bouton('Arrêter la charge', function () { envoyerCharge('arreterCharge', { ligne: c.ligne, avant: c, fin: fin.value }, null, c.nom + " s'arrête fin " + nomMois(fin.value) + '.'); }, 'action danger')));
  } else if (suite) e.appendChild(element('p', 'Elle change déjà après fin ' + nomMois(c.fin) + '.', 'aide'));
  function refuser(t) { erreur.textContent = ''; erreur.appendChild(bandeau(t, true)); vibrer(MOTIF.erreur); $('ecranContenu').scrollTop = 0; }
  function envoyerCharge(action, donnees, x, texte) {
    if (envoi) return;
    var empreinte = JSON.stringify([action, donnees, x]); if (!essaiCharge || essaiCharge.empreinte !== empreinte) essaiCharge = { empreinte: empreinte, id: nouvelId() };
    var id = essaiCharge.id; donnees = Object.assign({ id: id }, donnees); if (x) donnees.charge = Object.assign({ id: id }, x);
    var boutons = [].slice.call($('ecranContenu').querySelectorAll('.action')); envoi = true; boutons.forEach(function (b) { b.disabled = true; }); erreur.textContent = '';
    serveur(action, donnees).then(function (r) {
      essaiCharge = null; recevoirCharges(r); vibrer(MOTIF.reussi); if ($('ecran').contains(zone)) $('ecran').close();
      montrerCharges(bandeau(texte, false, function () { setTimeout(function () { annulerCharge(id); }); }));
    }).catch(function (y) { if (y.codeRefuse) return ouvrirPorte(y.message); refuser(texteErreur(y)); }).then(function () { envoi = null; boutons.forEach(function (b) { b.disabled = false; }); });
  }
}
function recevoirCharges(r) { charges = { charges: r.charges, moisCharges: r.moisCharges, courant: r.courant }; delete r.charges; delete r.moisCharges; afficher(r, 'charges'); memoriser(); }
function annulerCharge(id) {
  if (envoi) return; envoi = true;
  serveur('annulerCharge', { id: id }).then(function (r) { recevoirCharges(r); vibrer(MOTIF.reussi); montrerCharges(bandeau("C'est annulé.")); })
    .catch(function (y) { vibrer(MOTIF.erreur); montrerCharges(bandeau(texteErreur(y), true)); }).then(function () { envoi = null; });
}

/* ---- Recherche ---- */
function chercher() {
  var texte = $('recherche').value.trim(), z = $('resultats'); $('recherche').blur(); aJour.depenses = Date.now(); $('recentes').hidden = !!texte;
  if (!texte) { z.jeton = (z.jeton || 0) + 1; z.textContent = ''; return; }
  remplirEcran(z, 'chercher', { texte: texte }, function (r) {
    z.appendChild(bouton('Effacer la recherche', function () { $('recherche').value = ''; setTimeout(chercher); }, 'voir-plus'));
    if (!r.nombre) return z.prepend(element('p', 'Rien trouvé pour « ' + r.texte + ' ». Essaie un mot plus court.', 'attente'));
    var ul = element('ul', '', 'liste'); lister(ul, r.resultats.map(function (d) { d.mois = nomMois(d.cle); return d; }), null, true); z.prepend(ul);
    z.prepend(ajouterA(element('div', '', 'panneau'), element('p', r.nombre > 1 ? r.nombre + ' dépenses' : 'Une dépense'), element('p', euros.format(r.total), 'grand'), element('p', (r.nombre > 1 ? 'Depuis ' : 'En ') + nomMois(r.premier) + '.', 'doux')));
    if (r.nombre > r.resultats.length) ul.after(element('p', 'Seules les ' + r.resultats.length + ' plus récentes sont affichées. Le total compte tout.', 'aide'));
  });
}
$('formRecherche').addEventListener('submit', function (ev) { ev.preventDefault(); chercher(); });
$('recherche').addEventListener('input', function () { if (!this.value) { $('resultats').jeton = ($('resultats').jeton || 0) + 1; $('resultats').textContent = ''; $('recentes').hidden = false; } }); // champ vidé : le clavier reste ouvert

/* ---- Journal : qui a fait quoi dans l'appli ---- */
var VERBES = { 'Ajout': 'a ajouté', 'Correction': 'a corrigé', 'Suppression': 'a supprimé', 'Annulation': 'a annulé une action sur', 'Virement': 'a noté un', 'Paiement ignoré': 'a ignoré le paiement', 'Charge ajoutée': 'a ajouté la charge', 'Charge modifiée': 'a modifié la charge', 'Charge arrêtée': 'a arrêté la charge', 'Charge gardée': 'a gardé la charge', 'Charge supprimée': 'a supprimé la charge' };
function ouvrirJournal() {
  var e = ouvrirEcran('Modifications');
  remplirEcran(e, 'journal', {}, function (r) {
    if (!r.journal.length) return e.appendChild(element('p', "Rien pour l'instant. Les prochains ajouts, corrections et suppressions faits dans l'appli s'afficheront ici.", 'attente'));
    var ul = element('ul', '', 'liste journal'), jourPrec = '';
    r.journal.forEach(function (x) {
      var d = new Date(x.quand), jour = d.toDateString() === new Date().toDateString() ? "Aujourd'hui" : d.toDateString() === new Date(Date.now() - 864e5).toDateString() ? 'Hier' : majuscule(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
      if (jour !== jourPrec) { jourPrec = jour; ul.appendChild(element('li', jour, 'mois')); }
      var li = element('li', '', 'depense'), dans = document.createElement('div'), quoi = element('span', '', 'quoi'), combien = element('span', '', 'combien');
      var phrase = x.action === 'Annulation' && x.nom === 'Virement' ? 'a annulé un virement' : (VERBES[x.action] || x.action.toLowerCase()) + ' ' + (x.action === 'Virement' ? 'virement' : x.nom);
      ajouterA(quoi, element('b', x.qui + ' ' + phrase), x.detail && element('small', x.detail)); combien.appendChild(element('small', d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })));
      ul.appendChild(ajouterA(li, ajouterA(dans, element('span', x.qui.charAt(0), 'av av-' + x.qui), quoi, combien)));
    });
    ajouterA(e, ul, element('p', (r.journal.length >= 150 ? 'Les 150 dernières. ' : '') + "Tout est aussi dans l'onglet Journal du tableau. Les changements faits à la main dans le tableau n'y sont pas.", 'aide'));
  });
}
[['ouvrirJournal', ouvrirJournal], ['ouvrirDetail', ouvrirDetailSolde], ['ouvrirApplePay', ouvrirApplePay], ['changer2', function () { $('changer').click(); }], ['ecranFermer', function () { $('ecran').close(); }], ['ecranRetour', function () {}]]
  .forEach(function (x) { tactile($(x[0])).addEventListener('click', function () { if (!this.disabled) x[1](); }); });
$('ecran').addEventListener('click', function (ev) { if (ev.target === this) this.close(); });
$('ecran').addEventListener('close', function () {
  if (this.open) return; // rouverte aussitôt : c'est la nouvelle feuille qui compte
  rangerFormulaire(); $('ecranContenu').jeton = ($('ecranContenu').jeton || 0) + 1; $('ecranContenu').textContent = '';
  if (edition) quitterEdition(); actualiserPage();
});
// « Corriger » emprunte le formulaire de l'accueil : on le remet à sa place.
function rangerFormulaire() { if (!$('ecran').contains($('formulaire'))) return; $('placeFormulaire').appendChild($('formulaire')); oublier(); $('app').prepend($('message')); }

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
  var c = moisCourant(), n = 3, e = { ok: true, version: 8, soldeAffiche: c, soldes: [{ cle: c, nom: 'ce mois-ci', reste: 120 }], titre: '', aVirer: 120, sens: '', partAlex: .5,
    categories: ['🛒 Courses', '🍔 Restos et livraisons', '🎡 Loisirs', '📦 Divers'], mois: [{ cle: c, nom: 'ce mois-ci', actuel: true }],
    suggestions: ['Carrefour', 'Essence', 'Péage', 'Mcdo', 'Lidl', 'Sushi'], aTrier: [{ id: 'pay_demo', nom: 'Boulangerie', pour: '', categorie: '', montant: 7.4, quand: Date.now() - 36e5 }],
    recentes: [{ ligne: 1, nom: 'Exemple de courses', laura: 0, alex: 42.5, pour: '', categorie: '🛒 Courses', note: '', moisCle: c, mois: 'ce mois-ci' }] };
  var copie = function () { return JSON.parse(JSON.stringify(e)); };
  var avantCh = '', ch = [{ ligne: 101, nom: 'Loyer', montant: 500, payeur: 'Laura', pour: '', categorie: '🏠 Logement', debut: '2026-01', fin: '', etat: 'encours' }, { ligne: 102, nom: 'Internet', montant: 100, payeur: 'Alex', pour: '', categorie: '💡 Énergie', debut: '2026-01', fin: '', etat: 'encours' }];
  var lesCharges = function (r) { r.charges = JSON.parse(JSON.stringify(ch)); r.courant = c; r.moisCharges = []; for (var k = 0; k < 7; k++) { var d = new Date(); d.setDate(15); d.setMonth(d.getMonth() + k); r.moisCharges.push({ cle: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2), nom: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), actuel: !k }); } return r; };
  var ligne = function (d, l) { return { ligne: l, nom: d.nom, laura: d.payeur === 'Laura' ? d.montant : 0, alex: d.payeur === 'Alex' ? d.montant : 0, pour: d.pour, categorie: d.categorie || '📦 Divers', categorieChoisie: !!d.categorie, note: d.note, moisCle: c, mois: 'ce mois-ci' }; };
  return { charger: copie,
    ajouter: function (q) { var x = ligne(q.depense, n++); e.recentes.unshift(x); e.aTrier = e.aTrier.filter(function (p) { return p.id !== q.depense.paiement; }); var r = copie(); r.ajout = { ligne: x.ligne, nom: x.nom, montant: q.depense.montant, categorie: x.categorie }; return r; },
    annuler: function () { e.recentes.shift(); return copie(); },
    modifier: function (q) { e.recentes = e.recentes.map(function (x) { return x.ligne === q.ligne ? ligne(q.depense, q.ligne) : x; }); return copie(); },
    supprimer: function (q) { e.recentes = e.recentes.filter(function (x) { return x.ligne !== q.ligne; }); return copie(); },
    ignorer: function () { e.aTrier = []; return copie(); }, paiement: function (q) { e.aTrier = [{ id: 'pay_demo', nom: q.commercant, pour: '', categorie: '', montant: q.montant, quand: Date.now() }]; return { ok: true }; },
    virer: function (q) { e.soldes[0].reste = 0; var r = copie(); r.virement = q.virement; return r; }, annulerVirement: function () { e.soldes[0].reste = 120; return copie(); },
    detail: function () { return { ok: true, nom: 'ce mois-ci', reste: 120, partAlex: .5, groupes: [{ type: 'charges', du: 200, laura: 500, alex: 100, lignes: [{ nom: 'Loyer', laura: 500, alex: 0, du: 250 }, { nom: 'Internet', laura: 0, alex: 100, du: -50 }] }, { type: 'partage', du: -80, laura: 40, alex: 200, lignes: [{ nom: 'Courses', laura: 40, alex: 0, du: 20 }, { nom: 'Restaurant', laura: 0, alex: 200, du: -100 }] }] }; },
    bilan: function () { var b = []; for (var k = 23; k >= 0; k--) { var d = new Date(); d.setDate(15); d.setMonth(d.getMonth() - k); var x = [280 + 60 * Math.sin(k), 150 + 50 * Math.cos(k), k % 3 ? 0 : 60, 30]; b.push({ cle: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2), nom: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), laura: 260, alex: x[0] + x[1] + x[2] + x[3] - 260, cats: x, perso: k ? 0 : 25 }); } return { ok: true, categories: e.categories, bilan: b }; },
    chercher: function (q) { var t = e.recentes.filter(function (x) { return simple(x.nom).indexOf(simple(q.texte)) >= 0; }).map(function (x) { return Object.assign({ cle: c }, x); }); return { ok: true, texte: q.texte, nombre: t.length, total: t.reduce(function (s, x) { return s + x.laura + x.alex; }, 0), premier: c, resultats: t }; },
    charges: function () { return lesCharges({ ok: true }); },
    journal: function () { return { ok: true, journal: [{ quand: Date.now() - 6e5, qui: 'Laura', action: 'Correction', nom: 'Carrefour', detail: '43,50 € → 45,30 €' }, { quand: Date.now() - 9e6, qui: 'Alex', action: 'Ajout', nom: 'Essence', detail: '60,00 € payés par Alex, partagé' }] }; },
    ajouterCharge: function (q) { avantCh = JSON.stringify(ch); ch.push(Object.assign({ ligne: n++, fin: '', etat: q.charge.debut > c ? 'avenir' : 'encours' }, q.charge)); return lesCharges(copie()); },
    changerCharge: function (q) { avantCh = JSON.stringify(ch); ch.forEach(function (x) { if (x.ligne === q.ligne) { x.montant = q.charge.montant; x.payeur = q.charge.payeur; x.pour = q.charge.pour; } }); return lesCharges(copie()); },
    arreterCharge: function (q) { avantCh = JSON.stringify(ch); ch.forEach(function (x) { if (x.ligne === q.ligne) x.fin = q.fin; }); return lesCharges(copie()); },
    supprimerCharge: function (q) { avantCh = JSON.stringify(ch); ch = ch.filter(function (x) { return x.ligne !== q.ligne; }); return lesCharges(copie()); },
    annulerCharge: function () { ch = JSON.parse(avantCh); return lesCharges(copie()); } };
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
    if (!envoi && !edition && !$('montant').value && !$('nom').value && !$('virement').open && !$('ecran').open && $('porte').hidden) location.reload();
  });
  navigator.serviceWorker.register('sw.js');
}
})();
