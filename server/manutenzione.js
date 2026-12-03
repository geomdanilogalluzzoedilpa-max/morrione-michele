// Sito in manutenzione: manuale (interruttore) o programmata (da... a...). Il pannello resta sempre raggiungibile.
import { Errore, leggiConfig, scriviConfig, scriviLog, testoPulito } from "./util.js";

const PREDEFINITA = { attiva: false, messaggio: "", da: "", a: "", messaggio_programmato: "" };
const PREAVVISO_GIORNI = 14;
let copia = null, copiaDel = 0; // si rilegge al massimo ogni 20 secondi

export function calcolaStato(cfg, adesso = Date.now()) {
  const da = Date.parse(cfg.da), a = Date.parse(cfg.a);
  const inFinestra = !Number.isNaN(da) && !Number.isNaN(a) && adesso >= da && adesso < a;
  const attiva = Boolean(cfg.attiva) || inFinestra;
  const prossima = !attiva && !Number.isNaN(da) && adesso < da && da - adesso < PREAVVISO_GIORNI * 864e5;
  return {
    attiva,
    messaggio: cfg.messaggio || "Il sito è in manutenzione. Torno online al più presto.",
    fine: inFinestra && !cfg.attiva ? cfg.a : null,
    programmata: prossima ? { da: cfg.da, a: cfg.a || null, messaggio: cfg.messaggio_programmato || cfg.messaggio || "Manutenzione programmata." } : null
  };
}

export async function statoPubblico(db) {
  if (copia && Date.now() - copiaDel < 20000) return calcolaStato(copia);
  copia = { ...PREDEFINITA, ...(await leggiConfig(db, "manutenzione", {})) };
  copiaDel = Date.now();
  return calcolaStato(copia);
}

export const leggiManutenzione = async (db) => ({ ...PREDEFINITA, ...(await leggiConfig(db, "manutenzione", {})), stato: calcolaStato({ ...PREDEFINITA, ...(await leggiConfig(db, "manutenzione", {})) }) });

const dataOVuota = (v, nome) => {
  if (v === "" || v === null || v === undefined) return "";
  if (Number.isNaN(Date.parse(v))) throw new Errore(`${nome} non valida`, 400);
  return new Date(v).toISOString();
};

export async function salvaManutenzione(db, corpo) {
  const nuova = {
    attiva: Boolean(corpo?.attiva),
    messaggio: testoPulito(corpo?.messaggio, 300),
    da: dataOVuota(corpo?.da, "data di inizio"),
    a: dataOVuota(corpo?.a, "data di fine"),
    messaggio_programmato: testoPulito(corpo?.messaggio_programmato, 300)
  };
  if ((nuova.da && !nuova.a) || (!nuova.da && nuova.a)) throw new Errore("per programmare servono sia l'inizio sia la fine", 400);
  if (nuova.da && Date.parse(nuova.a) <= Date.parse(nuova.da)) throw new Errore("la fine deve essere dopo l'inizio", 400);
  await scriviConfig(db, "manutenzione", nuova);
  copia = null;
  await scriviLog(db, "manutenzione", nuova.attiva ? "Sito messo in manutenzione" : nuova.da ? `Programmata manutenzione dal ${nuova.da} al ${nuova.a}` : "Manutenzione disattivata");
  return { ...nuova, stato: calcolaStato(nuova) };
}

// Durante la manutenzione restano raggiungibili solo il pannello, le API e i file che servono alla pagina di avviso
const LIBERI = [/^\/api\//, /^\/pannello(\.html|\.css|\.js)?\/?$/, /^\/pannello\//, /^\/manutenzione(\.html|\.js)?$/, /^\/(style|sito)\.css$/, /^\/sito\.js$/, /^\/fonts\//, /^\/(logo|logo-intestazione|logo-completo|scena)\.webp$/, /^\/(favicon\.png|dg-marchio\.svg|icone-servizi\.svg)$/, /^\/icone\//, /^\/robots\.txt$/, /^\/sw\.js$/, /^\/manifest\.webmanifest$/, /^\/icone\//];
export const percorsoLibero = (percorso) => LIBERI.some((r) => r.test(percorso));
