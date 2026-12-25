// Collegamento con Dropbox: accesso OAuth con PKCE (senza server e senza segreti), elenco e lettura dei file.
import { CHIAVE_APP, ESTENSIONE, ESTENSIONE_COMPRESSA, ESTENSIONE_PROPOSTA, PERMESSI, PERMESSO_INVIO } from "./config.js";

const URL_ACCESSO = "https://www.dropbox.com/oauth2/authorize";
const URL_GETTONE = "https://api.dropboxapi.com/oauth2/token";
const URL_API = "https://api.dropboxapi.com/2/";
const URL_CONTENUTI = "https://content.dropboxapi.com/2/";
const URL_AVVISI = "https://notify.dropboxapi.com/2/files/list_folder/longpoll";

const MEMORIA_ACCESSO = "computopro.dropbox";          // resta sul telefono finché non si esce
const MEMORIA_VERIFICA = "computopro.dropbox.verifica"; // serve solo durante l'accesso

// Gettone di breve durata: resta in memoria, si rinnova da solo.
let gettone = null;
let scadenza = 0;

/** `tipo`: "offline" (manca la rete), "accesso" (bisogna accedere di nuovo), "assente" (il file non c'è) oppure "altro". */
export class ErroreDropbox extends Error {
  constructor(testo, tipo = "altro") {
    super(testo);
    this.tipo = tipo;
  }
}

/** L'indirizzo a cui Dropbox rimanda dopo l'accesso: deve essere identico a quello scritto nella console. */
export function indirizzoRitorno() {
  return location.origin + location.pathname.replace(/index\.html$/, "");
}

function base64url(byte) {
  return btoa(String.fromCharCode(...byte)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function casuale(quanti) {
  return base64url(crypto.getRandomValues(new Uint8Array(quanti)));
}

function leggiAccesso() {
  try {
    const dati = JSON.parse(localStorage.getItem(MEMORIA_ACCESSO));
    return dati && dati.chiave === CHIAVE_APP ? dati : null;   // con un'altra chiave il vecchio accesso non vale
  } catch {
    return null;
  }
}

export function collegato() {
  return leggiAccesso() !== null;
}

/** Gli accessi fatti con le versioni precedenti dell'app possono solo leggere: per inviare bisogna accedere di nuovo. */
export function puoInviare() {
  return !!leggiAccesso()?.permessi?.includes(PERMESSO_INVIO);
}

function dimentica() {
  localStorage.removeItem(MEMORIA_ACCESSO);
  gettone = null;
  scadenza = 0;
}

/** Porta alla pagina di accesso di Dropbox. */
export async function accedi() {
  const verificatore = casuale(48);   // 64 caratteri
  const stato = casuale(16);
  const impronta = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificatore));
  sessionStorage.setItem(MEMORIA_VERIFICA, JSON.stringify({ verificatore, stato }));
  location.assign(URL_ACCESSO + "?" + new URLSearchParams({
    client_id: CHIAVE_APP,
    response_type: "code",
    code_challenge: base64url(new Uint8Array(impronta)),
    code_challenge_method: "S256",
    token_access_type: "offline",      // per non dover rifare l'accesso ogni poche ore
    redirect_uri: indirizzoRitorno(),
    scope: PERMESSI.join(" "),
    state: stato,
  }));
}

/** Al ritorno da Dropbox scambia il codice con l'accesso vero e proprio. Restituisce false se non era un ritorno. */
export async function completaAccesso() {
  const parametri = new URLSearchParams(location.search);
  if (!parametri.has("code") && !parametri.has("error")) return false;
  history.replaceState(null, "", indirizzoRitorno());   // toglie il codice dall'indirizzo
  let verifica = null;
  try {
    verifica = JSON.parse(sessionStorage.getItem(MEMORIA_VERIFICA));
  } catch { /* trattato qui sotto come accesso non valido */ }
  sessionStorage.removeItem(MEMORIA_VERIFICA);
  if (!verifica || parametri.get("state") !== verifica.stato) {
    throw new ErroreDropbox("L'accesso non è partito da questa pagina. Premi di nuovo «Accedi a Dropbox».");
  }
  if (parametri.has("error")) {
    throw new ErroreDropbox(parametri.get("error") === "access_denied"
      ? "Accesso annullato." : "Dropbox ha rifiutato l'accesso: " + parametri.get("error"));
  }
  const dati = await chiediGettone({
    grant_type: "authorization_code",
    code: parametri.get("code"),
    code_verifier: verifica.verificatore,
    redirect_uri: indirizzoRitorno(),
  });
  localStorage.setItem(MEMORIA_ACCESSO, JSON.stringify({
    chiave: CHIAVE_APP, rinnovo: dati.refresh_token, permessi: String(dati.scope ?? PERMESSI.join(" ")).split(" "),
  }));
  return true;
}

async function invia(url, opzioni) {
  try {
    return await fetch(url, { cache: "no-store", ...opzioni });
  } catch {
    throw new ErroreDropbox("Dropbox non risponde: controlla la connessione a Internet.", "offline");
  }
}

async function chiediGettone(campi) {
  const risposta = await invia(URL_GETTONE, {
    method: "POST",
    body: new URLSearchParams({ client_id: CHIAVE_APP, ...campi }),
  });
  const dati = await risposta.json().catch(() => ({}));
  if (!risposta.ok) {
    if (dati.error === "invalid_grant") {
      dimentica();
      throw new ErroreDropbox("L'accesso è scaduto o è stato revocato: accedi di nuovo.", "accesso");
    }
    throw new ErroreDropbox(`Accesso non riuscito (${risposta.status}): ${dati.error_description || dati.error || "?"}`);
  }
  gettone = dati.access_token;
  scadenza = Date.now() + (dati.expires_in - 60) * 1000;   // un minuto di margine
  return dati;
}

/** Una richiesta autorizzata; se il gettone non vale più lo rinnova e riprova una volta sola. */
async function chiama(url, intestazioni, corpo, riprova = true) {
  if (!gettone || Date.now() >= scadenza) {
    const accesso = leggiAccesso();
    if (!accesso) throw new ErroreDropbox("Devi prima accedere a Dropbox.", "accesso");
    await chiediGettone({ grant_type: "refresh_token", refresh_token: accesso.rinnovo });
  }
  const risposta = await invia(url, {
    method: "POST", headers: { Authorization: "Bearer " + gettone, ...intestazioni }, body: corpo,
  });
  if (risposta.ok) return risposta;
  const testo = await risposta.text();
  if (testo.includes("missing_scope")) {
    throw new ErroreDropbox("Manca un permesso di Dropbox. Attivalo nella scheda Permissions della console di "
      + "Dropbox, premi Submit, poi esci dall'app e accedi di nuovo.");
  }
  if (risposta.status === 401 && riprova) {
    gettone = null;
    return chiama(url, intestazioni, corpo, false);
  }
  if (risposta.status === 409 && testo.includes("not_found")) throw new ErroreDropbox("Il file non c'è.", "assente");
  if (testo.includes("insufficient_space")) throw new ErroreDropbox("Il Dropbox è pieno: libera spazio e riprova.");
  throw new ErroreDropbox(`Errore di Dropbox (${risposta.status}): ${testo.slice(0, 300)}`);
}

/** I file dei progetti nella cartella dell'app ({nome, id, rev, modificato}), i nomi delle proposte di SAL non ancora ricevute da
 *  ComputoPro e il segnalibro per attendere i cambiamenti. */
export async function elenca() {
  const json = { "Content-Type": "application/json" };
  let pagina = await (await chiama(URL_API + "files/list_folder", json, JSON.stringify({ path: "" }))).json();
  const voci = [...pagina.entries];
  while (pagina.has_more) {
    const corpo = JSON.stringify({ cursor: pagina.cursor });
    pagina = await (await chiama(URL_API + "files/list_folder/continue", json, corpo)).json();
    voci.push(...pagina.entries);
  }
  const file = voci
    .filter((v) => v[".tag"] === "file"
      && [ESTENSIONE, ESTENSIONE_COMPRESSA].some((e) => v.name.toLowerCase().endsWith(e)))
    .map((v) => ({ nome: v.name, id: v.id, rev: v.rev, modificato: v.server_modified }));
  const proposte = voci.filter((v) => v[".tag"] === "file" && v.name.endsWith(ESTENSIONE_PROPOSTA)).map((v) => v.name);
  return { file, proposte, cursore: pagina.cursor };
}

/** Aspetta che Dropbox segnali un cambiamento nella cartella. true: qualcosa è cambiato; false: tempo scaduto. */
export async function attendiCambi(cursore, secondi, segnale) {
  let risposta;
  try {
    risposta = await fetch(URL_AVVISI, {
      method: "POST", cache: "no-store", signal: segnale, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cursor: cursore, timeout: secondi }),
    });
  } catch (errore) {
    if (errore.name === "AbortError") return false;      // app in secondo piano: nessun problema
    throw new ErroreDropbox("Dropbox non risponde: controlla la connessione a Internet.", "offline");
  }
  if (risposta.status === 409) return true;              // il segnalibro non vale più: si rilegge tutto l'elenco
  if (!risposta.ok) throw new ErroreDropbox(`Errore di Dropbox (${risposta.status}).`);
  const esito = await risposta.json();
  if (esito.backoff) await new Promise((fatto) => setTimeout(fatto, esito.backoff * 1000));
  return esito.changes;
}

/** Nelle intestazioni i caratteri accentati non sono ammessi: si scrivono come \uXXXX. */
const perIntestazione = (dati) => JSON.stringify(dati)
  .replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

/** Scrive un file di testo nella cartella dell'app; se c'è già lo sostituisce. */
export async function carica(percorso, testo) {
  await chiama(URL_CONTENUTI + "files/upload", {
    "Content-Type": "application/octet-stream", "Dropbox-API-Arg": perIntestazione({ path: percorso, mode: "overwrite", mute: true }),
  }, new TextEncoder().encode(testo));
}

/** Una proposta di SAL già ricevuta da ComputoPro, con il suo esito; null se non c'è ancora o non è leggibile. */
export async function leggiProposta(percorso) {
  try {
    return await leggiFile(percorso);
  } catch (errore) {
    if (errore.tipo === "assente" || errore instanceof SyntaxError) return null;
    throw errore;
  }
}

/** Legge un file (identificativo o percorso) e lo restituisce già interpretato come JSON. */
export async function leggiFile(id) {
  const risposta = await chiama(URL_CONTENUTI + "files/download", { "Dropbox-API-Arg": perIntestazione({ path: id }) });
  let byte;
  try {
    byte = new Uint8Array(await risposta.arrayBuffer());
  } catch {
    throw new ErroreDropbox("La connessione si è interrotta durante la lettura.", "offline");
  }
  return decifra(byte);
}

/** Dai byte del file (anche compresso) al suo contenuto. Lancia SyntaxError se non è un JSON leggibile. */
export async function decifra(byte) {
  try {
    // i file compressi si riconoscono dai primi due byte (gzip): li apre il browser stesso
    const compresso = byte[0] === 0x1f && byte[1] === 0x8b;
    const testo = compresso
      ? await new Response(new Blob([byte]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
      : new TextDecoder().decode(byte);
    return JSON.parse(testo);
  } catch {
    throw new SyntaxError("Il file non è un JSON leggibile.");
  }
}

/** Esce: revoca l'accesso su Dropbox (se c'è rete) e lo cancella dal telefono. */
export async function esci() {
  try {
    await chiama(URL_API + "auth/token/revoke", {});
  } catch { /* senza rete si cancella comunque l'accesso dal telefono */ }
  dimentica();
}
