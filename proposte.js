// Le quantità del SAL scritte sul telefono. Restano qui come bozza finché non si inviano; l'invio scrive in Dropbox un file
// a parte (vedi SCHEMA_MOBILE.md, «La proposta di SAL»), mai quello del progetto. ComputoPro lo riceve, chi sta al PC controlla
// e applica le quantità, e l'esito torna al telefono. Il SAL vero lo calcola e lo emette sempre ComputoPro.
// Da un progetto aperto da un file l'invio non passa da Dropbox: si prepara un file da condividere («prepara») e la conferma
// arriva riaprendo il progetto aggiornato («riscontra»).
// A ogni voce si possono aggiungere una nota e delle foto («cantiere» nella bozza): le foto stanno in ArchivioFoto, qui solo i nomi.
import { ArchivioFoto } from "./archivio.js";
import { CARTELLA_RICEVUTI, ESTENSIONE_CONDIVISA, ESTENSIONE_PROPOSTA, VERSIONE_APP } from "./config.js";

const MEMORIA = "computopro.bozze";              // {identificativo del progetto: bozza}
const MEMORIA_NOME = "computopro.nome";          // chi compila, per non riscriverlo ogni volta
const POCO = 1e-6;

// ================================================================================ il SAL da compilare ===
/** Il SAL a cui vanno le quantità: l'ultimo se è ancora aperto, altrimenti uno nuovo (con il contratto dell'ultimo SAL oppure,
 *  se non ce ne sono, con il computo). {numero, nuovo, data, prima (data del SAL precedente), voci}. */
export function bersaglio(d) {
  const elenco = d.sal.elenco, ultimo = elenco[elenco.length - 1];
  if (ultimo && !ultimo.emesso) {
    return { numero: ultimo.numero, nuovo: false, data: ultimo.data, prima: elenco[elenco.length - 2]?.data ?? null, voci: ultimo.voci };
  }
  const voci = ultimo ? ultimo.voci.map((r) => ({ ...r, precedente: r.cumulata, questo: 0, inserita: false }))
    : d.voci.map((v) => ({
      voce: v.id, categoria: v.categoria, codice: v.codice, descrizione: v.descrizione, um: v.um, tipo: v.tipo,
      in_percentuale: v.tipo === "corpo", contratto: v.tipo === "corpo" ? 100 : v.quantita, precedente: 0, questo: 0,
      inserita: false, prezzo: v.prezzo, importo_contratto: v.importo,
    }));
  return { numero: (ultimo?.numero ?? 0) + 1, nuovo: true, data: null, prima: ultimo?.data ?? null, voci };
}

/** Una riga con la quantità della bozza (se c'è) al posto di quella di ComputoPro: per mostrarla mentre si compila. */
export function conBozza(r, bozza) {
  const scritta = !!bozza && Object.hasOwn(bozza.valori, r.voce);
  const questo = scritta ? bozza.valori[r.voce] ?? 0 : r.questo;
  const cumulata = r.precedente + questo;
  return {
    ...r, scritta, annotata: bozza?.cantiere?.[r.voce] ?? null, questo, cumulata, residua: r.contratto - cumulata,
    avanzamento: r.contratto ? (cumulata / r.contratto) * 100 : cumulata ? 100 : 0,
    oltre: cumulata > r.contratto + Math.max(POCO, Math.abs(r.contratto) * 1e-9),
    importo_sal: questo * (r.in_percentuale ? r.importo_contratto / 100 : r.prezzo),
  };
}

/** Le voci della bozza: con una quantità, una nota o delle foto. */
export const compilate = (b) => [...new Set([...Object.keys(b?.valori ?? {}), ...Object.keys(b?.cantiere ?? {})])];
const fotoDi = (b) => Object.values(b?.cantiere ?? {}).flatMap((x) => x.foto);

/** La quantità di questo SAL che porta la voce alla percentuale `n` del contratto; null se è già oltre. */
export function finoA(r, n) {
  const q = (r.contratto * n) / 100 - r.precedente;
  return q < -POCO ? null : Math.max(0, q);
}

/** Le voci senza identificativo stabile ne hanno uno provvisorio («~categoria|codice|n»): dopo il primo SAL ComputoPro ne
 *  assegna uno vero. Qui le quantità già scritte passano da quello vecchio a quello nuovo. */
function riallinea(valori, voci) {
  const note = new Set(voci.map((r) => r.voce));
  if (Object.keys(valori).every((k) => note.has(k))) return valori;
  const conta = {}, nuove = {};
  for (const r of voci) {
    const base = `${r.categoria}|${String(r.codice).trim().toLowerCase()}`;
    conta[base] = (conta[base] ?? 0) + 1;
    nuove[`~${base}|${conta[base]}`] = r.voce;
  }
  return Object.fromEntries(Object.entries(valori).map(([k, v]) => [note.has(k) ? k : nuove[k] ?? k, v]));
}

const oggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ==================================================================================== le bozze ===
export class Proposte {
  /** `dropbox`: carica, leggiProposta; `avvisa()`: qualcosa è cambiato; `ricontrolla()`: riguarda Dropbox tra poco. */
  constructor(dropbox, avvisa = () => {}, ricontrolla = () => {}, memoria = localStorage, foto = new ArchivioFoto()) {
    Object.assign(this, { dropbox, avvisa, ricontrolla, memoria, foto });
    this.bozze = {};
    this.spedizione = null;
    try {
      const lette = JSON.parse(memoria.getItem(MEMORIA));
      if (lette && typeof lette === "object" && !Array.isArray(lette)) this.bozze = lette;
    } catch { /* niente bozze */ }
  }

  /** All'avvio: le foto delle bozze. Senza, l'app funziona lo stesso (non se ne possono aggiungere). */
  async caricaFoto() {
    try {
      await this.foto.carica(new Set(Object.values(this.bozze).flatMap(fotoDi).map((f) => f.id)));
    } catch { /* lo dirà aggiungendone una */ }
  }

  scartaFoto(foto) {
    this.foto.togli(foto.map((f) => f.id)).catch(() => { /* si tolgono al prossimo avvio */ });
  }

  /** false se il telefono non riesce a conservarle: chi scrive deve saperlo. */
  salva() {
    try {
      this.memoria.setItem(MEMORIA, JSON.stringify(this.bozze));
      return true;
    } catch {
      return false;
    }
  }

  nome() {
    try { return this.memoria.getItem(MEMORIA_NOME) || ""; } catch { return ""; }
  }

  ricordaNome(nome) {
    try { this.memoria.setItem(MEMORIA_NOME, nome.trim()); } catch { /* lo si riscrive */ }
  }

  /** La bozza del progetto, o null. */
  di(d) {
    const b = this.bozze[d.sorgente.id];
    if (!b) return null;
    b.valori = riallinea(b.valori, bersaglio(d).voci);
    if (b.cantiere) b.cantiere = riallinea(b.cantiere, bersaglio(d).voci);
    return b;
  }

  daInviare() {
    return Object.values(this.bozze).some((b) => !["inviata", "condivisa"].includes(b.stato) && compilate(b).length > 0);
  }

  /** La bozza su cui scrivere: quella che c'è oppure una nuova. Ogni modifica dopo l'invio richiede un nuovo invio. */
  modifica(d, nomeFile, cambi) {
    const t = bersaglio(d);
    let b = this.di(d);
    if (!b || (!compilate(b).length && !b.inOnda && b.numero !== t.numero)) {
      const caso = crypto.getRandomValues(new Uint8Array(4));
      b = this.bozze[d.sorgente.id] = {
        id: [...caso].map((x) => x.toString(16).padStart(2, "0")).join(""), progetto: d.sorgente.id,
        file: nomeFile.replace(/\.mobile\.json(\.gz)?$/i, ""), numero: t.numero, data: t.data ?? oggi(), nota: "", valori: {},
      };
    }
    Object.assign(b, cambi, { stato: "bozza", esito: null, problema: "" });
    return this.salva();
  }

  /** La quantità di una voce in questo SAL (null = tolta). Uguale a quella di ComputoPro: niente da inviare. */
  scrivi(d, nomeFile, r, valore) {
    const valori = { ...(this.di(d)?.valori ?? {}) };
    if (valore === null ? !r.inserita : r.inserita && Math.abs(valore - r.questo) < 1e-9) delete valori[r.voce];
    else valori[r.voce] = valore;
    return this.modifica(d, nomeFile, { valori });
  }

  /** La nota e le foto di una voce ({nota, foto: [{id, quando}]}). */
  scriviCantiere(d, nomeFile, voce, cambi) {
    const tutte = { ...(this.di(d)?.cantiere ?? {}) };
    const x = { nota: "", foto: [], ...tutte[voce], ...cambi };
    if (x.nota.trim() || x.foto.length) tutte[voce] = x;
    else delete tutte[voce];
    return this.modifica(d, nomeFile, { cantiere: tutte });
  }

  quanteFoto(d) {
    return fotoDi(this.di(d)).length;
  }

  /** Una foto già rimpicciolita (JPEG in base64). Lancia un errore se il telefono non riesce a conservarla. */
  async aggiungiFoto(d, nomeFile, voce, dati) {
    const id = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await this.foto.metti(id, dati);
    const foto = [...(this.di(d)?.cantiere?.[voce]?.foto ?? []), { id, quando: new Date().toISOString() }];
    if (!this.scriviCantiere(d, nomeFile, voce, { foto })) throw new Error("Il telefono non ha più spazio.");
  }

  togliFoto(d, nomeFile, voce, id) {
    const foto = this.di(d).cantiere[voce].foto;
    this.scartaFoto(foto.filter((f) => f.id === id));
    this.scriviCantiere(d, nomeFile, voce, { foto: foto.filter((f) => f.id !== id) });
    this.avvisa();
  }

  /** Quello che era nella bozza è nel progetto: si ricomincia da vuoto. */
  svuotaBozza(b) {
    this.scartaFoto(fotoDi(b));
    Object.assign(b, { valori: {}, cantiere: {}, nota: "" });
  }

  elimina(d) {
    this.scartaFoto(fotoDi(this.bozze[d.sorgente.id]));
    delete this.bozze[d.sorgente.id];
    this.salva();
    this.avvisa();
  }

  chiudiEsito(d) {
    const b = this.di(d);
    if (b) b.esito = null;
    if (b && !compilate(b).length && !b.inOnda) delete this.bozze[d.sorgente.id];
    this.salva();
    this.avvisa();
  }

  svuota() {
    this.scartaFoto(Object.values(this.bozze).flatMap(fotoDi));
    this.bozze = {};
    try { this.memoria.removeItem(MEMORIA); } catch { /* non c'è altro da fare */ }
  }

  // --------------------------------------------------------------------------------- invio ---
  /** Il contenuto del file da inviare, con quello che si vede adesso sul telefono (`valore_prima`): così ComputoPro si accorge
   *  se intanto una quantità è cambiata sul PC. */
  componi(d, b, autore) {
    const t = bersaglio(d);
    const voci = t.voci.filter((r) => Object.hasOwn(b.valori, r.voce)).map((r) => ({
      voce: r.voce, codice: r.codice, descrizione: r.descrizione, um: r.um, in_percentuale: !!r.in_percentuale,
      valore: b.valori[r.voce], valore_prima: r.inserita ? r.questo : null,
    }));
    return {
      formato: "computopro-sal", schema: 1, id: b.id, inviata: new Date().toISOString(), app: VERSIONE_APP, autore: autore.trim(),
      nota: b.nota.trim(), progetto: { id: d.sorgente.id, nome: d.generali.nome || "", file: d.sorgente.file || "" },
      sal: { numero: t.numero, nuovo: t.nuovo, data: b.data }, voci,
      cantiere: t.voci.filter((r) => b.cantiere?.[r.voce]).map((r) => ({
        voce: r.voce, codice: r.codice, descrizione: r.descrizione, nota: b.cantiere[r.voce].nota.trim(), foto: b.cantiere[r.voce].foto,
      })),
    };
  }

  /** Il testo del file, con le foto dentro. Nella bozza restano solo i loro nomi: la memoria del telefono è poca. */
  testo(pacco) {
    return JSON.stringify({ ...pacco, cantiere: (pacco.cantiere ?? []).map((x) => ({
      ...x, foto: x.foto.map((f) => ({ quando: f.quando, dati: this.foto.leggi(f.id) })).filter((f) => f.dati),
    })) }, null, 1);
  }

  /** Il file con le quantità da dare a chi usa ComputoPro: {nome, testo, fatto()}; `fatto` si chiama quando è stato condiviso o
   *  scaricato. Senza modifiche è identico a quello di prima: arrivato due volte, ComputoPro lo riconosce. */
  prepara(d, autore) {
    const b = this.di(d);
    this.ricordaNome(autore);
    const uguale = b.stato === "condivisa" && b.pacco?.autore === autore.trim();
    const pacco = uguale ? b.pacco : this.componi(d, b, autore);
    return {
      nome: `SAL dal telefono - ${b.file.replace(/[\\/:*?"<>|]/g, "_")} - ${b.id}${ESTENSIONE_CONDIVISA}`,
      testo: this.testo(pacco),
      fatto: () => {
        Object.assign(b, { stato: "condivisa", problema: "", esito: null, pacco, inviata: pacco.inviata,
          condivisa: `${pacco.id}@${pacco.inviata}` });
        this.salva();
        this.avvisa();
      },
    };
  }

  /** Aprendo un progetto da un file: se contiene già le quantità condivise da qui, sono state accettate. */
  riscontra(d) {
    const b = this.bozze[d.sorgente.id];
    if (!b?.condivisa || !d.sal.ricevuti.includes(b.condivisa)) return;
    b.condivisa = null;
    b.esito = { stato: "accettata", motivo: "", quando: d.sorgente.modificato || d.generato, numero: b.numero };
    if (b.stato === "condivisa") {                     // (se no è già cambiata)
      this.svuotaBozza(b);
      b.stato = "bozza";
    }
    this.salva();
    this.avvisa();
  }

  /** Mette la bozza in partenza e la spedisce. Senza rete resta in coda e parte da sola. Restituisce lo stato finale. */
  async invia(d, autore) {
    const b = this.di(d);
    this.ricordaNome(autore);
    Object.assign(b, { stato: "coda", problema: "", esito: null, pacco: this.componi(d, b, autore) });
    this.salva();
    this.avvisa();
    await this.spedisci();
    return b.stato;
  }

  /** Spedisce quello che è in coda. Una spedizione alla volta. */
  spedisci() {
    this.spedizione ??= this.svuotaCoda().finally(() => { this.spedizione = null; });
    return this.spedizione;
  }

  async svuotaCoda() {
    for (const b of Object.values(this.bozze)) {
      if (b.stato !== "coda") continue;
      const pacco = b.pacco;
      const nome = `SAL dal telefono - ${b.file} - ${b.id}${ESTENSIONE_PROPOSTA}`;
      try {
        await this.dropbox.carica("/" + nome, this.testo(pacco));
        Object.assign(b, { inOnda: nome, inviata: pacco.inviata });
        if (b.stato === "coda" && b.pacco === pacco) b.stato = "inviata";        // (nel frattempo si può aver scritto altro)
      } catch (errore) {
        if (errore.tipo !== "offline" && b.stato === "coda") Object.assign(b, { stato: "bozza", problema: errore.message });
      }
      this.salva();
      this.avvisa();
    }
  }

  /** Dopo ogni controllo di Dropbox: `presenti` sono i nomi dei file delle proposte. Quando il file inviato non c'è più,
   *  ComputoPro l'ha ricevuto: l'esito è nella cartella dei SAL ricevuti. */
  async controlla(presenti) {
    let manca = false;
    for (const [chiave, b] of Object.entries(this.bozze)) {
      if (!b.inOnda || presenti.includes(b.inOnda)) continue;
      const archiviato = b.inOnda.slice(0, -ESTENSIONE_PROPOSTA.length) + ` ${b.inviata.replace(/\D/g, "")}${ESTENSIONE_PROPOSTA}`;
      const esito = (await this.dropbox.leggiProposta(`/${CARTELLA_RICEVUTI}/${archiviato}`))?.esito;
      if (!esito) {                                    // Dropbox sta ancora spostando il file
        manca = true;
        continue;
      }
      const accettata = esito.stato === "accettata";
      b.inOnda = null;
      b.esito = { stato: accettata ? "accettata" : "rifiutata", motivo: String(esito.motivo || ""), quando: esito.quando, numero: b.numero };
      if (accettata && b.stato === "inviata") this.svuotaBozza(b);
      if (b.stato === "inviata") b.stato = "bozza";
      this.bozze[chiave] = b;
      this.salva();
      this.avvisa();
    }
    if (manca) this.ricontrolla();
    await this.spedisci();
  }
}
