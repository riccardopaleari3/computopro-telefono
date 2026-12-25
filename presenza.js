// Chi ha pubblicato un progetto può vedere quando lo si guarda dal telefono. Online vanno SOLO il codice del progetto, il nome
// scritto da chi usa l'app, gli orari e la scheda aperta (vedi app/importexport/accessi.py), mai i dati del computo.
// Non parte niente finché chi usa il telefono non ha letto l'avviso e scritto il suo nome; dalle Impostazioni si può smettere.
import { INDIRIZZO_ACCESSI } from "./config.js";

const CONSENSO = "computopro.accessi";            // «si» dopo l'avviso
const TELEFONO = "computopro.telefono";           // un numero a caso che distingue i telefoni con lo stesso nome
const ATTESA = "computopro.accessi.attesa";       // le visite fatte senza rete, da mandare appena torna
const OGNI_MS = 60000;                            // un segno al minuto (ComputoPro aspetta 150 secondi)
const NUOVA_VISITA_MS = 10 * 60000;               // tornando dopo più di così è un'altra visita
const MASSIMO_IN_ATTESA = 30;

const aCaso = (byte) => [...crypto.getRandomValues(new Uint8Array(byte))].map((b) => b.toString(16).padStart(2, "0")).join("");

export class Presenza {
  /** `nome()`: il nome di chi usa il telefono. */
  constructor(nome, indirizzo = INDIRIZZO_ACCESSI, memoria = localStorage) {
    Object.assign(this, { nome, indirizzo, memoria });
    this.visita = null;                           // {codice, id, i, s}: quella in corso
    this.nascostaDa = 0;
    this.rimandato = false;                       // «Non ora»: si richiede alla prossima apertura dell'app
    this.coda = Promise.resolve();                // un invio alla volta: l'ultimo stato deve arrivare per ultimo
  }

  leggi(chiave) {
    try { return this.memoria.getItem(chiave) || ""; } catch { return ""; }
  }

  scrivi(chiave, valore) {
    try {
      if (valore) this.memoria.setItem(chiave, valore);
      else this.memoria.removeItem(chiave);
    } catch { /* senza memoria si richiederà */ }
  }

  codice(d) {
    return this.indirizzo && /^[0-9a-f]{32}$/.test(d?.accessi ?? "") ? d.accessi : "";
  }

  attiva() { return this.leggi(CONSENSO) === "si" && !!this.nome().trim(); }

  /** Il progetto segnala gli accessi e chi usa il telefono non ha ancora risposto all'avviso. */
  daChiedere(d) { return !!this.codice(d) && !this.attiva() && !this.rimandato; }

  accetta() { this.scrivi(CONSENSO, "si"); }

  smetti() {
    this.chiudi();
    this.scrivi(CONSENSO, "");
    this.scrivi(ATTESA, "");
    this.rimandato = true;
  }

  telefono() {
    let t = this.leggi(TELEFONO);
    if (!/^[0-9a-f]{16}$/.test(t)) this.scrivi(TELEFONO, t = aCaso(8));
    return t;
  }

  /** La schermata disegnata: il progetto `d` (null: nessuno) e la scheda. */
  segui(d, scheda) {
    const codice = this.attiva() ? this.codice(d) : "";
    if (!codice) return this.chiudi();
    if (this.visita?.codice === codice) {
      if (this.visita.s !== scheda) { this.visita.s = scheda; this.batti(); }
      return undefined;
    }
    this.chiudi();
    this.visita = { codice, id: aCaso(12), i: Date.now(), s: scheda };
    this.orologio = setInterval(() => this.batti(), OGNI_MS);
    return this.batti();
  }

  chiudi() {
    clearInterval(this.orologio);
    if (this.visita && !this.nascostaDa) this.batti(false);
    this.visita = null;
    this.nascostaDa = 0;
  }

  /** L'app va in secondo piano: non si è più «dentro ora». */
  nascondi() {
    if (!this.visita || this.nascostaDa) return;
    clearInterval(this.orologio);
    this.batti(false);
    this.nascostaDa = Date.now();
  }

  mostra() {
    if (!this.visita || !this.nascostaDa) return;
    if (Date.now() - this.nascostaDa > NUOVA_VISITA_MS) Object.assign(this.visita, { id: aCaso(12), i: Date.now() });
    this.nascostaDa = 0;
    this.orologio = setInterval(() => this.batti(), OGNI_MS);
    this.batti();
  }

  batti(aperta = true) {
    const { codice, id, i, s } = this.visita;
    const dati = { t: this.telefono(), n: this.nome().trim().slice(0, 60), i, s, a: aperta };
    this.coda = this.coda.then(() => this.manda(codice, id, dati, Date.now()));
    return this.coda;
  }

  async manda(codice, id, dati, quando) {
    const via = `${codice}/${id}`;
    let attesa = {};
    try { attesa = JSON.parse(this.leggi(ATTESA)) || {}; } catch { /* niente in attesa */ }
    try {
      await this.metti(via, { ...dati, v: { ".sv": "timestamp" } });
      delete attesa[via];
      for (const [k, x] of Object.entries(attesa)) {             // è tornata la rete: anche le visite di prima
        await this.metti(k, x);
        delete attesa[k];
      }
    } catch {
      attesa[via] = { ...dati, a: false, v: quando };
      attesa = Object.fromEntries(Object.entries(attesa).slice(-MASSIMO_IN_ATTESA));
    }
    if (this.leggi(CONSENSO) === "si") this.scrivi(ATTESA, Object.keys(attesa).length ? JSON.stringify(attesa) : "");
  }

  /** Lancia un errore solo se manca la rete o il servizio è fermo: una richiesta rifiutata non si ripete. */
  async metti(via, dati) {
    const r = await fetch(`${this.indirizzo}/accessi/${via}.json?print=silent`, {
      method: "PUT", body: JSON.stringify(dati), keepalive: true, credentials: "omit", signal: AbortSignal.timeout(10000) });
    if (r.status >= 500) throw new Error("servizio fermo");
  }
}
