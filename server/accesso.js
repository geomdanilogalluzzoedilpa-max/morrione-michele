// Accesso al pannello.
// La chiave (segreto CHIAVE_PANNELLO) serve solo per entrare: il server consegna un gettone di sessione casuale, e il browser conserva quello.
// La chiave resta accettata come "Bearer" (per gli script di installazione), con blocco dopo troppi tentativi sbagliati.
// Del visitatore si tiene solo un'impronta irreversibile dell'indirizzo, per un giorno al massimo.
import { Errore, ORA, impronta, json, leggiJson, scriviLog, testoPulito } from "./util.js";

const MAX_TENTATIVI = 8;
const BLOCCO_SECONDI = 15 * 60;
const PREFISSO = "ses_";
const DURATA_BREVE_ORE = 12;
const DURATA_LUNGA_GIORNI = 30;

function chiaveGiusta(data, env) {
  const attesa = String(env.CHIAVE_PANNELLO || "").trim();
  data = String(data || "").trim();
  if (attesa.length < 20 || data.length !== attesa.length) return false;
  let diff = 0;
  for (let i = 0; i < attesa.length; i++) diff |= attesa.charCodeAt(i) ^ data.charCodeAt(i);
  return diff === 0;
}

const bearer = (richiesta) => (richiesta.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();

// Controlla la chiave con il blocco dopo troppi errori. Lancia un errore se non è valida.
async function controllaChiave(richiesta, env, data, avvisa) {
  const db = env.DB, ora = Math.floor(Date.now() / 1000);
  const ip = richiesta.headers.get("CF-Connecting-IP") || "locale";
  const chi = (await impronta(ip + "|" + String(env.CHIAVE_PANNELLO || ""))).slice(0, 32);
  const riga = await db.prepare("SELECT tentativi, bloccato_fino FROM accessi_falliti WHERE impronta = ?").bind(chi).first();
  if (riga && riga.bloccato_fino > ora) throw new Errore("troppi tentativi: riprova tra qualche minuto", 429);
  if (chiaveGiusta(data, env)) {
    if (riga) await db.prepare("DELETE FROM accessi_falliti WHERE impronta = ?").bind(chi).run();
    return;
  }
  const tentativi = (riga && riga.bloccato_fino === 0 ? riga.tentativi : 0) + 1;
  const blocco = tentativi >= MAX_TENTATIVI ? ora + BLOCCO_SECONDI : 0;
  await db.prepare("INSERT INTO accessi_falliti (impronta, tentativi, bloccato_fino, ultimo) VALUES (?, ?, ?, ?) ON CONFLICT(impronta) DO UPDATE SET tentativi = ?, bloccato_fino = ?, ultimo = ?")
    .bind(chi, blocco ? 0 : tentativi, blocco, ora, blocco ? 0 : tentativi, blocco, ora).run();
  if (blocco && avvisa) await avvisa(`Accesso al pannello bloccato per 15 minuti dopo ${MAX_TENTATIVI} chiavi sbagliate`);
  throw new Errore("chiave del pannello non valida", 401);
}

const gettoneCasuale = () => PREFISSO + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

// POST /api/accesso: chiave → gettone di sessione
export async function accedi(richiesta, env, avvisa) {
  const corpo = await leggiJson(richiesta, 2048);
  await controllaChiave(richiesta, env, corpo?.chiave, avvisa);
  const gettone = gettoneCasuale();
  const ora = Date.now();
  const scade = new Date(ora + (corpo.ricorda ? DURATA_LUNGA_GIORNI * 864e5 : DURATA_BREVE_ORE * 36e5)).toISOString();
  await env.DB.prepare("INSERT INTO sessioni (id, nome, creata, ultimo_uso, scade) VALUES (?,?,?,?,?)")
    .bind(await impronta(gettone), testoPulito(corpo.nome, 60), new Date(ora).toISOString(), new Date(ora).toISOString(), scade).run();
  await env.DB.prepare("DELETE FROM sessioni WHERE scade < ?").bind(new Date(ora).toISOString()).run();
  await scriviLog(env.DB, "accesso", `Accesso al pannello (sessione ${corpo.ricorda ? "di 30 giorni" : "di 12 ore"})`);
  return json({ ok: true, gettone, scade });
}

// Per le richieste del pannello. Restituisce { sessione: <id> } se si è entrati con un gettone, altrimenti {}.
export async function richiediTitolare(richiesta, env, { avvisa } = {}) {
  const dato = bearer(richiesta);
  if (dato.startsWith(PREFISSO)) {
    const id = await impronta(dato);
    const s = await env.DB.prepare("SELECT id, ultimo_uso, scade FROM sessioni WHERE id = ?").bind(id).first();
    if (!s || Date.parse(s.scade) < Date.now()) throw new Errore("sessione scaduta: entra di nuovo", 401);
    if (Date.now() - Date.parse(s.ultimo_uso) > 10 * 60e3) await env.DB.prepare("UPDATE sessioni SET ultimo_uso = ? WHERE id = ?").bind(ORA(), id).run();
    return { sessione: id };
  }
  await controllaChiave(richiesta, env, dato, avvisa);
  return {};
}

export async function elencoSessioni(db, corrente) {
  const r = (await db.prepare("SELECT id, nome, creata, ultimo_uso, scade FROM sessioni WHERE scade > ? ORDER BY ultimo_uso DESC").bind(ORA()).all()).results;
  return { sessioni: r.map((s) => ({ codice: s.id.slice(0, 12), nome: s.nome, creata: s.creata, ultimo_uso: s.ultimo_uso, scade: s.scade, corrente: s.id === corrente })) };
}
export async function chiudiSessione(db, codice) {
  if (!/^[0-9a-f]{12}$/.test(codice)) throw new Errore("sessione non valida", 400);
  await db.prepare("DELETE FROM sessioni WHERE id LIKE ?").bind(codice + "%").run();
  await scriviLog(db, "sessioni", "Chiusa una sessione");
}
export async function chiudiTutte(db) {
  const r = await db.prepare("DELETE FROM sessioni").run();
  await scriviLog(db, "sessioni", "Chiuse tutte le sessioni");
  return { chiuse: r.meta.changes };
}
