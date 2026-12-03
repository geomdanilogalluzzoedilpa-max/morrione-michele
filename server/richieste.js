// Richieste del questionario: ricezione pubblica e gestione nel pannello.
import { Errore, ORA, OGGI, aggiungiGiorni, aggiungiMesi, impronta, impostazioni, json, leggiConfig, leggiJson, scriviLog, testoPulito } from "./util.js";

const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,255}\.[A-Za-z]{2,}$/;
export const STATI = ["nuova", "in_valutazione", "contattata", "preventivo", "cliente", "chiusa", "persa"];
const MAX_AL_GIORNO = 100; // tetto contro lo spam
const MAX_ELENCO = 500;

export const AREE = ["Supporto operativo per l’edilizia", "Servizi digitali", "Altro o da definire"];
const CAPIRE = "Vorrei capire da dove iniziare";
// Bisogni scelti: ogni area ha le sue domande
export const BISOGNI = {
  "Supporto operativo per l’edilizia": ["Gestire i lavori e i cantieri ogni giorno", "Documenti e pratiche", "Contabilità dei lavori, computi e preventivi", "Disegno CAD, modelli 3D e render", CAPIRE],
  "Servizi digitali": ["Creare o aggiornare un sito web", "App o gestionale su misura", "Gestire appuntamenti o prenotazioni", "Organizzare ordini, scorte o consegne", "Seguire commesse o interventi", "Organizzare documenti e pratiche", "Collegare gli strumenti che uso già", "Automatizzare attività ripetitive", CAPIRE],
  "Altro o da definire": [CAPIRE]
};
const RISPOSTE = {
  utenti: ["Solo io", "Un gruppo di lavoro", "Più reparti, squadre o sedi", "Da definire"],
  strumenti: ["Carta o appunti", "Fogli di calcolo", "Email o chat", "Un gestionale o un’app", "Altro o da definire"],
  attivita: ["Impresa edile", "Studio tecnico", "Artigiano o officina", "Negozio o commercio", "Ristorazione, ospitalità o alimentari", "Agricoltura o filiera ittica", "Studio professionale o servizi", "Associazione o ente", "Altro"],
  dimensione: ["Solo io", "2-5 persone", "6-20 persone", "Più di 20 persone"],
  urgenza: ["Il prima possibile", "Entro un mese", "Nei prossimi mesi", "Sto solo valutando"]
};
export const OPZIONI = RISPOSTE;

// Testo che il visitatore accetta: va tenuto uguale a quello mostrato nel modulo (index.html)
export const TESTO_CONSENSO = "Ho letto l’informativa sulla privacy e acconsento a essere ricontattato all’indirizzo indicato.";

const sceltePulite = (valore, ammesse) => {
  if (!Array.isArray(valore)) return null;
  const scelte = [...new Set(valore)];
  return scelte.every((v) => ammesse.includes(v)) ? scelte : null;
};

/* controlla e normalizza la richiesta; restituisce { dati } oppure { errore } */
export function convalida(corpo) {
  if (!corpo || typeof corpo !== "object") return { errore: "richiesta non valida" };
  if (corpo.sito) return { errore: "richiesta non valida" }; // campo esca: lo vedono solo i programmi automatici
  if (corpo.consenso !== true) return { errore: "serve il consenso al trattamento dei dati" };
  const email = testoPulito(corpo.email, 320).toLowerCase();
  if (!EMAIL.test(email)) return { errore: "indirizzo email non valido" };
  if (!AREE.includes(corpo.area)) return { errore: "area di interesse non valida" };
  const obiettivi = sceltePulite(corpo.obiettivi, BISOGNI[corpo.area]);
  const strumenti = sceltePulite(corpo.strumenti, RISPOSTE.strumenti);
  if (!obiettivi || !strumenti) return { errore: "risposte non valide" };
  const utenti = corpo.utenti === "" || corpo.utenti === undefined ? "" : corpo.utenti;
  if (utenti && !RISPOSTE.utenti.includes(utenti)) return { errore: "risposte non valide" };
  const extra = {};
  for (const campo of ["attivita", "dimensione", "urgenza"]) {
    const v = corpo[campo] === undefined || corpo[campo] === "" ? "" : corpo[campo];
    if (v && !RISPOSTE[campo].includes(v)) return { errore: "risposte non valide" };
    if (v) extra[campo] = v;
  }
  for (const campo of ["attivita", "dimensione", "urgenza"]) if (!extra[campo]) return { errore: "completa tutti i passi del questionario" };
  const zona = testoPulito(corpo.zona, 80);
  if (zona) extra.zona = zona;
  const dettagli = testoPulito(corpo.dettagli, 2000);
  if (dettagli.length < 10) return { errore: "scrivi in poche parole cosa ti fa perdere più tempo" };
  const riepilogo = testoPulito(corpo.riepilogo, 6000);
  if (!riepilogo) return { errore: "riepilogo mancante" };
  return { dati: { email, area: corpo.area, obiettivi, utenti, strumenti, dettagli, riepilogo, extra } };
}

async function bloccata(db, email) {
  const dominio = email.split("@")[1];
  return Boolean(await db.prepare("SELECT 1 FROM bloccate WHERE valore IN (?, ?)").bind(email, dominio).first());
}

/* POST pubblico. Restituisce la risposta e, se serve, l'id per le notifiche */
export async function ricevi(richiesta, env, { manutenzione, versioneInformativa, notifica }) {
  if (manutenzione) throw new Errore("Il sito è in manutenzione: scrivimi via email oppure riprova più tardi.", 503);
  const { dati, errore } = convalida(await leggiJson(richiesta));
  if (errore) throw new Errore(errore, 400);
  const db = env.DB;
  const oggi = await db.prepare("SELECT COUNT(*) AS n FROM richieste WHERE ricevuta >= ?").bind(OGGI()).first();
  if (oggi.n >= MAX_AL_GIORNO) throw new Errore("troppe richieste oggi: scrivimi via email", 429);
  if (await bloccata(db, dati.email)) return json({ ok: true }); // a chi è bloccato si risponde come se fosse andata bene
  const imp = await impostazioni(db);
  const id = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
  const ora = ORA();
  await db.batch([
    db.prepare("INSERT INTO richieste (id, ricevuta, email, area, obiettivi, utenti, strumenti, dettagli, riepilogo, extra, aggiornata, scade) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id, ora, dati.email, dati.area, JSON.stringify(dati.obiettivi), dati.utenti, JSON.stringify(dati.strumenti), dati.dettagli, dati.riepilogo, JSON.stringify(dati.extra), ora, aggiungiMesi(ora, imp.conservazione_mesi)),
    db.prepare("INSERT INTO consensi (tempo, email, tipo, esito, versione, impronta, testo, richiesta_id) VALUES (?,?,?,?,?,?,?,?)")
      .bind(ora, dati.email, "invio_richiesta", "accettato", versioneInformativa, await impronta(TESTO_CONSENSO + "|" + versioneInformativa), TESTO_CONSENSO, id),
    db.prepare("INSERT INTO storico (richiesta_id, tempo, evento) VALUES (?,?,?)").bind(id, ora, "Richiesta ricevuta")
  ]);
  if (notifica) await notifica(dati.area);
  return json({ ok: true });
}

// ---------- Pannello ----------
const aRiga = (r) => r && ({ ...r, obiettivi: JSON.parse(r.obiettivi), strumenti: JSON.parse(r.strumenti), extra: JSON.parse(r.extra || "{}"), letta: Boolean(r.letta) });

export async function elenco(db, url) {
  const q = url.searchParams, dove = [], valori = [];
  if (q.get("stato")) { dove.push("stato = ?"); valori.push(q.get("stato")); }
  if (q.get("area")) { dove.push("area = ?"); valori.push(q.get("area")); }
  if (q.get("da")) { dove.push("ricevuta >= ?"); valori.push(q.get("da")); }
  if (q.get("a")) { dove.push("ricevuta < ?"); valori.push(aggiungiGiorni(q.get("a"), 1)); }
  if (q.get("nuove") === "1") dove.push("letta = 0");
  if (q.get("richiamo") === "1") { dove.push("prossimo_contatto IS NOT NULL AND prossimo_contatto <= ?"); valori.push(OGGI()); }
  if (q.get("q")) {
    const t = `%${q.get("q").replace(/[%_]/g, "").slice(0, 80)}%`;
    dove.push("(email LIKE ? OR dettagli LIKE ? OR riepilogo LIKE ?)"); valori.push(t, t, t);
  }
  const sql = `SELECT * FROM richieste ${dove.length ? "WHERE " + dove.join(" AND ") : ""} ORDER BY ricevuta DESC LIMIT ${MAX_ELENCO}`;
  return { richieste: (await db.prepare(sql).bind(...valori).all()).results.map(aRiga) };
}

export async function dettaglio(db, id) {
  const r = aRiga(await db.prepare("SELECT * FROM richieste WHERE id = ?").bind(id).first());
  if (!r) throw new Errore("non trovata", 404);
  const [note, storico] = await Promise.all([
    db.prepare("SELECT id, tempo, testo FROM note WHERE richiesta_id = ? ORDER BY id DESC").bind(id).all(),
    db.prepare("SELECT tempo, evento FROM storico WHERE richiesta_id = ? ORDER BY id DESC").bind(id).all()
  ]);
  if (!r.letta) {
    await db.batch([
      db.prepare("UPDATE richieste SET letta = 1 WHERE id = ?").bind(id),
      db.prepare("INSERT INTO storico (richiesta_id, tempo, evento) VALUES (?,?,?)").bind(id, ORA(), "Letta")
    ]);
    r.letta = true;
  }
  return { richiesta: r, note: note.results, storico: storico.results };
}

const NOMI_STATO = { nuova: "Nuova", in_valutazione: "In valutazione", contattata: "Contattata", preventivo: "Preventivo", cliente: "Cliente", chiusa: "Chiusa", persa: "Persa" };

export async function aggiorna(db, id, corpo) {
  const r = await db.prepare("SELECT stato, primo_contatto FROM richieste WHERE id = ?").bind(id).first();
  if (!r) throw new Errore("non trovata", 404);
  const ora = ORA(), istruzioni = [];
  const campi = [], valori = [];
  if (corpo.stato !== undefined) {
    if (!STATI.includes(corpo.stato)) throw new Errore("stato non valido", 400);
    if (corpo.stato !== r.stato) {
      campi.push("stato = ?"); valori.push(corpo.stato);
      if (corpo.stato !== "nuova" && !r.primo_contatto) { campi.push("primo_contatto = ?"); valori.push(ora); }
      istruzioni.push(db.prepare("INSERT INTO storico (richiesta_id, tempo, evento) VALUES (?,?,?)").bind(id, ora, `Stato: ${NOMI_STATO[r.stato]} → ${NOMI_STATO[corpo.stato]}`));
    }
  }
  if (corpo.prossimo_contatto !== undefined) {
    const d = corpo.prossimo_contatto;
    if (d !== null && d !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Errore("data non valida", 400);
    campi.push("prossimo_contatto = ?"); valori.push(d || null);
    istruzioni.push(db.prepare("INSERT INTO storico (richiesta_id, tempo, evento) VALUES (?,?,?)").bind(id, ora, d ? `Richiamo fissato per il ${d}` : "Richiamo tolto"));
  }
  if (corpo.letta !== undefined) { campi.push("letta = ?"); valori.push(corpo.letta ? 1 : 0); }
  if (!campi.length) return;
  campi.push("aggiornata = ?"); valori.push(ora);
  await db.batch([db.prepare(`UPDATE richieste SET ${campi.join(", ")} WHERE id = ?`).bind(...valori, id), ...istruzioni]);
}

export async function aggiungiNota(db, id, corpo) {
  const testo = testoPulito(corpo?.testo, 2000);
  if (!testo) throw new Errore("nota vuota", 400);
  if (!(await db.prepare("SELECT 1 FROM richieste WHERE id = ?").bind(id).first())) throw new Errore("non trovata", 404);
  await db.batch([
    db.prepare("INSERT INTO note (richiesta_id, tempo, testo) VALUES (?,?,?)").bind(id, ORA(), testo),
    db.prepare("UPDATE richieste SET aggiornata = ? WHERE id = ?").bind(ORA(), id)
  ]);
}

export async function eliminaNota(db, id, notaId) {
  await db.prepare("DELETE FROM note WHERE id = ? AND richiesta_id = ?").bind(Number(notaId), id).run();
}

export async function elimina(db, id) {
  const r = await db.prepare("SELECT email FROM richieste WHERE id = ?").bind(id).first();
  if (!r) throw new Errore("non trovata", 404);
  await eliminaRichieste(db, [id]);
}

export async function eliminaRichieste(db, ids) {
  if (!ids.length) return;
  const marche = ids.map(() => "?").join(",");
  await db.batch([
    db.prepare(`DELETE FROM note WHERE richiesta_id IN (${marche})`).bind(...ids),
    db.prepare(`DELETE FROM storico WHERE richiesta_id IN (${marche})`).bind(...ids),
    db.prepare(`DELETE FROM richieste WHERE id IN (${marche})`).bind(...ids)
  ]);
}

// ---------- Riepilogo per la home del pannello ----------
export async function riepilogo(db) {
  const oggi = OGGI();
  const trentaGiorniFa = aggiungiGiorni(oggi, -30);
  const [conteggi, perMese, perArea, ferme, richiami, tempi, oggiN, interessati, violazioni] = await Promise.all([
    db.prepare("SELECT stato, COUNT(*) AS n FROM richieste GROUP BY stato").all(),
    db.prepare("SELECT substr(ricevuta,1,7) AS mese, COUNT(*) AS n FROM richieste GROUP BY mese ORDER BY mese DESC LIMIT 12").all(),
    db.prepare("SELECT area, COUNT(*) AS n FROM richieste GROUP BY area").all(),
    db.prepare("SELECT id, email, area, ricevuta FROM richieste WHERE stato = 'nuova' AND ricevuta < ? ORDER BY ricevuta LIMIT 10").bind(aggiungiGiorni(oggi, -(await impostazioni(db)).giorni_richiesta_ferma) + "T23:59:59Z").all(),
    db.prepare("SELECT id, email, area, prossimo_contatto FROM richieste WHERE prossimo_contatto IS NOT NULL AND prossimo_contatto <= ? AND stato NOT IN ('cliente','chiusa','persa') ORDER BY prossimo_contatto LIMIT 20").bind(oggi).all(),
    db.prepare("SELECT AVG((julianday(primo_contatto) - julianday(ricevuta)) * 24) AS ore FROM richieste WHERE primo_contatto IS NOT NULL AND ricevuta >= ?").bind(trentaGiorniFa).first(),
    db.prepare("SELECT COUNT(*) AS n FROM richieste WHERE ricevuta >= ?").bind(oggi).first(),
    db.prepare("SELECT id, email, diritto, scadenza FROM interessati WHERE stato = 'aperta' ORDER BY scadenza LIMIT 10").all(),
    db.prepare("SELECT id, scoperta, descrizione, notifica_garante FROM violazioni WHERE stato = 'aperta' ORDER BY scoperta").all()
  ]);
  const per = Object.fromEntries(conteggi.results.map((r) => [r.stato, r.n]));
  const totale = Object.values(per).reduce((a, b) => a + b, 0);
  const ultimoBackup = await leggiConfig(db, "ultimo_backup", null);
  const trattamenti = await leggiConfig(db, "trattamenti", null);
  const nonLette = (await db.prepare("SELECT COUNT(*) AS n FROM richieste WHERE letta = 0").first()).n;
  return {
    totale, per_stato: per, non_lette: nonLette,
    conversione: totale ? Math.round(((per.cliente || 0) / totale) * 100) : 0,
    ore_primo_contatto: tempi.ore === null ? null : Math.round(tempi.ore),
    per_mese: perMese.results.reverse(), per_area: perArea.results,
    ferme: ferme.results, richiami: richiami.results,
    limite_giornaliero: { usate: oggiN.n, massimo: MAX_AL_GIORNO },
    interessati_aperti: interessati.results, violazioni_aperte: violazioni.results,
    giorni_dal_backup: ultimoBackup ? Math.floor((Date.now() - Date.parse(ultimoBackup)) / 864e5) : null,
    giorni_dal_registro: trattamenti ? Math.floor((Date.now() - Date.parse(trattamenti.aggiornato)) / 864e5) : null
  };
}
