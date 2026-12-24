// Impostazioni dell'app per telefono: un solo posto per cambiarle.

// La "App key" della console di Dropbox, tra le virgolette. Non è un segreto: può stare in un sito pubblico.
// ATTENZIONE: la "App secret" invece NON va mai scritta qui (e non serve).
export const CHIAVE_APP = "wjf5m1r1xx1xf3c";

// Permessi richiesti: solo lettura, e solo nella cartella dell'app.
export const PERMESSI = ["files.metadata.read", "files.content.read"];

// Vengono mostrati solo i file che finiscono così.
export const ESTENSIONE = ".mobile.json";

export const VERSIONE_APP = "0.1 (prova)";
