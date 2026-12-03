// Copia di sicurezza e ripristino. Il server produce e legge dati in chiaro: la cifratura con password si fa nel browser,
// così il file scaricato non è leggibile da nessuno senza la password.
import { Errore, ORA, scriviConfig, leggiConfig, scriviLog } from "./util.js";

const VERSIONE = 1;
// Colonne ammesse per tabella: si ripristina solo ciò che il programma conosce
const TABELLE = {
  richieste: ["id", "ricevuta", "nome", "cognome", "email", "telefono", "area", "obiettivi", "utenti", "strumenti", "dettagli", "riepilogo", "extra", "stato", "letta", "prossimo_contatto", "primo_contatto", "aggiornata", "scade"],
  note: ["id", "richiesta_id", "tempo", "testo"],
  storico: ["id", "richiesta_id", "tempo", "evento"],
  consensi: ["id", "tempo", "email", "tipo", "esito", "versione", "impronta", "testo", "richiesta_id"],
  violazioni: ["id", "scoperta", "descrizione", "dati_coinvolti", "persone", "rischio", "notifica_garante", "motivo_decisione", "interessati_avvisati", "azioni", "stato", "creata", "aggiornata"],
  interessati: ["id", "ricevuta", "email", "diritto", "descrizione", "scadenza", "stato", "risposta_il", "esito"],
  log: ["id", "tempo", "evento", "dettaglio"],
  bloccate: ["valore", "nota", "creata"]
};
const CHIAVI_CONFIG = ["impostazioni", "informativa", "trattamenti", "manutenzione"];
const ORDINE_CANCELLAZIONE = ["note", "storico", "richieste", "consensi", "violazioni", "interessati", "log", "bloccate"];
const MAX_RIGHE = 200000;

export async function esporta(db) {
  const dati = { app: "morrione-michele", versione: VERSIONE, creato: ORA(), tabelle: {}, config: {} };
  for (const [tabella, colonne] of Object.entries(TABELLE)) {
    dati.tabelle[tabella] = (await db.prepare(`SELECT ${colonne.join(", ")} FROM ${tabella}`).all()).results;
  }
  for (const chiave of CHIAVI_CONFIG) { const v = await leggiConfig(db, chiave, null); if (v !== null) dati.config[chiave] = v; }
  await scriviConfig(db, "ultimo_backup", dati.creato);
  await scriviLog(db, "backup", "Scaricata una copia di sicurezza");
  return dati;
}

// Controlla tutto PRIMA di toccare il database
function convalida(dati) {
  if (!dati || dati.app !== "morrione-michele" || dati.versione !== VERSIONE || typeof dati.tabelle !== "object" || !dati.tabelle) throw new Errore("il file non è una copia di sicurezza dell'impresa Morrione Michele", 400);
  let totale = 0;
  for (const [tabella, righe] of Object.entries(dati.tabelle)) {
    if (!TABELLE[tabella]) throw new Errore(`tabella sconosciuta: ${tabella}`, 400);
    if (!Array.isArray(righe)) throw new Errore(`dati non validi: ${tabella}`, 400);
    totale += righe.length;
    for (const riga of righe) {
      if (!riga || typeof riga !== "object") throw new Errore(`riga non valida in ${tabella}`, 400);
      for (const k of Object.keys(riga)) if (!TABELLE[tabella].includes(k)) throw new Errore(`colonna sconosciuta in ${tabella}: ${k}`, 400);
      for (const v of Object.values(riga)) if (v !== null && !["string", "number"].includes(typeof v)) throw new Errore(`valore non valido in ${tabella}`, 400);
    }
  }
  if (totale > MAX_RIGHE) throw new Errore("copia troppo grande", 400);
  for (const k of Object.keys(dati.config || {})) if (!CHIAVI_CONFIG.includes(k)) throw new Errore(`impostazione sconosciuta: ${k}`, 400);
}

export async function ripristina(db, dati) {
  convalida(dati);
  await db.batch(ORDINE_CANCELLAZIONE.map((t) => db.prepare(`DELETE FROM ${t}`)));
  let inserite = 0;
  for (const [tabella, righe] of Object.entries(dati.tabelle)) {
    const colonne = TABELLE[tabella];
    const comando = db.prepare(`INSERT INTO ${tabella} (${colonne.join(", ")}) VALUES (${colonne.map(() => "?").join(", ")})`);
    for (let i = 0; i < righe.length; i += 80) {
      await db.batch(righe.slice(i, i + 80).map((r) => comando.bind(...colonne.map((c) => r[c] ?? null))));
      inserite += Math.min(80, righe.length - i);
    }
  }
  for (const [k, v] of Object.entries(dati.config || {})) await scriviConfig(db, k, v);
  await scriviLog(db, "ripristino", `Ripristinata una copia di sicurezza del ${String(dati.creato || "").slice(0, 10)} (${inserite} righe)`);
  return { ripristinate: inserite };
}
