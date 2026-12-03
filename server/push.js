// Notifiche push (standard Web Push: RFC 8030, cifratura RFC 8291, identificazione VAPID RFC 8292).
// Funzionano dentro il Worker, senza servizi esterni e senza costi (adattato da Parrucchieria). Su iPhone servono l'app installata sulla Home e iOS 16.4 o successivo.

const enc = new TextEncoder();

export const base64url = (byte) => {
  let s = "";
  for (const b of new Uint8Array(byte)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const daBase64url = (testo) => Uint8Array.from(atob(String(testo).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const unisci = (...parti) => { const t = new Uint8Array(parti.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parti) { t.set(p, i); i += p.length; } return t; };

// Servizi di notifica dei browser: l'indirizzo di iscrizione deve essere esattamente di uno di questi (Chrome/Android, Firefox, Safari/iPhone, Edge).
// Niente caratteri jolly larghi: altrimenti qualcuno potrebbe far inviare i messaggi a un indirizzo scelto da lui.
const SERVIZI_PUSH = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.push\.apple\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

export function indirizzoValido(indirizzo, env) {
  try {
    const u = new URL(indirizzo);
    if (env?.PUSH_LOCALE === "1" && u.protocol === "http:" && u.hostname === "127.0.0.1") return true;   // solo per le prove
    return u.protocol === "https:" && SERVIZI_PUSH.some((r) => r.test(u.hostname));
  } catch (e) { return false; }
}

// ---------- Chiavi VAPID: si creano da sole la prima volta e restano sul server ----------
let chiaviInMemoria = null;
export async function chiaviVapid(db) {
  if (chiaviInMemoria) return chiaviInMemoria;
  let righe = (await db.prepare("SELECT chiave, valore FROM config WHERE chiave IN ('_vapid_pub', '_vapid_priv')").all()).results;
  if (righe.length < 2) {
    const coppia = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pubblica = base64url(await crypto.subtle.exportKey("raw", coppia.publicKey));
    const privata = JSON.stringify(await crypto.subtle.exportKey("jwk", coppia.privateKey));
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO config (chiave, valore) VALUES ('_vapid_pub', ?)").bind(pubblica),
      db.prepare("INSERT OR IGNORE INTO config (chiave, valore) VALUES ('_vapid_priv', ?)").bind(privata),
    ]);
    righe = (await db.prepare("SELECT chiave, valore FROM config WHERE chiave IN ('_vapid_pub', '_vapid_priv')").all()).results;
  }
  const v = Object.fromEntries(righe.map((r) => [r.chiave, r.valore]));
  chiaviInMemoria = {
    pubblica: v._vapid_pub,
    privata: await crypto.subtle.importKey("jwk", JSON.parse(v._vapid_priv), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]),
  };
  return chiaviInMemoria;
}

// Intestazione di identificazione: dice al servizio di notifica che il messaggio arriva proprio da questo sito
export async function intestazioneVapid(chiavi, indirizzo, sito) {
  const testa = base64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = base64url(enc.encode(JSON.stringify({ aud: new URL(indirizzo).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sito })));
  const firma = base64url(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chiavi.privata, enc.encode(`${testa}.${corpo}`)));
  return `vapid t=${testa}.${corpo}.${firma}, k=${chiavi.pubblica}`;
}

// ---------- Cifratura del messaggio (aes128gcm, RFC 8291) ----------
async function hkdf(sale, segreto, info, lunghezza) {
  const chiave = await crypto.subtle.importKey("raw", segreto, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sale, info }, chiave, lunghezza * 8));
}

// p256dh e auth sono i due valori che il browser del destinatario consegna all'iscrizione
export async function cifraMessaggio(testo, p256dh, auth) {
  const chiavePubblicaUtente = daBase64url(p256dh);
  const segretoAuth = daBase64url(auth);
  const utente = await crypto.subtle.importKey("raw", chiavePubblicaUtente, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const efimera = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pubblicaEfimera = new Uint8Array(await crypto.subtle.exportKey("raw", efimera.publicKey));
  const condiviso = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: utente }, efimera.privateKey, 256));

  const ikm = await hkdf(segretoAuth, condiviso, unisci(enc.encode("WebPush: info\0"), chiavePubblicaUtente, pubblicaEfimera), 32);
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sale, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sale, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const chiaveAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrato = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, chiaveAes, unisci(enc.encode(testo), new Uint8Array([2]))));
  const dimensioneBlocco = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return unisci(sale, dimensioneBlocco, new Uint8Array([pubblicaEfimera.length]), pubblicaEfimera, cifrato);
}

// Invia un messaggio a un'iscrizione. Ritorna lo stato: 201 = consegnato al servizio, 404/410 = iscrizione non più valida.
export async function inviaMessaggio(db, iscrizione, messaggio, sito) {
  const corpo = await cifraMessaggio(JSON.stringify(messaggio), iscrizione.p256dh, iscrizione.auth);
  const risposta = await fetch(iscrizione.endpoint, {
    method: "POST",
    headers: {
      "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: "normal",
      authorization: await intestazioneVapid(await chiaviVapid(db), iscrizione.endpoint, sito),
    },
    body: corpo,
    redirect: "manual",                   // non si seguono mai reindirizzamenti verso altri indirizzi
    signal: AbortSignal.timeout(8000),    // un servizio che non risponde non blocca l'invio
  });
  if (risposta.status === 404 || risposta.status === 410) await db.prepare("DELETE FROM notifiche WHERE endpoint = ?").bind(iscrizione.endpoint).run();
  return risposta.status;
}
