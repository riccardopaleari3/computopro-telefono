// Tiene i progetti aggiornati: prima la copia sul telefono (subito, anche senza rete), poi Dropbox. Si scaricano solo i
// file cambiati; con l'app aperta si aspetta l'avviso di Dropbox. I progetti aperti con «Apri un file» stanno nella stessa copia,
// ma Dropbox non li tocca: si aggiornano solo riaprendo il file.
import { ATTESA_AVVISO_S, PAUSA_RIPROVA_MS } from "./config.js";
import { interpreta } from "./dati.js";

export const DA_FILE = "file";              // `origine` dei progetti aperti con «Apri un file»

export class Sincronia {
  /** `dropbox`: elenca, leggiFile, attendiCambi; `archivio`: vedi archivio.js; `avvisa(cosa)`: "dati" o "stato" sono cambiati;
   *  `dopo(nomi)`: a ogni controllo riuscito, con i nomi delle proposte di SAL che sono ancora in Dropbox. */
  constructor(dropbox, archivio, avvisa = () => {}, dopo = async () => {}) {
    Object.assign(this, { dropbox, archivio, avvisa, dopo });
    this.file = new Map();                 // nome del file -> {nome, rev, modificato, stato, motivo, dati, origine, etichetta}
    this.stato = "attesa";                 // "attesa", "corso", "ok", "offline", "accesso", "errore"
    this.messaggio = "";
    this.controllato = null;               // quando Dropbox ha risposto l'ultima volta
    this.cursore = null;
    this.ascolto = null;                   // per interrompere l'attesa quando l'app va in secondo piano
    this.inCorso = null;
    this.sveglia = null;                   // interrompe la pausa di «ascolta» appena la rete è tornata
  }

  imposta(stato, messaggio = "") {
    Object.assign(this, { stato, messaggio });
    this.avvisa("stato");
  }

  /** I progetti da mostrare, dal più recente. I file che non sono progetti non compaiono. */
  progetti() {
    const data = (f) => f.dati?.sorgente?.modificato || f.modificato || "";
    return [...this.file.values()].filter((f) => f.stato !== "estraneo")
      .sort((a, b) => new Date(data(b)) - new Date(data(a)));
  }

  /** La copia salvata sul telefono. Si ricontrolla con questa versione dell'app: potrebbe conoscere uno schema più nuovo. */
  async carica() {
    try {
      for (const f of await this.archivio.tutti()) this.file.set(f.nome, { ...f, ...this.esamina(f) });
      this.controllato = (await this.archivio.leggi("controllato")) || null;
    } catch {
      // niente copia (navigazione in incognito, memoria piena): l'app funziona lo stesso, ma solo con la rete
    }
    this.avvisa("dati");
  }

  esamina(f) {
    return f.stato === "rovinato" && f.contenuto === undefined ? { stato: f.stato, motivo: f.motivo, dati: null }
      : interpreta(f.contenuto);
  }

  async salva(f) {
    try {
      const { nome, rev, modificato, stato, motivo, contenuto, origine, etichetta } = f;
      await this.archivio.metti({ nome, rev, modificato, stato, motivo, contenuto, origine, etichetta });
    } catch { /* vedi carica() */ }
  }

  /** Ci sono progetti arrivati da Dropbox? (e non solo aperti da un file) */
  daDropbox() {
    return [...this.file.values()].some((f) => f.origine !== DA_FILE);
  }

  /** Aggiunge un progetto aperto da un file; riaprendo lo stesso progetto lo sostituisce. `conferma()` si chiama se quello già sul
   *  telefono è più recente. Restituisce il nome con cui ritrovarlo, null se si rinuncia; lancia un errore se non è leggibile. */
  async apriFile(etichetta, contenuto, conferma = () => true) {
    const esame = interpreta(contenuto);
    if (esame.stato === "estraneo") {
      throw new Error("Questo non è un file per il telefono. Scegli quello con «.mobile.json» nel nome.");
    }
    if (esame.stato !== "ok") throw new Error(esame.motivo);
    const nome = `file:${esame.dati.sorgente.id || etichetta}`;
    const prima = this.file.get(nome)?.dati;
    if (prima && new Date(prima.generato) > new Date(esame.dati.generato) && !conferma()) return null;
    const nuovo = { nome, etichetta, origine: DA_FILE, rev: "", modificato: new Date().toISOString(), contenuto, ...esame };
    this.file.set(nome, nuovo);
    await this.salva(nuovo);
    this.avvisa("dati");
    return nome;
  }

  /** Toglie dal telefono un progetto aperto da un file. */
  async togli(nome) {
    this.file.delete(nome);
    try { await this.archivio.togli(nome); } catch { /* vedi carica() */ }
    this.avvisa("dati");
  }

  /** Controlla Dropbox e scarica i file cambiati. Due richieste insieme fanno un controllo solo. */
  aggiorna() {
    this.inCorso ??= this.controlla().finally(() => { this.inCorso = null; });
    return this.inCorso;
  }

  async controlla() {
    this.imposta("corso");
    let cambiato = false;
    try {
      const { file, proposte = [], cursore } = await this.dropbox.elenca();
      for (const f of file) {
        if (this.file.get(f.nome)?.rev === f.rev) continue;
        let nuovo;
        try {
          const contenuto = await this.dropbox.leggiFile(f.id);
          nuovo = { ...f, contenuto, ...interpreta(contenuto) };
        } catch (errore) {
          if (!(errore instanceof SyntaxError)) throw errore;
          nuovo = { ...f, stato: "rovinato", motivo: errore.message + " Salva di nuovo il progetto sul PC.", dati: null };
        }
        this.file.set(f.nome, nuovo);
        await this.salva(nuovo);
        cambiato = true;
      }
      const presenti = new Set(file.map((f) => f.nome));
      for (const [nome, f] of [...this.file]) {
        if (presenti.has(nome) || f.origine === DA_FILE) continue;
        this.file.delete(nome);
        cambiato = true;
        try { await this.archivio.togli(nome); } catch { /* vedi carica() */ }
      }
      this.cursore = cursore;
      this.controllato = new Date().toISOString();
      try { await this.archivio.scrivi("controllato", this.controllato); } catch { /* vedi carica() */ }
      if (cambiato) this.avvisa("dati");
      cambiato = false;
      await this.dopo(proposte);
      this.imposta("ok");
      this.sveglia?.();
      return true;
    } catch (errore) {
      if (cambiato) this.avvisa("dati");                 // ciò che è arrivato prima del problema si mostra
      this.imposta(["offline", "accesso"].includes(errore.tipo) ? errore.tipo : "errore", errore.message);
      return false;
    }
  }

  /** Con l'app in primo piano: controlla subito e poi resta in attesa dei cambiamenti. Un solo ascolto alla volta. */
  async ascolta(pausa = (ms) => new Promise((fatto) => setTimeout(fatto, ms))) {
    if (this.ascolto) return;
    const mio = this.ascolto = new AbortController();
    let bene = await this.aggiorna();
    while (!mio.signal.aborted && this.stato !== "accesso") {
      if (!bene) {
        await Promise.race([pausa(PAUSA_RIPROVA_MS), new Promise((fatto) => { this.sveglia = fatto; })]);
        this.sveglia = null;
        // se intanto un altro controllo è riuscito (toccando lo stato, tornando la rete) ci si rimette subito in ascolto
        if (!mio.signal.aborted) bene = this.stato === "ok" || await this.aggiorna();
        continue;
      }
      try {
        const cambi = await this.dropbox.attendiCambi(this.cursore, ATTESA_AVVISO_S, mio.signal);
        if (mio.signal.aborted) break;
        if (cambi) bene = await this.aggiorna();
        else {                                             // Dropbox conferma che non è cambiato niente
          this.controllato = new Date().toISOString();
          try { await this.archivio.scrivi("controllato", this.controllato); } catch { /* vedi carica() */ }
          this.imposta("ok");
        }
      } catch (errore) {
        if (mio.signal.aborted) break;
        this.imposta(errore.tipo === "offline" ? "offline" : "errore", errore.message);
        bene = false;
      }
    }
    if (this.ascolto === mio) this.ascolto = null;
  }

  smetti() {
    this.ascolto?.abort();
    this.ascolto = null;
  }

  /** Cancella la copia sul telefono (i file in Dropbox e sul PC non si toccano). */
  async cancella() {
    this.file.clear();
    this.controllato = null;
    try { await this.archivio.svuota(); } catch { /* vedi carica() */ }
    this.avvisa("dati");
  }
}
