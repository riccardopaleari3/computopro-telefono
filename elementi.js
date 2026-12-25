// I pezzi con cui si compongono le schermate. I testi dei progetti si inseriscono sempre come testo, mai come HTML.

const SVG = "http://www.w3.org/2000/svg";

/** h("div.scheda", {href, onclick, stile: {width: "10%"}}, figli…): crea un elemento. I figli null o false si saltano. */
export function h(tipo, proprieta, ...figli) {
  const [nome, ...classi] = tipo.split(".");
  const e = document.createElement(nome);
  if (classi.length) e.className = classi.join(" ");
  for (const [k, v] of Object.entries(proprieta || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "stile") for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...figli.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false && f !== ""));
  return e;
}

export function svg(nome, proprieta = {}, ...figli) {
  const e = document.createElementNS(SVG, nome);
  for (const [k, v] of Object.entries(proprieta)) e.setAttribute(k, v);
  e.append(...figli);
  return e;
}

// Le stesse icone del programma (app/risorse/icone): solo i tratti.
const ICONE = {
  progetto: "M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5",
  computo: "M4 5h.01M8 5h12M8 9h8M4 14h.01M8 14h12M8 18h8",
  sal: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h7M7 13h10M7 17h4",
  riepiloghi: "M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z",
  altro: "M4.5 12a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0M11.2 12a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0M17.9 12a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0",
  cerca: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4",
  avanti: "M9 6l6 6-6 6",
  giu: "M6 9l6 6 6-6",
  indietro: "M19 12H5M11 6l-6 6 6 6",
  chiudi: "M6 6l12 12M18 6L6 18",
  elenco: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  analisi: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  crono: "M4 6h9M7 12h11M10 18h8M4 3v18",
  confronta: "M3 4h5v16H3zM16 4h5v16h-5zM10.5 9h3M12.5 7.5 14 9l-1.5 1.5M13.5 15h-3M11.5 13.5 10 15l1.5 1.5",
  dati: "M4 4h16v16H4zM4 9h16M9 9v11",
  impostazioni: "M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0",
  informazioni: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 8h.01",
  graffetta: "M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.6 1.6 0 0 1-2.3-2.3l7.8-7.8",
  aggiorna: "M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4",
  avviso: "M12 3l10 18H2zM12 10v5M12 18h.01",
  spunta: "M5 12l5 5L20 7",
  intero: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  dividi: "M4 4h16v16H4zM12 4v16",
  invia: "M4 12l16-8-5 16-4-6zM11 14l9-10",
  scrivi: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  cad: "M3 21l6-1L20 9l-5-5L4 15zM14 6l5 5",
};

export function icona(nome) {
  return svg("svg", {
    class: "icona", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2,
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
  }, svg("path", { d: ICONE[nome] }));
}

export const pillola = (testo, tipo = "") => h("span.pillola" + (tipo ? "." + tipo : ""), null, testo);
export const badgeAP = () => h("span.pillola.ap", { title: "Voce da analisi prezzi" }, "AP");
export const codice = (testo) => h("span.codice", null, testo || "senza codice");
export const punto = (colore) => h("span.punto", { "aria-hidden": "true", stile: { background: colore || "var(--tenue)" } });
export const vuoto = (testo) => h("p.vuoto", null, testo);

/** Una riga «nome … valore»; con `forte` è un totale. */
export function coppia(nome, valore, forte = false, classe = "") {
  return h("div.coppia" + (forte ? ".forte" : "") + (classe ? "." + classe : ""), null, h("dt", null, nome),
    h("dd", null, valore));
}
export const coppie = (...righe) => h("dl.coppie", null, righe);

/** Un riquadro bianco con un titolo facoltativo. */
export const riquadro = (titolo, ...figli) => h("section.riquadro", null, titolo ? h("h2", null, titolo) : null, figli);

/** Un collegamento a tutta riga verso un'altra schermata. */
export function voceMenu(href, nomeIcona, testo, nota = "", attiva = false) {
  return h("a.voce-menu", { href, "aria-current": attiva ? "page" : null }, icona(nomeIcona), h("span.testo", null, testo),
    nota !== "" ? h("span.nota", null, nota) : null, icona("avanti"));
}

/** Barra orizzontale: parti = [[percentuale, classe], …], una dopo l'altra. */
export function barra(parti, descrizione) {
  let resta = 100;
  return h("div.barra", { role: "img", "aria-label": descrizione }, parti.map(([p, classe]) => {
    const larga = Math.max(0, Math.min(resta, p || 0));
    resta -= larga;
    return h("div" + (classe ? "." + classe : ""), { stile: { width: larga + "%" } });
  }));
}

/** Le etichette scorrevoli: opzioni = [{testo, attiva, scegli, colore}]. */
export function scelte(opzioni, nome) {
  return h("div.scelte", { role: "group", "aria-label": nome }, opzioni.map((o) =>
    h("button.scelta", { type: "button", "aria-pressed": String(!!o.attiva), onclick: o.scegli },
      o.colore ? punto(o.colore) : null, o.testo)));
}

/** Il campo di ricerca. */
export function ricerca(testo, suggerimento, cambia) {
  const campo = h("input", {
    type: "search", value: testo, placeholder: suggerimento, "aria-label": suggerimento, autocomplete: "off",
    enterkeyhint: "search", oninput: () => cambia(campo.value),
    onkeydown: (e) => { if (e.key === "Enter") campo.blur(); },        // chiude la tastiera del telefono
  });
  return h("label.ricerca", null, icona("cerca"), campo);
}
