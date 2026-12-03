import {api, campo, conferma, giorno, h, prova, quando, riempi, scheda, vuoto} from './ui.js';

const RISCHI = {da_valutare: 'Da valutare', improbabile: 'Improbabile per le persone', presente: 'C’è un rischio', elevato: 'Rischio elevato'};
const SINO = {da_decidere: 'Da decidere', si: 'Sì', no: 'No'};
const AVVISATI = {da_decidere: 'Da decidere', si: 'Sì', no: 'No', non_necessario: 'Non necessario'};
const aLocale = iso => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const select = (opzioni, valore) => h('select', {}, Object.entries(opzioni).map(([k, v]) => h('option', {value: k, selected: k === valore}, v)));

function scadenza72(v) {
  if (v.stato === 'chiusa' || v.notifica_garante !== 'da_decidere') return null;
  const ore = 72 - (Date.now() - Date.parse(v.scoperta)) / 3600e3;
  return ore > 0 ? `Restano circa ${Math.floor(ore)} ore per decidere se notificare il Garante.` : 'Le 72 ore sono passate: se notifichi, spiega il motivo del ritardo.';
}

export async function mostra(vista) {
  const {violazioni} = await api('GET', 'violazioni');
  const ricarica = () => mostra(vista);
  const modulo = (v = {}) => {
    const c = {
      scoperta: h('input', {type: 'datetime-local', value: aLocale(v.scoperta || new Date().toISOString()), required: true}),
      descrizione: h('textarea', {rows: 3, maxlength: 2000, required: true, placeholder: 'Cosa è successo e come te ne sei accorto'}, v.descrizione || ''),
      dati: h('input', {type: 'text', maxlength: 1000, value: v.dati_coinvolti || '', placeholder: 'Es. email e risposte del questionario'}),
      persone: h('input', {type: 'text', maxlength: 500, value: v.persone || '', placeholder: 'Quante e quali'}),
      rischio: select(RISCHI, v.rischio || 'da_valutare'),
      garante: select(SINO, v.notifica_garante || 'da_decidere'),
      motivo: h('textarea', {rows: 2, maxlength: 1500, placeholder: 'Se non notifichi: perché il rischio è improbabile'}, v.motivo_decisione || ''),
      avvisati: select(AVVISATI, v.interessati_avvisati || 'da_decidere'),
      azioni: h('textarea', {rows: 3, maxlength: 2000, placeholder: 'Cosa hai fatto e cosa cambi per evitare che riaccada'}, v.azioni || ''),
      stato: select({aperta: 'Aperta', chiusa: 'Chiusa'}, v.stato || 'aperta')
    };
    const salva = async evento => {
      evento.preventDefault();
      const corpo = {scoperta: new Date(c.scoperta.value).toISOString(), descrizione: c.descrizione.value, dati_coinvolti: c.dati.value, persone: c.persone.value, rischio: c.rischio.value,
        notifica_garante: c.garante.value, motivo_decisione: c.motivo.value, interessati_avvisati: c.avvisati.value, azioni: c.azioni.value, stato: c.stato.value};
      if (await prova(() => v.id ? api('PUT', 'violazioni/' + v.id, corpo) : api('POST', 'violazioni', corpo), 'Registro aggiornato')) ricarica();
    };
    return h('form', {class: 'scheda', onsubmit: salva},
      h('h2', {}, v.id ? `Violazione n. ${v.id}` : 'Registra una violazione'),
      h('div', {class: 'griglia-campi'}, campo('Quando l’hai scoperta', c.scoperta), campo('Stato', c.stato)),
      campo('Cosa è successo', c.descrizione), campo('Dati coinvolti', c.dati), campo('Persone coinvolte', c.persone),
      h('div', {class: 'griglia-campi'}, campo('Rischio per le persone', c.rischio), campo('Notificata al Garante?', c.garante), campo('Persone avvisate?', c.avvisati)),
      campo('Motivo della decisione', c.motivo, 'Obbligatorio se non notifichi: va scritto anche quando il rischio è improbabile.'),
      campo('Cosa è stato fatto', c.azioni),
      h('div', {class: 'azioni'}, h('button', {type: 'submit', class: 'button primary'}, 'Salva'), h('a', {class: 'button outline', href: '#/violazioni', onclick: e => { e.preventDefault(); ricarica(); }}, 'Annulla')));
  };
  const aperto = {v: null};
  const zona = h('div');
  const mostraModulo = v => { riempi(zona, modulo(v)); zona.scrollIntoView({behavior: 'smooth'}); };
  riempi(vista, h('h1', {}, 'Violazioni dei dati'),
    h('p', {class: 'piccolo'}, 'Una violazione è quando dati personali vengono persi, rubati, mostrati o modificati senza permesso (per esempio un dispositivo perso con la chiave del pannello, o una mail con dati inviata alla persona sbagliata). Il registro si compila sempre, anche se non si notifica nulla (art. 33, par. 5, GDPR).'),
    scheda('Cosa fare', h('ol', {class: 'elenco-num'},
      h('li', {}, 'Subito: cambia la chiave del pannello (Impostazioni) e, se hai perso un dispositivo, bloccalo o cancellalo da remoto. Segna l’ora in cui l’hai saputo: da lì partono le 72 ore.'),
      h('li', {}, 'Registra qui cosa è successo, quali dati e quante persone.'),
      h('li', {}, 'Entro 72 ore decidi: rischio improbabile → non si notifica, ma si scrive il motivo; c’è un rischio → notifica al Garante su garanteprivacy.it (sezione "Violazioni dei dati personali"); rischio elevato → avvisa anche le persone coinvolte, in parole semplici.'),
      h('li', {}, 'Annota cosa hai fatto per evitare che riaccada e chiudi la voce.'))),
    h('div', {class: 'azioni'}, h('button', {class: 'button primary', onclick: () => mostraModulo()}, 'Registra una violazione')),
    zona,
    scheda('Registro', violazioni.length ? h('div', {class: 'tabella-scorri'}, h('table', {},
      h('thead', {}, h('tr', {}, ['Scoperta', 'Cosa è successo', 'Rischio', 'Garante', 'Stato', ''].map(t => h('th', {}, t)))),
      h('tbody', {}, violazioni.map(v => h('tr', {}, h('td', {}, quando(v.scoperta)), h('td', {}, v.descrizione, scadenza72(v) ? h('small', {class: 'allarme'}, scadenza72(v)) : null),
        h('td', {}, RISCHI[v.rischio]), h('td', {}, SINO[v.notifica_garante]), h('td', {}, v.stato === 'aperta' ? 'Aperta' : 'Chiusa'),
        h('td', {}, h('button', {class: 'link', onclick: () => mostraModulo(v)}, 'apri'))))))) : vuoto('Nessuna violazione registrata. È una buona notizia: se capita, registrala qui.'),
      h('p', {class: 'piccolo'}, 'Il registro delle violazioni chiuse si conserva 5 anni.')));
}
