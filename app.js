// Pagina di prova: accesso a Dropbox, elenco dei file e contenuto del file scelto.
import { CHIAVE_APP, ESTENSIONE, VERSIONE_APP } from "./config.js";
import * as dropbox from "./dropbox.js";

const el = (id) => document.getElementById(id);

function messaggio(testo, errore = false) {
  el("messaggio").textContent = testo;
  el("messaggio").classList.toggle("errore", errore);
  el("messaggio").hidden = !testo;
}

function aggiornaVista() {
  const pronta = CHIAVE_APP !== "";
  const dentro = pronta && dropbox.collegato();
  el("configura").hidden = pronta;
  el("accesso").hidden = !pronta || dentro;
  el("file").hidden = !dentro;
  el("esci").hidden = !dentro;
  if (!dentro) el("contenuto").hidden = true;
}

/** Esegue un'operazione mostrando l'attesa e, se va male, il motivo. */
async function esegui(attesa, operazione) {
  messaggio(attesa);
  document.querySelectorAll("button").forEach((b) => { b.disabled = true; });
  try {
    await operazione();
    messaggio("");
  } catch (errore) {
    messaggio(errore instanceof dropbox.ErroreDropbox ? errore.message : "Errore imprevisto: " + errore.message, true);
  } finally {
    document.querySelectorAll("button").forEach((b) => { b.disabled = false; });
    aggiornaVista();
  }
}

async function mostraElenco() {
  const file = await dropbox.elencaFile();
  el("vuoto").hidden = file.length > 0;
  el("elenco").replaceChildren(...file.map((f) => {
    const nome = document.createElement("strong");
    nome.textContent = f.name.slice(0, -ESTENSIONE.length);
    const data = document.createElement("span");
    data.textContent = new Date(f.server_modified).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" });
    const bottone = document.createElement("button");
    bottone.append(nome, data);
    bottone.addEventListener("click", () => esegui("Leggo il file…", () => mostraFile(f)));
    const riga = document.createElement("li");
    riga.append(bottone);
    return riga;
  }));
}

async function mostraFile(f) {
  const dati = await dropbox.leggiFile(f.id);
  el("titolo-file").textContent = f.name;
  el("json").textContent = JSON.stringify(dati, null, 2);
  el("contenuto").hidden = false;
  el("contenuto").scrollIntoView({ behavior: "smooth" });
}

el("versione").textContent = "Versione " + VERSIONE_APP;
el("ritorno").textContent = dropbox.indirizzoRitorno();
el("accedi").addEventListener("click", () => esegui("Apro Dropbox…", dropbox.accedi));
el("aggiorna").addEventListener("click", () => esegui("Aggiorno l'elenco…", mostraElenco));
el("esci").addEventListener("click", () => esegui("Esco…", dropbox.esci));

aggiornaVista();
if (CHIAVE_APP) {
  esegui("Un momento…", async () => {
    await dropbox.completaAccesso();
    if (dropbox.collegato()) await mostraElenco();
  });
}
