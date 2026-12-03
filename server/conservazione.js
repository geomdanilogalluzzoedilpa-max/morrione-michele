// Conservazione dei dati e promemoria giornalieri (parte una volta al giorno dal cron di Cloudflare).
import { OGGI, ORA, aggiungiGiorni, aggiungiMesi, scriviLog } from "./util.js";
import { eliminaRichieste } from "./richieste.js";
import { avvisaTitolare } from "./notifiche.js";
import { pulisciVisite } from "./visite.js";
import { impostazioni, leggiConfig } from "./util.js";

export async function pulisci(db) {
  const ora = ORA();
  const scadute = (await db.prepare("SELECT id FROM richieste WHERE scade < ?").bind(ora).all()).results.map((r) => r.id);
  for (let i = 0; i < scadute.length; i += 50) await eliminaRichieste(db, scadute.slice(i, i + 50));
  const cinqueAnni = aggiungiMesi(ora, -60);
  const esiti = await db.batch([
    db.prepare("DELETE FROM consensi WHERE tempo < ?").bind(cinqueAnni),
    db.prepare("DELETE FROM log WHERE tempo < ?").bind(aggiungiMesi(ora, -12)),
    db.prepare("DELETE FROM accessi_falliti WHERE ultimo < ?").bind(Math.floor(Date.now() / 1000) - 86400),
    db.prepare("DELETE FROM violazioni WHERE stato = 'chiusa' AND aggiornata < ?").bind(cinqueAnni),
    db.prepare("DELETE FROM interessati WHERE stato != 'aperta' AND risposta_il < ?").bind(cinqueAnni.slice(0, 10))
  ]);
  await pulisciVisite(db);
  const n = { richieste: scadute.length, consensi: esiti[0].meta.changes, log: esiti[1].meta.changes };
  await scriviLog(db, "pulizia", `Cancellate per scadenza: ${n.richieste} richieste, ${n.consensi} consensi, ${n.log} voci del registro`);
  return n;
}

export async function promemoria(env) {
  const db = env.DB, oggi = OGGI();
  const imp = await impostazioni(db);
  const q = async (sql, ...v) => (await db.prepare(sql).bind(...v).first()).n;
  const richiami = await q("SELECT COUNT(*) AS n FROM richieste WHERE prossimo_contatto IS NOT NULL AND prossimo_contatto <= ? AND stato NOT IN ('cliente','chiusa','persa')", oggi);
  const ferme = await q("SELECT COUNT(*) AS n FROM richieste WHERE stato = 'nuova' AND ricevuta < ?", aggiungiGiorni(oggi, -imp.giorni_richiesta_ferma) + "T23:59:59Z");
  const diritti = await q("SELECT COUNT(*) AS n FROM interessati WHERE stato = 'aperta' AND scadenza <= ?", aggiungiGiorni(oggi, 7));
  const violazioni = await q("SELECT COUNT(*) AS n FROM violazioni WHERE stato = 'aperta' AND notifica_garante = 'da_decidere' AND scoperta < ?", new Date(Date.now() - 48 * 3600e3).toISOString());
  const pezzi = [];
  const ultimoBackup = await leggiConfig(db, "ultimo_backup", null);
  const sulleRichieste = await q("SELECT COUNT(*) AS n FROM richieste");
  if (sulleRichieste && (!ultimoBackup || Date.now() - Date.parse(ultimoBackup) > 30 * 864e5)) pezzi.push("copia di sicurezza da fare");
  const registro = await leggiConfig(db, "trattamenti", null);
  if (registro && Date.now() - Date.parse(registro.aggiornato) > 365 * 864e5) pezzi.push("registro dei trattamenti da rileggere");
  if (richiami) pezzi.push(`${richiami} da richiamare`);
  if (ferme) pezzi.push(`${ferme} senza risposta da più di ${imp.giorni_richiesta_ferma} giorni`);
  if (pezzi.length) await avvisaTitolare(env, "scadenze", { titolo: "Da fare nel pannello", testo: pezzi.join(" · "), url: "/pannello.html#/richieste", tag: "richieste" });
  if (diritti) await avvisaTitolare(env, "scadenze", { titolo: "Richiesta privacy in scadenza", testo: `${diritti} richiesta/e degli interessati scade${diritti === 1 ? "" : "no"} entro 7 giorni (limite di legge: 1 mese)`, url: "/pannello.html#/diritti", tag: "diritti" });
  if (violazioni) await avvisaTitolare(env, "sicurezza", { titolo: "Violazione dei dati: decidi entro 72 ore", testo: "Una violazione registrata aspetta la decisione sulla notifica al Garante", url: "/pannello.html#/violazioni", tag: "violazioni" });
}
