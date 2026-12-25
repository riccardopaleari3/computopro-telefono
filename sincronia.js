// Tiene i progetti aggiornati: prima la copia sul telefono (subito, anche senza rete), poi Dropbox. Si scaricano solo i
// file cambiati; con l'app aperta si aspetta l'avviso di Dropbox.
import { ATTESA_AVVISO_S, PAUSA_RIPROVA_MS } from "./config.js";
import { interpreta } from "./dati.js";

export class Sincronia {
  /** `dropbox`: elenca, leggiFile, attendiCambi; `archivio`: vedi archivio.js; `avvisa(cosa)`: "dati" o "stato" sono cambiati;
   *  `dopo(nomi)`: a ogni controllo riuscito, con i nomi delle proposte di SAL che sono ancora in Dropbox. */
  constructor(dropbox, archivio, avvisa = () => {}, dopo = async () => {}) {
    Object.assign(this, { dropbox, archivio, avvisa, dopo });
    this.file = new Map();                 // nome del file -> {nome, rev, modificato, stato, motivo, dati}
    this.stato = "attesa";                 // "attesa", "corso", "ok", "offline", "accesso", "errore"
    this.messaggio = "";
    this.controllato = null;               // quando Dropbox ha risposto l'ultima volta
    this.cursore = null;
    this.ascolto = null;                   // per interrompere l'attesa quando l'app va in secondo piano
    this.inCorso = null;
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
      const { nome, rev, modificato, stato, motivo, contenuto } = f;
      await this.archivio.metti({ nome, rev, modificato, stato, motivo, contenuto });
    } catch { /* vedi carica() */ }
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
      for (const nome of [...this.file.keys()]) {
        if (presenti.has(nome)) continue;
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
        await pausa(PAUSA_RIPROVA_MS);
        if (!mio.signal.aborted) bene = await this.aggiorna();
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
