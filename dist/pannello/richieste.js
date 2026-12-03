import {NOMI_STATO, api, chi, numeroWhatsapp, avviso, campo, conferma, etichettaStato, giorno, h, inCsv, oggi, prova, quando, riempi, scaricaFile, scheda, vuoto} from './ui.js';

const MODELLI = {
  'Prima risposta': r => `Buongiorno ${r.nome},\n\ngrazie per averci scritto dal sito dell’Impresa Edile Morrione Michele. Abbiamo letto con attenzione la sua richiesta.\n\nPer capire bene il lavoro, la proponiamo di fissare un sopralluogo. Mi dica quando le farebbe comodo e ci organizziamo.\n\nCordiali saluti\nImpresa Edile Morrione Michele`,
  'Proposta di sopralluogo': r => `Buongiorno ${r.nome},\n\ngrazie per la richiesta. Per vedere il lavoro di persona le propongo un sopralluogo${r.extra?.comune ? ' a ' + r.extra.comune : ''}.\n\nMi indichi un giorno e una fascia oraria che le vanno bene e ci mettiamo d’accordo.\n\nCordiali saluti\nImpresa Edile Morrione Michele`,
  'Richiesta di dettagli': r => `Buongiorno ${r.nome},\n\ngrazie per la richiesta. Per capire meglio il lavoro, può dirmi:\n- dove si trova e di che tipo di immobile si tratta;\n- cosa vorrebbe realizzare, con le misure o una foto se le ha;\n- entro quando le servirebbe il lavoro.\n\nCordiali saluti\nImpresa Edile Morrione Michele`
};
const STATI = Object.keys(NOMI_STATO);
const quandoEtichetta = r => r.extra?.quando ? h('span', {class: r.extra.quando === 'Appena possibile' ? 'allarme' : ''}, r.extra.quando) : '';

export async function mostra(vista, {id, aggiorna}) {
  return id ? dettaglio(vista, id, aggiorna) : elenco(vista);
}

async function elenco(vista) {
  const filtri = JSON.parse(sessionStorage.getItem('dg-filtri-richieste') || '{}');
  const q = h('input', {type: 'search', placeholder: 'Cerca per nome, telefono, email o testo', value: filtri.q || ''});
  const stato = h('select', {}, h('option', {value: ''}, 'Tutti gli stati'), STATI.map(s => h('option', {value: s, selected: filtri.stato === s}, NOMI_STATO[s])));
  const nuove = h('input', {type: 'checkbox', checked: filtri.nuove});
  const richiamo = h('input', {type: 'checkbox', checked: filtri.richiamo});
  const corpo = h('div');
  let ultime = [];
  const carica = async () => {
    const f = {q: q.value.trim(), stato: stato.value, nuove: nuove.checked, richiamo: richiamo.checked};
    sessionStorage.setItem('dg-filtri-richieste', JSON.stringify(f));
    const p = new URLSearchParams();
    if (f.q) p.set('q', f.q); if (f.stato) p.set('stato', f.stato); if (f.nuove) p.set('nuove', '1'); if (f.richiamo) p.set('richiamo', '1');
    ultime = (await api('GET', 'richieste?' + p)).richieste;
    riempi(corpo, ultime.length ? h('div', {class: 'tabella-scorri'}, h('table', {},
      h('thead', {}, h('tr', {}, ['Ricevuta', 'Chi', 'Richiesta', 'Lavori', 'Entro quando', 'Stato', 'Richiamo'].map(t => h('th', {}, t)))),
      h('tbody', {}, ultime.map(r => h('tr', {class: r.letta ? '' : 'non-letta'},
        h('td', {}, quando(r.ricevuta)), h('td', {}, h('a', {href: '#/richieste/' + r.id}, chi(r), r.letta ? null : h('span', {class: 'nuova-etichetta'}, 'nuova'))),
        h('td', {}, r.area), h('td', {}, r.obiettivi.join(', ')), h('td', {}, quandoEtichetta(r)), h('td', {}, etichettaStato(r.stato)), h('td', {}, giorno(r.prossimo_contatto))))))) : vuoto('Nessuna richiesta con questi filtri.'));
  };
  let attesa;
  q.addEventListener('input', () => { clearTimeout(attesa); attesa = setTimeout(() => carica().catch(e => avviso(e.message, true)), 300); });
  [stato, nuove, richiamo].forEach(e => e.addEventListener('change', () => carica().catch(e2 => avviso(e2.message, true))));
  riempi(vista, h('h1', {}, 'Richieste'),
    h('div', {class: 'filtri'}, q, stato, h('label', {class: 'scelta'}, nuove, 'Solo da leggere'), h('label', {class: 'scelta'}, richiamo, 'Da richiamare'),
      h('button', {class: 'button outline', onclick: () => scaricaFile(`richieste-${oggi()}.csv`, inCsv(['Ricevuta', 'Nome', 'Cognome', 'Email', 'Telefono', 'Richiesta', 'Lavori', 'Immobile', 'Comune', 'Entro quando', 'Stato', 'Richiamo', 'Descrizione'],
        ultime.map(r => [r.ricevuta, r.nome, r.cognome, r.email, r.telefono, r.area, r.obiettivi, r.extra?.immobile, r.extra?.comune, r.extra?.quando, NOMI_STATO[r.stato], r.prossimo_contatto, r.dettagli])), 'text/csv;charset=utf-8')}, 'Scarica CSV')),
    corpo);
  await carica();
}

async function dettaglio(vista, id, aggiorna) {
  const {richiesta: r, note, storico} = await api('GET', 'richieste/' + id);
  aggiorna();
  const ricarica = () => dettaglio(vista, id, aggiorna);
  const stato = h('select', {}, STATI.map(s => h('option', {value: s, selected: r.stato === s}, NOMI_STATO[s])));
  stato.addEventListener('change', () => prova(() => api('PATCH', 'richieste/' + id, {stato: stato.value}), 'Stato aggiornato').then(ricarica));
  const data = h('input', {type: 'date', value: r.prossimo_contatto || ''});
  const salvaData = () => prova(() => api('PATCH', 'richieste/' + id, {prossimo_contatto: data.value || null}), data.value ? 'Richiamo fissato' : 'Richiamo tolto').then(ricarica);
  const modello = h('select', {}, Object.keys(MODELLI).map(n => h('option', {}, n)));
  const segnaContattata = () => { if (r.stato === 'nuova') prova(() => api('PATCH', 'richieste/' + id, {stato: 'contattata'})); };
  const email = r.email ? h('a', {class: 'button primary', href: '#'}, 'Rispondi via email') : null;
  const aggiornaLink = () => { if (email) email.href = `mailto:${r.email}?subject=${encodeURIComponent('Re: la tua richiesta all’Impresa Edile Morrione Michele')}&body=${encodeURIComponent(MODELLI[modello.value](r))}`; };
  modello.addEventListener('change', aggiornaLink); aggiornaLink();
  email?.addEventListener('click', segnaContattata);
  const chiama = r.telefono ? h('a', {class: 'button primary', href: 'tel:' + r.telefono.replace(/[^\d+]/g, '')}, 'Chiama') : null;
  chiama?.addEventListener('click', segnaContattata);
  const whatsapp = r.telefono ? h('a', {class: 'button outline', target: '_blank', rel: 'noopener', href: '#'}, 'Scrivi su WhatsApp') : null;
  const aggiornaWa = () => { if (whatsapp) whatsapp.href = `https://wa.me/${numeroWhatsapp(r.telefono)}?text=${encodeURIComponent(MODELLI[modello.value](r))}`; };
  modello.addEventListener('change', aggiornaWa); aggiornaWa();
  whatsapp?.addEventListener('click', segnaContattata);
  const testoNota = h('textarea', {rows: 3, maxlength: 2000, placeholder: 'Annotazione interna (non la vede nessun altro)'});
  const riga = (t, v) => v && v.length ? [h('dt', {}, t), h('dd', {}, Array.isArray(v) ? v.join('\n') : v)] : [];
  riempi(vista,
    h('p', {}, h('a', {href: '#/richieste'}, '← Tutte le richieste')),
    h('h1', {}, chi(r)),
    h('p', {}, [r.telefono ? h('a', {href: 'tel:' + r.telefono.replace(/[^\d+]/g, '')}, r.telefono) : null, r.telefono && r.email ? ' · ' : '', r.email ? h('a', {href: 'mailto:' + r.email}, r.email) : null]),
    h('p', {class: 'piccolo'}, `Ricevuta il ${quando(r.ricevuta)} · si cancella da sola il ${giorno(r.scade)}`),
    scheda('Gestione', h('div', {class: 'griglia-campi'},
      campo('Stato', stato),
      campo('Da richiamare il', h('div', {class: 'riga-campo'}, data, h('button', {class: 'button outline', onclick: salvaData}, 'Salva'))),
      campo('Modello di risposta', modello)), h('div', {class: 'azioni'}, chiama, whatsapp, email)),
    scheda('Cosa ha chiesto', h('dl', {}, riga('Richiesta', r.area), riga('Lavori', r.obiettivi), riga('Tipo di immobile', r.extra?.immobile), riga('Comune', r.extra?.comune), riga('Entro quando', r.extra?.quando), riga('Descrizione', r.dettagli))),
    scheda('Note', h('div', {class: 'riga-campo'}, testoNota, h('button', {class: 'button outline', onclick: () => testoNota.value.trim() && prova(() => api('POST', `richieste/${id}/note`, {testo: testoNota.value}), 'Nota aggiunta').then(ricarica)}, 'Aggiungi')),
      note.length ? h('ul', {class: 'elenco'}, note.map(n => h('li', {}, h('small', {}, quando(n.tempo) + ' '), n.testo,
        h('button', {class: 'link', 'aria-label': 'Elimina la nota', onclick: () => prova(() => api('DELETE', `richieste/${id}/note/${n.id}`)).then(ricarica)}, 'elimina')))) : vuoto('Nessuna nota.')),
    scheda('Storico', h('ul', {class: 'elenco'}, storico.map(s => h('li', {}, h('small', {}, quando(s.tempo) + ' '), s.evento)))),
    scheda('Privacy', h('p', {class: 'piccolo'}, 'Per esportare o cancellare tutti i dati di questa persona usa "Diritti degli interessati". Qui puoi eliminare solo questa richiesta.'),
      h('div', {class: 'azioni'},
        h('a', {class: 'button outline', href: '#/diritti'}, 'Diritti degli interessati'),
        h('button', {class: 'button outline pericolo', onclick: async () => {
          if (await conferma('Eliminare la richiesta?', `La richiesta di ${chi(r)} sparisce per sempre, con note e storico. Il registro dei consensi resta.`, {si: 'Elimina', pericolo: true}))
            if (await prova(() => api('DELETE', 'richieste/' + id), 'Richiesta eliminata')) location.hash = '#/richieste';
        }}, 'Elimina la richiesta'))));
}
