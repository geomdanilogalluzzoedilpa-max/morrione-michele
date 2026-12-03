import {NOMI_STATO, api, avviso, campo, conferma, etichettaStato, giorno, h, inCsv, oggi, prova, quando, riempi, scaricaFile, scheda, vuoto} from './ui.js';

const MODELLI = {
  'Prima risposta': nome => `Buongiorno,\n\ngrazie per avermi scritto dal sito di DG Solutions. Ho letto con attenzione la sua richiesta.\n\nPer capire meglio da dove partire, possiamo sentirci a voce o scriverci: mi piacerebbe sapere come lavora oggi e quale passaggio le fa perdere più tempo.\n\nQuando le farebbe comodo?\n\nCordiali saluti,\nDanilo Galluzzo`,
  'Richiesta di dettagli': () => `Buongiorno,\n\ngrazie per la richiesta. Per capire cosa serve davvero, può dirmi:\n- quali strumenti o file usate oggi per questo lavoro;\n- chi li usa e quante persone sono coinvolte;\n- cosa vorrebbe che cambiasse per prima.\n\nBastano poche righe.\n\nCordiali saluti,\nDanilo Galluzzo`,
  'Proposta di chiamata': () => `Buongiorno,\n\ngrazie per la richiesta. Le propongo una breve chiamata per capire meglio l'esigenza e vedere se posso esserle utile.\n\nMi dica un giorno e una fascia oraria che le vanno bene e la richiamo io.\n\nCordiali saluti,\nDanilo Galluzzo`
};
const STATI = Object.keys(NOMI_STATO);
const urgenzaEtichetta = r => r.extra?.urgenza ? h('span', {class: r.extra.urgenza === 'Il prima possibile' ? 'allarme' : ''}, r.extra.urgenza) : '';

export async function mostra(vista, {id, aggiorna}) {
  return id ? dettaglio(vista, id, aggiorna) : elenco(vista);
}

async function elenco(vista) {
  const filtri = JSON.parse(sessionStorage.getItem('dg-filtri-richieste') || '{}');
  const q = h('input', {type: 'search', placeholder: 'Cerca per email o testo', value: filtri.q || ''});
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
      h('thead', {}, h('tr', {}, ['Ricevuta', 'Email', 'Area', 'Urgenza', 'Stato', 'Richiamo'].map(t => h('th', {}, t)))),
      h('tbody', {}, ultime.map(r => h('tr', {class: r.letta ? '' : 'non-letta'},
        h('td', {}, quando(r.ricevuta)), h('td', {}, h('a', {href: '#/richieste/' + r.id}, r.email, r.letta ? null : h('span', {class: 'nuova-etichetta'}, 'nuova'))),
        h('td', {}, r.area), h('td', {}, urgenzaEtichetta(r)), h('td', {}, etichettaStato(r.stato)), h('td', {}, giorno(r.prossimo_contatto))))))) : vuoto('Nessuna richiesta con questi filtri.'));
  };
  let attesa;
  q.addEventListener('input', () => { clearTimeout(attesa); attesa = setTimeout(() => carica().catch(e => avviso(e.message, true)), 300); });
  [stato, nuove, richiamo].forEach(e => e.addEventListener('change', () => carica().catch(e2 => avviso(e2.message, true))));
  riempi(vista, h('h1', {}, 'Richieste'),
    h('div', {class: 'filtri'}, q, stato, h('label', {class: 'scelta'}, nuove, 'Solo da leggere'), h('label', {class: 'scelta'}, richiamo, 'Da richiamare'),
      h('button', {class: 'button outline', onclick: () => scaricaFile(`richieste-${oggi()}.csv`, inCsv(['Ricevuta', 'Email', 'Area', 'Urgenza', 'Attività', 'Persone', 'Zona', 'Stato', 'Richiamo', 'Bisogni', 'Chi usa', 'Strumenti', 'Dettagli'],
        ultime.map(r => [r.ricevuta, r.email, r.area, r.extra?.urgenza, r.extra?.attivita, r.extra?.dimensione, r.extra?.zona, NOMI_STATO[r.stato], r.prossimo_contatto, r.obiettivi, r.utenti, r.strumenti, r.dettagli])), 'text/csv;charset=utf-8')}, 'Scarica CSV')),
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
  const email = h('a', {class: 'button primary', href: '#'}, 'Rispondi via email');
  const aggiornaLink = () => { email.href = `mailto:${r.email}?subject=${encodeURIComponent('Re: la tua richiesta a DG Solutions')}&body=${encodeURIComponent(MODELLI[modello.value]())}`; };
  modello.addEventListener('change', aggiornaLink); aggiornaLink();
  email.addEventListener('click', () => { if (r.stato === 'nuova') prova(() => api('PATCH', 'richieste/' + id, {stato: 'contattata'})); });
  const testoNota = h('textarea', {rows: 3, maxlength: 2000, placeholder: 'Annotazione interna (non la vede nessun altro)'});
  const riga = (t, v) => v && v.length ? [h('dt', {}, t), h('dd', {}, Array.isArray(v) ? v.join('\n') : v)] : [];
  riempi(vista,
    h('p', {}, h('a', {href: '#/richieste'}, '← Tutte le richieste')),
    h('h1', {}, r.email),
    h('p', {class: 'piccolo'}, `Ricevuta il ${quando(r.ricevuta)} · si cancella da sola il ${giorno(r.scade)}`),
    scheda('Gestione', h('div', {class: 'griglia-campi'},
      campo('Stato', stato),
      campo('Da richiamare il', h('div', {class: 'riga-campo'}, data, h('button', {class: 'button outline', onclick: salvaData}, 'Salva'))),
      campo('Modello di risposta', modello)), h('div', {class: 'azioni'}, email)),
    scheda('Cosa ha risposto', h('dl', {}, riga('Urgenza', r.extra?.urgenza), riga('Tipo di attività', r.extra?.attivita), riga('Persone che ci lavorano', r.extra?.dimensione), riga('Comune', r.extra?.zona), riga('Area di interesse', r.area), riga('Di cosa ha bisogno', r.obiettivi), riga('Chi userà lo strumento', r.utenti), riga('Cosa usa oggi', r.strumenti), riga('Dettagli', r.dettagli))),
    scheda('Note', h('div', {class: 'riga-campo'}, testoNota, h('button', {class: 'button outline', onclick: () => testoNota.value.trim() && prova(() => api('POST', `richieste/${id}/note`, {testo: testoNota.value}), 'Nota aggiunta').then(ricarica)}, 'Aggiungi')),
      note.length ? h('ul', {class: 'elenco'}, note.map(n => h('li', {}, h('small', {}, quando(n.tempo) + ' '), n.testo,
        h('button', {class: 'link', 'aria-label': 'Elimina la nota', onclick: () => prova(() => api('DELETE', `richieste/${id}/note/${n.id}`)).then(ricarica)}, 'elimina')))) : vuoto('Nessuna nota.')),
    scheda('Storico', h('ul', {class: 'elenco'}, storico.map(s => h('li', {}, h('small', {}, quando(s.tempo) + ' '), s.evento)))),
    scheda('Privacy', h('p', {class: 'piccolo'}, 'Per esportare o cancellare tutti i dati di questa persona usa "Diritti degli interessati". Qui puoi eliminare solo questa richiesta.'),
      h('div', {class: 'azioni'},
        h('a', {class: 'button outline', href: '#/diritti'}, 'Diritti degli interessati'),
        h('button', {class: 'button outline pericolo', onclick: async () => {
          if (await conferma('Eliminare la richiesta?', `La richiesta di ${r.email} sparisce per sempre, con note e storico. Il registro dei consensi resta.`, {si: 'Elimina', pericolo: true}))
            if (await prova(() => api('DELETE', 'richieste/' + id), 'Richiesta eliminata')) location.hash = '#/richieste';
        }}, 'Elimina la richiesta'))));
}
