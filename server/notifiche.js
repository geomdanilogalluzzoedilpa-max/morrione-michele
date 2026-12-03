// Notifiche push al titolare (nuove richieste, richiami, scadenze di legge, sicurezza). Nessun costo e nessun servizio esterno.
import { Errore, ORA, impostazioni, leggiConfig, leggiJson, scriviConfig, scriviLog, testoPulito } from "./util.js";
import { chiaviVapid, indirizzoValido, inviaMessaggio } from "./push.js";

const MAX_DISPOSITIVI = 8;

async function sito(db) {
  const origine = await leggiConfig(db, "_origine", "");
  return origine.startsWith("https://") ? origine : "mailto:nessuno@morrione-michele.invalid";
}

// tipo: nuove | scadenze | sicurezza (ognuno si può spegnere nelle impostazioni)
export async function avvisaTitolare(env, tipo, messaggio) {
  try {
    const db = env.DB;
    const imp = await impostazioni(db);
    if (tipo === "nuove" && !imp.avvisi_nuove) return;
    if (tipo === "scadenze" && !imp.avvisi_scadenze) return;
    if (tipo === "sicurezza" && !imp.avvisi_sicurezza) return;
    const righe = (await db.prepare("SELECT * FROM notifiche LIMIT ?").bind(MAX_DISPOSITIVI).all()).results;
    const origine = await sito(db);
    await Promise.all(righe.map((r) => inviaMessaggio(db, r, { titolo: messaggio.titolo, testo: messaggio.testo, url: messaggio.url || "/pannello.html", tag: messaggio.tag || tipo }, origine)
      .catch((e) => { console.error("Notifica non inviata:", e?.message || e); return 0; })));
  } catch (e) { console.error("Notifiche:", e?.message || e); }
}

export async function chiavePubblica(env) { return { chiave: (await chiaviVapid(env.DB)).pubblica }; }

export async function iscrivi(richiesta, env) {
  const corpo = await leggiJson(richiesta, 4096);
  const { endpoint, keys } = corpo?.iscrizione || {};
  if (!indirizzoValido(endpoint, env) || !keys?.p256dh || !keys?.auth) throw new Errore("iscrizione non valida", 400);
  const db = env.DB;
  const quanti = (await db.prepare("SELECT COUNT(*) AS n FROM notifiche WHERE endpoint != ?").bind(endpoint).first()).n;
  if (quanti >= MAX_DISPOSITIVI) throw new Errore("troppi dispositivi: toglierne qualcuno", 400);
  await db.prepare("INSERT INTO notifiche (endpoint, p256dh, auth, nome, creata) VALUES (?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, nome = excluded.nome")
    .bind(endpoint, String(keys.p256dh).slice(0, 200), String(keys.auth).slice(0, 100), testoPulito(corpo.nome, 60), ORA()).run();
  const origine = new URL(richiesta.url).origin;
  if (origine.startsWith("https://")) await scriviConfig(db, "_origine", origine);
  await scriviLog(db, "notifiche", "Dispositivo registrato per le notifiche");
}

export async function rimuovi(richiesta, env) {
  const { endpoint } = await leggiJson(richiesta, 4096);
  await env.DB.prepare("DELETE FROM notifiche WHERE endpoint = ?").bind(String(endpoint || "")).run();
}

export async function elencoDispositivi(db) {
  return { dispositivi: (await db.prepare("SELECT endpoint, nome, creata FROM notifiche ORDER BY creata").all()).results.map((d) => ({ ...d, endpoint: d.endpoint.slice(-24) })) };
}

export async function togliDispositivo(db, codice) {
  const r = (await db.prepare("SELECT endpoint FROM notifiche").all()).results.find((d) => d.endpoint.endsWith(codice));
  if (r) await db.prepare("DELETE FROM notifiche WHERE endpoint = ?").bind(r.endpoint).run();
}
