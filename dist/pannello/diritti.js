import {api, avviso, campo, conferma, giorno, h, oggi, prova, riempi, scaricaFile, scheda, vuoto} from './ui.js';

const DIRITTI = {accesso: 'Accesso ai dati', rettifica: 'Rettifica', cancellazione: 'Cancellazione', limitazione: 'Limitazione', opposizione: 'Opposizione', portabilita: 'Portabilità', revoca_consenso: 'Revoca del consenso'};
const STATI = {aperta: 'Aperta', evasa: 'Evasa', rifiutata: 'Rifiutata'};

export async function mostra(vista, {aggiorna}) {
  const {interessati} = await api('GET', 'interessati');
  const ricarica = () => mostra(vista, {aggiorna}).then(aggiorna);
  const email = h('input', {type: 'text', maxlength: 320, placeholder: 'email o telefono'});
  const diritto = h('select', {}, Object.entries(DIRITTI).map(([k, v]) => h('option', {value: k}, v)));
  const ricevuta = h('input', {type: 'date', value: oggi(), max: oggi()});
  const descrizione = h('textarea', {rows: 2, maxlength: 1500, placeholder: 'Cosa ha chiesto (facoltativo)'});
  const cerca = h('input', {type: 'text', placeholder: 'email o telefono della persona'});
  const esito = h('div');
  const giorniAl = s => Math.ceil((Date.parse(s + 'T23:59:59') - Date.now()) / 864e5);

  riempi(vista, h('h1', {}, 'Diritti degli interessati'),
    h('p', {class: 'piccolo'}, 'Chiunque può chiederti di vedere, correggere, cancellare o portare altrove i suoi dati (artt. 15-22 GDPR). Devi rispondere entro 1 mese, anche se la richiesta arriva a voce o per email. Prima di dare dati a qualcuno assicurati che sia davvero la persona (per esempio rispondendo all’indirizzo con cui ha scritto).'),
    scheda('Cerca i dati di una persona',
      h('div', {class: 'riga-campo'}, cerca,
        h('button', {class: 'button outline', onclick: async () => {
          if (!cerca.value.trim()) return;
          const d = await prova(() => api('GET', 'interessati/dati?email=' + encodeURIComponent(cerca.value.trim())));
          if (!d) return;
          riempi(esito, h('p', {}, `Trovate ${d.richieste.length} richieste e ${d.consensi.length} consensi per ${d.email}.`),
            h('div', {class: 'azioni'},
              h('button', {class: 'button outline', onclick: () => scaricaFile(`dati-${d.email}.json`, JSON.stringify(d, null, 2), 'application/json')}, 'Scarica i dati (accesso e portabilità)'),
              h('button', {class: 'button outline pericolo', onclick: async () => {
                if (!(await conferma('Cancellare tutti i dati?', `Richieste, note e storico di ${d.email} spariscono per sempre. Nel registro dei consensi l’email diventa un’impronta irreversibile: resta la prova, non la persona.`, {si: 'Cancella tutto', pericolo: true}))) return;
                const r = await prova(() => api('DELETE', 'interessati/dati?email=' + encodeURIComponent(d.email)));
                if (r) { avviso(`Cancellate ${r.richieste_cancellate} richieste.`); riempi(esito); }
              }}, 'Cancella tutti i dati')));
        }}, 'Cerca')), esito),
    scheda('Registra una richiesta ricevuta',
      h('div', {class: 'griglia-campi'}, campo('Chi (email o telefono)', email), campo('Cosa chiede', diritto), campo('Ricevuta il', ricevuta)),
      campo('Note', descrizione),
      h('button', {class: 'button primary', onclick: async () => { if (await prova(() => api('POST', 'interessati', {email: email.value, diritto: diritto.value, ricevuta: ricevuta.value, descrizione: descrizione.value}), 'Registrata')) ricarica(); }}, 'Registra')),
    scheda('Registro', interessati.length ? h('div', {class: 'tabella-scorri'}, h('table', {},
      h('thead', {}, h('tr', {}, ['Ricevuta', 'Chi', 'Diritto', 'Scadenza', 'Stato', ''].map(t => h('th', {}, t)))),
      h('tbody', {}, interessati.map(i => {
        const g = giorniAl(i.scadenza);
        return h('tr', {}, h('td', {}, giorno(i.ricevuta)), h('td', {}, i.email), h('td', {}, DIRITTI[i.diritto]),
          h('td', {}, giorno(i.scadenza), i.stato === 'aperta' ? h('small', {class: g < 0 ? 'allarme' : g <= 7 ? 'attenzione' : ''}, g < 0 ? 'scaduta' : `tra ${g} gg`) : null),
          h('td', {}, STATI[i.stato] + (i.risposta_il ? ' il ' + giorno(i.risposta_il) : '')),
          h('td', {}, i.stato === 'aperta' ? [
            h('button', {class: 'link', onclick: () => chiudi(i, 'evasa')}, 'evasa'), ' · ',
            h('button', {class: 'link', onclick: () => chiudi(i, 'rifiutata')}, 'rifiutata')] : i.esito));
      })))) : vuoto('Nessuna richiesta registrata.')));

  async function chiudi(i, stato) {
    const nota = prompt(stato === 'evasa' ? 'Cosa hai fatto? (per esempio: dati inviati, dati cancellati)' : 'Perché non puoi accontentarlo? (per esempio: obbligo di legge). Digli che può rivolgersi al Garante.', '');
    if (nota === null) return;
    if (await prova(() => api('PATCH', 'interessati/' + i.id, {stato, esito: nota}), 'Registro aggiornato')) ricarica();
  }
}
