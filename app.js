// Avvio dell'app: indirizzi delle schermate, disegno, stato della sincronizzazione, installazione.
import { Archivio } from "./archivio.js";
import { ATTESA_ESITO_MS, CHIAVE_APP, LIMITE_FILE } from "./config.js";
import { nomeProgetto } from "./dati.js";
import * as dropbox from "./dropbox.js";
import { h, icona, vuoto } from "./elementi.js";
import { ora, quando } from "./formato.js";
import { gestisciInviti, leggiInvito, mostraInvito, riceviInvito } from "./inviti.js";
import { Presenza } from "./presenza.js";
import { Proposte } from "./proposte.js";
import { DA_FILE, Sincronia } from "./sincronia.js";
import { elencoProgetti, vistaAltro } from "./viste_altro.js";
import { vistaSal } from "./viste_sal.js";
import { vistaComputo, vistaProgetto, vistaRiepiloghi } from "./viste.js";

const ULTIMO = "computopro.ultimo";             // l'ultimo progetto aperto
const INTERO = "computopro.intero";             // «1»: in orizzontale l'elenco occupa tutto lo schermo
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

const sincronia = new Sincronia(dropbox, new Archivio(), (cosa) => (cosa === "dati" ? disegna() : mostraStato()),
  (nomi) => proposte.controlla(nomi));
// le quantità del SAL scritte sul telefono e il loro invio
let ricontrollo = null;
const proposte = new Proposte(dropbox, () => disegna(), () => {
  clearTimeout(ricontrollo);
  ricontrollo = setTimeout(() => { if (document.visibilityState !== "hidden") sincronia.aggiorna(); }, ATTESA_ESITO_MS);
});

const presenza = new Presenza(() => proposte.nome());        // chi ha pubblicato il progetto vede quando lo si guarda

// ================================================================================ indirizzi ===
const indirizzo = (nome, resto = "/progetto") => `#/p/${encodeURIComponent(nome)}${resto}`;

function percorso() {
  const parti = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map((x) => {
    try { return decodeURIComponent(x); } catch { return x; }
  });
  return parti[0] === "p" && parti[1] ? { progetto: parti[1], scheda: Object.hasOwn(SCHEDE, parti[2] ?? "") ? parti[2]
    : "progetto", parti: parti.slice(3) } : { progetto: null, elenco: parti[0] === "progetti" };
}

function elencoIntero() {
  try { return localStorage.getItem(INTERO) === "1"; } catch { return false; }
}

/** In orizzontale: l'elenco a tutto schermo oppure diviso con il dettaglio. La scelta resta anche riaprendo l'app. */
function cambiaIntero(intero, elenco) {
  try { localStorage.setItem(INTERO, intero ? "1" : "0"); } catch { /* vale finché non si ridisegna */ }
  if (intero && location.hash !== elenco) location.hash = elenco;       // da una voce aperta si torna all'elenco
  else disegna();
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
    case "accesso": return dropbox.ospite() ? "L'invito non vale più" : "Devi accedere di nuovo a Dropbox";
    case "errore": return sincronia.messaggio || "Aggiornamento non riuscito";
    default: return c ? `Dati aggiornati ${dati}` : "";
  }
}

/** Il progetto sullo schermo, se è stato aperto da un file. */
function apertoDaFile() {
  const f = sincronia.file.get(percorso().progetto);
  return f?.origine === DA_FILE && f.stato === "ok" ? f : null;
}

function rigaStato() {
  const f = apertoDaFile();
  const testo = f ? `Aperto da file · salvato ${quando(f.dati.sorgente.modificato || f.dati.generato)}` : testoStato();
  el("stato").className = "stato " + (f ? "da-file" : sincronia.stato);
  el("stato").title = f ? "Apri la versione aggiornata" : "Controlla adesso";
  el("stato-testo").textContent = testo;
  el("stato").hidden = !testo || !f && !dropbox.collegato() && !sincronia.daDropbox();
}

function mostraStato() {
  rigaStato();
  const avviso = versioneNuova ? ["È pronta una versione nuova dell'app.", "Ricarica", () => location.reload()]
    : !dropbox.collegato() && sincronia.daDropbox() && dropbox.ospite() ? ["L'invito non vale più: questi dati non si aggiornano. Chiedine uno nuovo.",
      "Scollega", () => azioni.esci()]
    : !dropbox.collegato() && sincronia.daDropbox() ? ["Il collegamento con Dropbox è scaduto: questi dati non si aggiornano.",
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
  const campoScritto = attivo?.id && attivo.closest?.("#schermata") ? [attivo.id, attivo.selectionStart, attivo.selectionEnd] : null;
  const collegamento = attivo?.getAttribute?.("href");
  salvaPosizioni();
  const r = percorso();
  const f = r.progetto && sincronia.file.get(r.progetto);
  if (!f || f.stato !== "ok") disegnaIngresso(r, f);
  else disegnaProgetto(r, f);
  presenza.segui(f?.stato === "ok" ? f.dati : null, r.scheda);
  if (f?.stato === "ok" && presenza.daChiedere(f.dati) && !el("accessi").open) chiediNome();
  rigaStato();
  rimettiPosizioni(daCapo);
  if (scrive) {
    const campo = el("schermata").querySelector("input[type=search]");
    campo?.focus({ preventScroll: true });
    campo?.setSelectionRange(...scrive);
  } else if (campoScritto) {
    const campo = document.getElementById(campoScritto[0]);
    campo?.focus({ preventScroll: true });
    if (campo && campoScritto[1] !== null) campo.setSelectionRange(campoScritto[1], campoScritto[2]);   // (le date non ce l'hanno)
  } else if (collegamento) {
    [...document.querySelectorAll("a")].find((a) => a.getAttribute("href") === collegamento)?.focus({ preventScroll: true });
  }
}

const pannello = (quale, ...figli) => h(`section.pannello.${quale}`, { "data-quale": quale }, h("div.contenuto", null, figli));

function testata({ titolo, grande = titolo, sotto = null, indietro = null, pillola = null, cerca = false, internamente = false,
  dividi = null }) {
  document.title = titolo === "ComputoPro" ? titolo : `${titolo} · ComputoPro`;
  el("testata").replaceChildren(...[
    indietro ? h("a.tasto.indietro" + (internamente ? "" : ".solo-stretto"), { href: indietro, "aria-label": "Indietro" },
      icona("indietro")) : null,
    h("a.logo" + (indietro ? ".solo-largo" : ""), { href: "#/progetti", "aria-label": "Tutti i progetti" },
      h("img", { src: "logo.svg", alt: "", width: 40, height: 40 })),
    h("div.titoli", null, h("div.titolo", null, h("h1", null, grande), pillola), sotto),
    dividi,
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
    d, base, parti: r.parti, memoria: memorie.get(f.nome), ridisegna: disegna, app: azioni, proposte, nomeFile: f.nome,
    daFile: f.origine === DA_FILE,
    nomeSal: f.origine === DA_FILE ? String(d.sorgente.file || f.etichetta).replace(/\.json$/i, "") : f.nome,
    quandoAggiornato: "Salvato sul PC " + quando(d.sorgente.modificato || d.generato),
  });
  const nome = nomeProgetto(d, f.etichetta ?? f.nome);
  const intero = !!v.dettaglio && ["computo", "sal"].includes(r.scheda) && elencoIntero();
  const verticale = matchMedia("(max-width: 639.9px)").matches;
  const stretto = v.aperto && v.titoloDettaglio;
  const unaColonna = verticale || intero;                             // si vede l'elenco oppure il dettaglio
  const dividi = v.dettaglio && ["computo", "sal"].includes(r.scheda)
    ? h("button.dividi.solo-largo", { type: "button", onclick: () => cambiaIntero(!intero, v.indietro) },
      icona(intero ? "dividi" : "intero"), h("span", null, intero ? "Dividi" : "Schermo intero")) : null;
  const cambia = h("button.cambia", { type: "button", "aria-haspopup": "dialog", onclick: apriScelta }, h("span", null, nome),
    icona("giu"));
  const fase = r.scheda === "progetto" && d.generali.fase ? h("span.pillola.bene", null, d.generali.fase) : null;
  // nella scheda Progetto il titolo è il nome stesso del progetto
  const nomeGrande = r.scheda === "progetto" && !stretto;
  testata({
    grande: nomeGrande ? cambia : undefined,
    titolo: stretto && unaColonna ? v.titoloDettaglio : v.titolo, dividi,
    pillola: v.stato, sotto: h("div.sotto", null, nomeGrande ? null : cambia, fase), cerca: !(intero && v.aperto) && (r.scheda === "computo" || r.scheda === "sal" && d.sal.elenco.length > 0),
    indietro: stretto && (unaColonna || !v.su) ? v.indietro : v.su ?? null, internamente: v.tornaInterno || intero || !!v.su,
  });
  el("schermata").className = "schermata " + r.scheda + (v.aperto ? " aperto" : "") + (v.dettaglio ? "" : " uno") + (intero ? " intero" : "");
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
    el("schermata").replaceChildren(pannello("elenco",
      messaggioAccesso ? h("p.riquadro.testo-errore", { role: "alert" }, messaggioAccesso) : null,
      h("section.riquadro", null, h("h2", null, "I progetti sono di un'altra persona"),
        h("p", null, "Chiedile un invito: inquadra il suo QR code con la fotocamera, oppure tocca il link che ti manda. Non ti serve un account."),
        h("p.nota", null, "Hai ricevuto un file «.mobile.json»? Aprilo da qui."), tastoApri()),
      h("section.riquadro", null, h("h2", null, "I progetti sono miei"),
        h("p", null, "Accedi con lo stesso account Dropbox del PC. L'app vede solo la sua cartella: il resto del tuo Dropbox "
          + "non è visibile."),
        CHIAVE_APP ? h("button.leggero", { type: "button", onclick: () => accedi() }, "Accedi a Dropbox")
          : h("p.testo-errore", null, "Manca la App key nel file config.js."))));
    return;
  }
  testata({ titolo: "Progetti" });
  const attesa = ["attesa", "corso"].includes(sincronia.stato);
  el("schermata").replaceChildren(pannello("elenco",
    f ? h("p.riquadro.testo-errore", { role: "alert" }, f.motivo)
      : r.progetto && !attesa ? h("p.riquadro", null, "Il progetto che cercavi non è più su questo telefono.") : null,
    progetti.length ? elencoProgetti(progetti, null, indirizzo)
      : attesa ? vuoto("Cerco i progetti…")
        : sincronia.stato === "ok" ? h("section.riquadro", null, h("h2", null, "Nessun progetto"),
          h("p", null, "Sul PC apri ComputoPro, attiva «Pubblica a ogni salvataggio» in Strumenti ▸ Impostazioni e salva un progetto."))
          : h("section.riquadro", null, h("p.testo-errore", null, sincronia.messaggio || "I progetti non sono ancora sul telefono."),
            h("button.pieno", { type: "button", onclick: azioni.aggiorna }, "Riprova")),
    azioni.puoInvitare() ? h("button.leggero", { type: "button", onclick: azioni.inviti }, "Invita una persona") : null,
    attesa && !progetti.length ? null : tastoApri(),
    dropbox.collegato() ? h("button.leggero", { type: "button", onclick: azioni.esci }, dropbox.ospite() ? "Scollega questo telefono" : "Esci da Dropbox")
      : h("button.leggero", { type: "button", onclick: () => accedi() }, "Accedi a Dropbox")));
}

function apriScelta() {
  const finestra = el("scelta");
  finestra.replaceChildren(h("div.testa", null, h("h2", null, "Cambia progetto"),
    h("button.tasto", { type: "button", "aria-label": "Chiudi", onclick: () => finestra.close() }, icona("chiudi"))),
  elencoProgetti(sincronia.progetti(), percorso().progetto, indirizzo, () => finestra.close()), tastoApri());
  finestra.showModal();
}

// ================================================================================ accessi ===
/** Prima di segnalare qualcosa si dice che cosa vede chi ha condiviso il progetto e si chiede il nome. */
function chiediNome() {
  const finestra = el("accessi");
  const errore = h("p.testo-errore", { role: "alert" });
  const nome = h("input", { id: "nome-accessi", type: "text", autocomplete: "name", maxlength: 60, value: proposte.nome() });
  const continua = (e) => {
    e.preventDefault();
    if (!nome.value.trim()) {
      errore.textContent = "Scrivi il tuo nome.";
      nome.focus();
      return;
    }
    proposte.ricordaNome(nome.value.trim());
    presenza.accetta();
    finestra.close();
    disegna();
  };
  finestra.replaceChildren(h("form.modulo", { onsubmit: continua, novalidate: true },
    h("h2", null, "Chi guarda il progetto"),
    h("p", null, "Chi ti ha condiviso questo progetto vede il tuo nome, quando lo apri, per quanto tempo e quale scheda guardi. Nient'altro."),
    h("label", null, "Il tuo nome", nome), errore,
    h("button.pieno", { type: "submit" }, "Continua"),
    h("button.leggero", { type: "button", onclick: () => {
      presenza.rimandato = true;                  // subito: l'evento «close» arriva dopo e intanto la pagina può ridisegnarsi
      finestra.close();
    } }, "Non ora"),
    h("p.nota", null, "Con «Non ora» il progetto si apre lo stesso e non si segnala niente. Cambi idea quando vuoi da Altro ▸ Impostazioni.")));
  finestra.showModal();
}

// =============================================================================== apri un file ===
const tastoApri = (testo = "Apri un file", tipo = "leggero") =>
  h(`button.${tipo}`, { type: "button", onclick: scegliFile }, testo);

function scegliFile() {
  el("file-scelto").value = "";                                        // si può riscegliere lo stesso file
  el("file-scelto").click();
}

/** Il file resta sul telefono (copia offline): si consulta e ci si scrivono le quantità del SAL. */
async function apriScelto(file) {
  if (!file) return;
  let nome;
  try {
    if (file.size > LIMITE_FILE) throw new Error("Il file è troppo grande per essere un progetto di ComputoPro.");
    let byte;
    try {
      byte = new Uint8Array(await file.arrayBuffer());
    } catch {
      throw new Error("Il telefono non riesce a leggerlo. Se sta in Dropbox o in un altro spazio online serve la rete: scaricalo "
        + "e apri la copia nei Download.");
    }
    let contenuto = null;                                              // (se non è un JSON lo dice apriFile)
    try { contenuto = await dropbox.decifra(byte); } catch { /* vedi sopra */ }
    nome = await sincronia.apriFile(file.name, contenuto,
      () => confirm("Sul telefono c'è già una versione più recente di questo progetto. Apro lo stesso quella più vecchia?"));
  } catch (errore) {
    alert(`Non riesco ad aprire «${file.name}». ${errore.message}`);
    return;
  }
  if (!nome) return;
  proposte.riscontra(sincronia.file.get(nome).dati);
  navigator.storage?.persist?.();
  el("scelta").close();
  if (percorso().progetto !== nome) location.hash = indirizzo(nome);   // (se è già aperto si resta dove si era)
}

// ======================================================================== condividere un file ===
const fileDiTesto = (nome, testo) => new File([testo], nome, { type: "text/plain" });

function puoCondividere() {
  try { return navigator.canShare({ files: [fileDiTesto("prova.txt", "prova")] }); } catch { return false; }
}

/** Apre il «Condividi» del telefono oppure, con `scarica`, mette il file nei Download. false se si rinuncia. */
async function mandaFile(nome, testo, scarica) {
  const file = fileDiTesto(nome, testo);
  if (!scarica) {
    try {
      await navigator.share({ files: [file], title: nome });
      return true;
    } catch (errore) {
      if (errore.name === "AbortError") return false;
      alert("Il telefono non riesce a condividere il file: usa «Scarica il file» e mandalo dai Download.");
      return false;
    }
  }
  const url = URL.createObjectURL(file);
  h("a", { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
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

/** Un invito nell'indirizzo: si toglie subito da lì (è una chiave) e si chiede conferma. false se non c'era. */
function accogliInvito() {
  const invito = leggiInvito(location.hash);
  if (!invito) return false;
  history.replaceState(null, "", dropbox.indirizzoRitorno() + "#/progetti");
  riceviInvito(el("inviti"), invito, async () => {
    if (!proposte.nome() && invito.nome) proposte.ricordaNome(invito.nome);
    messaggioAccesso = "";
    sincronia.smetti();
    await sincronia.inCorso;
    location.hash = "#/progetti";
    disegna();
    navigator.storage?.persist?.();
    sincronia.ascolta();
  });
  return true;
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
  accedi: () => accedi(),
  collegato: () => dropbox.collegato(),
  ospite: () => dropbox.ospite(),
  puoInvitare: () => dropbox.collegato() && !dropbox.ospite(),
  inviti: () => gestisciInviti(el("inviti")),
  apriFile: scegliFile,
  puoCondividere,
  mandaFile,
  async togli(nome) {
    if (!confirm("Tolgo questo progetto dal telefono? Per rivederlo dovrai riaprire il file.")) return;
    await sincronia.togli(nome);
    location.hash = "#/progetti";
  },
  puoInviare: () => dropbox.puoInviare(),
  accessi: (d) => (presenza.codice(d) ? { attivi: presenza.attiva(), nome: proposte.nome(), cambia: chiediNome,
    smetti: () => { presenza.smetti(); disegna(); } } : null),
  installabile: () => invitoInstallazione !== null,
  async installa() {
    const invito = invitoInstallazione;
    invitoInstallazione = null;
    await invito?.prompt();
    disegna();
  },
  async cancellaCopia() {
    if (!confirm("Cancello la copia dei progetti da questo telefono? Quelli del tuo Dropbox si scaricano di nuovo con la rete; "
      + "quelli aperti da un file vanno riaperti.")) return;
    await svuota();
    if (dropbox.collegato()) sincronia.ascolta();
  },
  async esci() {
    if (!confirm((dropbox.ospite() ? "Scollego questo telefono e cancello tutti i progetti, anche quelli aperti da un file?"
      : "Esco da Dropbox e cancello tutti i progetti da questo telefono, anche quelli aperti da un file?"
        + (dropbox.inviti().length ? " Gli inviti che hai fatto restano validi: se non servono più, prima revocali." : ""))
      + (proposte.daInviare() ? " ATTENZIONE: ci sono quantità del SAL non ancora inviate, andranno perse." : ""))) return;
    await svuota();
    proposte.svuota();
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
  el("stato").addEventListener("click", () => {
    if (apertoDaFile()) scegliFile();
    else if (dropbox.collegato()) sincronia.aggiorna();
  });
  el("file-scelto").addEventListener("change", (e) => apriScelto(e.target.files[0]));
  el("scelta").addEventListener("click", (e) => { if (e.target === el("scelta")) el("scelta").close(); });
  el("inviti").addEventListener("click", (e) => { if (e.target === el("inviti")) el("inviti").close(); });
  addEventListener("hashchange", () => {
    el("scelta").close();
    accogliInvito();
    disegna();
  });
  matchMedia("(max-width: 639.9px)").addEventListener("change", () => disegna());       // telefono girato
  el("accessi").addEventListener("close", () => { presenza.rimandato = true; });       // (se ha accettato non conta)
  addEventListener("online", () => { if (dropbox.collegato()) sincronia.aggiorna(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      presenza.nascondi();
      sincronia.smetti();
      return;
    }
    presenza.mostra();
    if (dropbox.collegato()) sincronia.ascolta();
  });
  let invito = null;                                                    // appena creato, se si torna da «Crea l'invito»
  try {
    const esito = await dropbox.completaAccesso();
    if (esito?.rinnovo) invito = esito;
  } catch (errore) {
    messaggioAccesso = errore.message;
  }
  await Promise.all([sincronia.carica(), proposte.caricaFoto()]);
  let ultimo = null;
  try { ultimo = localStorage.getItem(ULTIMO); } catch { /* si parte dall'elenco */ }
  const invitato = accogliInvito();
  if (!location.hash && ultimo && sincronia.file.get(ultimo)?.stato === "ok") {
    history.replaceState(null, "", "#/progetti");                       // «indietro» porta all'elenco dei progetti
    location.hash = indirizzo(ultimo);
  }
  mostraStato();
  disegna();
  if (invito) mostraInvito(el("inviti"), invito);
  else if (messaggioAccesso && azioni.puoInvitare() && !invitato) gestisciInviti(el("inviti"), messaggioAccesso);
  if (dropbox.collegato()) {
    navigator.storage?.persist?.();                                     // chiede di non buttare la copia se manca spazio
    if (document.visibilityState !== "hidden") sincronia.ascolta();
  }
}

avvia();
