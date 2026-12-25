// La copia dei progetti sul telefono (IndexedDB): serve ad aprire l'app senza rete, con gli ultimi dati ricevuti.

const FILE = "file";       // un elemento per file di Dropbox: {nome, rev, modificato, stato, motivo, contenuto}
const STATO = "stato";     // informazioni varie, per esempio l'ora dell'ultimo controllo

function promessa(richiesta) {
  return new Promise((fatto, errore) => {
    richiesta.onsuccess = () => fatto(richiesta.result);
    richiesta.onerror = () => errore(richiesta.error);
  });
}

export class Archivio {
  constructor(nome = "computopro") {
    this.nome = nome;
    this.db = null;
  }

  async apri() {
    if (this.db) return this.db;
    const richiesta = indexedDB.open(this.nome, 1);
    richiesta.onupgradeneeded = () => {
      richiesta.result.createObjectStore(FILE, { keyPath: "nome" });
      richiesta.result.createObjectStore(STATO);
    };
    this.db = await promessa(richiesta);
    this.db.onversionchange = () => this.chiudi();       // un'altra scheda vuole cancellarlo o aggiornarlo
    return this.db;
  }

  async deposito(nome, modo = "readonly") {
    return (await this.apri()).transaction(nome, modo).objectStore(nome);
  }

  async tutti() {
    return promessa((await this.deposito(FILE)).getAll());
  }

  async metti(elemento) {
    return promessa((await this.deposito(FILE, "readwrite")).put(elemento));
  }

  async togli(nome) {
    return promessa((await this.deposito(FILE, "readwrite")).delete(nome));
  }

  async leggi(chiave) {
    return promessa((await this.deposito(STATO)).get(chiave));
  }

  async scrivi(chiave, valore) {
    return promessa((await this.deposito(STATO, "readwrite")).put(valore, chiave));
  }

  async svuota() {
    await promessa((await this.deposito(FILE, "readwrite")).clear());
    await promessa((await this.deposito(STATO, "readwrite")).clear());
  }

  chiudi() {
    this.db?.close();
    this.db = null;
  }
}

const FOTO = "foto";       // un elemento per foto: identificativo -> JPEG in base64

/** Le foto delle quantità non ancora arrivate a ComputoPro. Stanno in un archivio a parte e, con l'app aperta, anche in memoria:
 *  così si disegnano e si spediscono senza attese. */
export class ArchivioFoto {
  constructor(nome = "computopro-foto") {
    this.nome = nome;
    this.db = null;
    this.tutte = new Map();
  }

  /** Legge le foto conservate, togliendo quelle che nessuna bozza usa più. */
  async carica(usate) {
    const richiesta = indexedDB.open(this.nome, 1);
    richiesta.onupgradeneeded = () => richiesta.result.createObjectStore(FOTO);
    this.db = await promessa(richiesta);
    this.db.onversionchange = () => this.chiudi();
    const deposito = this.db.transaction(FOTO).objectStore(FOTO);
    const [chiavi, dati] = await Promise.all([promessa(deposito.getAllKeys()), promessa(deposito.getAll())]);
    chiavi.forEach((k, i) => this.tutte.set(k, dati[i]));
    await this.togli(chiavi.filter((k) => !usate.has(k)));
  }

  leggi(id) {
    return this.tutte.get(id) ?? null;
  }

  async metti(id, dati) {
    if (!this.db) throw new Error("L'archivio delle foto non è disponibile.");
    await promessa(this.db.transaction(FOTO, "readwrite").objectStore(FOTO).put(dati, id));
    this.tutte.set(id, dati);
  }

  async togli(ids) {
    for (const id of ids) {
      this.tutte.delete(id);
      if (this.db) await promessa(this.db.transaction(FOTO, "readwrite").objectStore(FOTO).delete(id));
    }
  }

  chiudi() {
    this.db?.close();
    this.db = null;
  }
}
