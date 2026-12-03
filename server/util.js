// Piccole funzioni comuni del server.

export const ORA = () => new Date().toISOString();
export const OGGI = () => new Date().toISOString().slice(0, 10);

export function aggiungiGiorni(data, giorni) {
  const d = new Date(data + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + giorni);
  return d.toISOString().slice(0, 10);
}

export function aggiungiMesi(iso, mesi) {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + mesi);
  return d.toISOString();
}

export class Errore extends Error {
  constructor(messaggio, stato = 400) { super(messaggio); this.stato = stato; }
}

export function risposta(corpo, stato = 200, intestazioni = {}) {
  return new Response(corpo, { status: stato, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...intestazioni } });
}
export const json = (oggetto, stato = 200, intestazioni = {}) => risposta(JSON.stringify(oggetto), stato, { "Content-Type": "application/json", ...intestazioni });

export async function leggiJson(richiesta, massimo = 16 * 1024) {
  const lunghezza = Number(richiesta.headers.get("Content-Length") || 0);
  if (lunghezza > massimo) throw new Errore("richiesta troppo grande", 413);
  const testo = await richiesta.text();
  if (testo.length > massimo) throw new Errore("richiesta troppo grande", 413);
  try { return JSON.parse(testo); } catch (e) { throw new Errore("richiesta non valida", 400); }
}

export const testoPulito = (valore, massimo) =>
  typeof valore === "string" ? valore.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, massimo) : "";

export async function impronta(testo) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(testo));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function scriviLog(db, evento, dettaglio = "") {
  await db.prepare("INSERT INTO log (tempo, evento, dettaglio) VALUES (?, ?, ?)").bind(ORA(), evento, String(dettaglio).slice(0, 300)).run();
}

// ---------- Impostazioni (tabella config) ----------
export async function leggiConfig(db, chiave, predefinito) {
  const r = await db.prepare("SELECT valore FROM config WHERE chiave = ?").bind(chiave).first();
  if (!r) return predefinito;
  try { return JSON.parse(r.valore); } catch (e) { return predefinito; }
}
export async function scriviConfig(db, chiave, valore) {
  await db.prepare("INSERT INTO config (chiave, valore) VALUES (?, ?) ON CONFLICT(chiave) DO UPDATE SET valore = excluded.valore").bind(chiave, JSON.stringify(valore)).run();
}

export const IMPOSTAZIONI_PREDEFINITE = {
  conservazione_mesi: 12,
  avvisi_nuove: true,
  avvisi_scadenze: true,
  avvisi_sicurezza: true,
  giorni_richiesta_ferma: 3
};
export async function impostazioni(db) {
  return { ...IMPOSTAZIONI_PREDEFINITE, ...(await leggiConfig(db, "impostazioni", {})) };
}
