import {api, avviso, campo, giorno, h, inCsv, oggi, prova, quando, riempi, scaricaFile, scheda, vuoto} from './ui.js';

export async function mostra(vista) {
  const [{consensi}, {versioni}] = await Promise.all([api('GET', 'consensi'), api('GET', 'informativa')]);
  const ricarica = () => mostra(vista);
  const nota = h('input', {type: 'text', maxlength: 300, placeholder: 'Cosa è cambiato nell’informativa'});
  riempi(vista, h('h1', {}, 'Registro dei consensi'),
    h('p', {class: 'piccolo'}, 'Ogni volta che un visitatore invia una richiesta, il sistema registra chi, quando, quale versione dell’informativa e l’impronta del testo accettato: è la tua prova (artt. 5.2 e 7.1 GDPR). Si conserva 5 anni.'),
    h('div', {class: 'azioni'}, h('button', {class: 'button outline', onclick: () => scaricaFile(`registro-consensi-${oggi()}.csv`, inCsv(['Data e ora', 'Email', 'Scelta', 'Esito', 'Versione informativa', 'Impronta del testo', 'Testo accettato'],
      consensi.map(c => [c.tempo, c.email, c.tipo === 'invio_richiesta' ? 'Invio richiesta' : c.tipo, c.esito, c.versione, c.impronta, c.testo])), 'text/csv;charset=utf-8')}, 'Scarica CSV'),
      h('button', {class: 'button outline', onclick: () => window.print()}, 'Stampa')),
    scheda('Consensi registrati', consensi.length ? h('div', {class: 'tabella-scorri'}, h('table', {},
      h('thead', {}, h('tr', {}, ['Data e ora', 'Contatto', 'Esito', 'Versione'].map(t => h('th', {}, t)))),
      h('tbody', {}, consensi.map(c => h('tr', {}, h('td', {}, quando(c.tempo)), h('td', {}, c.email), h('td', {}, c.esito === 'accettato' ? 'Accettato' : c.esito), h('td', {}, c.versione)))))) : vuoto('Ancora nessun consenso: compaiono quando qualcuno invia una richiesta.')),
    scheda('Versioni dell’informativa',
      h('p', {class: 'piccolo'}, 'Quando modifichi il testo di privacy.html e ripubblichi il sito, registra qui la nuova versione: i consensi successivi riporteranno la nuova data.'),
      h('div', {class: 'riga-campo'}, nota, h('button', {class: 'button outline', onclick: () => nota.value.trim() && prova(() => api('POST', 'informativa', {nota: nota.value}), 'Versione registrata').then(ricarica)}, 'Registra nuova versione')),
      h('ul', {class: 'elenco'}, [...versioni].reverse().map(v => h('li', {}, h('b', {}, v.versione), ' · ' + v.nota)))));
}
