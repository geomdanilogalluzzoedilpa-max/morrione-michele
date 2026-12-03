import {api, giorno, h, riempi, scheda, vuoto} from './ui.js';

const larghezza = (frazione) => { const e = h('span'); e.style.width = Math.max(frazione, 0) * 100 + '%'; return e; };
const numero = (valore, testo) => h('div', {class: 'numero'}, h('b', {}, String(valore)), h('small', {}, testo));

export async function mostra(vista) {
  const periodo = Number(sessionStorage.getItem('dg-periodo-visite')) || 30;
  const d = await api('GET', 'visite?giorni=' + periodo);
  const t = d.totali;
  const massimo = Math.max(1, ...d.giorni_elenco.map(g => g.visite));
  const massimoPagine = Math.max(1, ...d.pagine.map(p => p.visite));
  const scelta = h('select', {}, [[7, 'Ultimi 7 giorni'], [30, 'Ultimi 30 giorni'], [90, 'Ultimi 90 giorni'], [365, 'Ultimo anno']].map(([v, n]) => h('option', {value: v, selected: v === periodo}, n)));
  scelta.addEventListener('change', () => { sessionStorage.setItem('dg-periodo-visite', scelta.value); mostra(vista); });
  const conversione = t.unici ? (t.richieste / t.unici * 100).toFixed(1).replace('.', ',') + '%' : '–';

  riempi(vista, h('h1', {}, 'Visite al sito'),
    h('p', {class: 'piccolo'}, 'Conteggio anonimo: senza cookie e senza salvare indirizzi IP. Non sono contati i robot né chi ha attivato "Do Not Track". I visitatori distinti sono contati giorno per giorno: la stessa persona che torna in giorni diversi conta più volte.'),
    h('div', {class: 'filtri'}, scelta),
    h('div', {class: 'numeri'},
      numero(t.visite, 'pagine viste'),
      numero(t.unici, 'visitatori distinti (somma dei giorni)'),
      numero(t.richieste, 'richieste ricevute'),
      numero(conversione, 'richieste su visitatori')),
    t.visite ? null : scheda(null, vuoto('Ancora nessuna visita registrata nel periodo. Il conteggio parte dal giorno in cui pubblichi questa versione.')),
    scheda('Visite per giorno', (t.visite || t.richieste) ? h('div', {class: 'barre'}, [...d.giorni_elenco].reverse().filter(g => g.visite || g.richieste).map(g => h('div', {class: 'barra-riga'},
      h('span', {class: 'etichetta'}, giorno(g.giorno)),
      h('span', {class: 'asta'}, larghezza(g.visite / massimo)),
      h('b', {}, `${g.visite}${g.richieste ? ' · ' + g.richieste + ' ric.' : ''}`)))) : vuoto('Nessuna visita nel periodo.'), h('p', {class: 'piccolo'}, 'Sono mostrati solo i giorni con almeno una visita; i più recenti sono in alto.')),
    scheda('Pagine più viste', d.pagine.length ? h('div', {class: 'barre'}, d.pagine.map(p => h('div', {class: 'barra-riga'},
      h('span', {class: 'etichetta'}, p.pagina), h('span', {class: 'asta'}, larghezza(p.visite / massimoPagine)), h('b', {}, String(p.visite))))) : vuoto('Nessun dato.')));
}
