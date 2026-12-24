// Avvio dell'app: indirizzi delle schermate, disegno, stato della sincronizzazione, installazione.
import { Archivio } from "./archivio.js";
import { CHIAVE_APP } from "./config.js";
import { nomeProgetto } from "./dati.js";
import * as dropbox from "./dropbox.js";
import { h, icona, vuoto } from "./elementi.js";
import { ora, quando } from "./formato.js";
import { Sincronia } from "./sincronia.js";
import { elencoProgetti, vistaAltro } from "./viste_altro.js";
import { vistaComputo, vistaProgetto, vistaRiepiloghi, vistaSal } from "./viste.js";

const ULTIMO = "computopro.ultimo";             // l'ultimo progetto aperto
const SCHEDE = {
  progetto: ["Progetto", vistaProgetto], computo: ["Computo", vistaComputo], sal: ["SAL", vistaSal],
  riepiloghi: ["Riepiloghi", vistaRiepiloghi], altro: ["Altro", vistaAltro],
};

const el = (id) => document.getElementById(id);
const memorie = new Map();                      // progetto -> filtri e ricerche, finché l'app resta aperta
const posizioni = new Map();                    // riquadro -> quanto si era fatto scorrere
let chiaviMostrate = null;                      // a quali schermate appartengono i riquadri sullo schermo
let messaggioAccesso = "";
let invitoInstallazione = null;
let versioneNuova = false;

const sincronia = new Sincronia(dropbox, new Archivio(), (cosa) => (cosa === "dati" ? disegna() : mostraStato()));

// ================================================================================ indirizzi ===
const indirizzo = (nome, resto = "/progetto") => `#/p/${encodeURIComponent(nome)}${resto}`;

function percorso() {
  const parti = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map((x) => {
    try { return decodeURIComponent(x); } catch { return x; }
  });
  return parti[0] === "p" && parti[1] ? { progetto: parti[1], scheda: Object.hasOwn(SCHEDE, parti[2] ?? "") ? parti[2]
    : "progetto", parti: parti.slice(3) } : { progetto: null, elenco: parti[0] === "progetti" };
}

function ricordaUltimo(nome) {
  try { localStorage.setItem(ULTIMO, nome); } catch { /* non è importante */ }
}

// ==================================================================================== stato ===
function testoStato() {
  const c = sincronia.controllato;
  const oggi = c && new Date(c).toDateString() === new Date().toDateString();
  const dati = c ? (oggi ? `alle ${ora(c)}` : quando(c)) : "";
  switch (sincronia.stato) {
    case "corso": return "Controllo Dropbox…";
    case "ok": return `Aggiornato ${dati}`;
    case "offline": return c ? `Offline · dati aggiornati ${dati}` : "Offline";
    case "accesso": return "Devi accedere di nuovo a Dropbox";
    case "errore": return sincronia.messaggio || "Aggiornamento non riuscito";
    default: return c ? `Dati aggiornati ${dati}` : "";
  }
}

function mostraStato() {
  el("stato").className = "stato " + sincronia.stato;
  el("stato-testo").textContent = testoStato();
  el("stato").hidden = !testoStato() || !dropbox.collegato() && !sincronia.file.size;
  const avviso = versioneNuova ? ["È pronta una versione nuova dell'app.", "Ricarica", () => location.reload()]
    : !dropbox.collegato() && sincronia.file.size ? ["Il collegamento con Dropbox è scaduto: questi dati non si aggiornano.",
      "Accedi", accedi] : null;
  el("avviso").hidden = !avviso;
  if (avviso) el("avviso").replaceChildren(h("span", null, avviso[0]), h("button", { type: "button", onclick: avviso[2] }, avviso[1]));
  const r = percorso();
  if (r.scheda === "altro" && r.parti[0] === "impostazioni" || !sincronia.file.size) disegna();
}

// =================================================================================== disegno ===
const SCORREVOLI = ".scelte, .gantt, .tabella, .albero";

function salvaPosizioni() {
  if (!chiaviMostrate) return;
  for (const pannello of el("schermata").querySelectorAll(".pannello")) {
    const chiave = chiaviMostrate[pannello.dataset.quale];
    if (pannello.offsetParent) posizioni.set(chiave, pannello.scrollTop);        // (nascosto: vale quella di prima)
  }
  el("schermata").querySelectorAll(SCORREVOLI).forEach((x, i) =>
    posizioni.set(`${chiaviMostrate.dettaglio}|${i}`, [x.scrollLeft, x.scrollTop]));
}

function rimettiPosizioni(daCapo) {
  for (const pannello of el("schermata").querySelectorAll(".pannello")) {
    const y = daCapo && pannello.dataset.quale === "elenco" ? 0 : posizioni.get(chiaviMostrate[pannello.dataset.quale]) ?? 0;
    pannello.scrollTop = y;
  }
  el("schermata").querySelectorAll(SCORREVOLI).forEach((x, i) => {
    const p = posizioni.get(`${chiaviMostrate.dettaglio}|${i}`);
    if (p) [x.scrollLeft, x.scrollTop] = p;
  });
}

/** Ridisegna la schermata dell'indirizzo attuale senza perdere posizione, ricerca in scrittura e selezione. */
function disegna(daCapo = false) {
  const attivo = document.activeElement;
  const scrive = attivo?.type === "search" ? [attivo.selectionStart, attivo.selectionEnd] : null;
  const collegamento = attivo?.getAttribute?.("href");
  salvaPosizioni();
  const r = percorso();
  const f = r.progetto && sincronia.file.get(r.progetto);
  if (!f || f.stato !== "ok") disegnaIngresso(r, f);
  else disegnaProgetto(r, f);
  rimettiPosizioni(daCapo);
  if (scrive) {
    const campo = el("schermata").querySelector("input[type=search]");
    campo?.focus({ preventScroll: true });
    campo?.setSelectionRange(...scrive);
  } else if (collegamento) {
    [...document.querySelectorAll("a")].find((a) => a.getAttribute("href") === collegamento)?.focus({ preventScroll: true });
  }
}

const pannello = (quale, ...figli) => h(`section.pannello.${quale}`, { "data-quale": quale }, h("div.contenuto", null, figli));

function testata({ titolo, grande = titolo, sotto = null, indietro = null, pillola = null, cerca = false, internamente = false }) {
  document.title = titolo === "ComputoPro" ? titolo : `${titolo} · ComputoPro`;
  el("testata").replaceChildren(...[
    indietro ? h("a.tasto.indietro" + (internamente ? "" : ".solo-stretto"), { href: indietro, "aria-label": "Indietro" },
      icona("indietro")) : null,
    h("a.logo" + (indietro ? ".solo-largo" : ""), { href: "#/progetti", "aria-label": "Tutti i progetti" },
      h("img", { src: "logo.svg", alt: "", width: 40, height: 40 })),
    h("div.titoli", null, h("div.titolo", null, h("h1", null, grande), pillola), sotto),
    cerca ? h("button.tasto" + (indietro ? ".solo-largo" : ""), { type: "button", "aria-label": "Cerca", onclick: () => {
      const campo = el("schermata").querySelector(".elenco input[type=search]");
      campo?.closest(".pannello").scrollTo({ top: 0 });
      campo?.focus();
    } }, icona("cerca")) : null].filter(Boolean));
}

function disegnaProgetto(r, f) {
  const d = f.dati;
  ricordaUltimo(f.nome);
  if (!memorie.has(f.nome)) memorie.set(f.nome, {});
  const base = indirizzo(f.nome, "");
  const v = SCHEDE[r.scheda][1]({
    d, base, parti: r.parti, memoria: memorie.get(f.nome), ridisegna: disegna, app: azioni,
    quandoAggiornato: "Salvato sul PC " + quando(d.sorgente.modificato || d.generato),
  });
  const nome = nomeProgetto(d, f.nome);
  const stretto = v.aperto && v.titoloDettaglio;
  const cambia = h("button.cambia", { type: "button", "aria-haspopup": "dialog", onclick: apriScelta }, h("span", null, nome),
    icona("giu"));
  const fase = r.scheda === "progetto" && d.generali.fase ? h("span.pillola.bene", null, d.generali.fase) : null;
  // nella scheda Progetto il titolo è il nome stesso del progetto
  const nomeGrande = r.scheda === "progetto" && !stretto;
  testata({
    grande: nomeGrande ? cambia : undefined,
    titolo: stretto && matchMedia("(max-width: 639.9px)").matches ? v.titoloDettaglio : v.titolo,
    pillola: v.stato, sotto: h("div.sotto", null, nomeGrande ? null : cambia, fase), cerca: r.scheda === "computo" || r.scheda === "sal" && d.sal.elenco.length > 0,
    indietro: stretto ? v.indietro : null, internamente: v.tornaInterno,
  });
  el("schermata").className = "schermata " + r.scheda + (v.aperto ? " aperto" : "") + (v.dettaglio ? "" : " uno");
  chiaviMostrate = {
    laterale: base + r.scheda + "|laterale", elenco: base + r.scheda + (r.scheda === "sal" ? v.titolo : ""), dettaglio: location.hash,
  };
  el("schermata").replaceChildren(...[
    v.laterale ? pannello("laterale", v.laterale) : null, pannello("elenco", v.fissi, v.elenco),
    v.dettaglio ? pannello("dettaglio", v.dettaglio) : null].filter(Boolean));
  el("schede").hidden = false;
  el("schede").replaceChildren(...Object.entries(SCHEDE).map(([k, [testo]]) =>
    h("a", { href: `${base}/${k}`, "aria-current": k === r.scheda ? "page" : null }, h("span.capsula", null, icona(k)),
      h("span", null, testo))));
}

/** Senza un progetto aperto: l'accesso a Dropbox oppure l'elenco dei progetti. */
function disegnaIngresso(r, f) {
  el("schede").hidden = true;
  el("schermata").className = "schermata ingresso uno";
  chiaviMostrate = { elenco: "progetti", dettaglio: "progetti" };
  const progetti = sincronia.progetti();
  if (!dropbox.collegato() && !progetti.length) {
    testata({ titolo: "ComputoPro" });
    el("schermata").replaceChildren(pannello("elenco", h("section.riquadro", null, h("h2", null, "Collega il telefono"),
      h("p", null, "Accedi con lo stesso account Dropbox del PC. L'app può solo leggere, e solo nella sua cartella: il resto del tuo "
        + "Dropbox non è visibile."),
      messaggioAccesso ? h("p.testo-errore", { role: "alert" }, messaggioAccesso) : null,
      CHIAVE_APP ? h("button.pieno", { type: "button", onclick: accedi }, "Accedi a Dropbox")
        : h("p.testo-errore", null, "Manca la App key nel file config.js."))));
    return;
  }
  testata({ titolo: "Progetti" });
  const attesa = ["attesa", "corso"].includes(sincronia.stato);
  el("schermata").replaceChildren(pannello("elenco",
    f ? h("p.riquadro.testo-errore", { role: "alert" }, f.motivo)
      : r.progetto && !attesa ? h("p.riquadro", null, "Il progetto che cercavi non è più nella cartella del telefono.") : null,
    progetti.length ? elencoProgetti(progetti, null, indirizzo)
      : attesa ? vuoto("Cerco i progetti…")
        : sincronia.stato === "ok" ? h("section.riquadro", null, h("h2", null, "Nessun progetto"),
          h("p", null, "Sul PC apri ComputoPro, attiva «Pubblica a ogni salvataggio» in Strumenti ▸ Impostazioni e salva un progetto."))
          : h("section.riquadro", null, h("p.testo-errore", null, sincronia.messaggio || "I progetti non sono ancora sul telefono."),
            h("button.pieno", { type: "button", onclick: azioni.aggiorna }, "Riprova")),
    dropbox.collegato() ? h("button.leggero", { type: "button", onclick: azioni.esci }, "Esci da Dropbox") : null));
}

function apriScelta() {
  const finestra = el("scelta");
  finestra.replaceChildren(h("div.testa", null, h("h2", null, "Cambia progetto"),
    h("button.tasto", { type: "button", "aria-label": "Chiudi", onclick: () => finestra.close() }, icona("chiudi"))),
  elencoProgetti(sincronia.progetti(), percorso().progetto, indirizzo, () => finestra.close()));
  finestra.showModal();
}

// ==================================================================================== azioni ===
async function accedi() {
  try {
    await dropbox.accedi();
  } catch (errore) {
    messaggioAccesso = "Accesso non riuscito: " + errore.message;
    disegna();
  }
}

async function svuota() {
  sincronia.smetti();
  await sincronia.inCorso;
  await sincronia.cancella();
  memorie.clear();
  posizioni.clear();
}

const azioni = {
  testoStato,
  controllato: () => sincronia.controllato,
  aggiorna: () => sincronia.aggiorna(),
  installabile: () => invitoInstallazione !== null,
  async installa() {
    const invito = invitoInstallazione;
    invitoInstallazione = null;
    await invito?.prompt();
    disegna();
  },
  async cancellaCopia() {
    if (!confirm("Cancello la copia dei progetti da questo telefono? Con la rete si scaricano di nuovo.")) return;
    await svuota();
    sincronia.ascolta();
  },
  async esci() {
    if (!confirm("Esco da Dropbox e cancello la copia dei progetti da questo telefono?")) return;
    await svuota();
    await dropbox.esci();
    sincronia.imposta("attesa");
    try { localStorage.removeItem(ULTIMO); } catch { /* non è importante */ }
    location.hash = "#/progetti";
    disegna();
  },
};

// ==================================================================================== avvio ===
function preparaInstallazione() {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    invitoInstallazione = e;
  });
  if (!("serviceWorker" in navigator)) return;
  const giaInstallata = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (giaInstallata) { versioneNuova = true; mostraStato(); }        // (alla prima visita non c'è niente da ricaricare)
  });
  navigator.serviceWorker.register("sw.js").catch(() => { /* senza, l'app funziona ma solo con la rete */ });
}

async function avvia() {
  preparaInstallazione();
  el("stato").addEventListener("click", () => { if (dropbox.collegato()) sincronia.aggiorna(); });
  el("scelta").addEventListener("click", (e) => { if (e.target === el("scelta")) el("scelta").close(); });
  addEventListener("hashchange", () => { el("scelta").close(); disegna(); });
  matchMedia("(max-width: 639.9px)").addEventListener("change", () => disegna());       // telefono girato
  addEventListener("online", () => { if (dropbox.collegato()) sincronia.aggiorna(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") sincronia.smetti();
    else if (dropbox.collegato()) sincronia.ascolta();
  });
  try {
    await dropbox.completaAccesso();
  } catch (errore) {
    messaggioAccesso = errore.message;
  }
  await sincronia.carica();
  let ultimo = null;
  try { ultimo = localStorage.getItem(ULTIMO); } catch { /* si parte dall'elenco */ }
  if (!location.hash && ultimo && sincronia.file.get(ultimo)?.stato === "ok") {
    history.replaceState(null, "", "#/progetti");                       // «indietro» porta all'elenco dei progetti
    location.hash = indirizzo(ultimo);
  }
  mostraStato();
  disegna();
  if (dropbox.collegato()) {
    navigator.storage?.persist?.();                                     // chiede di non buttare la copia se manca spazio
    if (document.visibilityState !== "hidden") sincronia.ascolta();
  }
}

avvia();
