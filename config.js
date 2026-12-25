// Impostazioni dell'app per telefono: un solo posto per cambiarle. (I colori stanno all'inizio di stile.css.)

// La "App key" della console di Dropbox, tra le virgolette. Non è un segreto: può stare in un sito pubblico.
// ATTENZIONE: la "App secret" invece NON va mai scritta qui (e non serve).
export const CHIAVE_APP = "wjf5m1r1xx1xf3c";

// Permessi richiesti, solo nella cartella dell'app: lettura dei progetti e scrittura delle quantità del SAL da inviare.
export const PERMESSO_INVIO = "files.content.write";
export const PERMESSI = ["files.metadata.read", "files.content.read", PERMESSO_INVIO];

// Vengono letti solo i file che finiscono così (i progetti molto grandi arrivano compressi con gzip).
export const ESTENSIONE = ".mobile.json";
export const ESTENSIONE_COMPRESSA = ".mobile.json.gz";
// «Apri un file»: oltre questi byte non è di certo un progetto.
export const LIMITE_FILE = 80 * 1024 * 1024;
// Le quantità del SAL inviate dal telefono e la cartella in cui ComputoPro le mette dopo averle ricevute (proposte_sal.py).
export const ESTENSIONE_PROPOSTA = ".sal.json";
// Le stesse quantità quando si condividono come file: Chrome su Android non lascia condividere i .json, i .txt sì.
export const ESTENSIONE_CONDIVISA = ".sal.txt";
export const CARTELLA_RICEVUTI = "SAL ricevuti";
// Le foto di cantiere si rimpiccioliscono prima di conservarle: partono in fretta e non contengono la posizione del telefono.
export const LATO_FOTO = 1600;
export const QUALITA_FOTO = 0.8;
export const FOTO_PER_SAL = 40;           // ComputoPro ne accetta 100 (proposte_sal.py)

// Dove si segnala chi sta guardando un progetto (presenza.js). Vuoto: funzione spenta. Si imposta con strumenti/collega_accessi.py.
export const INDIRIZZO_ACCESSI = "https://computopro-accessi-default-rtdb.europe-west1.firebasedatabase.app";

// Se cambi un file dell'app aumenta questo numero QUI e in sw.js: i telefoni si accorgono così della versione nuova.
export const VERSIONE_APP = "1.7";
// La versione più recente del file dei progetti (vedi SCHEMA_MOBILE.md) che questa app sa leggere.
export const SCHEMA_CONOSCIUTO = 1;

// Aggiornamento con l'app aperta: Dropbox avvisa da solo quando un file cambia.
export const ATTESA_AVVISO_S = 60;        // quanto dura ogni attesa dell'avviso (Dropbox accetta da 30 a 480 secondi)
export const ATTESA_ESITO_MS = 10000;     // l'esito di un SAL inviato può arrivare poco dopo: si riguarda
export const PAUSA_RIPROVA_MS = 15000;    // dopo un problema di rete si riprova dopo questo tempo
