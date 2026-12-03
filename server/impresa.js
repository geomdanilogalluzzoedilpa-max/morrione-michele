// Dati dell'impresa mostrati sul sito (email, telefono, WhatsApp, indirizzo). Si compilano dal pannello.
import { Errore, leggiConfig, scriviConfig, testoPulito } from "./util.js";

const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,255}\.[A-Za-z]{2,}$/;
const TELEFONO = /^[+0-9 ()./-]{6,25}$/;
const VUOTI = { email: "", pec: "", telefono: "", whatsapp: "", indirizzo: "" };

export async function leggi(db) {
  return { ...VUOTI, ...(await leggiConfig(db, "impresa", {})) };
}

// Quello che vede il pubblico (la PEC compare solo dove serve, in privacy)
export async function pubblici(db) {
  const d = await leggi(db);
  return { email: d.email, pec: d.pec, telefono: d.telefono, whatsapp: d.whatsapp, indirizzo: d.indirizzo };
}

// WhatsApp: si salvano solo le cifre, con il prefisso 39 se manca (cellulari italiani)
export function normalizzaWhatsapp(valore) {
  if (!String(valore || "").trim()) return "";
  let n = String(valore).replace(/[^\d+]/g, "");
  n = n.replace(/^\+/, "").replace(/^00/, "");
  if (/^3\d{8,9}$/.test(n)) n = "39" + n;
  if (!/^\d{8,15}$/.test(n)) throw new Errore("il numero WhatsApp non è valido (esempio: 349 123 4567)", 400);
  return n;
}

export async function salva(db, corpo) {
  if (!corpo || typeof corpo !== "object") throw new Errore("dati non validi", 400);
  const email = testoPulito(corpo.email, 320).toLowerCase();
  const pec = testoPulito(corpo.pec, 320).toLowerCase();
  const telefono = testoPulito(corpo.telefono, 25);
  for (const [nome, v] of [["email", email], ["PEC", pec]]) if (v && !EMAIL.test(v)) throw new Errore(`l'indirizzo ${nome} non è valido`, 400);
  if (telefono && !TELEFONO.test(telefono)) throw new Errore("il telefono non è valido", 400);
  const dati = { email, pec, telefono, whatsapp: normalizzaWhatsapp(corpo.whatsapp), indirizzo: testoPulito(corpo.indirizzo, 160) };
  await scriviConfig(db, "impresa", dati);
  return dati;
}
