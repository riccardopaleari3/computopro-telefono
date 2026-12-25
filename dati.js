// Lettura e controllo dei file dei progetti (schema descritto in SCHEMA_MOBILE.md). Qui non si calcola niente:
// si verifica che il file sia leggibile e si completano le parti che mancano, così le schermate non si rompono.
import { SCHEMA_CONOSCIUTO } from "./config.js";

const FORMATO = "computopro-mobile";
const e_oggetto = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
const elenco = (x) => (Array.isArray(x) ? x.filter(e_oggetto) : []);
const oggetto = (x) => (e_oggetto(x) ? x : {});

function voci(x) {
  return elenco(x).map((v) => ({
    ...v, misure: elenco(v.misure).map((m) => ({ ...m, formule: oggetto(m.formule) })),
    errori: Array.isArray(v.errori) ? v.errori : [], etichette: Array.isArray(v.etichette) ? v.etichette : [],
  }));
}

function completa(d) {
  const sal = oggetto(d.sal);
  const sicurezza = oggetto(d.sicurezza);
  const crono = e_oggetto(d.cronoprogramma) ? d.cronoprogramma : null;
  const confronto = e_oggetto(d.confronto) ? d.confronto : null;
  return {
    ...d,
    programma: oggetto(d.programma), sorgente: oggetto(d.sorgente), generali: oggetto(d.generali),
    totali: { ...d.totali, manodopera: oggetto(d.totali.manodopera) },
    parametri: elenco(d.parametri), da_controllare: elenco(d.da_controllare),
    categorie: elenco(d.categorie), voci: voci(d.voci),
    sicurezza: { ...sicurezza, categorie: elenco(sicurezza.categorie), voci: voci(sicurezza.voci) },
    etichette: elenco(d.etichette), elenco_prezzi: elenco(d.elenco_prezzi), capitoli_elenco: elenco(d.capitoli_elenco),
    analisi_prezzi: elenco(d.analisi_prezzi).map((a) => ({
      ...a, componenti: elenco(a.componenti), totali: oggetto(a.totali), allegati: Array.isArray(a.allegati) ? a.allegati : [],
    })),
    indicatori: elenco(d.indicatori).map((i) => ({
      ...i, voci: elenco(i.voci), avvisi: Array.isArray(i.avvisi) ? i.avvisi : [],
    })),
    cronoprogramma: crono && { ...crono, attivita: elenco(crono.attivita) },
    sal: {
      ...sal, ricevuti: Array.isArray(sal.ricevuti) ? sal.ricevuti : [], elenco: elenco(sal.elenco).map((s) => ({
        ...s, voci: elenco(s.voci), categorie: elenco(s.categorie), totali: oggetto(s.totali),
        avvisi: Array.isArray(s.avvisi) ? s.avvisi : [],
      })),
    },
    confronto: confronto && {
      ...confronto, stati: oggetto(confronto.stati), riepilogo: elenco(confronto.riepilogo),
      avvisi: Array.isArray(confronto.avvisi) ? confronto.avvisi : [],
      sezioni: Object.fromEntries(Object.entries(oggetto(confronto.sezioni)).map(([nome, s]) => [nome, {
        ...oggetto(s), voci: elenco(oggetto(s).voci), conteggi: oggetto(oggetto(s).conteggi),
        totali: oggetto(oggetto(s).totali),
      }])),
    },
    avvisi_file: Array.isArray(d.avvisi_file) ? d.avvisi_file : [],
  };
}

/** Controlla il contenuto di un file. Restituisce {stato, motivo, dati}, dove `stato` è:
 *  "ok" (dati pronti) · "nuovo" (schema più recente di questa app) · "estraneo" (non è un progetto) · "rovinato". */
export function interpreta(d) {
  if (!e_oggetto(d) || d.formato !== FORMATO) {
    return { stato: "estraneo", motivo: "Non è un progetto di ComputoPro.", dati: null };
  }
  if (!Number.isInteger(d.schema) || d.schema < 1) {
    return { stato: "rovinato", motivo: "Il file non è leggibile: salva di nuovo il progetto sul PC.", dati: null };
  }
  if (d.schema > SCHEMA_CONOSCIUTO) {
    return {
      stato: "nuovo", dati: null,
      motivo: `Questo progetto è stato salvato con una versione più recente di ComputoPro (schema ${d.schema}, questa app `
        + `arriva al ${SCHEMA_CONOSCIUTO}). Aggiorna l'app: chiudila e riaprila con Internet attivo.`,
    };
  }
  if (!e_oggetto(d.totali) || typeof d.totali.totale !== "number" || !Array.isArray(d.voci)) {
    return { stato: "rovinato", motivo: "Nel file mancano dei dati: salva di nuovo il progetto sul PC.", dati: null };
  }
  return { stato: "ok", motivo: "", dati: completa(d) };
}

/** Il nome del progetto da mostrare: quello dei Dati generali o, se è vuoto, quello del file. */
export function nomeProgetto(dati, nomeFile = "") {
  return String(dati?.generali?.nome || "").trim() || nomeFile.replace(/\.mobile\.json(\.gz)?$/i, "") || "Senza nome";
}

/** Le categorie di una sezione per codice, con i codici di tutte quelle che contengono («dentro»). */
export function alberoCategorie(categorie) {
  const albero = new Map(categorie.map((c) => [c.codice, { ...c, dentro: new Set([c.codice]) }]));
  for (const c of albero.values()) {
    const visti = new Set([c.codice]);
    let padre = albero.get(c.padre);
    while (padre && !visti.has(padre.codice)) {
      visti.add(padre.codice);
      padre.dentro.add(c.codice);
      padre = albero.get(padre.padre);
    }
  }
  return albero;
}
