import {api, campo, h, prova, riempi, scheda} from './ui.js';

export async function mostra(vista) {
  const {impresa: d} = await api('GET', 'impresa');
  const email = h('input', {type: 'email', maxlength: 320, value: d.email, autocomplete: 'off', placeholder: 'nome@esempio.it'});
  const pec = h('input', {type: 'email', maxlength: 320, value: d.pec, autocomplete: 'off', placeholder: 'nome@pec.it'});
  const telefono = h('input', {type: 'tel', maxlength: 25, value: d.telefono, autocomplete: 'off', placeholder: '349 123 4567'});
  const whatsapp = h('input', {type: 'tel', maxlength: 25, value: d.whatsapp ? '+' + d.whatsapp : '', autocomplete: 'off', placeholder: '349 123 4567'});
  const indirizzo = h('input', {type: 'text', maxlength: 160, value: d.indirizzo, autocomplete: 'off', placeholder: 'Via, numero, CAP, comune'});
  riempi(vista, h('h1', {}, 'Dati dell’impresa'),
    scheda('Contatti mostrati sul sito',
      h('p', {class: 'piccolo'}, 'Quello che scrivi qui compare nella pagina Contatti e nella privacy. Se lasci un campo vuoto, quel contatto non viene mostrato. Il questionario sul sito funziona comunque.'),
      h('div', {class: 'griglia-campi'},
        campo('Email', email, 'Se c’è, si può scrivere anche con un messaggio email dal sito.'),
        campo('PEC', pec, 'Facoltativa. Compare solo nella privacy.'),
        campo('Telefono', telefono),
        campo('WhatsApp', whatsapp, 'Il numero a cui arrivano i messaggi WhatsApp.'),
        campo('Indirizzo', indirizzo, 'Facoltativo. Lascialo vuoto se non vuoi mostrarlo.')),
      h('button', {class: 'button primary', onclick: () => prova(() => api('PUT', 'impresa', {email: email.value, pec: pec.value, telefono: telefono.value, whatsapp: whatsapp.value, indirizzo: indirizzo.value}), 'Dati salvati.')}, 'Salva')));
}
