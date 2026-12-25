// QR code di un testo breve (il link di un invito), senza librerie esterne. Norma ISO/IEC 18004.
// Byte UTF-8, correzione L, versioni da 5 a 9 (fino a 230 byte). Il programma ha il suo in app/importexport/qr.py.

// versione: [byte di correzione per blocco, byte di dati per blocco, blocchi, centri dei quadrati piccoli]
const VERSIONI = {
  5: [26, 108, 1, [6, 30]], 6: [18, 68, 2, [6, 34]], 7: [20, 78, 2, [6, 22, 38]], 8: [24, 97, 2, [6, 24, 42]],
  9: [30, 116, 2, [6, 26, 46]],
};
export const BYTE_MASSIMI = 230;

const MASCHERE = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0,
  (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0,
];

// potenze e logaritmi nel campo di Galois a 256 elementi (polinomio 0x11D)
const POT = [1], LOG = [];
for (let k = 1; k < 512; k++) {
  const x = POT[k - 1] << 1;
  POT[k] = x > 255 ? x ^ 0x11d : x;
}
for (let k = 0; k < 255; k++) LOG[POT[k]] = k;
const per = (a, b) => (a && b ? POT[LOG[a] + LOG[b]] : 0);

/** Gli n byte di correzione di Reed-Solomon. */
function correzione(dati, n) {
  let generatore = [1];
  for (let k = 0; k < n; k++) {
    const prossimo = [...generatore, 0];
    generatore.forEach((g, i) => { prossimo[i + 1] ^= per(g, POT[k]); });
    generatore = prossimo;
  }
  const resto = [...dati, ...Array(n).fill(0)];
  for (let i = 0; i < dati.length; i++) {
    const guida = resto[i];
    generatore.forEach((g, j) => { resto[i + j] ^= per(g, guida); });
  }
  return resto.slice(-n);
}

const bitDi = (x, quanti) => Array.from({ length: quanti }, (_, i) => x >> (quanti - 1 - i) & 1);

/** Dati e correzione come bit, nell'ordine in cui vanno disegnati. */
function flusso(dati, versione) {
  const [nCorr, nDati, blocchi] = VERSIONI[versione];
  const bit = [0, 1, 0, 0, ...bitDi(dati.length, 8), ...[...dati].flatMap((b) => bitDi(b, 8)), 0, 0, 0, 0];
  const parole = [];
  for (let i = 0; i < bit.length; i += 8) parole.push(parseInt(bit.slice(i, i + 8).join(""), 2));
  for (let k = 0; parole.length < nDati * blocchi; k++) parole.push(k % 2 ? 0x11 : 0xec);
  const pezzi = Array.from({ length: blocchi }, (_, i) => parole.slice(i * nDati, (i + 1) * nDati));
  const correzioni = pezzi.map((p) => correzione(p, nCorr));
  const alternati = (righe, n) => Array.from({ length: n }, (_, i) => righe.map((r) => r[i])).flat();
  return [...alternati(pezzi, nDati), ...alternati(correzioni, nCorr)].flatMap((b) => bitDi(b, 8));
}

/** Il resto della divisione che protegge il formato (10 bit) e il numero di versione (12 bit). */
function resto(dati, bitDati, polinomio, grado) {
  let x = dati << grado;
  for (let k = bitDati + grado - 1; k >= grado; k--) if (x >> k & 1) x ^= polinomio << (k - grado);
  return dati << grado | x;
}
const formato = (maschera) => resto(1 << 3 | maschera, 5, 0x537, 10) ^ 0x5412;       // correzione L = 01

/** Dove vanno i 15 bit del formato (dal meno significativo), nelle due copie. */
const postiFormato = (lato) => [
  [...[0, 1, 2, 3, 4, 5, 7, 8].map((r) => [r, 8]), ...[7, 5, 4, 3, 2, 1, 0].map((c) => [8, c])],
  [...Array.from({ length: 8 }, (_, k) => [8, lato - 1 - k]), ...Array.from({ length: 7 }, (_, k) => [lato - 7 + k, 8])],
];

/** Le parti che non dipendono dal testo; undefined dove vanno i dati. I posti del formato sono riservati. */
function fisse(lato, versione) {
  const m = Array.from({ length: lato }, () => Array(lato).fill(undefined));
  for (const [r0, c0] of [[0, 0], [0, lato - 7], [lato - 7, 0]]) {                  // i tre quadrati grandi, con il bordo bianco
    for (let r = -1; r < 8; r++) {
      for (let c = -1; c < 8; c++) {
        if (m[r0 + r] && c0 + c >= 0 && c0 + c < lato) m[r0 + r][c0 + c] = [0, 1, 3].includes(Math.max(Math.abs(r - 3), Math.abs(c - 3)));
      }
    }
  }
  for (let k = 8; k < lato - 8; k++) m[6][k] = m[k][6] = k % 2 === 0;               // le due righe tratteggiate
  const centri = VERSIONI[versione][3], ultimo = centri.at(-1);
  for (const a of centri) {                                                         // i quadrati piccoli, tranne sopra quelli grandi
    for (const b of centri) {
      if (a === 6 && b === 6 || a === 6 && b === ultimo || a === ultimo && b === 6) continue;
      for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) m[a + r][b + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
    }
  }
  for (const [r, c] of postiFormato(lato).flat()) m[r][c] = false;
  m[lato - 8][8] = true;
  if (versione >= 7) {                                                              // il numero di versione, scritto due volte
    const v = resto(versione, 6, 0x1f25, 12);
    for (let i = 0; i < 18; i++) {
      const a = Math.floor(i / 3), b = lato - 11 + i % 3;
      m[a][b] = m[b][a] = Boolean(v >> i & 1);
    }
  }
  return m;
}

/** Quanto un disegno è scomodo da leggere (le quattro regole della norma): si sceglie la maschera che ne ha meno. */
function penalita(m) {
  const lato = m.length;
  let punti = 0;
  for (const righe of [m, m.map((_, c) => m.map((r) => r[c]))]) {
    for (const riga of righe) {
      const testo = riga.map((x) => (x ? "1" : "0")).join("");
      for (const [uguali] of testo.matchAll(/0{5,}|1{5,}/g)) punti += uguali.length - 2;
      for (let k = 0; k <= lato - 11; k++) if (["10111010000", "00001011101"].includes(testo.slice(k, k + 11))) punti += 40;
    }
  }
  for (let r = 0; r < lato - 1; r++) {
    for (let c = 0; c < lato - 1; c++) if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) punti += 3;
  }
  const scuri = m.flat().filter(Boolean).length;
  return punti + 10 * Math.floor(Math.abs(scuri * 20 - lato * lato * 10) / (lato * lato));
}

/** La matrice del QR code: righe di true (scuro) e false, senza il margine bianco. Errore se il testo è troppo lungo. */
export function creaQr(testo) {
  const dati = new TextEncoder().encode(testo);
  const versione = Object.keys(VERSIONI).map(Number).find((v) => dati.length + 2 <= VERSIONI[v][1] * VERSIONI[v][2]);
  if (!versione) throw new RangeError("Testo troppo lungo per il QR code");
  const lato = 17 + 4 * versione;
  const base = fisse(lato, versione), bit = flusso(dati, versione);
  const posti = [];                               // a coppie di colonne da destra, prima salendo e poi scendendo
  let su = true;
  for (let c = lato - 1; c > 0; c -= 2, su = !su) {
    if (c === 6) c = 5;                           // (la colonna tratteggiata si salta)
    for (let k = 0; k < lato; k++) {
      const r = su ? lato - 1 - k : k;
      for (const x of [c, c - 1]) if (base[r][x] === undefined) posti.push([r, x]);
    }
  }
  const disegna = (k) => {
    const m = base.map((r) => r.map(Boolean));
    posti.forEach(([r, c], i) => { m[r][c] = (bit[i] === 1) !== MASCHERE[k](r, c); });
    for (const copia of postiFormato(lato)) copia.forEach(([r, c], i) => { m[r][c] = Boolean(formato(k) >> i & 1); });
    return m;
  };
  return MASCHERE.map((_, k) => disegna(k)).map((m) => [penalita(m), m]).reduce((a, b) => (b[0] < a[0] ? b : a))[1];
}
