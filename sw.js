// Garde la page sur le téléphone : elle s'ouvre instantanément, même sans réseau.
// À chaque modification, changer la version ici et en tête de index.html, style.css et app.js : les téléphones se mettent à jour à l'ouverture suivante.
const VERSION = 'v10';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'saison.js', 'nunito.woff2', 'motif-hiver.svg', 'motif-printemps.svg', 'motif-ete.svg', 'motif-automne.svg', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];
const CACHE = 'comptes-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })));
    // GitHub met quelques secondes à tout remplacer : si un fichier est encore ancien, on abandonne et on réessaiera.
    for (const f of ['./', 'index.html', 'style.css', 'app.js']) {
      if (!new RegExp('\\b' + VERSION + '\\b').test((await (await c.match(f)).text()).slice(0, 2500))) { await caches.delete(CACHE); throw new Error('Version incomplète : ' + f); }
    }
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((c) => c.startsWith('comptes-') && c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  // Les échanges avec Google Sheets ne passent jamais par ici.
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
