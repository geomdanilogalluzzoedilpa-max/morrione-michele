import {api, campo, h, prova, quando, riempi, scheda} from './ui.js';

const aLocale = iso => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const daLocale = v => v ? new Date(v).toISOString() : '';

export async function mostra(vista) {
  const m = await api('GET', 'manutenzione');
  const ricarica = () => mostra(vista);
  const attiva = h('input', {type: 'checkbox', checked: m.attiva});
  const messaggio = h('textarea', {rows: 2, maxlength: 300, placeholder: 'Es. Sto aggiornando il sito. Torno online entro le 18.'}, m.messaggio);
  const da = h('input', {type: 'datetime-local', value: aLocale(m.da)});
  const a = h('input', {type: 'datetime-local', value: aLocale(m.a)});
  const avviso = h('textarea', {rows: 2, maxlength: 300, placeholder: 'Es. Il 12 dicembre dalle 22 alle 24 il sito sarà in manutenzione.'}, m.messaggio_programmato);
  const s = m.stato;
  const salva = ok => prova(() => api('PUT', 'manutenzione', {attiva: attiva.checked, messaggio: messaggio.value, da: daLocale(da.value), a: daLocale(a.value), messaggio_programmato: avviso.value}), ok).then(ricarica);
  riempi(vista, h('h1', {}, 'Manutenzione del sito'),
    h('p', {class: 'piccolo'}, 'Durante la manutenzione i visitatori vedono una pagina di avviso al posto del sito e non possono inviare richieste. Il pannello resta sempre raggiungibile.'),
    scheda('Stato attuale', h('p', {class: 's-grande ' + (s.attiva ? 'allarme' : '')}, s.attiva ? 'Il sito è IN MANUTENZIONE' : 'Il sito è online'),
      s.fine ? h('p', {class: 'piccolo'}, 'Fine prevista: ' + quando(s.fine)) : null,
      s.programmata ? h('p', {class: 'piccolo'}, `Manutenzione programmata dal ${quando(s.programmata.da)} al ${quando(s.programmata.a)}: sul sito compare già un avviso.`) : null),
    scheda('Mettilo in manutenzione adesso',
      h('label', {class: 'scelta'}, attiva, 'Sito in manutenzione (finché non lo spegni)'),
      campo('Messaggio per i visitatori', messaggio),
      h('div', {class: 'azioni'}, h('button', {class: 'button primary', onclick: () => salva(attiva.checked ? 'Sito in manutenzione' : 'Sito online')}, 'Salva'),
        h('a', {class: 'button outline', href: '/', target: '_blank', rel: 'noopener'}, 'Apri il sito'))),
    scheda('Programma un’interruzione',
      h('p', {class: 'piccolo'}, 'Da due settimane prima compare sul sito un avviso; all’ora scelta il sito passa in manutenzione da solo e torna online alla fine. Per annullare svuota le date e salva.'),
      h('div', {class: 'griglia-campi'}, campo('Dal', da), campo('Al', a)),
      campo('Avviso per i visitatori', avviso, 'Se lo lasci vuoto si usa il messaggio qui sopra.'),
      h('div', {class: 'azioni'}, h('button', {class: 'button primary', onclick: () => salva('Programmazione salvata')}, 'Salva'),
        h('button', {class: 'button outline', onclick: () => { da.value = ''; a.value = ''; avviso.value = ''; salva('Programmazione tolta'); }}, 'Togli la programmazione'))));
}
