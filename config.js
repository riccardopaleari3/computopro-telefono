// Impostazioni dell'app per telefono: un solo posto per cambiarle. (I colori stanno all'inizio di stile.css.)

// La "App key" della console di Dropbox, tra le virgolette. Non è un segreto: può stare in un sito pubblico.
// ATTENZIONE: la "App secret" invece NON va mai scritta qui (e non serve).
export const CHIAVE_APP = "wjf5m1r1xx1xf3c";

// Permessi richiesti: solo lettura, e solo nella cartella dell'app.
export const PERMESSI = ["files.metadata.read", "files.content.read"];

// Vengono letti solo i file che finiscono così (i progetti molto grandi arrivano compressi con gzip).
export const ESTENSIONE = ".mobile.json";
export const ESTENSIONE_COMPRESSA = ".mobile.json.gz";

// Se cambi un file dell'app aumenta questo numero QUI e in sw.js: i telefoni si accorgono così della versione nuova.
export const VERSIONE_APP = "1.0";
// La versione più recente del file dei progetti (vedi SCHEMA_MOBILE.md) che questa app sa leggere.
export const SCHEMA_CONOSCIUTO = 1;

// Aggiornamento con l'app aperta: Dropbox avvisa da solo quando un file cambia.
export const ATTESA_AVVISO_S = 60;        // quanto dura ogni attesa dell'avviso (Dropbox accetta da 30 a 480 secondi)
export const PAUSA_RIPROVA_MS = 15000;    // dopo un problema di rete si riprova dopo questo tempo
