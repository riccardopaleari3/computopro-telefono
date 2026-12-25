// Tiene sul telefono i file dell'app, così si apre anche senza rete. I progetti non passano di qui: stanno in IndexedDB
// (archivio.js). Quando cambia un file dell'app aumenta VERSIONE, uguale a VERSIONE_APP in config.js.
const VERSIONE = "1.7";
const PREFISSO = "computopro-";
const DEPOSITO = PREFISSO + VERSIONE;
const FILE = ["index.html", "stile.css", "app.js", "archivio.js", "config.js", "dati.js", "dropbox.js", "elementi.js",
  "formato.js", "inviti.js", "presenza.js", "proposte.js", "qr.js", "sincronia.js", "viste.js", "viste_altro.js", "viste_sal.js", "logo.svg", "manifest.webmanifest", "icona-192.png",
  "icona-512.png", "icona-maschera-512.png"];

self.addEventListener("install", (e) => {
  // «reload»: i file nuovi si prendono dal sito e non da una vecchia copia del browser. O tutti o nessuno.
  e.waitUntil(caches.open(DEPOSITO)
    .then((d) => d.addAll(FILE.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith(PREFISSO) && n !== DEPOSITO).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;       // Dropbox: sempre dalla rete
  const richiesta = e.request.mode === "navigate" ? "index.html" : e.request;
  e.respondWith(caches.open(DEPOSITO).then((d) => d.match(richiesta, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
