// Conteggio anonimo delle visite al sito: nessun cookie, nessun indirizzo IP conservato.
// Si registra solo quante volte è stata aperta ogni pagina in un giorno e quanti visitatori diversi sono passati.
// Per distinguere i visitatori si usa un'impronta che cambia ogni giorno (sale casuale giornaliero) e si cancella dopo 24 ore.
import { impronta, leggiConfig, scriviConfig } from "./util.js";

const PAGINE = { "/": "Home", "/index.html": "Home", "/contatti": "Contatti", "/contatti.html": "Contatti", "/privacy": "Privacy", "/privacy.html": "Privacy", "/accessibilita": "Accessibilità", "/accessibilita.html": "Accessibilità" };
const ROBOT = /bot|crawl|spider|slurp|preview|monitor|uptime|lighthouse|headless|curl|wget|python|node-fetch|undici|^node$|axios|go-http|java\/|facebookexternalhit|whatsapp|telegram|discord/i;
const ROMA = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" });
export const giornoRoma = (data = new Date()) => ROMA.format(data); // AAAA-MM-GG

let saleInMemoria = null;
async function saleDelGiorno(db, giorno) {
  if (saleInMemoria?.giorno === giorno) return saleInMemoria.sale;
  let r = await leggiConfig(db, "sale_visite", null);
  if (!r || r.giorno !== giorno) {
    r = { giorno, sale: [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("") };
    await scriviConfig(db, "sale_visite", r); // il sale di ieri sparisce: le impronte di ieri non sono più collegabili a nessuno
  }
  saleInMemoria = r;
  return r.sale;
}

export const paginaContabile = (percorso) => PAGINE[percorso] || null;

// Registra una visita. Non conta robot, né chi ha chiesto di non essere tracciato (Do Not Track, Global Privacy Control).
export async function conta(env, richiesta, percorso) {
  const pagina = PAGINE[percorso];
  if (!pagina) return false;
  const ua = richiesta.headers.get("User-Agent") || "";
  if (!ua || ROBOT.test(ua)) return false;
  if (richiesta.headers.get("DNT") === "1" || richiesta.headers.get("Sec-GPC") === "1") return false;
  const db = env.DB, giorno = giornoRoma();
  const ip = richiesta.headers.get("CF-Connecting-IP") || "locale";
  const chi = await impronta(`${await saleDelGiorno(db, giorno)}|${ip}|${ua}`);
  const nuovo = await db.prepare("INSERT OR IGNORE INTO visitatori_giorno (impronta, giorno) VALUES (?, ?)").bind(chi, giorno).run();
  const istruzioni = [db.prepare("INSERT INTO visite_giorni (giorno, pagina, visite) VALUES (?, ?, 1) ON CONFLICT(giorno, pagina) DO UPDATE SET visite = visite + 1").bind(giorno, pagina)];
  if (nuovo.meta.changes) istruzioni.push(db.prepare("INSERT INTO visite_unici (giorno, unici) VALUES (?, 1) ON CONFLICT(giorno) DO UPDATE SET unici = unici + 1").bind(giorno));
  await db.batch(istruzioni);
  return true;
}

export async function statistiche(db, url) {
  const giorni = Math.min(Math.max(parseInt(url.searchParams.get("giorni"), 10) || 30, 1), 365);
  const dal = giornoRoma(new Date(Date.now() - (giorni - 1) * 864e5));
  const [perGiorno, unici, perPagina, richieste] = await Promise.all([
    db.prepare("SELECT giorno, SUM(visite) AS visite FROM visite_giorni WHERE giorno >= ? GROUP BY giorno ORDER BY giorno").bind(dal).all(),
    db.prepare("SELECT giorno, unici FROM visite_unici WHERE giorno >= ?").bind(dal).all(),
    db.prepare("SELECT pagina, SUM(visite) AS visite FROM visite_giorni WHERE giorno >= ? GROUP BY pagina ORDER BY visite DESC").bind(dal).all(),
    db.prepare("SELECT substr(ricevuta,1,10) AS giorno, COUNT(*) AS n FROM richieste WHERE ricevuta >= ? GROUP BY giorno").bind(dal).all()
  ]);
  const mappaUnici = Object.fromEntries(unici.results.map((r) => [r.giorno, r.unici]));
  const mappaRichieste = Object.fromEntries(richieste.results.map((r) => [r.giorno, r.n]));
  const elenco = [];
  for (let i = giorni - 1; i >= 0; i--) {
    const g = giornoRoma(new Date(Date.now() - i * 864e5));
    const v = perGiorno.results.find((r) => r.giorno === g)?.visite || 0;
    elenco.push({ giorno: g, visite: v, unici: mappaUnici[g] || 0, richieste: mappaRichieste[g] || 0 });
  }
  const somma = (k) => elenco.reduce((t, r) => t + r[k], 0);
  return { giorni, giorni_elenco: elenco, pagine: perPagina.results, totali: { visite: somma("visite"), unici: somma("unici"), richieste: somma("richieste") } };
}

// Pulizia giornaliera: le impronte di ieri si cancellano; i numeri aggregati si tengono 14 mesi
export async function pulisciVisite(db) {
  const oggi = giornoRoma(), limite = giornoRoma(new Date(Date.now() - 14 * 30.5 * 864e5));
  await db.batch([
    db.prepare("DELETE FROM visitatori_giorno WHERE giorno < ?").bind(oggi),
    db.prepare("DELETE FROM visite_giorni WHERE giorno < ?").bind(limite),
    db.prepare("DELETE FROM visite_unici WHERE giorno < ?").bind(limite)
  ]);
}
