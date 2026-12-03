// Strumenti comuni del pannello: costruzione della pagina senza innerHTML, chiamate al server, avvisi.

export function h(nome, attributi, ...figli) {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(attributi || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden' || k === 'open') e[k] = Boolean(v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...figli.flat(Infinity).filter(f => f !== null && f !== undefined && f !== false));
  return e;
}
export const riempi = (contenitore, ...figli) => contenitore.replaceChildren(...figli.flat(Infinity).filter(Boolean));

const CHIAVE = 'dg-sessione-pannello';
// Nel browser si conserva solo il gettone di sessione, mai la chiave del pannello
export const chiave = {
  leggi() { try { return sessionStorage.getItem(CHIAVE) || localStorage.getItem(CHIAVE) || ''; } catch (e) { return ''; } },
  salva(valore, ricorda) {
    try {
      sessionStorage.removeItem(CHIAVE); localStorage.removeItem(CHIAVE);
      if (valore) (ricorda ? localStorage : sessionStorage).setItem(CHIAVE, valore);
    } catch (e) { /* senza archivio del browser si deve rientrare ogni volta */ }
  }
};

export class ErroreChiave extends Error {}

export async function api(metodo, percorso, corpo) {
  let risposta;
  try {
    risposta = await fetch('/api/' + percorso, {
      method: metodo, cache: 'no-store',
      headers: {Authorization: 'Bearer ' + chiave.leggi(), ...(corpo !== undefined ? {'Content-Type': 'application/json'} : {})},
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined
    });
  } catch (e) { throw new Error('Il server non risponde: controlla la connessione.'); }
  if (risposta.status === 401 && percorso !== 'accesso') throw new ErroreChiave('Sessione scaduta: entra di nuovo.');
  const dati = await risposta.json().catch(() => ({}));
  if (!risposta.ok) throw new Error(dati.errore || 'Errore del server (' + risposta.status + ').');
  return dati;
}

export function avviso(testo, errore = false) {
  const zona = document.querySelector('#avvisi');
  const e = h('div', {class: 'avviso' + (errore ? ' errore' : ''), role: errore ? 'alert' : 'status'}, testo);
  zona.append(e);
  setTimeout(() => e.remove(), errore ? 7000 : 3500);
}

// Esegue un'azione mostrando l'esito; in caso di errore avvisa e restituisce undefined
export async function prova(azione, ok) {
  try { const r = await azione(); if (ok) avviso(ok); return r === undefined ? true : r; }
  catch (e) { if (e instanceof ErroreChiave) throw e; avviso(e.message, true); }
}

export function conferma(titolo, testo, {si = 'Conferma', pericolo = false} = {}) {
  return new Promise(risolvi => {
    const finestra = h('dialog', {class: 'finestra'});
    const chiudi = esito => { finestra.close(); finestra.remove(); risolvi(esito); };
    finestra.append(h('h3', {}, titolo), h('p', {}, testo),
      h('div', {class: 'azioni'}, h('button', {type: 'button', class: 'button outline', onclick: () => chiudi(false)}, 'Annulla'),
        h('button', {type: 'button', class: 'button ' + (pericolo ? 'pericolo' : 'primary'), onclick: () => chiudi(true)}, si)));
    finestra.addEventListener('cancel', () => chiudi(false));
    document.body.append(finestra); finestra.showModal();
  });
}

export const quando = iso => iso ? new Date(iso).toLocaleString('it-IT', {dateStyle: 'medium', timeStyle: 'short'}) : '';
export const giorno = iso => iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('it-IT', {dateStyle: 'medium'}) : '';
export const oggi = () => new Date().toISOString().slice(0, 10);

export const campo = (etichetta, controllo, aiuto) => h('div', {class: 'campo'}, h('label', {}, etichetta, controllo), aiuto ? h('small', {}, aiuto) : null);

export function scaricaFile(nome, testo, tipo = 'text/plain;charset=utf-8') {
  const a = h('a', {href: URL.createObjectURL(new Blob([testo], {type: tipo})), download: nome});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
// CSV per Excel italiano: separatore ; e BOM. I valori che iniziano con = + - @ si neutralizzano (iniezione di formule).
export function inCsv(intestazioni, righe) {
  const cella = v => {
    let t = v === null || v === undefined ? '' : Array.isArray(v) ? v.join(' | ') : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  return '﻿' + [intestazioni.map(cella).join(';'), ...righe.map(r => r.map(cella).join(';'))].join('\r\n');
}

export const NOMI_STATO = {nuova: 'Nuova', in_valutazione: 'In valutazione', contattata: 'Contattata', preventivo: 'Preventivo', cliente: 'Cliente', chiusa: 'Chiusa', persa: 'Persa'};
export const etichettaStato = stato => h('span', {class: 'stato s-' + stato}, NOMI_STATO[stato] || stato);

export function scheda(titolo, ...contenuto) { return h('section', {class: 'scheda'}, titolo ? h('h2', {}, titolo) : null, ...contenuto); }
export const vuoto = testo => h('p', {class: 'vuoto'}, testo);

// Nome della persona che ha scritto (nome e cognome, altrimenti il recapito)
export const chi = r => [r.nome, r.cognome].filter(Boolean).join(' ') || r.email || r.telefono || 'Senza nome';
// Numero per WhatsApp: solo cifre, con il prefisso 39 per i cellulari italiani
export const numeroWhatsapp = t => { let n = String(t || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, ''); if (/^3\d{8,9}$/.test(n)) n = '39' + n; return n; };
