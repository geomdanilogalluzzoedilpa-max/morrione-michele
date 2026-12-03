/* Server di DG Solutions (Cloudflare Worker, piano gratuito).

   Serve il sito (cartella dist/), raccoglie le richieste del questionario e gestisce il pannello.
   Dati in D1 (database). Le notifiche usano il Web Push, senza servizi esterni.

   Pubblico:    POST /api/richieste · GET /api/stato
   Pannello (chiave "Bearer"): tutto il resto sotto /api/ — vedi `instrada`.
   Configurazione: database D1 "DB", segreto CHIAVE_PANNELLO (almeno 20 caratteri). */

import { Errore, ORA, OGGI, impostazioni, json, risposta, scriviConfig, scriviLog, leggiConfig, leggiJson, impronta, testoPulito } from "./util.js";
import { richiediTitolare, accedi, elencoSessioni, chiudiSessione, chiudiTutte } from "./accesso.js";
import * as backup from "./backup.js";
import * as richieste from "./richieste.js";
import * as registri from "./registri.js";
import * as manutenzione from "./manutenzione.js";
import * as notifiche from "./notifiche.js";
import { pulisci, promemoria } from "./conservazione.js";
import * as visite from "./visite.js";

export { convalida } from "./richieste.js";


async function migraDaKv(env) {
  const kv = env.RICHIESTE;
  if (!kv) return { importate: 0, nota: "nessun vecchio archivio collegato" };
  let cursore, importate = 0;
  do {
    const pagina = await kv.list({ prefix: "r:", cursor: cursore });
    for (const k of pagina.keys) {
      const r = await kv.get(k.name, "json");
      if (!r?.email || !r?.ricevuta) continue;
      const imp = await impostazioni(env.DB);
      const stato = r.stato === "risposta_inviata" ? "contattata" : "nuova";
      const versione = r.consenso?.informativa || "2026-11-30";
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO richieste (id, ricevuta, email, area, obiettivi, utenti, strumenti, dettagli, riepilogo, stato, letta, aggiornata, scade) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
          .bind(r.id, r.ricevuta, r.email, r.area, JSON.stringify(r.obiettivi || []), r.utenti || "", JSON.stringify(r.strumenti || []), r.dettagli || "", r.riepilogo || "", stato, r.stato === "da_leggere" ? 0 : 1, ORA(), new Date(new Date(r.ricevuta).setUTCMonth(new Date(r.ricevuta).getUTCMonth() + imp.conservazione_mesi)).toISOString()),
        env.DB.prepare("INSERT INTO consensi (tempo, email, tipo, esito, versione, impronta, testo, richiesta_id) VALUES (?,?,?,?,?,?,?,?)")
          .bind(r.consenso?.data || r.ricevuta, r.email, "invio_richiesta", "accettato", versione, "importato", richieste.TESTO_CONSENSO, r.id)
      ]);
      await kv.delete(k.name);
      importate++;
    }
    cursore = pagina.list_complete ? null : pagina.cursor;
  } while (cursore);
  await scriviLog(env.DB, "importazione", `Importate ${importate} richieste dal vecchio archivio`);
  return { importate };
}

async function instrada(richiesta, env, ctx, parti) {
  const db = env.DB, metodo = richiesta.method, url = new URL(richiesta.url);
  const [tipo, id, azione, extra] = parti;
  if (!db) throw new Errore("server non configurato", 500);

  // ---- pubblico ----
  if (tipo === "stato" && metodo === "GET") return json(await manutenzione.statoPubblico(db), 200, { "Cache-Control": "public, max-age=30" });
  if (tipo === "richieste" && parti.length === 1 && metodo === "POST") {
    const stato = await manutenzione.statoPubblico(db);
    return richieste.ricevi(richiesta, env, {
      manutenzione: stato.attiva,
      versioneInformativa: await registri.versioneCorrente(db),
      notifica: async (area) => { ctx.waitUntil(notifiche.avvisaTitolare(env, "nuove", { titolo: "Nuova richiesta dal sito", testo: area, url: "/pannello.html#/richieste", tag: "nuova" })); }
    });
  }

  const avvisaSicurezza = (testo) => notifiche.avvisaTitolare(env, "sicurezza", { titolo: "Sicurezza del pannello", testo });
  if (tipo === "accesso" && metodo === "POST") return accedi(richiesta, env, avvisaSicurezza);

  // ---- pannello ----
  const { sessione } = await richiediTitolare(richiesta, env, { avvisa: avvisaSicurezza });
  const leggi = metodo === "GET";
  const azioneLog = (evento, dettaglio) => scriviLog(db, evento, dettaglio);

  if (tipo === "verifica" && leggi) { await azioneLog("accesso", "Accesso al pannello"); return json({ ok: true }); }
  if (tipo === "riepilogo" && leggi) return json(await richieste.riepilogo(db));

  if (tipo === "richieste") {
    if (parti.length === 1 && leggi) return json(await richieste.elenco(db, url));
    if (parti.length === 2 && leggi) return json(await richieste.dettaglio(db, id));
    if (parti.length === 2 && metodo === "PATCH") { await richieste.aggiorna(db, id, await leggiJson(richiesta)); return json({ ok: true }); }
    if (parti.length === 2 && metodo === "DELETE") { await richieste.elimina(db, id); await azioneLog("eliminazione", "Eliminata una richiesta"); return json({ ok: true }); }
    if (azione === "note" && metodo === "POST") { await richieste.aggiungiNota(db, id, await leggiJson(richiesta)); return json({ ok: true }); }
    if (azione === "note" && extra && metodo === "DELETE") { await richieste.eliminaNota(db, id, extra); return json({ ok: true }); }
  }

  if (tipo === "consensi" && leggi) return json(await registri.elencoConsensi(db, url));
  if (tipo === "informativa") {
    if (leggi) return json({ versioni: await registri.versioniInformativa(db) });
    if (metodo === "POST") return json({ versioni: await registri.nuovaVersioneInformativa(db, await leggiJson(richiesta)) });
  }
  if (tipo === "violazioni") {
    if (leggi && parti.length === 1) return json(await registri.elencoViolazioni(db));
    if (metodo === "POST" && parti.length === 1) { await registri.salvaViolazione(db, null, await leggiJson(richiesta)); return json({ ok: true }); }
    if (metodo === "PUT" && parti.length === 2) { await registri.salvaViolazione(db, id, await leggiJson(richiesta)); return json({ ok: true }); }
  }
  if (tipo === "interessati") {
    if (id === "dati") {
      if (leggi) return json(await registri.datiDiUnaEmail(db, url));
      if (metodo === "DELETE") return json(await registri.cancellaDatiDiUnaEmail(db, url));
    }
    if (leggi && parti.length === 1) return json(await registri.elencoInteressati(db));
    if (metodo === "POST" && parti.length === 1) { await registri.nuovaRichiestaInteressato(db, await leggiJson(richiesta)); return json({ ok: true }); }
    if (metodo === "PATCH" && parti.length === 2) { await registri.chiudiInteressato(db, id, await leggiJson(richiesta)); return json({ ok: true }); }
  }
  if (tipo === "trattamenti") {
    if (leggi) return json(await registri.trattamenti(db));
    if (metodo === "PUT") return json(await registri.salvaTrattamenti(db, await leggiJson(richiesta, 64 * 1024)));
  }
  if (tipo === "visite" && leggi) return json(await visite.statistiche(db, url));
  if (tipo === "log" && leggi) return json(await registri.elencoLog(db));
  if (tipo === "bloccate") {
    if (leggi) return json(await registri.elencoBloccate(db));
    if (metodo === "POST") { await registri.bloccaIndirizzo(db, await leggiJson(richiesta)); return json({ ok: true }); }
    if (metodo === "DELETE" && id) { await registri.sbloccaIndirizzo(db, decodeURIComponent(id)); return json({ ok: true }); }
  }

  if (tipo === "manutenzione") {
    if (leggi) return json(await manutenzione.leggiManutenzione(db));
    if (metodo === "PUT") return json(await manutenzione.salvaManutenzione(db, await leggiJson(richiesta)));
  }

  if (tipo === "notifiche") {
    if (id === "chiave" && leggi) return json(await notifiche.chiavePubblica(env));
    if (id === "iscrivi" && metodo === "POST") { await notifiche.iscrivi(richiesta, env); return json({ ok: true }); }
    if (id === "rimuovi" && metodo === "POST") { await notifiche.rimuovi(richiesta, env); return json({ ok: true }); }
    if (id === "prova" && metodo === "POST") {
      await notifiche.avvisaTitolare(env, "sicurezza", { titolo: "DG Solutions", testo: "Le notifiche funzionano.", tag: "prova" });
      return json({ ok: true });
    }
    if (id === "dispositivi" && leggi) return json(await notifiche.elencoDispositivi(db));
    if (id === "dispositivi" && azione && metodo === "DELETE") { await notifiche.togliDispositivo(db, azione); return json({ ok: true }); }
  }

  if (tipo === "impostazioni") {
    if (leggi) return json({ impostazioni: await impostazioni(db) });
    if (metodo === "PUT") {
      const c = await leggiJson(richiesta);
      const mesi = Number(c.conservazione_mesi);
      if (!Number.isInteger(mesi) || mesi < 1 || mesi > 24) throw new Errore("la conservazione va da 1 a 24 mesi", 400);
      const ferma = Number(c.giorni_richiesta_ferma);
      if (!Number.isInteger(ferma) || ferma < 1 || ferma > 30) throw new Errore("i giorni vanno da 1 a 30", 400);
      const nuove = { conservazione_mesi: mesi, giorni_richiesta_ferma: ferma, avvisi_nuove: Boolean(c.avvisi_nuove), avvisi_scadenze: Boolean(c.avvisi_scadenze), avvisi_sicurezza: Boolean(c.avvisi_sicurezza) };
      await scriviConfig(db, "impostazioni", nuove);
      await azioneLog("impostazioni", `Conservazione ${mesi} mesi`);
      return json({ impostazioni: nuove });
    }
  }
  if (tipo === "esci" && metodo === "POST") { if (sessione) await db.prepare("DELETE FROM sessioni WHERE id = ?").bind(sessione).run(); return json({ ok: true }); }
  if (tipo === "sessioni") {
    if (leggi) return json(await elencoSessioni(db, sessione));
    if (id === "chiudi-tutte" && metodo === "POST") return json(await chiudiTutte(db));
    if (metodo === "DELETE" && id) { await chiudiSessione(db, id); return json({ ok: true }); }
  }
  if (tipo === "backup" && leggi) return json(await backup.esporta(db));
  if (tipo === "ripristina" && metodo === "POST") return json(await backup.ripristina(db, await leggiJson(richiesta, 50 * 1024 * 1024)));
  if (tipo === "migra-kv" && metodo === "POST") return json(await migraDaKv(env));
  if (tipo === "pulisci" && metodo === "POST") return json(await pulisci(db));

  throw new Errore("richiesta non prevista", 404);
}

const PAGINA_MANUTENZIONE = "/manutenzione";

export default {
  async fetch(richiesta, env, ctx) {
    const url = new URL(richiesta.url);
    try {
      if (url.pathname.startsWith("/api/")) return await instrada(richiesta, env, ctx, url.pathname.slice(5).split("/").filter(Boolean).map(decodeURIComponent));
      if (env.DB && !manutenzione.percorsoLibero(url.pathname)) {
        const stato = await manutenzione.statoPubblico(env.DB).catch(() => ({ attiva: false }));
        if (stato.attiva) {
          const pagina = await env.ASSETS.fetch(new Request(new URL(PAGINA_MANUTENZIONE, url), { headers: richiesta.headers }));
          return new Response(pagina.body, { status: 503, headers: { ...Object.fromEntries(pagina.headers), "Retry-After": "3600", "Cache-Control": "no-store" } });
        }
      }
      const risposta = await env.ASSETS.fetch(richiesta);
      if (env.DB && richiesta.method === "GET" && risposta.status === 200 && visite.paginaContabile(url.pathname)) ctx.waitUntil(visite.conta(env, richiesta, url.pathname).catch((e) => console.error("Visite:", e?.message || e)));
      return risposta;
    } catch (e) {
      if (e instanceof Errore) return json({ errore: e.message }, e.stato);
      console.error(e);
      return json({ errore: "errore del server" }, 500);
    }
  },

  // ogni giorno: scadenze di conservazione e promemoria
  async scheduled(evento, env, ctx) {
    ctx.waitUntil((async () => { await pulisci(env.DB); await promemoria(env); })());
  }
};
