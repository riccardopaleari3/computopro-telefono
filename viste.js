// Le schermate Progetto, Computo, SAL e Riepiloghi. (Quelle di «Altro» stanno in viste_altro.js.)
//
// Ogni vista riceve il contesto {d: dati del progetto, base: indirizzo del progetto, parti: resto dell'indirizzo, memoria:
// filtri scelti, ridisegna, quandoAggiornato} e restituisce {titolo, elenco, dettaglio, aperto, indietro}. Sul telefono in
// verticale si vede l'elenco oppure, se `aperto`, il dettaglio; in orizzontale e sui tablet si vedono tutti e due.
import { alberoCategorie } from "./dati.js";
import { badgeAP, barra, codice, coppia, coppie, h, icona, pillola, punto, ricerca, riquadro, scelte, svg, voceMenu,
  vuoto } from "./elementi.js";
import { contiene, data, euro, numero, percento, um, valore } from "./formato.js";

const COLORE_SICUREZZA = "var(--sicurezza)";
const nomeCategoria = (c, tra = " · ") => (c.codice ? c.codice + tra + c.nome : c.nome || "Senza categoria");
const seDiverso = (x, riga) => (x ? riga : null);        // le righe a zero non servono (ribasso, sicurezza a percentuale…)

// ================================================================================ progetto ===
/** Il quadro economico, con le stesse righe del programma. */
export function quadroEconomico(t) {
  return coppie(
    coppia("Lavori", euro(t.lavori)),
    seDiverso(t.sicurezza_speciali, coppia("Costi speciali della sicurezza", euro(t.sicurezza_speciali))),
    seDiverso(t.sicurezza_forfettaria,
      coppia(`Sicurezza (${numero(t.sicurezza_perc)}%)`, euro(t.sicurezza_forfettaria))),
    coppia("Totale lavori (compresa la sicurezza)", euro(t.totale_lavori), true),
    seDiverso(t.ribasso, coppia(`Ribasso (${numero(t.ribasso_perc)}%)`, "-" + euro(t.ribasso))),
    seDiverso(t.ribasso, coppia("Lavori netti", euro(t.imponibile), true)),
    coppia(`IVA (${numero(t.iva_perc)}%)`, euro(t.iva)),
    coppia("Totale con IVA", euro(t.totale), true, "finale"));
}

const NOMI_GENERALI = [["oggetto", "Oggetto"], ["committente", "Committente"], ["luogo", "Luogo"],
  ["indirizzo", "Località del cantiere"], ["tariffario", "Tariffario"], ["fase", "Fase progettuale"], ["data", "Data"],
  ["ente", "Ente"], ["rup", "Responsabile del procedimento"], ["cig", "CIG"], ["cup", "CUP"], ["studio", "Studio"],
  ["elaborato", "Elaborato"], ["note_finali", "Note finali"]];

export function datiGenerali(g) {
  const righe = NOMI_GENERALI.filter(([k]) => g[k]).map(([k, nome]) => coppia(nome, g[k], false, "lunga"));
  if (g.tecnico_nome) righe.push(coppia(g.tecnico_ruolo || "Firmatario", g.tecnico_nome, false, "lunga"));
  return righe.length ? coppie(righe) : vuoto("I Dati generali sono vuoti.");
}

function schedaSal(d, base) {
  const s = d.sal;
  if (!s.elenco.length) return null;
  return h("a.riquadro.tocca", { href: `${base}/sal` },
    h("div.testa", null, h("h2", null, "SAL emessi"), h("span.nota", null, `${s.n_emessi} su ${s.n}`)),
    barra([[s.avanzamento]], `Avanzamento ${percento(s.avanzamento)}`),
    h("p.nota", null, `${percento(s.avanzamento)} dei lavori contabilizzato`));
}

export function vistaProgetto({ d, base, parti, quandoAggiornato }) {
  const t = d.totali;
  const controlli = d.da_controllare.filter((a) => a.livello !== "ok");
  const elenco = [
    h("section.eroe", null, h("p", null, "Totale con IVA"), h("p.cifra", null, euro(t.totale, 0)),
      h("p", null, quandoAggiornato)),
    h("div.riquadri", null,
      h("a.riquadro.tocca", { href: `${base}/computo` }, h("p.nota", null, "Lavori"),
        h("p.cifra-media", null, euro(t.lavori, 0))),
      h("a.riquadro.tocca", { href: `${base}/computo/sezione/sicurezza` }, h("p.nota", null, "Sicurezza"),
        h("p.cifra-media", null, euro(t.sicurezza, 0)))),
    schedaSal(d, base),
    riquadro("Da controllare", controlli.length
      ? h("ul.punti", null, controlli.map((a) => h("li", null, a.testo)))
      : h("p.bene", null, icona("spunta"), "Tutto a posto")),
    d.avvisi_file.length ? riquadro("Non incluso nel file", h("ul.punti", null, d.avvisi_file.map((a) => h("li", null, a)))) : null,
    h("nav.menu.solo-stretto", { "aria-label": "Altri dati del progetto" },
      voceMenu(`${base}/progetto/quadro`, "dati", "Quadro economico"),
      voceMenu(`${base}/progetto/generali`, "informazioni", "Dati generali")),
  ];
  const quadro = riquadro("Quadro economico", quadroEconomico(t));
  const generali = riquadro("Dati generali", datiGenerali(d.generali));
  const quale = { quadro: "Quadro economico", generali: "Dati generali" }[parti[0]];
  return {
    titolo: "Progetto", titoloDettaglio: quale, elenco, aperto: !!quale, indietro: `${base}/progetto`,
    dettaglio: [h("div" + (quale && parti[0] !== "quadro" ? ".solo-largo" : ""), null, quadro),
      h("div" + (quale && parti[0] !== "generali" ? ".solo-largo" : ""), null, generali)],
  };
}

// ================================================================================= computo ===
const haAvvisi = (v) => v.senza_prezzo || v.errori.length > 0;

function prodotto(v) {
  return `${numero(v.quantita)} ${um(v.um)} × ${v.senza_prezzo ? "senza prezzo" : euro(v.prezzo)}`;
}

function avvisiVoce(v) {
  return [v.senza_prezzo ? pillola("Senza prezzo", "avviso") : null,
    v.errori.length ? pillola("Errore nelle misure", "errore") : null];
}

function schedaVoce(v, href, attiva) {
  return h("a.voce", { href, "aria-current": attiva ? "true" : null },
    h("p.voce-codice", null, codice(v.codice), v.ap ? badgeAP() : null, avvisiVoce(v)),
    h("p.voce-testo", null, v.descrizione || "Senza descrizione"),
    h("p.voce-conto", null, prodotto(v)),
    h("p.voce-importo", null, euro(v.importo, 0)));
}

const CELLE = [["parti", "par.ug."], ["lung", "lung."], ["larg", "larg."], ["alt", "H/peso"]];

function rigaMisura(m, unita) {
  const celle = CELLE.filter(([k]) => typeof m[k] === "number" || m.formule[k]);
  return h("li.misura" + (m.a_detrarre ? ".detrazione" : ""), null,
    h("div.testa", null,
      h("p", null, m.descrizione || (m.a_detrarre ? "Detrazione" : "Misura"),
        m.a_detrarre ? pillola("a detrarre", "errore") : null),
      h("strong", null, m.errore ? "—" : `${numero(m.risultato)} ${um(unita)}`)),
    celle.length ? h("dl.celle", null, celle.map(([k, nome]) => h("div", null, h("dt", null, nome),
      h("dd", null, valore(m[k])),
      m.formule[k] ? h("dd.formula", null, "= " + m.formule[k]) : null))) : null,
    m.cad ? h("p.cad", null, icona("cad"), `Dal disegno: ${valore(m.cad.valore)}`
      + (m.cad.tipo ? ` (${m.cad.tipo})` : "") + (m.cad.layer ? ` · layer ${m.cad.layer}` : "")) : null,
    m.errore ? h("p.testo-errore", null, m.errore) : null);
}

function dettaglioVoce(d, v, categorie, base) {
  const analisi = v.ap ? d.analisi_prezzi.findIndex((a) =>
    String(a.codice).trim().toLowerCase() === String(v.codice).trim().toLowerCase()) : -1;
  const etichette = v.etichette.map((id) => d.etichette.find((e) => e.id === id)).filter(Boolean);
  const percorso = [];
  for (let c = categorie.get(v.categoria); c && !percorso.includes(c); c = c.padre ? categorie.get(c.padre) : null) percorso.unshift(c);
  return [
    h("section.riquadro", null,
      h("p.voce-codice", null, codice(v.codice), v.ap ? badgeAP() : null, avvisiVoce(v)),
      h("p.descrizione", null, v.descrizione || "Senza descrizione"),
      h("div.conto", null, h("span", null, prodotto(v)), h("strong", null, euro(v.importo))),
      coppie(
        coppia("Categoria", percorso.length ? percorso.map((c) => nomeCategoria(c, " ")).join(" › ") : "Senza categoria",
          false, "lunga"),
        coppia("Tipo di lavoro", v.tipo === "corpo" ? "A corpo" : "A misura"),
        etichette.length ? coppia("Etichette", h("span.pillole", null, etichette.map((e) =>
          h("span.pillola", null, punto(e.colore), e.nome)))) : null)),
    analisi >= 0 ? h("nav.menu", { "aria-label": "Analisi" },
      voceMenu(`${base}/altro/analisi/${analisi}`, "analisi", "Vedi l'analisi del prezzo")) : null,
    riquadro("Misure", v.misure.length
      ? [h("ul.misure", null, v.misure.map((m) => rigaMisura(m, v.um))),
        h("div.conto.totale", null, h("span", null, "Quantità"), h("strong", null, `${numero(v.quantita)} ${um(v.um)}`))]
      : vuoto("Questa voce non ha righe di misura.")),
  ];
}

export function vistaComputo({ d, base, parti, memoria, ridisegna }) {
  // indirizzi: computo · computo/sezione/sicurezza · computo/voce/<sezione>/<id>
  const f = memoria.computo ??= { testo: "", categoria: null, avvisi: false, sezione: "computo" };
  if (parti[0] === "sezione" || parti[0] === "voce") {
    if (f.sezione !== parti[1]) Object.assign(f, { categoria: null, avvisi: false });
    f.sezione = parti[1] === "sicurezza" ? "sicurezza" : "computo";
  }
  const sezione = f.sezione === "sicurezza" ? d.sicurezza : d;
  const categorie = alberoCategorie(sezione.categorie);
  if (f.categoria !== null && f.categoria !== "" && !categorie.has(f.categoria)) f.categoria = null;
  const scelta = parti[0] === "voce" ? parti[2] : null;
  const voce = sezione.voci.find((v) => v.id === scelta);
  const nAvvisi = sezione.voci.filter(haAvvisi).length;
  if (!nAvvisi) f.avvisi = false;

  const lista = h("div.lista");
  const riempi = () => {
    const scelte_ = f.categoria === null ? null : categorie.get(f.categoria)?.dentro ?? new Set([""]);
    const trovate = sezione.voci.filter((v) => (!scelte_ || scelte_.has(v.categoria)) && (!f.avvisi || haAvvisi(v))
      && (!f.testo || contiene(`${v.codice} ${v.descrizione} ${v.misure.map((m) => m.descrizione).join(" ")}`, f.testo)));
    // le voci sotto il titolo della loro categoria, nell'ordine delle categorie del programma
    const gruppi = new Map([...categorie.keys()].map((c) => [c, []]));
    for (const v of trovate) (gruppi.get(v.categoria) ?? gruppi.set(v.categoria, []).get(v.categoria)).push(v);
    lista.replaceChildren(...[...gruppi].filter(([, voci]) => voci.length).flatMap(([cod, voci]) => {
      const c = categorie.get(cod);
      return [h("h2.gruppo", null, punto(c?.colore), h("span", null, c ? nomeCategoria(c) : "Senza categoria"),
        c ? h("span.nota", null, euro(c.totale_proprio, 0)) : null),
      ...voci.map((v) => schedaVoce(v, `${base}/computo/voce/${f.sezione}/${encodeURIComponent(v.id)}`, v === voce))];
    }));
    if (!trovate.length) lista.append(vuoto(sezione.voci.length ? "Nessuna voce trovata." : "Non ci sono voci."));
  };
  riempi();

  const scegli = (cambi) => () => { Object.assign(f, cambi); ridisegna(true); };
  const radice = (cod) => { let c = categorie.get(cod); while (c?.padre) c = categorie.get(c.padre); return c?.codice; };
  const primo = f.categoria === null ? null : radice(f.categoria);
  const opzione = (c) => ({
    testo: nomeCategoria(c, " "), colore: c.colore, attiva: f.categoria === c.codice,
    scegli: scegli({ categoria: f.categoria === c.codice ? (c.padre || null) : c.codice }),
  });
  const conSicurezza = d.sicurezza.voci.length > 0;
  const generali = [
    { testo: `Tutto ${sezione.voci.length}`, attiva: f.categoria === null && !f.avvisi,
      scegli: scegli({ categoria: null, avvisi: false }) },
    nAvvisi ? { testo: `Con avvisi ${nAvvisi}`, attiva: f.avvisi, scegli: scegli({ avvisi: !f.avvisi }) } : null,
  ].filter(Boolean);
  const senza = sezione.voci.some((v) => !v.categoria) && sezione.categorie.length && !categorie.has("")
    ? [{ testo: "Senza categoria", attiva: f.categoria === "", scegli: scegli({ categoria: f.categoria === "" ? null : "" }) }] : [];
  // sotto la supercategoria scelta, una seconda riga con le categorie che contiene
  const dentro = primo ? sezione.categorie.filter((c) => c.livello > 1 && categorie.get(primo).dentro.has(c.codice)) : [];

  return {
    titolo: f.sezione === "sicurezza" ? "Sicurezza" : "Computo", titoloDettaglio: voce ? "Voce" : null,
    // solo sugli schermi grandi: l'albero delle categorie a sinistra, come nel programma
    laterale: h("nav.albero", { "aria-label": "Categorie" }, [...generali, ...senza].map((o) =>
      h("button.ramo", { type: "button", "aria-pressed": String(!!o.attiva), onclick: o.scegli }, h("span", null, o.testo))),
    sezione.categorie.map((c) => h(`button.ramo.livello-${c.livello}`, {
      type: "button", "aria-pressed": String(f.categoria === c.codice), onclick: opzione(c).scegli,
    }, punto(c.colore), h("span", null, nomeCategoria(c)), h("span.nota", null, euro(c.totale, 0))))),
    fissi: [
      conSicurezza ? h("div.sezioni", { role: "group", "aria-label": "Sezione" },
        [["computo", "Lavori"], ["sicurezza", "Sicurezza"]].map(([k, nome]) =>
          h("a", { href: `${base}/computo/sezione/${k}`, "aria-current": f.sezione === k ? "true" : null }, nome))) : null,
      ricerca(f.testo, "Cerca codice o descrizione", (testo) => { f.testo = testo; riempi(); }),
      h("div.solo-senza-albero", null,
        scelte([...generali, ...sezione.categorie.filter((c) => c.livello === 1).map((c) => ({
          ...opzione(c), attiva: primo === c.codice,
          scegli: scegli({ categoria: primo === c.codice ? null : c.codice }),
        })), ...senza], "Categorie"),
        dentro.length ? scelte(dentro.map(opzione), "Sottocategorie") : null),
    ],
    elenco: [lista], aperto: !!voce, indietro: `${base}/computo`,
    dettaglio: voce ? dettaglioVoce(d, voce, categorie, base)
      : [vuoto(scelta ? "Questa voce non c'è più nel progetto." : "Tocca una voce per vedere le misure.")],
  };
}

// ===================================================================================== SAL ===
const quantitaSal = (r, x) => (r.in_percentuale ? percento(x, 2) : `${numero(x)} ${um(r.um)}`);

function totaliSal(t) {
  return coppie(
    coppia("Lavori eseguiti a tutto il SAL", euro(t.lavori)),
    seDiverso(t.ribasso, coppia(`Ribasso (${numero(t.ribasso_perc)}%)`, "-" + euro(t.ribasso))),
    seDiverso(t.sicurezza, coppia("Sicurezza", euro(t.sicurezza))),
    coppia("Totale", euro(t.totale_lavori), true),
    seDiverso(t.ritenuta, coppia(`Ritenuta a garanzia (${numero(t.ritenuta_perc)}%)`, "-" + euro(t.ritenuta))),
    seDiverso(t.ritenuta, coppia("Totale netto", euro(t.netto))),
    seDiverso(t.precedenti, coppia("SAL precedenti", "-" + euro(t.precedenti))),
    coppia("Importo di questo SAL", euro(t.importo), true),
    coppia(`IVA (${numero(t.iva_perc)}%)`, euro(t.iva)),
    coppia("Da liquidare", euro(t.da_liquidare), true, "finale"));
}

function barraSal(r) {
  const prima = r.contratto ? (r.precedente / r.contratto) * 100 : 0;
  return barra([[prima, "prima"], [r.avanzamento - prima, r.oltre ? "oltre" : ""]], `Avanzamento ${percento(r.avanzamento)}`);
}

function schedaSalVoce(r, href, attiva) {
  return h("a.voce-sal", { href, "aria-current": attiva ? "true" : null },
    h("p.voce-codice", null, codice(r.codice), r.tipo === "corpo" ? pillola("a corpo") : null,
      r.oltre ? pillola("oltre il contratto", "errore") : null, r.errore ? pillola("errore", "errore") : null),
    h("p.voce-testo", null, r.descrizione),
    h("p.nota", null, `Contratto ${quantitaSal(r, r.contratto)}`
      + (r.precedente ? ` · SAL precedenti ${quantitaSal(r, r.precedente)}` : "")),
    h("div.sal-riga", null, barraSal(r), h("strong", null, r.questo ? "+" + quantitaSal(r, r.questo) : percento(r.avanzamento))));
}

function dettaglioSalVoce(r, numeroSal) {
  return [h("section.riquadro", null,
    h("p.voce-codice", null, codice(r.codice), r.tipo === "corpo" ? pillola("a corpo") : null),
    h("p.descrizione", null, r.descrizione), barraSal(r),
    h("p.nota", null, `${percento(r.avanzamento)} del contratto`),
    r.errore ? h("p.testo-errore", null, r.errore) : null),
  riquadro("Quantità", coppie(coppia("Contratto", quantitaSal(r, r.contratto)),
    coppia("SAL precedenti", quantitaSal(r, r.precedente)), coppia(`SAL ${numeroSal}`, quantitaSal(r, r.questo), true),
    coppia("Eseguito in tutto", quantitaSal(r, r.cumulata)), coppia("Residuo", quantitaSal(r, r.residua)))),
  riquadro("Importi", coppie(coppia("Prezzo", euro(r.prezzo)), coppia("Contratto", euro(r.importo_contratto)),
    coppia("SAL precedenti", euro(r.importo_prec)), coppia(`SAL ${numeroSal}`, euro(r.importo_sal), true),
    coppia("Eseguito in tutto", euro(r.importo_cum))))];
}

export function vistaSal({ d, base, parti, memoria, ridisegna }) {
  // indirizzi: sal · sal/<numero> · sal/<numero>/totali · sal/<numero>/voce/<id>
  const sal = d.sal.elenco;
  if (!sal.length) {
    return { titolo: "SAL", elenco: [vuoto("Questo progetto non ha ancora stati di avanzamento lavori.")], dettaglio: null };
  }
  const s = sal.find((x) => String(x.numero) === parti[0]) ?? sal[sal.length - 1];
  const qui = `${base}/sal/${s.numero}`;
  const f = memoria.sal ??= { testo: "", tutte: false };
  const voce = parti[1] === "voce" ? s.voci.find((r) => r.voce === parti[2]) : null;
  const lista = h("div.lista");
  const riempi = () => {
    const voci = s.voci.filter((r) => (f.tutte || r.cumulata || r.inserita)
      && (!f.testo || contiene(`${r.codice} ${r.descrizione}`, f.testo)));
    lista.replaceChildren(...voci.map((r) => schedaSalVoce(r, `${qui}/voce/${encodeURIComponent(r.voce)}`, r === voce)));
    if (!voci.length) lista.append(vuoto(f.testo ? "Nessuna voce trovata." : "Nessuna quantità inserita finora."));
  };
  riempi();
  const eseguite = s.voci.filter((r) => r.cumulata || r.inserita).length;
  const scegli = (tutte) => () => { f.tutte = tutte; ridisegna(true); };
  return {
    titolo: `SAL ${s.numero}`, stato: pillola(s.emesso ? "emesso" : "in corso", s.emesso ? "bene" : "avviso"),
    titoloDettaglio: voce ? `SAL ${s.numero} · Voce` : parti[1] === "totali" ? `SAL ${s.numero} · Totali` : null,
    fissi: [
      sal.length > 1 ? scelte([...sal].reverse().map((x) => ({
        testo: `SAL ${x.numero}`, attiva: x === s, scegli: () => { location.hash = `${base}/sal/${x.numero}`; },
      })), "Scegli il SAL") : null,
      ricerca(f.testo, "Cerca una voce", (testo) => { f.testo = testo; riempi(); }),
      scelte([{ testo: `Eseguite ${eseguite}`, attiva: !f.tutte, scegli: scegli(false) },
        { testo: `Tutte ${s.voci.length}`, attiva: f.tutte, scegli: scegli(true) }], "Quali voci"),
    ],
    elenco: [
      h("a.riquadro.tocca", { href: `${qui}/totali` },
        h("div.testa", null, h("h2", null, "Da liquidare"), h("strong.cifra-media", null, euro(s.totali.da_liquidare, 0))),
        barra([[s.totali.avanzamento]], `Avanzamento ${percento(s.totali.avanzamento)}`),
        h("p.nota", null, `${percento(s.totali.avanzamento)} dei lavori · ${data(s.data)}`)),
      s.avvisi.length ? h("ul.punti.riquadro.avvisi", null, s.avvisi.map((a) => h("li", null, a.testo ?? String(a)))) : null,
      s.computo_cambiato ? h("p.nota", null, "Dopo questo SAL il computo è cambiato: qui valgono le quantità del contratto.") : null,
      lista],
    aperto: !!voce || parti[1] === "totali", indietro: qui,
    dettaglio: voce ? dettaglioSalVoce(voce, s.numero) : [riquadro(`Totali del SAL ${s.numero}`, totaliSal(s.totali))],
  };
}

// ============================================================================== riepiloghi ===
/** Le fette del grafico: le supercategorie con l'incidenza già calcolata dal programma e la sicurezza, che completa il 100. */
function fette(d) {
  const f = d.categorie.filter((c) => c.livello === 1 && c.incidenza > 0).map((c) =>
    ({ nome: nomeCategoria(c), colore: c.colore, perc: c.incidenza, importo: c.totale }));
  const resto = 100 - f.reduce((s, x) => s + x.perc, 0);
  if (d.sicurezza.totale > 0 && resto > 0.04) {
    f.push({ nome: "Sicurezza", colore: COLORE_SICUREZZA, perc: resto, importo: d.sicurezza.totale });
  }
  return f;
}

function ciambella(parti) {
  const R = 42, giro = 2 * Math.PI * R, spazio = parti.length > 1 ? 1.6 : 0;      // un filo di sfondo tra le fette
  let inizio = 0;
  const cerchi = parti.map((p) => {
    const lunga = (p.perc / 100) * giro;
    const c = svg("circle", {
      cx: 60, cy: 60, r: R, fill: "none", "stroke-width": 26, transform: "rotate(-90 60 60)",
      "stroke-dasharray": `${Math.max(0.6, lunga - spazio)} ${giro}`, "stroke-dashoffset": -inizio,
    }, svg("title", {}, `${p.nome}: ${percento(p.perc)}`));
    c.style.setProperty("stroke", p.colore || "var(--tenue)");
    inizio += lunga;
    return c;
  });
  return svg("svg", { class: "ciambella", viewBox: "0 0 120 120", role: "img",
    "aria-label": parti.map((p) => `${p.nome} ${percento(p.perc)}`).join(", ") }, ...cerchi);
}

function tabellaCategorie(d) {
  const riga = (nome, colore, livello, perc, importo) => h(`li.livello-${livello}`, null, punto(colore),
    h("span", null, nome), h("span.nota", null, percento(perc)), h("strong", null, euro(importo)));
  return h("ul.categorie", null,
    d.categorie.map((c) => riga(nomeCategoria(c), c.colore, c.livello, c.incidenza, c.totale)),
    fette(d).filter((x) => x.nome === "Sicurezza").map((x) => riga(x.nome, x.colore, 1, x.perc, x.importo)));
}

function dettaglioIndicatore(i) {
  return [h("section.riquadro", null, h("p.nota", null, i.nome),
    h("p.cifra", null, numero(i.valore), h("small", null, " " + i.unita)),
    coppie(coppia("Importo incluso", euro(i.importo)),
      seDiverso(i.forfait, coppia("di cui a forfait", euro(i.forfait))),
      coppia("Quantità di riferimento", `${numero(i.riferimento)} ${um(i.um_riferimento)}`),
      i.origine_riferimento ? coppia("Presa da", i.origine_riferimento, false, "lunga") : null),
    i.avvisi.map((a) => h("p.testo-errore", null, a))),
  riquadro(`Voci incluse (${i.n_voci})`, h("ul.incluse", null, i.voci.map((v) => h("li", null,
    h("p.voce-codice", null, codice(v.codice)), h("p", null, v.descrizione),
    h("div.conto", null, h("span", null, `Quota ${v.quota_testo || percento(v.quota, 2)}`),
      h("strong", null, euro(v.importo_incluso))),
    v.errore ? h("p.testo-errore", null, v.errore) : null))))];
}

export function vistaRiepiloghi({ d, base, parti }) {
  // indirizzi: riepiloghi · riepiloghi/categorie · riepiloghi/indicatore/<id>
  const t = d.totali, m = t.manodopera, f = fette(d);
  const ind = parti[0] === "indicatore" ? d.indicatori.find((i) => i.id === parti[1]) : null;
  return {
    titolo: "Riepiloghi", titoloDettaglio: ind ? "Indicatore" : parti[0] === "categorie" ? "Categorie" : null,
    elenco: [
      h("section.riquadro", null, h("h2", null, "Per categoria"),
        f.length ? h("div.grafico", null, ciambella(f), h("ul.legenda", null, f.map((p) => h("li", null, punto(p.colore),
          h("span", null, p.nome), h("strong", null, percento(p.perc)))))) : vuoto("Non ci sono importi da mostrare."),
        h("a.collegamento.solo-stretto", { href: `${base}/riepiloghi/categorie` }, "Tutte le categorie con gli importi")),
      h("div.riquadri", null,
        h("section.riquadro", null, h("p.nota", null, "Manodopera"), h("p.cifra-media", null, percento(m.perc)),
          h("p.nota", null, m.perc === null || m.perc === undefined ? "Il prezzario non la indica"
            : `${euro(m.importo, 0)} · dato presente sul ${percento(m.copertura, 0)} dei lavori`)),
        h("section.riquadro", null, h("p.nota", null, "Sicurezza"),
          h("p.cifra-media", null, percento(t.sicurezza_incidenza)),
          h("p.nota", null, `${euro(t.sicurezza_totale, 0)} compresi i costi già nei prezzi`))),
      d.indicatori.length ? h("h2.titoletto", null, "Indicatori") : null,
      d.indicatori.map((i) => h("a.riquadro.tocca.indicatore", {
        href: `${base}/riepiloghi/indicatore/${encodeURIComponent(i.id)}`, "aria-current": i === ind ? "true" : null,
      }, h("p.nota", null, punto(i.colore), i.nome),
      h("div.testa", null, h("p.cifra", null, numero(i.valore), h("small", null, " " + i.unita)),
        h("span.nota", null, i.n_voci === 1 ? "1 voce" : `${i.n_voci} voci`)))),
    ],
    aperto: !!ind || parti[0] === "categorie", indietro: `${base}/riepiloghi`,
    dettaglio: ind ? dettaglioIndicatore(ind) : [riquadro("Categorie", tabellaCategorie(d))],
  };
}
