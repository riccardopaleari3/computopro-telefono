// La schermata SAL: gli stati di avanzamento calcolati da ComputoPro e l'inserimento delle quantità dal telefono.
// (Il contesto e ciò che si restituisce sono spiegati all'inizio di viste.js; le bozze stanno in proposte.js.)
import { barra, codice, coppia, coppie, h, icona, pillola, punto, ricerca, riquadro, scelte, vuoto } from "./elementi.js";
import { contiene, data, euro, leggiNumero, numero, percento, quando, um, valore } from "./formato.js";
import { FOTO_PER_SAL, LATO_FOTO, QUALITA_FOTO } from "./config.js";
import { bersaglio, compilate, conBozza, finoA } from "./proposte.js";

const seDiverso = (x, riga) => (x ? riga : null);
const quantitaSal = (r, x) => (r.in_percentuale ? percento(x, 2) : `${numero(x)} ${um(r.um)}`);
const nFoto = (n) => (n === 1 ? "1 foto" : `${n} foto`);
const nVoci = (n) => (n === 1 ? "1 voce" : `${n} voci`);

function totaliSal(t) {
  return coppie(
    coppia("Lavori eseguiti a tutto il SAL", euro(t.lavori)),
    seDiverso(t.ribasso, coppia(`Ribasso (${numero(t.ribasso_perc)}%)`, "-" + euro(t.ribasso))),
    seDiverso(t.sicurezza, coppia("Sicurezza", euro(t.sicurezza))),
    coppia("Totale", euro(t.totale_lavori), true),
    seDiverso(t.ritenuta, coppia(`Ritenuta a garanzia (${numero(t.ritenuta_perc)}%)`, "-" + euro(t.ritenuta))),
    seDiverso(t.ritenuta, coppia("Totale netto", euro(t.netto))),
    seDiverso(t.precedenti, coppia("SAL precedenti", "-" + euro(t.precedenti))),
    coppia("Importo di questo SAL", euro(t.importo), true),
    coppia(`IVA (${numero(t.iva_perc)}%)`, euro(t.iva)),
    coppia("Da liquidare", euro(t.da_liquidare), true, "finale"));
}

function barraSal(r) {
  const prima = r.contratto ? (r.precedente / r.contratto) * 100 : 0;
  return barra([[prima, "prima"], [r.avanzamento - prima, r.oltre ? "oltre" : ""]], `Avanzamento ${percento(r.avanzamento)}`);
}

function schedaSalVoce(r, href, attiva) {
  return h("a.voce-sal", { href, "aria-current": attiva ? "true" : null },
    h("p.voce-codice", null, codice(r.codice), r.tipo === "corpo" ? pillola("a corpo") : null, r.scritta ? pillola("dal telefono", "avviso") : null,
      r.annotata?.nota.trim() || r.nota ? pillola("nota") : null,
      r.annotata?.foto.length || r.n_foto ? pillola(nFoto((r.annotata?.foto.length ?? 0) + (r.n_foto ?? 0))) : null,
      r.oltre ? pillola("oltre il contratto", "errore") : null, r.errore ? pillola("errore", "errore") : null),
    h("p.voce-testo", null, r.descrizione),
    h("p.nota", null, `Contratto ${quantitaSal(r, r.contratto)}`
      + (r.precedente ? ` · SAL precedenti ${quantitaSal(r, r.precedente)}` : "")),
    h("div.sal-riga", null, barraSal(r), h("strong", null, r.questo ? "+" + quantitaSal(r, r.questo) : percento(r.avanzamento))));
}

/** La nota e le foto già arrivate a ComputoPro: le foto si guardano sul PC. */
function giaSulPc(r) {
  return !r.nota && !r.n_foto ? null : riquadro("Dal cantiere", r.nota ? h("p.descrizione", null, r.nota) : null,
    r.n_foto ? h("p.nota", null, `${nFoto(r.n_foto)} su ComputoPro`) : null);
}

function dettaglioSalVoce(r, numeroSal) {
  return [h("section.riquadro", null,
    h("p.voce-codice", null, codice(r.codice), r.tipo === "corpo" ? pillola("a corpo") : null),
    h("p.descrizione", null, r.descrizione), barraSal(r),
    h("p.nota", null, `${percento(r.avanzamento)} del contratto`),
    r.errore ? h("p.testo-errore", null, r.errore) : null),
  giaSulPc(r),
  riquadro("Quantità", coppie(coppia("Contratto", quantitaSal(r, r.contratto)),
    coppia("SAL precedenti", quantitaSal(r, r.precedente)), coppia(`SAL ${numeroSal}`, quantitaSal(r, r.questo), true),
    coppia("Eseguito in tutto", quantitaSal(r, r.cumulata)), coppia("Residuo", quantitaSal(r, r.residua)))),
  riquadro("Importi", coppie(coppia("Prezzo", euro(r.prezzo)), coppia("Contratto", euro(r.importo_contratto)),
    coppia("SAL precedenti", euro(r.importo_prec)), coppia(`SAL ${numeroSal}`, euro(r.importo_sal), true),
    coppia("Eseguito in tutto", euro(r.importo_cum))))];
}

// ================================================================= a che punto è l'invio ===
function statoInvio(b) {
  if (b.stato === "coda") return ["coda", "In partenza: si invia da solo appena c'è rete."];
  if (b.stato === "condivisa") {
    return ["condivisa", `File creato ${quando(b.inviata)}. Deve arrivare a chi usa ComputoPro: salvalo nella cartella condivisa `
      + "oppure mandaglielo. Quando le quantità sono nel SAL, la conferma compare riaprendo il progetto aggiornato."];
  }
  if (b.stato === "inviata") return ["inviata", `Inviato ${quando(b.inviata)}. In attesa che ComputoPro lo riceva.`];
  if (b.inOnda) return ["bozza", "Hai cambiato delle quantità dopo l'invio: invia di nuovo."];
  return ["bozza", "Non ancora inviato."];
}

function avvisoEsito({ d, proposte }, b) {
  if (!b?.esito) return null;
  const bene = b.esito.stato === "accettata";
  return h("section.riquadro.esito" + (bene ? ".accettata" : ".rifiutata"), { role: "status" },
    h("h2", null, `SAL ${b.esito.numero}: quantità ${bene ? "accettate" : "rifiutate"}`),
    h("p", null, bene ? `Applicate su ComputoPro ${quando(b.esito.quando)}. Nel SAL vedi quelle definitive: sul PC possono essere state corrette.`
      : `Non applicate su ComputoPro${b.esito.motivo ? `: ${b.esito.motivo}` : ""}. Puoi correggerle e inviarle di nuovo.`),
    h("button.leggero", { type: "button", onclick: () => proposte.chiudiEsito(d) }, "Ho capito"));
}

/** In cima alla scheda SAL: riprende la bozza oppure ne comincia una. */
function invitoInserimento(ctx, b) {
  const { d, base } = ctx;
  if (!d.sorgente.id || !d.voci.length && !d.sal.elenco.length) return null;
  const t = bersaglio(d), n = compilate(b).length;
  const testo = n ? `Continua il SAL ${b.numero}` : t.nuovo ? `Nuovo SAL ${t.numero}` : `Inserisci quantità nel SAL ${t.numero}`;
  return h("section.riquadro.inserimento", null,
    n ? h("p", null, h("strong", null, nVoci(n) + " dal telefono. "), statoInvio(b)[1]) : null,
    h("a.pulsante", { href: `${base}/sal/inserisci` }, icona("scrivi"), testo));
}

// =========================================================================== inserimento ===
function campoQuantita(ctx, r0, dopo) {
  const { d, memoria, proposte, nomeSal } = ctx;
  const m = memoria.sal;
  const r = () => conBozza(r0, proposte.di(d));
  if (m.scritto?.voce !== r0.voce) {                          // il testo com'è stato scritto («12,» mentre si digita)
    m.scritto = { voce: r0.voce, testo: r().questo || r().scritta || r0.inserita ? valore(r().questo) : "" };
  }
  const unita = r0.in_percentuale ? "%" : um(r0.um);
  const anteprima = h("div");
  const errore = h("p.testo-errore", { id: "errore-quantita", role: "alert" });
  const aggiorna = () => {
    const x = r();
    anteprima.replaceChildren(barraSal(x), coppie(
      coppia("Contratto", quantitaSal(x, x.contratto)), seDiverso(x.precedente, coppia("SAL precedenti", quantitaSal(x, x.precedente))),
      coppia("Eseguito in tutto", `${quantitaSal(x, x.cumulata)}${x.in_percentuale ? "" : ` · ${percento(x.avanzamento)}`}`, true),
      coppia("Residuo", quantitaSal(x, x.residua))),
    ...(x.oltre ? [h("p.testo-errore", null, "Supera la quantità del contratto: puoi inviarla lo stesso, ComputoPro la segnala.")] : []));
  };
  const scrivi = (q) => {
    errore.textContent = proposte.scrivi(d, nomeSal, r0, q) ? "" : "Il telefono non riesce a conservare la bozza: libera un po' di spazio.";
    aggiorna();
    dopo();
  };
  const campo = h("input", {
    id: "quantita", type: "text", inputmode: "decimal", autocomplete: "off", enterkeyhint: "done", value: m.scritto.testo, placeholder: "0",
    "aria-describedby": "errore-quantita",
    oninput: () => {
      m.scritto.testo = campo.value;
      const q = campo.value.trim() ? leggiNumero(campo.value) : null;
      if (campo.value.trim() && (q === null || q < 0 || r0.in_percentuale && q > 100)) {
        errore.textContent = r0.in_percentuale ? "Scrivi una percentuale da 0 a 100." : "Scrivi un numero, per esempio 12,50.";
        return;
      }
      scrivi(q);
    },
    onkeydown: (e) => { if (e.key === "Enter") campo.blur(); },
  });
  const porta = (q) => {
    campo.value = m.scritto.testo = q === null ? "" : valore(q);
    scrivi(q);
  };
  aggiorna();
  return [
    h("label.quantita", null, h("span", null, r0.in_percentuale ? "Percentuale eseguita in questo SAL" : "Quantità eseguita in questo SAL"),
      h("span.campo", null, campo, h("span", null, unita))),
    errore,
    h("p.nota", null, "Oppure porta la voce, in tutto, a:"),
    h("div.rapidi", { role: "group", "aria-label": "Avanzamento totale" }, [25, 50, 75, 100].map((n) => {
      const q = finoA(r0, n);
      return h("button.scelta", { type: "button", disabled: q === null, onclick: () => porta(q) }, n + "%");
    }), h("button.scelta", { type: "button", onclick: () => porta(null) }, "Togli")),
    anteprima];
}

// ======================================================================== note e foto ===
/** La foto rimpicciolita, in base64. Ridisegnandola si perdono i dati nascosti, compresa la posizione. */
async function riduci(file) {
  const immagine = await createImageBitmap(file);
  const scala = Math.min(1, LATO_FOTO / Math.max(immagine.width, immagine.height));
  const tela = h("canvas", { width: Math.round(immagine.width * scala), height: Math.round(immagine.height * scala) });
  tela.getContext("2d").drawImage(immagine, 0, 0, tela.width, tela.height);
  immagine.close();
  return tela.toDataURL("image/jpeg", QUALITA_FOTO).split(",")[1];
}

function noteEFoto(ctx, r0, dopo) {
  const { d, proposte, nomeSal, ridisegna } = ctx;
  const x = proposte.di(d)?.cantiere?.[r0.voce] ?? { nota: "", foto: [] };
  const errore = h("p.testo-errore", { role: "alert" });
  const nota = h("textarea", { id: "nota-voce", rows: 2, maxlength: 1000, placeholder: "Per esempio: spostato il pozzetto di 2 m",
    oninput: () => {
      errore.textContent = proposte.scriviCantiere(d, nomeSal, r0.voce, { nota: nota.value }) ? ""
        : "Il telefono non riesce a conservare la nota: libera un po' di spazio.";
      dopo();
    } }, x.nota);
  const scegli = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, "aria-label": "Scegli le foto",
    onchange: async () => {
      const file = [...scegli.files];
      tasto.disabled = true;
      tasto.lastChild.textContent = "Preparo le foto…";
      let problema = "";
      for (const f of file) {
        if (proposte.quanteFoto(d) >= FOTO_PER_SAL) {
          problema = `Al massimo ${FOTO_PER_SAL} foto per volta: invia queste, poi aggiungi le altre.`;
          break;
        }
        try {
          await proposte.aggiungiFoto(d, nomeSal, r0.voce, await riduci(f));
        } catch {
          problema = `Non riesco ad aggiungere «${f.name}»: forse il telefono è pieno, oppure non è una foto.`;
        }
      }
      navigator.storage?.persist?.();
      ridisegna();
      if (problema) alert(problema);
    } });
  const tasto = h("button.leggero", { type: "button", onclick: () => scegli.click() }, h("span", null, x.foto.length ? "Aggiungi altre foto" : "Aggiungi foto"));
  return h("section.riquadro.modulo", null, h("h2", null, "Note e foto"),
    r0.nota || r0.n_foto ? h("p.nota", null, `Già su ComputoPro: ${[r0.nota, r0.n_foto ? nFoto(r0.n_foto) : ""].filter(Boolean).join(" · ")}`) : null,
    h("label", null, "Nota su questa voce (facoltativa)", nota), errore,
    x.foto.length ? h("ul.foto", null, x.foto.map((f, i) => h("li", null,
      h("img", { src: `data:image/jpeg;base64,${proposte.foto.leggi(f.id) ?? ""}`, alt: `Foto ${i + 1}` }),
      h("button.togli-foto", { type: "button", "aria-label": `Togli la foto ${i + 1}`, onclick: () => {
        if (confirm("Tolgo questa foto?")) proposte.togliFoto(d, nomeSal, r0.voce, f.id);
      } }, icona("chiudi"))))) : null,
    scegli, tasto);
}

function pannelloInvio(ctx, t, voci, b) {
  const { d, base, proposte, app, nomeSal, daFile } = ctx;
  const scritte = voci.map((r) => conBozza(r, b)).filter((r) => r.scritta || r.annotata);
  const perse = compilate(b).length - scritte.length;
  const [stato, testoStato] = b ? statoInvio(b) : ["bozza", ""];
  const problema = h("p.testo-errore", { role: "alert" }, b?.problema);
  if (!scritte.length) {
    return [vuoto(perse > 0 ? "Le voci che avevi compilato non sono più nel contratto di questo SAL."
      : "Tocca una voce e scrivi quanto è stato eseguito. Poi da qui invii tutto a ComputoPro.")];
  }
  const nome = h("input", { id: "nome", type: "text", autocomplete: "name", maxlength: 60, value: proposte.nome(),
    oninput: () => proposte.ricordaNome(nome.value) });
  const modifica = (cambi) => {
    proposte.modifica(d, nomeSal, cambi);
    if (stato !== "bozza") ctx.ridisegna();                   // era già inviato: ora va inviato di nuovo
  };
  const nota = h("textarea", { id: "nota", rows: 2, maxlength: 500,
    oninput: () => modifica({ nota: nota.value }) }, b.nota);
  const giorno = h("input", { id: "data", type: "date", value: b.data, min: t.prima, required: true,
    onchange: () => { if (giorno.value) modifica({ data: giorno.value }); } });
  const completo = () => {
    problema.textContent = "";
    if (!nome.value.trim()) {
      problema.textContent = "Scrivi il tuo nome: su ComputoPro si vede chi ha inviato.";
      nome.focus();
      return false;
    }
    if (t.nuovo && (!giorno.value || t.prima && giorno.value < t.prima)) {
      problema.textContent = t.prima ? `La data non può venire prima di quella del SAL precedente (${data(t.prima)}).` : "Scegli la data del SAL.";
      giorno.focus();
      return false;
    }
    return true;
  };
  const invia = () => { if (completo()) proposte.invia(d, nome.value); };
  const manda = async (scarica) => {
    if (!completo()) return;
    const f = proposte.prepara(d, nome.value);
    if (await app.mandaFile(f.nome, f.testo, scarica)) f.fatto();
  };
  const pronto = stato === "bozza" || stato === "condivisa";
  // da un file: niente Dropbox, le quantità escono come un altro file
  const tasti = daFile ? [
    app.puoCondividere() ? h("button.pieno", { type: "button", onclick: () => manda(false) }, "Condividi il file") : null,
    h(app.puoCondividere() ? "button.leggero" : "button.pieno", { type: "button", onclick: () => manda(true) }, "Scarica il file")]
    : app.puoInviare() ? h("button.pieno", { type: "button", disabled: !pronto, onclick: invia },
      pronto ? b.inOnda ? "Invia di nuovo" : "Invia" : stato === "coda" ? "In partenza…" : "Inviato")
      : app.ospite() ? h("p", null, "Il tuo invito permette solo di consultare. Per inviare le quantità chiedi un invito nuovo: quelle scritte restano qui.")
      : [h("p", null, "Per inviare serve un permesso in più di Dropbox: accedi di nuovo. Le quantità scritte restano qui."),
        h("button.pieno", { type: "button", onclick: app.accedi }, "Accedi a Dropbox")];
  return [
    riquadro(`SAL ${t.numero} · ${nVoci(scritte.length)}`,
      h("ul.incluse", null, scritte.map((r) => h("li", null, h("a", { href: `${base}/sal/inserisci/voce/${encodeURIComponent(r.voce)}` },
        h("p.voce-codice", null, codice(r.codice), r.oltre ? pillola("oltre il contratto", "errore") : null),
        h("p", null, r.descrizione),
        r.scritta ? h("div.conto", null, h("span", null, "In questo SAL"), h("strong", null, quantitaSal(r, r.questo))) : null,
        r.annotata ? h("p.nota", null, [r.annotata.nota.trim(), r.annotata.foto.length ? nFoto(r.annotata.foto.length) : ""].filter(Boolean).join(" · ")) : null)))),
      perse > 0 ? h("p.testo-errore", null, `${nVoci(perse)} non più nel contratto: non si inviano.`) : null,
      h("div.conto.totale", null, h("span", null, "Importo provvisorio di queste voci"),
        h("strong", null, euro(scritte.reduce((s, r) => s + (r.scritta ? r.importo_sal : 0), 0)))),
      h("p.nota", null, "Senza ribasso, sicurezza, ritenuta e IVA: l'importo del SAL lo calcola ComputoPro.")),
    h("section.riquadro.modulo", null,
      h("h2", null, daFile ? "Manda le quantità" : "Invia a ComputoPro"),
      h("p.stato-invio." + stato, { role: "status" }, testoStato),
      t.nuovo ? h("label", null, "Lavori eseguiti fino al", giorno) : null,
      h("label", null, "Il tuo nome", nome),
      h("label", null, "Nota (facoltativa)", nota),
      problema,
      tasti,
      h("button.leggero.pericolo", { type: "button", onclick: () => {
        if (confirm(b.inOnda || stato === "condivisa" ? "Elimino la bozza da questo telefono? Quello che hai già inviato resta da controllare su ComputoPro."
          : "Elimino tutte le quantità scritte su questo telefono?")) proposte.elimina(d);
      } }, "Elimina la bozza"))];
}

function vistaInserimento(ctx) {
  // indirizzi: sal/inserisci · sal/inserisci/voce/<id> · sal/inserisci/invio
  const { d, base, parti, memoria, ridisegna, proposte } = ctx;
  const t = bersaglio(d), b = proposte.di(d), qui = `${base}/sal/inserisci`;
  const f = memoria.sal;
  const n = () => compilate(proposte.di(d)).length;
  if (b && b.numero !== t.numero && (n() || b.inOnda)) {       // intanto sul PC quel SAL è stato emesso o eliminato
    return { titolo: `SAL ${b.numero}`, su: `${base}/sal`, dettaglio: null, elenco: [avvisoEsito(ctx, b), h("section.riquadro", null,
      h("h2", null, "Questa bozza non vale più"),
      h("p", null, `Riguardava il SAL ${b.numero}, ma su ComputoPro ora si compila il SAL ${t.numero}. Le quantità non si possono spostare `
        + "da sole: controlla sul PC, poi elimina la bozza e ricomincia."),
      h("button.leggero.pericolo", { type: "button", onclick: () => {
        if (confirm(`Elimino la bozza del SAL ${b.numero} da questo telefono?`)) proposte.elimina(d);
      } }, "Elimina la bozza"))] };
  }
  const i = parti[1] === "voce" ? t.voci.findIndex((r) => r.voce === parti[2]) : -1;
  const voce = t.voci[i];
  const categorie = new Map(d.categorie.map((c) => [c.codice, c]));
  const nomeCat = (c) => (c ? [c.codice, c.nome].filter(Boolean).join(" · ") : "Senza categoria");

  const lista = h("div.lista"), riepilogo = h("a.pulsante", { href: `${qui}/invio` });
  let visibili = [];
  const riempi = () => {
    const bozza = proposte.di(d);
    visibili = t.voci.map((r) => conBozza(r, bozza)).filter((r) => (!f.soloScritte || r.scritta || r.annotata) && (!f.testoInserisci
      || contiene(`${r.codice} ${r.descrizione} ${nomeCat(categorie.get(r.categoria))}`, f.testoInserisci)));
    let ultima;
    lista.replaceChildren(...visibili.flatMap((r) => {
      const titolo = r.categoria !== ultima ? h("h2.gruppo", null, punto(categorie.get(r.categoria)?.colore),
        h("span", null, nomeCat(categorie.get(r.categoria)))) : null;
      ultima = r.categoria;
      return [titolo, schedaSalVoce(r, `${qui}/voce/${encodeURIComponent(r.voce)}`, r.voce === voce?.voce)].filter(Boolean);
    }));
    if (!visibili.length) lista.append(vuoto(f.soloScritte && !f.testoInserisci ? "Non hai ancora scritto quantità." : "Nessuna voce trovata."));
    riepilogo.replaceChildren(icona("invia"), n() ? `Controlla e invia (${n()})` : "Controlla e invia");
    riepilogo.hidden = !n();
  };
  riempi();
  const scegli = (solo) => () => { f.soloScritte = solo; ridisegna(true); };
  const prossima = voce && visibili[visibili.findIndex((r) => r.voce === voce.voce) + 1];
  return {
    titolo: `SAL ${t.numero} · Inserimento`, stato: t.nuovo ? pillola("nuovo", "avviso") : null,
    titoloDettaglio: voce ? "Quantità" : parti[1] === "invio" ? "Controlla e invia" : null, su: `${base}/sal`,
    fissi: [ricerca(f.testoInserisci ?? "", "Cerca una voce", (testo) => { f.testoInserisci = testo; riempi(); }),
      scelte([{ testo: `Tutte ${t.voci.length}`, attiva: !f.soloScritte, scegli: scegli(false) },
        { testo: "Scritte da te", attiva: !!f.soloScritte, scegli: scegli(true) }], "Quali voci")],
    elenco: [avvisoEsito(ctx, b), riepilogo, lista], aperto: !!voce || parti[1] === "invio", indietro: qui,
    dettaglio: voce ? [
      h("section.riquadro", null, h("p.voce-codice", null, codice(voce.codice), voce.tipo === "corpo" ? pillola("a corpo") : null),
        h("p.descrizione", null, voce.descrizione), campoQuantita(ctx, voce, riempi)),
      noteEFoto(ctx, voce, riempi),
      h("div.azioni", null, h("a.pulsante.leggero", { href: qui }, "Fatto"),
        prossima ? h("a.pulsante", { href: `${qui}/voce/${encodeURIComponent(prossima.voce)}` }, "Voce successiva", icona("avanti")) : null)]
      : pannelloInvio(ctx, t, t.voci, b),
  };
}

// ================================================================================== SAL ===
export function vistaSal(ctx) {
  // indirizzi: sal · sal/<numero> · sal/<numero>/totali · sal/<numero>/voce/<id> · sal/inserisci…
  const { d, base, parti, memoria, ridisegna, proposte } = ctx;
  const f = memoria.sal ??= { testo: "", tutte: false };
  if (parti[0] === "inserisci" && d.sorgente.id) return vistaInserimento(ctx);
  const sal = d.sal.elenco, bozza = d.sorgente.id ? proposte.di(d) : null;
  if (!sal.length) {
    return { titolo: "SAL", dettaglio: null, elenco: [avvisoEsito(ctx, bozza), invitoInserimento(ctx, bozza),
      vuoto("Questo progetto non ha ancora stati di avanzamento lavori.")] };
  }
  const s = sal.find((x) => String(x.numero) === parti[0]) ?? sal[sal.length - 1];
  const qui = `${base}/sal/${s.numero}`;
  const voce = parti[1] === "voce" ? s.voci.find((r) => r.voce === parti[2]) : null;
  const lista = h("div.lista");
  const riempi = () => {
    const voci = s.voci.filter((r) => (f.tutte || r.cumulata || r.inserita)
      && (!f.testo || contiene(`${r.codice} ${r.descrizione}`, f.testo)));
    lista.replaceChildren(...voci.map((r) => schedaSalVoce(r, `${qui}/voce/${encodeURIComponent(r.voce)}`, r === voce)));
    if (!voci.length) lista.append(vuoto(f.testo ? "Nessuna voce trovata." : "Nessuna quantità inserita finora."));
  };
  riempi();
  const eseguite = s.voci.filter((r) => r.cumulata || r.inserita).length;
  const scegli = (tutte) => () => { f.tutte = tutte; ridisegna(true); };
  return {
    titolo: `SAL ${s.numero}`, stato: pillola(s.emesso ? "emesso" : "in corso", s.emesso ? "bene" : "avviso"),
    titoloDettaglio: voce ? `SAL ${s.numero} · Voce` : parti[1] === "totali" ? `SAL ${s.numero} · Totali` : null,
    fissi: [
      sal.length > 1 ? scelte([...sal].reverse().map((x) => ({
        testo: `SAL ${x.numero}`, attiva: x === s, scegli: () => { location.hash = `${base}/sal/${x.numero}`; },
      })), "Scegli il SAL") : null,
      ricerca(f.testo, "Cerca una voce", (testo) => { f.testo = testo; riempi(); }),
      scelte([{ testo: `Eseguite ${eseguite}`, attiva: !f.tutte, scegli: scegli(false) },
        { testo: `Tutte ${s.voci.length}`, attiva: f.tutte, scegli: scegli(true) }], "Quali voci"),
    ],
    elenco: [
      avvisoEsito(ctx, bozza), s === sal[sal.length - 1] ? invitoInserimento(ctx, bozza) : null,
      h("a.riquadro.tocca", { href: `${qui}/totali` },
        h("div.testa", null, h("h2", null, "Da liquidare"), h("strong.cifra-media", null, euro(s.totali.da_liquidare, 0))),
        barra([[s.totali.avanzamento]], `Avanzamento ${percento(s.totali.avanzamento)}`),
        h("p.nota", null, `${percento(s.totali.avanzamento)} dei lavori · ${data(s.data)}`)),
      s.avvisi.length ? h("ul.punti.riquadro.avvisi", null, s.avvisi.map((a) => h("li", null, a.testo ?? String(a)))) : null,
      s.computo_cambiato ? h("p.nota", null, "Dopo questo SAL il computo è cambiato: qui valgono le quantità del contratto.") : null,
      lista],
    aperto: !!voce || parti[1] === "totali", indietro: qui,
    dettaglio: voce ? dettaglioSalVoce(voce, s.numero) : [riquadro(`Totali del SAL ${s.numero}`, totaliSal(s.totali))],
  };
}
