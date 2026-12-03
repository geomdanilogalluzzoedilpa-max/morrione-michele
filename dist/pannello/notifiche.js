import {api, avviso, h, prova, quando, riempi, scheda, vuoto} from './ui.js';

const aUint8 = base64url => Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const AVVISI = [['avvisi_nuove', 'Nuova richiesta dal sito'], ['avvisi_scadenze', 'Richiami, richieste senza risposta, richieste privacy in scadenza'], ['avvisi_sicurezza', 'Sicurezza: accessi bloccati, violazioni da decidere']];

export async function mostra(vista) {
  const [{dispositivi}, {impostazioni: imp}] = await Promise.all([api('GET', 'notifiche/dispositivi'), api('GET', 'impostazioni')]);
  const ricarica = () => mostra(vista);
  const supporto = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const registrazione = supporto ? await navigator.serviceWorker.ready.catch(() => null) : null;
  const iscritto = registrazione ? await registrazione.pushManager.getSubscription() : null;

  async function attiva() {
    const permesso = await Notification.requestPermission();
    if (permesso !== 'granted') return avviso('Le notifiche sono bloccate: consentile dalle impostazioni del browser.', true);
    const {chiave} = await api('GET', 'notifiche/chiave');
    const sub = await registrazione.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: aUint8(chiave)});
    await api('POST', 'notifiche/iscrivi', {iscrizione: sub.toJSON(), nome: navigator.userAgent.includes('Mobile') ? 'Telefono' : 'Computer'});
    avviso('Notifiche attivate su questo dispositivo.');
  }
  async function disattiva() {
    await api('POST', 'notifiche/rimuovi', {endpoint: iscritto.endpoint});
    await iscritto.unsubscribe();
    avviso('Notifiche disattivate su questo dispositivo.');
  }
  const caselle = AVVISI.map(([k, t]) => [k, h('input', {type: 'checkbox', checked: imp[k]}), t]);
  const salvaScelte = () => prova(() => api('PUT', 'impostazioni', {...imp, ...Object.fromEntries(caselle.map(([k, e]) => [k, e.checked]))}), 'Scelte salvate');

  riempi(vista, h('h1', {}, 'Notifiche'),
    h('p', {class: 'piccolo'}, 'Ricevi un avviso sul telefono o sul computer quando arriva una richiesta o c’è qualcosa da fare. Sono gratuite e cifrate; nell’avviso non compaiono email né testi delle richieste.'),
    scheda('Questo dispositivo',
      !supporto ? h('p', {}, 'Questo browser non supporta le notifiche.') :
      h('div', {}, h('p', {}, iscritto ? 'Le notifiche sono attive.' : 'Le notifiche non sono attive.'),
        h('div', {class: 'azioni'},
          iscritto ? h('button', {class: 'button outline', onclick: () => prova(disattiva).then(ricarica)}, 'Disattiva') : h('button', {class: 'button primary', onclick: () => prova(attiva).then(ricarica)}, 'Attiva le notifiche'),
          h('button', {class: 'button outline', onclick: () => prova(() => api('POST', 'notifiche/prova', {}), 'Inviata una notifica di prova')}, 'Invia una prova'))),
      h('p', {class: 'piccolo'}, 'Su iPhone e iPad: apri il pannello da Safari, tocca Condividi → "Aggiungi alla schermata Home", poi apri il pannello dall’icona e attiva le notifiche (serve iOS 16.4 o successivo).')),
    scheda('Quali avvisi ricevere', caselle.map(([k, e, t]) => h('label', {class: 'scelta'}, e, t)), h('div', {class: 'azioni'}, h('button', {class: 'button primary', onclick: salvaScelte}, 'Salva'))),
    scheda('Dispositivi registrati', dispositivi.length ? h('ul', {class: 'elenco'}, dispositivi.map(d => h('li', {}, `${d.nome || 'Dispositivo'} · dal ${quando(d.creata)} `,
      h('button', {class: 'link', onclick: () => prova(() => api('DELETE', 'notifiche/dispositivi/' + encodeURIComponent(d.endpoint)), 'Dispositivo tolto').then(ricarica)}, 'togli')))) : vuoto('Nessun dispositivo registrato.')));
}
