import {api, campo, conferma, h, prova, quando, riempi, scheda, vuoto} from './ui.js';

export async function mostra(vista) {
  const [{log}, {bloccate}] = await Promise.all([api('GET', 'log'), api('GET', 'bloccate')]);
  const ricarica = () => mostra(vista);
  const valore = h('input', {type: 'text', maxlength: 255, placeholder: 'email@esempio.it oppure esempio.it'});
  const nota = h('input', {type: 'text', maxlength: 200, placeholder: 'Motivo (facoltativo)'});
  riempi(vista, h('h1', {}, 'Registro delle azioni'),
    h('p', {class: 'piccolo'}, 'Cosa è stato fatto nel pannello e quando. Non contiene indirizzi IP né contenuti delle richieste. Le voci si cancellano da sole dopo 12 mesi.'),
    scheda('Ultime azioni', log.length ? h('div', {class: 'tabella-scorri'}, h('table', {}, h('thead', {}, h('tr', {}, ['Quando', 'Azione', 'Dettaglio'].map(t => h('th', {}, t)))),
      h('tbody', {}, log.map(l => h('tr', {}, h('td', {}, quando(l.tempo)), h('td', {}, l.evento), h('td', {}, l.dettaglio)))))) : vuoto('Ancora nessuna azione.')),
    scheda('Indirizzi bloccati',
      h('p', {class: 'piccolo'}, 'Le richieste da questi indirizzi o domini sembrano accettate ma non arrivano nel pannello. Usalo per lo spam.'),
      h('div', {class: 'griglia-campi'}, campo('Email o dominio', valore), campo('Nota', nota)),
      h('button', {class: 'button outline', onclick: () => valore.value.trim() && prova(() => api('POST', 'bloccate', {valore: valore.value, nota: nota.value}), 'Bloccato').then(ricarica)}, 'Blocca'),
      bloccate.length ? h('ul', {class: 'elenco'}, bloccate.map(b => h('li', {}, h('b', {}, b.valore), b.nota ? ' · ' + b.nota : '',
        h('button', {class: 'link', onclick: () => prova(() => api('DELETE', 'bloccate/' + encodeURIComponent(b.valore)), 'Sbloccato').then(ricarica)}, 'sblocca')))) : vuoto('Nessun indirizzo bloccato.')));
}
