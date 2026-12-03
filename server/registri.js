// Registri della privacy: consensi, violazioni, richieste degli interessati, trattamenti, versioni dell'informativa, azioni.
import { Errore, ORA, OGGI, aggiungiMesi, impronta, leggiConfig, scriviConfig, scriviLog, testoPulito } from "./util.js";
import { eliminaRichieste } from "./richieste.js";

const dentro = (valore, ammessi, nome) => { if (!ammessi.includes(valore)) throw new Errore(`${nome} non valido`, 400); return valore; };
const rigaUnica = (valore) => /^\d+$/.test(String(valore)) ? Number(valore) : (() => { throw new Errore("indirizzo non valido", 400); })();

// ---------- Informativa: versioni ----------
export const VERSIONE_INIZIALE = { versione: "2026-12-03", data: "2026-12-03", nota: "Prima versione" };
export const versioniInformativa = (db) => leggiConfig(db, "informativa", [VERSIONE_INIZIALE]);
export async function versioneCorrente(db) { const v = await versioniInformativa(db); return v[v.length - 1].versione; }
export async function nuovaVersioneInformativa(db, corpo) {
  const nota = testoPulito(corpo?.nota, 300);
  if (!nota) throw new Errore("scrivi cosa è cambiato", 400);
  const versioni = await versioniInformativa(db);
  const oggi = OGGI();
  const gia = versioni.filter((v) => v.versione.startsWith(oggi)).length;
  versioni.push({ versione: gia ? `${oggi}-${gia + 1}` : oggi, data: oggi, nota });
  await scriviConfig(db, "informativa", versioni);
  await scriviLog(db, "informativa", `Nuova versione ${versioni[versioni.length - 1].versione}: ${nota}`);
  return versioni;
}

// ---------- Consensi ----------
export async function elencoConsensi(db, url) {
  const q = url.searchParams.get("q");
  const t = q ? `%${q.replace(/[%_]/g, "").slice(0, 80)}%` : null;
  const r = t
    ? await db.prepare("SELECT * FROM consensi WHERE email LIKE ? ORDER BY id DESC LIMIT 1000").bind(t).all()
    : await db.prepare("SELECT * FROM consensi ORDER BY id DESC LIMIT 1000").all();
  return { consensi: r.results };
}

// ---------- Violazioni dei dati ----------
const RISCHI = ["da_valutare", "improbabile", "presente", "elevato"];
const SINO = ["da_decidere", "si", "no"];
const AVVISATI = ["da_decidere", "si", "no", "non_necessario"];

function campiViolazione(corpo) {
  const scoperta = String(corpo?.scoperta || "");
  if (Number.isNaN(Date.parse(scoperta))) throw new Errore("data e ora della scoperta non valide", 400);
  const descrizione = testoPulito(corpo.descrizione, 2000);
  if (!descrizione) throw new Errore("descrivi cosa è successo", 400);
  return {
    scoperta: new Date(scoperta).toISOString(), descrizione,
    dati_coinvolti: testoPulito(corpo.dati_coinvolti, 1000), persone: testoPulito(corpo.persone, 500),
    rischio: dentro(corpo.rischio || "da_valutare", RISCHI, "rischio"),
    notifica_garante: dentro(corpo.notifica_garante || "da_decidere", SINO, "notifica al Garante"),
    motivo_decisione: testoPulito(corpo.motivo_decisione, 1500),
    interessati_avvisati: dentro(corpo.interessati_avvisati || "da_decidere", AVVISATI, "avviso agli interessati"),
    azioni: testoPulito(corpo.azioni, 2000),
    stato: dentro(corpo.stato || "aperta", ["aperta", "chiusa"], "stato")
  };
}
export async function elencoViolazioni(db) { return { violazioni: (await db.prepare("SELECT * FROM violazioni ORDER BY scoperta DESC").all()).results }; }
export async function salvaViolazione(db, id, corpo) {
  const c = campiViolazione(corpo), ora = ORA();
  if (c.stato === "chiusa" && (c.notifica_garante === "da_decidere" || (c.notifica_garante === "no" && !c.motivo_decisione)))
    throw new Errore("per chiudere decidi se notificare il Garante e, se non lo fai, scrivi il motivo (obbligo di registrazione)", 400);
  if (id === null) {
    await db.prepare("INSERT INTO violazioni (scoperta, descrizione, dati_coinvolti, persone, rischio, notifica_garante, motivo_decisione, interessati_avvisati, azioni, stato, creata, aggiornata) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(c.scoperta, c.descrizione, c.dati_coinvolti, c.persone, c.rischio, c.notifica_garante, c.motivo_decisione, c.interessati_avvisati, c.azioni, c.stato, ora, ora).run();
    await scriviLog(db, "violazione", "Registrata una nuova violazione");
  } else {
    const r = await db.prepare("UPDATE violazioni SET scoperta=?, descrizione=?, dati_coinvolti=?, persone=?, rischio=?, notifica_garante=?, motivo_decisione=?, interessati_avvisati=?, azioni=?, stato=?, aggiornata=? WHERE id=?")
      .bind(c.scoperta, c.descrizione, c.dati_coinvolti, c.persone, c.rischio, c.notifica_garante, c.motivo_decisione, c.interessati_avvisati, c.azioni, c.stato, ora, rigaUnica(id)).run();
    if (!r.meta.changes) throw new Errore("non trovata", 404);
    await scriviLog(db, "violazione", `Aggiornata la violazione n. ${id}`);
  }
}

// ---------- Richieste degli interessati ----------
const DIRITTI = ["accesso", "rettifica", "cancellazione", "limitazione", "opposizione", "portabilita", "revoca_consenso"];
export async function elencoInteressati(db) { return { interessati: (await db.prepare("SELECT * FROM interessati ORDER BY stato = 'aperta' DESC, scadenza").all()).results }; }
export async function nuovaRichiestaInteressato(db, corpo) {
  const email = testoPulito(corpo?.email, 320).toLowerCase();
  if (!email) throw new Errore("scrivi l'email o il nome di chi chiede", 400);
  const diritto = dentro(corpo.diritto, DIRITTI, "diritto");
  const ricevuta = /^\d{4}-\d{2}-\d{2}$/.test(corpo.ricevuta || "") ? corpo.ricevuta : OGGI();
  const scadenza = aggiungiMesi(ricevuta + "T12:00:00Z", 1).slice(0, 10);
  await db.prepare("INSERT INTO interessati (ricevuta, email, diritto, descrizione, scadenza) VALUES (?,?,?,?,?)")
    .bind(ricevuta, email, diritto, testoPulito(corpo.descrizione, 1500), scadenza).run();
  await scriviLog(db, "interessato", `Registrata richiesta di ${diritto}`);
}
export async function chiudiInteressato(db, id, corpo) {
  const stato = dentro(corpo?.stato, ["aperta", "evasa", "rifiutata"], "stato");
  const r = await db.prepare("UPDATE interessati SET stato = ?, esito = ?, risposta_il = ? WHERE id = ?")
    .bind(stato, testoPulito(corpo.esito, 1500), stato === "aperta" ? null : OGGI(), rigaUnica(id)).run();
  if (!r.meta.changes) throw new Errore("non trovata", 404);
  await scriviLog(db, "interessato", `Richiesta n. ${id}: ${stato}`);
}

const emailDa = (url) => {
  const e = (url.searchParams.get("email") || "").trim().toLowerCase();
  if (!e) throw new Errore("manca l'email o il telefono", 400);
  return e;
};
// Accesso e portabilità: tutto ciò che il sistema sa su un indirizzo
export async function datiDiUnaEmail(db, url) {
  const email = emailDa(url);
  const richieste = (await db.prepare("SELECT * FROM richieste WHERE email = ? OR telefono = ? ORDER BY ricevuta").bind(email, email).all()).results;
  const ids = richieste.map((r) => r.id);
  const note = ids.length ? (await db.prepare(`SELECT * FROM note WHERE richiesta_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results : [];
  const consensi = (await db.prepare("SELECT * FROM consensi WHERE email = ? ORDER BY id").bind(email).all()).results;
  await scriviLog(db, "esportazione", "Esportati i dati di un indirizzo");
  return { email, esportato_il: ORA(), richieste, note, consensi };
}
// Cancellazione: via richieste, note e storico; nel registro dei consensi l'indirizzo diventa un'impronta (la prova resta, la persona no)
export async function cancellaDatiDiUnaEmail(db, url) {
  const email = emailDa(url);
  const ids = (await db.prepare("SELECT id FROM richieste WHERE email = ? OR telefono = ?").bind(email, email).all()).results.map((r) => r.id);
  await eliminaRichieste(db, ids);
  const anonimo = "cancellato-" + (await impronta(email)).slice(0, 12);
  const c = await db.prepare("UPDATE consensi SET email = ? WHERE email = ?").bind(anonimo, email).run();
  await db.prepare("UPDATE interessati SET email = ? WHERE email = ?").bind(anonimo, email).run();
  await scriviLog(db, "cancellazione", `Cancellati i dati di un indirizzo (${ids.length} richieste)`);
  return { richieste_cancellate: ids.length, consensi_anonimizzati: c.meta.changes };
}

// ---------- Registro dei trattamenti (art. 30) ----------
export const TRATTAMENTI_PREDEFINITI = {
  aggiornato: "2026-12-03",
  titolare: "Impresa Edile Morrione Michele, Via Trapani 5, 92019 Sciacca (AG)",
  dpo: "Non designato (non obbligatorio per questa attività)",
  voci: [
    { nome: "Richieste dal sito (questionario)", finalita: "Leggere la richiesta del visitatore e rispondere.", interessati: "Visitatori che inviano il questionario", dati: "Nome, cognome (facoltativo), email o telefono, risposte al questionario (tipo di richiesta, lavori, immobile, comune, tempi), descrizione, testo riassuntivo", base: "Consenso (art. 6.1.a) e misure precontrattuali su richiesta (art. 6.1.b)", dove: "Database Cloudflare D1", destinatari: "Cloudflare, Inc. (responsabile del trattamento)", extra_ue: "Sì, Stati Uniti: Data Privacy Framework e clausole contrattuali standard", conservazione: "12 mesi dall'invio, poi cancellazione automatica (regolabile in Impostazioni)" },
    { nome: "Gestione delle richieste (note e storico)", finalita: "Seguire la richiesta: stati, note interne, richiami.", interessati: "Visitatori che inviano il questionario", dati: "Note del titolare, stati, date dei contatti", base: "Misure precontrattuali (art. 6.1.b)", dove: "Database Cloudflare D1", destinatari: "Cloudflare", extra_ue: "Come sopra", conservazione: "Insieme alla richiesta" },
    { nome: "Registro dei consensi", finalita: "Dimostrare che l'informativa è stata letta e il consenso dato (artt. 5.2 e 7.1).", interessati: "Visitatori che inviano il questionario", dati: "Email o telefono, data, versione e impronta del testo accettato", base: "Legittimo interesse a dimostrare il rispetto della legge (art. 6.1.f)", dove: "Database Cloudflare D1", destinatari: "Cloudflare", extra_ue: "Come sopra", conservazione: "5 anni, poi cancellazione automatica. Se la persona chiede la cancellazione, il recapito diventa un'impronta irreversibile." },
    { nome: "Corrispondenza (email, telefono, WhatsApp)", finalita: "Rispondere ai messaggi e alle richieste.", interessati: "Chi scrive o è contattato", dati: "Indirizzo email, numero di telefono, contenuto dei messaggi", base: "Misure precontrattuali (art. 6.1.b)", dove: "Casella di posta e telefono dell'impresa", destinatari: "Fornitori del servizio usato (posta, operatore, WhatsApp)", extra_ue: "Dipende dal servizio usato; da verificare", conservazione: "Per il tempo necessario alla gestione del rapporto" },
    { nome: "Visite al sito (conteggio anonimo)", finalita: "Sapere quante persone visitano il sito e quali pagine vedono, per migliorarlo.", interessati: "Visitatori del sito", dati: "Numero di visite per pagina e per giorno; numero di visitatori distinti per giorno, ottenuto con un'impronta irreversibile che cambia ogni giorno. Nessun cookie, nessun indirizzo IP conservato. Non si contano i robot né chi ha attivato Do Not Track o Global Privacy Control.", base: "Legittimo interesse a conoscere l'uso del sito (art. 6.1.f), con dati aggregati e anonimi", dove: "Database Cloudflare D1", destinatari: "Cloudflare", extra_ue: "Come sopra", conservazione: "Impronte giornaliere cancellate dopo 24 ore; numeri aggregati 14 mesi" },
    { nome: "Sicurezza del pannello", finalita: "Proteggere il pannello da accessi non autorizzati e tenere traccia delle azioni.", interessati: "Il titolare; chi tenta di accedere", dati: "Registro delle azioni (senza IP); impronta irreversibile dell'indirizzo dopo chiavi sbagliate", base: "Legittimo interesse alla sicurezza (art. 6.1.f)", dove: "Database Cloudflare D1", destinatari: "Cloudflare", extra_ue: "Come sopra", conservazione: "Impronte 24 ore; registro delle azioni 12 mesi" },
    { nome: "Registri di violazioni e richieste degli interessati", finalita: "Adempiere agli obblighi del GDPR (artt. 12, 33, 34).", interessati: "Persone coinvolte in una violazione o che esercitano un diritto", dati: "Descrizioni, date, esiti, recapito di chi chiede", base: "Obbligo di legge (art. 6.1.c)", dove: "Database Cloudflare D1", destinatari: "Cloudflare", extra_ue: "Come sopra", conservazione: "5 anni dalla chiusura" }
  ]
};
export const trattamenti = (db) => leggiConfig(db, "trattamenti", TRATTAMENTI_PREDEFINITI);
export async function salvaTrattamenti(db, corpo) {
  if (!corpo || !Array.isArray(corpo.voci) || corpo.voci.length > 30) throw new Errore("registro non valido", 400);
  const chiavi = ["nome", "finalita", "interessati", "dati", "base", "dove", "destinatari", "extra_ue", "conservazione"];
  const voci = corpo.voci.map((v) => Object.fromEntries(chiavi.map((k) => [k, testoPulito(v?.[k], 600)])));
  if (voci.some((v) => !v.nome)) throw new Errore("ogni trattamento ha bisogno di un nome", 400);
  const nuovo = { aggiornato: OGGI(), titolare: testoPulito(corpo.titolare, 300), dpo: testoPulito(corpo.dpo, 300), voci };
  await scriviConfig(db, "trattamenti", nuovo);
  await scriviLog(db, "trattamenti", "Aggiornato il registro dei trattamenti");
  return nuovo;
}

// ---------- Azioni registrate e indirizzi bloccati ----------
export async function elencoLog(db) { return { log: (await db.prepare("SELECT tempo, evento, dettaglio FROM log ORDER BY id DESC LIMIT 300").all()).results }; }
export async function elencoBloccate(db) { return { bloccate: (await db.prepare("SELECT * FROM bloccate ORDER BY creata DESC").all()).results }; }
export async function bloccaIndirizzo(db, corpo) {
  const v = testoPulito(corpo?.valore, 255).toLowerCase();
  if (!/^([^\s@]+@)?[^\s@]+\.[a-z]{2,}$/.test(v)) throw new Errore("scrivi un'email o un dominio (esempio.it)", 400);
  await db.prepare("INSERT OR REPLACE INTO bloccate (valore, nota, creata) VALUES (?,?,?)").bind(v, testoPulito(corpo.nota, 200), ORA()).run();
  await scriviLog(db, "blocco", `Bloccato ${v}`);
}
export async function sbloccaIndirizzo(db, valore) {
  await db.prepare("DELETE FROM bloccate WHERE valore = ?").bind(valore).run();
  await scriviLog(db, "blocco", `Sbloccato ${valore}`);
}
