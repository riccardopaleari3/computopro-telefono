// Numeri, unità di misura e date come li mostra ComputoPro (stesse regole di app/calcolo/formato.py).

export const ASSENTE = "—";

/** Il valore con i decimali richiesti, arrotondato come fa il programma (le metà esatte vanno alla cifra pari). */
function arrotonda(x, decimali) {
  const esatto = x.toFixed(Math.min(100, decimali + 60));        // tutte le cifre del numero, senza arrotondare
  const taglio = esatto.length - 60;
  if (/^50*$/.test(esatto.slice(taglio))) {
    const intero = decimali ? esatto.slice(0, taglio) : esatto.slice(0, taglio - 1);
    const ultima = Number(intero[intero.length - 1]);
    if (ultima % 2 === 0) return intero;
  }
  return x.toFixed(decimali);
}

/** 1234.5 -> «1.234,50». Mai «-0,00»; «—» se il valore non c'è. */
export function numero(x, decimali = 2) {
  if (typeof x !== "number" || !Number.isFinite(x)) return ASSENTE;
  const [intero, resto] = arrotonda(Math.abs(x), decimali).split(".");
  const testo = intero.replace(/\B(?=(\d{3})+$)/g, ".") + (resto ? "," + resto : "");
  return (x < 0 && /[1-9]/.test(testo) ? "-" : "") + testo;
}

export function euro(x, decimali = 2) {
  const testo = numero(x, decimali);
  return testo === ASSENTE ? testo : testo + "\u00a0€";
}

/** Differenze: sempre con il segno, «+1.234,56 €». */
export function euroSegno(x, decimali = 2) {
  const testo = euro(x, decimali);
  return typeof x === "number" && x > 0 && /[1-9]/.test(testo) ? "+" + testo : testo;
}

export function percento(x, decimali = 1) {
  const testo = numero(x, decimali);
  return testo === ASSENTE ? testo : testo + "%";
}

/** Un valore scritto in una cella: senza zeri inutili (12,5 · 4 · 0,333). */
export function valore(x) {
  if (typeof x !== "number" || !Number.isFinite(x)) return ASSENTE;
  const testo = numero(x, 4);
  return testo.includes(",") ? testo.replace(/0+$/, "").replace(/,$/, "") : testo;
}

/** «m2» -> «m²», «m3/h» -> «m³/h», «kg/m^2» -> «kg/m²». */
export function um(testo) {
  return String(testo ?? "").replace(/(^|[^A-Za-z0-9])(mm|cm|dm|km|hm|m)\^?([23])(?![0-9])/g,
    (_, prima, unita, esponente) => prima + unita + (esponente === "2" ? "²" : "³"));
}

/** Il numero scritto in una cella, con le stesse regole del programma: «12,5», «12.5», «1.234,56»; null se non è un numero. */
export function leggiNumero(testo) {
  let s = String(testo ?? "").replace(/[€\s]/g, "");
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replaceAll(".", "").replace(",", ".") : s.replaceAll(",", "");
  } else if (s.includes(",")) s = s.replaceAll(",", ".");
  else if (s.split(".").length > 2) s = s.replaceAll(".", "");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre",
  "novembre", "dicembre"];
const due = (n) => String(n).padStart(2, "0");

/** «2027-03-01» -> Date a mezzogiorno (così il fuso orario non sposta il giorno); null se non è una data. */
export function giorno(testo) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(testo || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
}

/** «2027-03-01» -> «1 mar 2027». */
export function data(testo) {
  const d = giorno(testo);
  return d ? `${d.getDate()} ${MESI[d.getMonth()].slice(0, 3)} ${d.getFullYear()}` : ASSENTE;
}

export function mese(d) {
  return `${MESI[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

export function ora(istante) {
  const d = new Date(istante);
  return Number.isNaN(d.getTime()) ? ASSENTE : `${due(d.getHours())}:${due(d.getMinutes())}`;
}

/** «oggi alle 09:41», «ieri alle 18:05», «il 3 dic 2026 alle 10:00». */
export function quando(istante, adesso = new Date()) {
  const d = new Date(istante);
  if (Number.isNaN(d.getTime())) return ASSENTE;
  const mezzanotte = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const giorni = Math.round((mezzanotte(adesso) - mezzanotte(d)) / 86400000);
  const quale = giorni === 0 ? "oggi" : giorni === 1 ? "ieri"
    : `il ${d.getDate()} ${MESI[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
  return `${quale} alle ${ora(d)}`;
}

/** Testo per la ricerca: minuscolo, senza accenti, spazi uniformi. */
export function perRicerca(testo) {
  return String(testo ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Tutte le parole cercate devono comparire nel testo, in qualunque ordine. */
export function contiene(testo, ricerca) {
  const dove = perRicerca(testo);
  return perRicerca(ricerca).split(" ").every((parola) => dove.includes(parola));
}
