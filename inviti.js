// Gli inviti: una chiave di Dropbox che apre SOLO la cartella dell'app, da dare a chi non ha l'account di chi pubblica i progetti.
// La chiave sta nel link dopo «#»: il telefono non manda mai quella parte al sito. Chi ha il link può entrare: si può revocare.
import * as dropbox from "./dropbox.js";
import { h, icona, svg } from "./elementi.js";
import { quando } from "./formato.js";
import { creaQr } from "./qr.js";

const SEGNO = "#invito=";
const MARGINE = 4;                                    // moduli bianchi intorno al QR: senza, i telefoni non lo riconoscono

const inBase = (testo) => btoa(String.fromCharCode(...new TextEncoder().encode(testo))).replace(/\+/g, "-").replace(/\//g, "_")
  .replace(/=+$/, "");
const daBase = (testo) => new TextDecoder().decode(Uint8Array.from(atob(testo.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

/** Il link di un invito: versione, permesso di inviare il SAL, nome e chiave. */
export const linkInvito = (i) => `${dropbox.indirizzoRitorno()}${SEGNO}1.${i.invia ? 1 : 0}.${inBase(i.nome)}.${encodeURIComponent(i.rinnovo)}`;

/** L'invito contenuto nell'indirizzo ({nome, invia, rinnovo}); null se non c'è, `rotto` se il link è incompleto. */
export function leggiInvito(pezzo) {
  if (!pezzo.startsWith(SEGNO)) return null;
  const [versione, invia, nome, ...chiave] = pezzo.slice(SEGNO.length).split(".");
  try {
    const rinnovo = decodeURIComponent(chiave.join("."));
    if (versione !== "1" || !["0", "1"].includes(invia) || rinnovo.length < 20) return { rotto: true };
    return { nome: daBase(nome), invia: invia === "1", rinnovo };
  } catch {
    return { rotto: true };
  }
}

function disegnoQr(testo) {
  const m = creaQr(testo), lato = m.length + 2 * MARGINE;
  const tratti = m.flatMap((riga, r) => riga.map((scuro, c) => (scuro ? `M${c + MARGINE} ${r + MARGINE}h1v1h-1z` : ""))).join("");
  return svg("svg", { class: "qr", viewBox: `0 0 ${lato} ${lato}`, role: "img", "aria-label": "QR code dell'invito", "shape-rendering": "crispEdges" },
    svg("rect", { width: lato, height: lato, fill: "#fff" }), svg("path", { d: tratti, fill: "#000" }));
}

const testa = (finestra, titolo) => h("div.testa", null, h("h2", null, titolo),
  h("button.tasto", { type: "button", "aria-label": "Chiudi", onclick: () => finestra.close() }, icona("chiudi")));
const cosaPuo = (i) => (i.invia ? "Vede i progetti e invia le quantità del SAL" : "Vede i progetti, non invia niente");

function apri(finestra, ...figli) {
  finestra.replaceChildren(...figli.flat().filter(Boolean));          // (null: un pezzo che in quel caso non serve)
  if (!finestra.open) finestra.showModal();
  finestra.scrollTop = 0;
}

/** Un invito da far inquadrare o da mandare. */
export function mostraInvito(finestra, invito) {
  const link = linkInvito(invito);
  const esito = h("p.nota", { role: "status" });
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(link);
      esito.textContent = "Link copiato.";
    } catch {
      esito.textContent = "Il telefono non permette di copiarlo: fai inquadrare il QR code.";
    }
  };
  const manda = async () => {
    try {
      await navigator.share({ title: "Invito a ComputoPro", text: "Apri questo link con Chrome per vedere i progetti:", url: link });
    } catch (errore) {
      if (errore.name !== "AbortError") await copia();
    }
  };
  apri(finestra, testa(finestra, `Invito per ${invito.nome}`),
    h("p", null, "Fai inquadrare questo codice con la fotocamera dell'altro telefono, oppure manda il link."),
    disegnoQr(link),
    navigator.share ? h("button.pieno", { type: "button", onclick: manda }, "Manda il link") : null,
    h(navigator.share ? "button.leggero" : "button.pieno", { type: "button", onclick: copia }, "Copia il link"), esito,
    h("p.nota", null, `${cosaPuo(invito)}. È una chiave: chi la riceve entra, quindi dalla solo a ${invito.nome}. Puoi revocarla quando vuoi.`),
    h("button.leggero", { type: "button", onclick: () => gestisciInviti(finestra) }, "Tutti gli inviti"));
}

/** L'elenco degli inviti e il modulo per farne uno nuovo. */
export function gestisciInviti(finestra, messaggio = "") {
  const errore = h("p.testo-errore", { role: "alert" }, messaggio);
  const nome = h("input", { id: "nome-invito", type: "text", maxlength: 40, autocomplete: "off" });
  const invia = h("input", { id: "invia-invito", type: "checkbox", checked: true });
  const crea = async (e) => {
    e.preventDefault();
    if (!nome.value.trim()) {
      errore.textContent = "Scrivi il nome della persona.";
      nome.focus();
      return;
    }
    try {
      await dropbox.accedi({ nome: nome.value.trim(), invia: invia.checked });
    } catch (x) {
      errore.textContent = "Non riesco a creare l'invito: " + x.message;
    }
  };
  const revoca = async (i) => {
    if (!confirm(`Revoco l'invito di ${i.nome}? Il suo telefono non riceverà più aggiornamenti. La copia dei progetti che ha già scaricato `
      + "resta sul suo telefono finché non la cancella.")) return;
    try {
      await dropbox.revocaInvito(i.id);
      gestisciInviti(finestra);
    } catch (x) {
      gestisciInviti(finestra, "Invito non revocato: " + x.message);
    }
  };
  const fatti = dropbox.inviti();
  apri(finestra, testa(finestra, "Inviti"),
    h("form.modulo", { onsubmit: crea, novalidate: true },
      h("p", null, "Chi inviti vede tutti i progetti che pubblichi per il telefono, sempre aggiornati, senza il tuo account. Il resto del tuo "
        + "Dropbox non si vede."),
      h("label", null, "Nome della persona", nome),
      h("label.spunta", null, invia, h("span", null, "Può inviare le quantità del SAL")), errore,
      h("button.pieno", { type: "submit" }, "Crea l'invito"),
      h("p.nota", null, "Si apre Dropbox per la conferma: usa l'account con cui pubblichi i progetti.")),
    fatti.length ? h("h3.titoletto", null, "Già fatti") : null,
    fatti.map((i) => h("section.riquadro.invito", null, h("strong", null, i.nome), h("p.nota", null, `${cosaPuo(i)} · creato ${quando(i.creato)}`),
      h("button.leggero", { type: "button", onclick: () => mostraInvito(finestra, i) }, "Mostra il codice"),
      h("button.leggero.pericolo", { type: "button", onclick: () => revoca(i) }, "Revoca"))));
}

/** Sul telefono di chi riceve: spiega che cosa succede e chiede conferma. `accetta()` si chiama dopo il collegamento. */
export function riceviInvito(finestra, invito, accetta) {
  if (invito.rotto) {
    apri(finestra, testa(finestra, "Invito"), h("p.testo-errore", { role: "alert" }, "Il link dell'invito è incompleto. Chiedi di rimandartelo, "
      + "oppure inquadra il QR code."));
    return;
  }
  const altro = dropbox.collegato();
  apri(finestra, testa(finestra, "Hai ricevuto un invito"),
    h("p", null, "Collegando questo telefono vedi i progetti di chi ti ha invitato, sempre aggiornati. Non ti serve un account."),
    h("p", null, invito.invia ? "Puoi anche inviare le quantità del SAL." : "Puoi solo consultare."),
    altro ? h("p.testo-errore", null, "Questo telefono è già collegato a Dropbox: l'invito prende il posto di quel collegamento. "
      + "Se i progetti sono i tuoi, premi «Non ora».") : null,
    h("button.pieno", { type: "button", onclick: () => {
      dropbox.usaInvito(invito);
      finestra.close();
      accetta(invito);
    } }, "Collega questo telefono"),
    h("button.leggero", { type: "button", onclick: () => finestra.close() }, "Non ora"));
}
