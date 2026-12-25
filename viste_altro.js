// Le schermate di «Altro»: elenco prezzi, analisi, cronoprogramma, quadro comparativo, impostazioni e informazioni.
import { SCHEMA_CONOSCIUTO, VERSIONE_APP } from "./config.js";
import { badgeAP, codice, coppia, coppie, h, icona, pillola, ricerca, riquadro, scelte, voceMenu,
  vuoto } from "./elementi.js";
import { contiene, data, euro, euroSegno, giorno, mese, numero, percento, quando, um } from "./formato.js";
import { datiGenerali, quadroEconomico } from "./viste.js";

// =========================================================================== elenco prezzi ===
function vistaPrezzi({ d, memoria }) {
  const f = memoria.prezzi ??= { testo: "" };
  const lista = h("div.lista");
  const riempi = () => {
    const trovati = d.elenco_prezzi.filter((e) => !f.testo || contiene(`${e.codice} ${e.descrizione}`, f.testo));
    lista.replaceChildren(...trovati.map((e) => h("article.riquadro", null,
      h("p.voce-codice", null, codice(e.codice), e.ap ? badgeAP() : null),
      h("p.descrizione", null, e.descrizione),
      h("div.conto", null, h("span", null, e.origine), h("strong", null, `${euro(e.prezzo)} / ${um(e.um) || "—"}`)))));
    if (!trovati.length) lista.append(vuoto(f.testo ? "Nessun prezzo trovato." : "L'elenco prezzi è vuoto."));
  };
  riempi();
  return { titolo: "Elenco prezzi", corpo: [ricerca(f.testo, "Cerca codice o descrizione", (t) => { f.testo = t; riempi(); }), lista] };
}

// ================================================================================= analisi ===
const FAMIGLIE = { materiali: "Materiali", manodopera: "Manodopera", noli: "Noli", attrezzature: "Attrezzature" };
const nomeFamiglia = (k) => FAMIGLIE[k] ?? k.charAt(0).toUpperCase() + k.slice(1);

function vistaAnalisi({ d, base, parti }) {
  const a = parti[1] === undefined ? null : d.analisi_prezzi[Number(parti[1])];
  if (!a) {
    return { titolo: "Analisi prezzi", corpo: d.analisi_prezzi.length ? d.analisi_prezzi.map((x, i) =>
      h("a.voce", { href: `${base}/altro/analisi/${i}` }, h("p.voce-codice", null, codice(x.codice), badgeAP()),
        h("p.voce-testo", null, x.descrizione), h("p.voce-conto", null, `per ${um(x.um) || "unità"}`),
        h("p.voce-importo", null, euro(x.prezzo)))) : [vuoto("Il progetto non ha analisi dei prezzi.")] };
  }
  const t = a.totali;
  const famiglie = [...new Set(a.componenti.map((c) => c.categoria))];
  return { titolo: "Analisi prezzo", indietro: `${base}/altro/analisi`, corpo: [
    h("section.riquadro", null, h("p.voce-codice", null, codice(a.codice), badgeAP()),
      h("p.descrizione", null, a.descrizione),
      h("div.conto", null, h("span", null, `Prezzo per ${um(a.um) || "unità"}`), h("strong", null, euro(a.prezzo)))),
    famiglie.map((k) => riquadro(nomeFamiglia(k), h("ul.incluse", null, a.componenti.filter((c) => c.categoria === k)
      .map((c) => h("li", null, c.codice ? h("p.voce-codice", null, codice(c.codice)) : null, h("p", null, c.descrizione),
        h("div.conto", null, h("span", null, `${numero(c.quantita, 3)} ${um(c.um)} × ${euro(c.prezzo)}`),
          h("strong", null, euro(c.importo))), c.errore ? h("p.testo-errore", null, c.errore) : null))),
    coppie(coppia("Totale " + nomeFamiglia(k).toLowerCase(), euro(t.parziali?.[k]), true)))),
    riquadro("Formazione del prezzo", coppie(coppia("Costo diretto", euro(t.costo_diretto)),
      coppia(`Spese generali (${numero(t.sg_perc)}%)`, euro(t.sg)),
      coppia(`Utile d'impresa (${numero(t.utile_perc)}%)`, euro(t.utile)), coppia("Totale", euro(t.totale), true),
      t.quantita_rif !== 1 ? coppia("Quantità di riferimento", `${numero(t.quantita_rif)} ${um(a.um)}`) : null,
      coppia("Prezzo unitario", euro(a.prezzo), true, "finale"),
      coppia("Incidenza della manodopera", percento(t.incidenza_mo)))),
    a.note ? riquadro("Note", h("p.descrizione", null, a.note)) : null,
    a.allegati.length ? riquadro("Allegati", h("ul.allegati", null, a.allegati.map((n) => h("li", null, icona("graffetta"), n))),
      h("p.nota", null, "I PDF restano sul PC: qui c'è solo il nome.")) : null] };
}

// ========================================================================== cronoprogramma ===
function vistaCrono({ d }) {
  const c = d.cronoprogramma;
  if (!c?.attivita.length) return { titolo: "Cronoprogramma", corpo: [vuoto("Il progetto non ha un cronoprogramma.")] };
  const date = c.modo === "date";
  const valide = c.attivita.filter((a) => a.giorno_inizio !== null && a.giorno_fine !== null);
  const giorni = Math.max(1, ...valide.map((a) => a.giorno_fine + 1));
  const colori = new Map(d.categorie.map((x) => [x.codice, x.colore]));
  // quanti giorni vale un periodo (una settimana, un mese…): serve solo per disegnare la scala
  const campione = valide.find((a) => a.periodo_fine);
  const perPeriodo = campione ? (campione.giorno_fine + 1 - campione.giorno_inizio)
    / (campione.periodo_fine + 1 - campione.periodo_inizio) : 1;
  const passo = date ? (giorni < 90 ? 10 : giorni < 400 ? 3.2 : 2.2) : Math.min(30, Math.max(8, 1000 * perPeriodo / giorni)) / perPeriodo;     // pixel per giorno
  const ogni = [1, 2, 5, 10, 20].find((n) => n * perPeriodo * passo >= 26) ?? 50;             // un numero ogni quanti periodi
  const larga = Math.ceil(giorni * passo);
  const tacche = [];
  if (date) {
    const inizio = giorno(c.inizio);
    if (inizio) {
      tacche.push([0, mese(inizio)]);
      for (let k = 1; ; k++) {
        const primo = new Date(inizio.getFullYear(), inizio.getMonth() + k, 1, 12);
        const g = Math.round((primo - inizio) / 86400000);
        if (g >= giorni) break;
        if ((g - tacche[tacche.length - 1][0]) * passo >= 58) tacche.push([g, mese(primo)]);
        else if (tacche.length === 1) tacche[0] = [g, mese(primo)];          // il primo mese è troppo corto per il nome
      }
    }
  } else for (let k = 0; k * perPeriodo < giorni; k += ogni) tacche.push([k * perPeriodo, String(k + 1)]);
  const px = (g) => g * passo + "px";
  const sigla = { settimane: "sett.", mesi: "mesi", giorni: "giorni" }[c.unita] ?? c.unita;
  const tempi = (a) => (a.errore ? a.errore : date ? `${data(a.inizio)} – ${data(a.fine)}`
    : a.periodo_inizio === a.periodo_fine ? `${sigla} ${a.periodo_inizio}` : `${sigla} ${a.periodo_inizio}–${a.periodo_fine}`);
  const griglia = tacche.map(([g]) => h("i", { stile: { left: px(g) } }));
  return { titolo: "Cronoprogramma", corpo: [
    riquadro(null, coppie(
      date ? coppia("Inizio e fine", `${data(c.inizio)} – ${data(c.fine)}`)
        : coppia("Durata", `${Math.round(giorni / perPeriodo)} ${c.unita}`),
      coppia("Attività", String(c.attivita.length))),
    c.errori.map((e) => h("p.testo-errore", null, e))),
    h("div.gantt", { tabindex: 0, role: "group", "aria-label": "Diagramma di Gantt, scorre in orizzontale",
      stile: { "--larga": larga + "px" } },
    h("div.gantt-riga.gantt-testa", null, h("div.gantt-nome", null, date ? "Attività" : `Attività (${c.unita})`),
      h("div.gantt-pista", null, tacche.map(([g, testo]) => h("span", { stile: { left: px(g) } }, testo)))),
    c.attivita.map((a) => h("div.gantt-riga", null,
      h("div.gantt-nome", null, h("strong", null, `${a.numero}. ${a.nome}`), h("span.nota", null, tempi(a))),
      h("div.gantt-pista", null, griglia.map((x) => x.cloneNode()),
        a.giorno_inizio === null || a.giorno_fine === null ? null : h("b", {
          title: `${a.nome}: ${tempi(a)}`, stile: { left: px(a.giorno_inizio), width: px(a.giorno_fine + 1 - a.giorno_inizio),
            background: a.colore || colori.get(a.categoria) || "var(--accento)" } }))))),
    h("p.nota", null, "Scorri di lato per vedere tutto il periodo.")] };
}

// ====================================================================== quadro comparativo ===
const ORDINE_STATI = ["nuova", "eliminata", "modificata", "spostata", "invariata"];

function schedaConfronto(x, stati) {
  const cambia = (a, b) => (a !== null && b !== null && a !== b);
  const riga = (nome, a, b, scrivi) => coppia(nome, cambia(a, b) ? `${scrivi(a)} → ${scrivi(b)}` : scrivi(b ?? a));
  return h("article.riquadro", null,
    h("p.voce-codice", null, codice(x.codice), x.ap ? badgeAP() : null, pillola(stati[x.stato] ?? x.stato, "stato-" + x.stato)),
    h("p.descrizione", null, x.descrizione),
    coppie(riga("Quantità", x.quantita_base, x.quantita_variante, (q) => `${numero(q)} ${um(x.um)}`),
      riga("Prezzo", x.prezzo_base, x.prezzo_variante, euro), riga("Importo", x.importo_base, x.importo_variante, euro),
      x.stato === "spostata" || x.categoria !== x.categoria_base && x.categoria && x.categoria_base
        ? coppia("Categoria", `${x.categoria_base} → ${x.categoria}`) : null,
      coppia("Differenza", euroSegno(x.differenza), true, x.differenza > 0 ? "aumento" : x.differenza < 0 ? "calo" : "")));
}

function vistaConfronto({ d, memoria, ridisegna }) {
  const q = d.confronto;
  if (!q) return { titolo: "Quadro comparativo", corpo: [vuoto("Il file di questo progetto non contiene un confronto con una variante.")] };
  const f = memoria.confronto ??= { stato: "cambiate" };
  const voci = Object.values(q.sezioni).flatMap((s) => s.voci);
  const quante = (stato) => voci.filter((v) => (stato === "cambiate" ? v.stato !== "invariata" : v.stato === stato)).length;
  const opzioni = [["cambiate", "Cambiate"], ...ORDINE_STATI.map((s) => [s, q.stati[s] ?? s])].map(([k, nome]) => ({
    testo: `${nome} ${quante(k)}`, attiva: f.stato === k, scegli: () => { f.stato = k; ridisegna(true); } }));
  const visibili = voci.filter((v) => (f.stato === "cambiate" ? v.stato !== "invariata" : v.stato === f.stato));
  return { titolo: "Quadro comparativo", corpo: [
    h("section.riquadro", null, coppie(coppia("Progetto", q.nome_base, false, "lunga"),
      coppia("Variante", q.nome_variante, false, "lunga")),
    h("div.tabella", { tabindex: 0, role: "group", "aria-label": "Riepilogo delle differenze" }, h("table", null,
      h("thead", null, h("tr", null, ["", "Progetto", "Variante", "Differenza"].map((t) => h("th", null, t)))),
      h("tbody", null, q.riepilogo.map((r) => h("tr", null, h("th", null, r.nome), h("td", null, euro(r.base)),
        h("td", null, euro(r.var)), h("td", null, euroSegno(r.diff))))))),
    q.avvisi.length ? h("ul.punti", null, q.avvisi.map((a) => h("li", null, a))) : null),
    scelte(opzioni, "Quali voci"),
    visibili.length ? visibili.map((x) => schedaConfronto(x, q.stati)) : vuoto("Nessuna voce in questo gruppo.")] };
}

// ============================================================= impostazioni e informazioni ===
function vistaImpostazioni({ d, app, daFile, nomeFile }) {
  const accessi = app.accessi(d);
  return { titolo: "Impostazioni", corpo: [
    daFile ? riquadro("Questo progetto", h("p", null, "È aperto da un file: non si aggiorna da solo. "
      + "Quando chi lo ha condiviso lo modifica, apri di nuovo il file."),
    h("button.pieno", { type: "button", onclick: app.apriFile }, "Apri la versione aggiornata"),
    h("button.leggero", { type: "button", onclick: () => app.togli(nomeFile) }, "Togli dal telefono"))
      : riquadro("Aggiornamento", h("p", null, app.testoStato()),
      h("button.pieno", { type: "button", onclick: app.aggiorna }, "Controlla adesso")),
    app.installabile() ? riquadro("Installazione", h("p", null, "Aggiungi ComputoPro alla schermata Home: si apre a schermo "
      + "intero, come le altre app."), h("button.pieno", { type: "button", onclick: app.installa }, "Installa l'app")) : null,
    accessi ? riquadro("Chi guarda il progetto", h("p", null, accessi.attivi
      ? `Chi ha condiviso questo progetto vede che lo guardi, come «${accessi.nome}».` : "Chi ha condiviso questo progetto non vede quando lo guardi."),
    h("button.leggero", { type: "button", onclick: accessi.cambia }, accessi.attivi ? "Cambia nome" : "Fallo sapere"),
    accessi.attivi ? h("button.leggero", { type: "button", onclick: accessi.smetti }, "Non farlo più sapere") : null) : null,
    app.puoInvitare() ? riquadro("Inviti", h("p", null, "Fai vedere i tuoi progetti a un'altra persona, sempre aggiornati, senza darle il tuo account."),
      h("button.leggero", { type: "button", onclick: app.inviti }, "Invita una persona")) : null,
    riquadro("Dati sul telefono", h("p", null, "L'app tiene una copia dei progetti per aprirli anche senza rete. Se la cancelli, "
      + "quelli in Dropbox si scaricano di nuovo; quelli aperti da un file vanno riaperti."),
    h("button.leggero", { type: "button", onclick: app.cancellaCopia }, "Cancella la copia sul telefono")),
    !app.collegato() ? null : app.ospite() ? riquadro("Collegamento", h("p", null, "Questo telefono è collegato con un invito. Scollegandolo si cancellano "
      + "tutti i progetti da qui; quelli di chi ti ha invitato restano dove sono."),
    h("button.leggero.pericolo", { type: "button", onclick: app.esci }, "Scollega questo telefono")) : riquadro("Dropbox", h("p", null, "Uscendo si cancellano anche tutti i progetti da questo telefono. I file in Dropbox e sul "
      + "PC restano dove sono."), h("button.leggero.pericolo", { type: "button", onclick: app.esci }, "Esci da Dropbox"))] };
}

function vistaInformazioni({ d, app, daFile }) {
  return { titolo: "Informazioni", corpo: [
    h("section.riquadro.marchio", null, h("img", { src: "logo.svg", alt: "", width: 72, height: 72 }), h("h2", null, "ComputoPro"),
      h("p.nota", null, "App per il cantiere")),
    riquadro("Versioni", coppie(coppia("App", VERSIONE_APP), coppia("Schema che l'app sa leggere", String(SCHEMA_CONOSCIUTO)),
      coppia("Schema di questo progetto", String(d.schema)),
      coppia("Salvato con", `${d.programma.nome || "ComputoPro"} ${d.programma.versione || ""}`))),
    riquadro("Questo progetto", coppie(coppia("File sul PC", d.sorgente.file || "—", false, "lunga"),
      coppia("Salvato", d.sorgente.modificato ? quando(d.sorgente.modificato) : "—", false, "lunga"),
      coppia(daFile ? "File creato" : "Inviato al telefono", quando(d.generato), false, "lunga"),
      daFile ? null : coppia("Ultimo controllo", app.controllato() ? quando(app.controllato()) : "—", false, "lunga"))),
    riquadro("Riservatezza", h("p", null, daFile ? "Il progetto resta su questo telefono e il file da cui l'hai aperto non cambia. "
      + "Esce solo il file con le quantità del SAL, quando sei tu a condividerlo." : (app.ospite() ? "I progetti arrivano dal Dropbox di chi ti ha invitato. L'app vede " : "I progetti passano solo tra il tuo Dropbox e questo telefono. L'app vede ")
      + "soltanto la sua cartella e non modifica i progetti: può solo inviare le quantità del SAL, che si controllano su ComputoPro."),
    app.accessi(d)?.attivi ? h("p", null, "Chi ha condiviso il progetto vede il tuo nome, quando lo apri, per quanto tempo e quale scheda guardi: puoi "
      + "smettere da Altro ▸ Impostazioni.") : null)] };
}

// =================================================================================== altro ===
const SCHERMATE = {
  prezzi: vistaPrezzi, analisi: vistaAnalisi, crono: vistaCrono, confronto: vistaConfronto,
  quadro: ({ d }) => ({ titolo: "Quadro economico", corpo: [riquadro(null, quadroEconomico(d.totali))] }),
  generali: ({ d }) => ({ titolo: "Dati generali", corpo: [riquadro(null, datiGenerali(d.generali))] }),
  impostazioni: vistaImpostazioni, informazioni: vistaInformazioni,
};

export function vistaAltro(contesto) {
  const { d, base, parti } = contesto;
  const menu = [["prezzi", "elenco", "Elenco prezzi", d.elenco_prezzi.length], ["analisi", "analisi", "Analisi prezzi",
    d.analisi_prezzi.length], ["crono", "crono", "Cronoprogramma", d.cronoprogramma?.attivita.length ?? 0],
  d.confronto ? ["confronto", "confronta", "Quadro comparativo", ""] : null, ["quadro", "dati", "Quadro economico", ""],
  ["generali", "progetto", "Dati generali", ""], null, ["impostazioni", "impostazioni", "Impostazioni", ""],
  ["informazioni", "informazioni", "Informazioni", ""]];
  const aperta = Object.hasOwn(SCHERMATE, parti[0] ?? "") ? parti[0] : null;
  const scheda = SCHERMATE[aperta ?? "prezzi"](contesto);
  const voci = menu.filter(Boolean).map(([k, ic, testo, nota]) =>
    voceMenu(`${base}/altro/${k}`, ic, testo, nota, k === (aperta ?? "prezzi")));
  const taglio = voci.length - 2;
  return {
    titolo: "Altro", titoloDettaglio: aperta ? scheda.titolo : null,
    elenco: [h("nav.menu", { "aria-label": "Contenuti del progetto" }, voci.slice(0, taglio)),
      h("nav.menu", { "aria-label": "App" }, voci.slice(taglio))],
    aperto: !!aperta, indietro: scheda.indietro ?? `${base}/altro`, tornaInterno: !!scheda.indietro,
    dettaglio: [h("h2.titolo-pannello.solo-largo", null, scheda.titolo), scheda.corpo],
  };
}

/** L'elenco dei progetti: la schermata iniziale e la tendina che si apre dal nome del progetto. */
export function elencoProgetti(file, attuale, indirizzo, suScelta) {
  return h("div.lista", null, file.map((f) => {
    const nome = f.dati?.generali.nome || (f.etichetta ?? f.nome).replace(/\.mobile\.json(\.gz)?$/i, "");
    if (f.stato !== "ok") {
      return h("div.riquadro.progetto", null, h("strong", null, nome), h("p.testo-errore", null, f.motivo));
    }
    return h("a.riquadro.tocca.progetto", { href: indirizzo(f.nome), "aria-current": f.nome === attuale ? "true" : null,
      onclick: suScelta }, h("strong", null, nome),
    h("p.nota", null, "Salvato " + quando(f.dati.sorgente.modificato || f.modificato)),
    h("p.nota", null, (f.origine === "file" ? "Aperto da file · " : "") + (f.dati.sorgente.file || f.etichetta || f.nome)),
    h("p.cifra-media", null, euro(f.dati.totali.totale)));
  }));
}
