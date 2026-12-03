// Cifratura della copia di sicurezza nel browser: password → chiave (PBKDF2) → AES-GCM. Il server non vede mai la password.
const ITERAZIONI = 600000;
const codifica = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const decodifica = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

async function chiaveDa(password, sale, iterazioni) {
  const materiale = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt: sale, iterations: iterazioni, hash: 'SHA-256'}, materiale, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}

export async function cifra(testo, password) {
  const sale = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const chiave = await chiaveDa(password, sale, ITERAZIONI);
  const dati = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, chiave, new TextEncoder().encode(testo));
  // codifica a pezzi per non superare i limiti degli argomenti con file grandi
  let bin = ''; const byte = new Uint8Array(dati); for (let i = 0; i < byte.length; i += 8192) bin += String.fromCharCode(...byte.subarray(i, i + 8192));
  return JSON.stringify({formato: 'dgbackup-1', kdf: 'PBKDF2-SHA256', iterazioni: ITERAZIONI, sale: codifica(sale), iv: codifica(iv), dati: btoa(bin)});
}

export async function decifra(busta, password) {
  let b;
  try { b = JSON.parse(busta); } catch (e) { throw new Error('Il file non è una copia di sicurezza dell’impresa Morrione Michele.'); }
  if (b.formato !== 'dgbackup-1' || !b.sale || !b.iv || !b.dati) throw new Error('Il file non è una copia di sicurezza dell’impresa Morrione Michele.');
  const iterazioni = Number(b.iterazioni);
  if (!Number.isInteger(iterazioni) || iterazioni < 100000 || iterazioni > 5000000) throw new Error('File non valido.');
  try {
    const chiave = await chiaveDa(password, decodifica(b.sale), iterazioni);
    const chiaro = await crypto.subtle.decrypt({name: 'AES-GCM', iv: decodifica(b.iv)}, chiave, decodifica(b.dati));
    return new TextDecoder().decode(chiaro);
  } catch (e) { throw new Error('Password sbagliata o file rovinato.'); }
}
