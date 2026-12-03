import {chi, api, etichettaStato, giorno, h, quando, riempi, scheda, vuoto} from './ui.js';

const riempita = frazione => { const e = h('span'); e.style.width = Math.round(frazione * 100) + '%'; return e; };
const barre = (righe, formato = v => v) => {
  const massimo = Math.max(1, ...righe.map(r => r.valore));
  return h('div', {class: 'barre'}, righe.map(r => h('div', {class: 'barra-riga'},
    h('span', {class: 'etichetta'}, r.etichetta),
    h('span', {class: 'asta'}, riempita(r.valore / massimo)),
    h('b', {}, formato(r.valore)))));
};
const numero = (valore, testo, vai) => h(vai ? 'a' : 'div', {class: 'numero', href: vai}, h('b', {}, String(valore)), h('small', {}, testo));

export async function mostra(vista) {
  const r = await api('GET', 'riepilogo');
  const aperte = ['nuova', 'in_valutazione', 'contattata', 'preventivo'].reduce((n, s) => n + (r.per_stato[s] || 0), 0);
  const attenzioni = [];
  r.violazioni_aperte.forEach(v => attenzioni.push(h('li', {}, h('a', {href: '#/violazioni'}, 'Violazione dei dati aperta'), ` dal ${giorno(v.scoperta)}: ${v.notifica_garante === 'da_decidere' ? 'decidi entro 72 ore se notificare il Garante' : 'da chiudere'}.`)));
  r.interessati_aperti.forEach(i => attenzioni.push(h('li', {}, h('a', {href: '#/diritti'}, 'Richiesta privacy'), ` (${i.diritto.replace('_', ' ')}) di ${i.email}: rispondi entro il ${giorno(i.scadenza)}.`)));
  if (r.totale && (r.giorni_dal_backup === null || r.giorni_dal_backup > 30)) attenzioni.push(h('li', {}, h('a', {href: '#/impostazioni'}, 'Copia di sicurezza'), r.giorni_dal_backup === null ? ': non ne hai ancora fatta una.' : `: l\u2019ultima è di ${r.giorni_dal_backup} giorni fa.`));
  if (r.giorni_dal_registro !== null && r.giorni_dal_registro > 365) attenzioni.push(h('li', {}, h('a', {href: '#/trattamenti'}, 'Registro dei trattamenti'), ': è passato più di un anno dall\u2019ultimo aggiornamento, rileggilo.'));
  r.richiami.forEach(x => attenzioni.push(h('li', {}, h('a', {href: '#/richieste/' + x.id}, 'Da richiamare'), ` ${chi(x)} (${giorno(x.prossimo_contatto)}).`)));
  r.ferme.forEach(x => attenzioni.push(h('li', {}, h('a', {href: '#/richieste/' + x.id}, 'Senza risposta'), ` ${chi(x)}, ricevuta il ${giorno(x.ricevuta)}.`)));
  riempi(vista,
    h('h1', {}, 'Home'),
    h('div', {class: 'numeri'},
      numero(r.non_lette, 'da leggere', '#/richieste'),
      numero(aperte, 'in corso', '#/richieste'),
      numero(r.totale, 'in totale'),
      numero(r.conversione + '%', 'diventate clienti'),
      numero(r.ore_primo_contatto === null ? '–' : r.ore_primo_contatto + ' h', 'tempo medio di risposta (30 gg)')),
    scheda('Da fare', attenzioni.length ? h('ul', {class: 'elenco'}, attenzioni) : vuoto('Niente in sospeso.')),
    h('div', {class: 'due-colonne'},
      scheda('Richieste per mese', r.per_mese.length ? barre(r.per_mese.map(m => ({etichetta: m.mese, valore: m.n}))) : vuoto('Ancora nessuna richiesta.')),
      scheda('Per area di interesse', r.per_area.length ? barre(r.per_area.map(a => ({etichetta: a.area, valore: a.n}))) : vuoto('Ancora nessuna richiesta.'))),
    scheda('Stato del servizio',
      h('p', {}, `Richieste ricevute oggi: ${r.limite_giornaliero.usate} su ${r.limite_giornaliero.massimo} (limite giornaliero contro lo spam).`),
      h('p', {class: 'piccolo'}, 'Il sito funziona sul piano gratuito di Cloudflare: lettura e scrittura dei dati restano ampiamente entro i limiti con questo volume di richieste.')));
}
