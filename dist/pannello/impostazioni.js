import {api, avviso, campo, chiave, conferma, h, oggi, prova, quando, riempi, scaricaFile, scheda, vuoto} from './ui.js';
import {cifra, decifra} from './cripto.js';

export async function mostra(vista) {
  const [{impostazioni: imp}, {sessioni}] = await Promise.all([api('GET', 'impostazioni'), api('GET', 'sessioni')]);
  const ricarica = () => mostra(vista);
  const mesi = h('input', {type: 'number', min: 1, max: 24, value: imp.conservazione_mesi});
  const ferma = h('input', {type: 'number', min: 1, max: 30, value: imp.giorni_richiesta_ferma});
  const esito = h('p', {class: 'piccolo', role: 'status'});
  const passwordBackup = h('input', {type: 'password', autocomplete: 'new-password', minlength: 10});
  const passwordRipeti = h('input', {type: 'password', autocomplete: 'new-password'});
  const file = h('input', {type: 'file', accept: '.dgbackup,application/octet-stream'});
  const passwordRipristino = h('input', {type: 'password', autocomplete: 'off'});
  const esitoRipristino = h('p', {class: 'piccolo', role: 'status'});
  riempi(vista, h('h1', {}, 'Impostazioni'),
    scheda('Conservazione dei dati',
      h('p', {class: 'piccolo'}, 'Le richieste si cancellano da sole dopo questo periodo (principio di limitazione della conservazione). Vale per le nuove richieste; quelle già ricevute mantengono la loro scadenza. Deve coincidere con quanto scritto nell’informativa privacy.'),
      h('div', {class: 'griglia-campi'}, campo('Mesi di conservazione delle richieste (1-24)', mesi), campo('Giorni dopo i quali una richiesta senza risposta è "ferma" (1-30)', ferma)),
      h('button', {class: 'button primary', onclick: () => prova(() => api('PUT', 'impostazioni', {...imp, conservazione_mesi: Number(mesi.value), giorni_richiesta_ferma: Number(ferma.value)}), 'Impostazioni salvate')}, 'Salva')),
    scheda('Pulizia',
      h('p', {class: 'piccolo'}, 'Ogni giorno, alle 7 circa, il sistema cancella da solo ciò che è scaduto: richieste, consensi oltre i 5 anni, voci del registro oltre i 12 mesi. Puoi lanciarla anche subito.'),
      h('button', {class: 'button outline', onclick: async () => { const r = await prova(() => api('POST', 'pulisci', {})); if (r) esito.textContent = `Cancellate: ${r.richieste} richieste, ${r.consensi} consensi, ${r.log} voci del registro.`; }}, 'Esegui la pulizia ora'), esito),
    scheda('Vecchio archivio',
      h('p', {class: 'piccolo'}, 'Se hai ricevuto richieste prima di questa versione, importale nel nuovo archivio (una volta sola).'),
      h('button', {class: 'button outline', onclick: async () => { const r = await prova(() => api('POST', 'migra-kv', {})); if (r) avviso(r.nota || `Importate ${r.importate} richieste.`); }}, 'Importa le richieste precedenti')),
    scheda('Copia di sicurezza',
      h('p', {class: 'piccolo'}, 'Scarica tutti i dati (richieste, note, registri, impostazioni) in un file cifrato con una password che scegli tu. Senza la password il file non si apre: conservala a parte e non perderla, non si può recuperare. Fai una copia almeno una volta al mese e conservala fuori dal pannello (cloud personale o chiavetta).'),
      h('div', {class: 'griglia-campi'}, campo('Password del file', passwordBackup), campo('Ripeti la password', passwordRipeti)),
      h('button', {class: 'button primary', onclick: scarica}, 'Scarica la copia cifrata')),
    scheda('Ripristina da una copia',
      h('p', {class: 'piccolo'}, 'ATTENZIONE: il ripristino sostituisce tutti i dati attuali con quelli del file. Fai prima una copia di quelli di adesso.'),
      h('div', {class: 'griglia-campi'}, campo('File della copia (.dgbackup)', file), campo('Password del file', passwordRipristino)),
      h('button', {class: 'button outline pericolo', onclick: ripristina}, 'Ripristina'), esitoRipristino),
    scheda('Accessi (sessioni aperte)',
      h('p', {class: 'piccolo'}, 'La chiave serve solo per entrare: il browser conserva un gettone che scade (12 ore, o 30 giorni con "Ricordami"). Se perdi un dispositivo, chiudi le sessioni e cambia la chiave.'),
      sessioni.length ? h('ul', {class: 'elenco'}, sessioni.map(s => h('li', {}, `${s.nome || 'Dispositivo'}${s.corrente ? ' (questo)' : ''} · entrato ${quando(s.creata)} · scade ${quando(s.scade)} `,
        s.corrente ? null : h('button', {class: 'link', onclick: () => prova(() => api('DELETE', 'sessioni/' + s.codice), 'Sessione chiusa').then(ricarica)}, 'chiudi')))) : vuoto('Nessuna sessione.'),
      h('button', {class: 'button outline pericolo', onclick: async () => {
        if (!(await conferma('Chiudere tutte le sessioni?', 'Tutti i dispositivi, compreso questo, dovranno rientrare con la chiave.', {si: 'Chiudi tutte', pericolo: true}))) return;
        if (await prova(() => api('POST', 'sessioni/chiudi-tutte', {}))) { chiave.salva(''); location.reload(); }
      }}, 'Esci da tutti i dispositivi')),
    scheda('Chiave del pannello',
      h('p', {class: 'piccolo'}, 'Per cambiarla (per esempio se perdi un dispositivo): apri il prompt dei comandi nella cartella dell\u2019app e lancia "node strumenti/installa.mjs --nuova-chiave". La vecchia smette subito di funzionare; poi chiudi le sessioni qui sopra. Se hai perso un dispositivo registra anche la violazione.'),
      h('a', {class: 'button outline', href: '#/violazioni'}, 'Registro delle violazioni')));

  async function scarica() {
    if (passwordBackup.value.length < 10) return avviso('Scegli una password di almeno 10 caratteri.', true);
    if (passwordBackup.value !== passwordRipeti.value) return avviso('Le due password non coincidono.', true);
    const dati = await prova(() => api('GET', 'backup'));
    if (!dati) return;
    avviso('Cifro il file (qualche secondo)…');
    scaricaFile(`dg-solutions-${oggi()}.dgbackup`, await cifra(JSON.stringify(dati), passwordBackup.value), 'application/octet-stream');
    passwordBackup.value = passwordRipeti.value = '';
    avviso('Copia scaricata.');
  }
  async function ripristina() {
    const f = file.files[0];
    if (!f || !passwordRipristino.value) return avviso('Scegli il file e scrivi la password.', true);
    let dati;
    try { dati = JSON.parse(await decifra(await f.text(), passwordRipristino.value)); } catch (e) { return avviso(e.message, true); }
    const n = Object.values(dati.tabelle || {}).reduce((t, r) => t + r.length, 0);
    if (!(await conferma('Ripristinare la copia?', `Il file è del ${String(dati.creato || '').slice(0, 10)} e contiene ${n} elementi. I dati attuali verranno sostituiti.`, {si: 'Ripristina', pericolo: true}))) return;
    const r = await prova(() => api('POST', 'ripristina', dati));
    if (r) { esitoRipristino.textContent = `Ripristinati ${r.ripristinate} elementi.`; passwordRipristino.value = ''; window.dispatchEvent(new Event('pannello:contatori')); }
  }
}
