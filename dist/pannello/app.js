// Pannello dell'impresa Morrione Michele: accesso, menu e passaggio da una pagina all'altra.
import {api, avviso, chiave, ErroreChiave, h, riempi} from './ui.js';

const SEZIONI = [
  ['Lavoro', [['', 'Home', 'home'], ['richieste', 'Richieste', 'richieste']]],
  ['Privacy e registri', [['consensi', 'Consensi', 'consensi'], ['violazioni', 'Violazioni dei dati', 'violazioni'], ['diritti', 'Diritti degli interessati', 'diritti'], ['trattamenti', 'Trattamenti', 'trattamenti'], ['azioni', 'Registro delle azioni', 'azioni']]],
  ['Sito', [['visite', 'Visite', 'visite'], ['manutenzione', 'Manutenzione', 'manutenzione']]],
  ['Pannello', [['impresa', 'Dati dell’impresa', 'impresa'], ['notifiche', 'Notifiche', 'notifiche'], ['impostazioni', 'Impostazioni', 'impostazioni'], ['guida', 'Guida', 'guida']]]
];
const vista = document.querySelector('#vista');
let contatori = {richieste: 0, violazioni: 0, diritti: 0};
let timer = null;

function percorso() {
  const [pagina = '', id] = location.hash.replace(/^#\/?/, '').split('/');
  return {pagina, id};
}

function disegnaMenu() {
  const {pagina} = percorso();
  riempi(document.querySelector('#menu'), SEZIONI.map(([titolo, voci]) => h('div', {class: 'gruppo'}, h('p', {class: 'titolo-gruppo'}, titolo),
    voci.map(([vai, nome, id]) => {
      const n = contatori[id] || 0;
      return h('a', {href: '#/' + vai, 'aria-current': pagina === vai ? 'page' : false}, nome, n ? h('span', {class: 'conta', 'aria-label': n + ' da vedere'}, String(n)) : null);
    }))));
}

function mostraAccesso(messaggio = '') {
  clearInterval(timer);
  chiave.salva('');
  document.querySelector('#app').hidden = true;
  document.querySelector('#accesso').hidden = false;
  document.querySelector('#accesso-stato').textContent = messaggio;
  document.querySelector('#chiave').focus();
}

async function aggiornaContatori() {
  try {
    const r = await api('GET', 'riepilogo');
    contatori = {richieste: r.non_lette, violazioni: r.violazioni_aperte.length, diritti: r.interessati_aperti.length};
    const nuove = r.non_lette;
    document.title = (nuove ? `(${nuove}) ` : '') + 'Pannello | Morrione Michele';
    disegnaMenu();
  } catch (e) { if (e instanceof ErroreChiave) mostraAccesso('Sessione scaduta: entra di nuovo.'); }
}

async function disegna() {
  disegnaMenu();
  document.querySelector('#menu').classList.remove('aperto');
  document.querySelector('#apri-menu').setAttribute('aria-expanded', 'false');
  const {pagina, id} = percorso();
  const moduli = {'': 'home', richieste: 'richieste', consensi: 'consensi', violazioni: 'violazioni', diritti: 'diritti', trattamenti: 'trattamenti', azioni: 'azioni', visite: 'visite', manutenzione: 'manutenzione', notifiche: 'notifiche', impresa: 'impresa', impostazioni: 'impostazioni', guida: 'guida'};
  if (!(pagina in moduli)) return riempi(vista, h('section', {class: 'scheda'}, h('h1', {}, 'Pagina non trovata'), h('a', {href: '#/'}, 'Torna alla home')));
  riempi(vista, h('p', {class: 'vuoto'}, 'Caricamento…'));
  try {
    const modulo = await import(`./${moduli[pagina]}.js`);
    await modulo.mostra(vista, {id, aggiorna: aggiornaContatori});
    vista.focus({preventScroll: true});
  } catch (e) {
    if (e instanceof ErroreChiave) return mostraAccesso('Sessione scaduta: entra di nuovo.');
    riempi(vista, h('section', {class: 'scheda'}, h('h1', {}, 'Qualcosa non ha funzionato'), h('p', {}, e.message), h('button', {class: 'button outline', onclick: disegna}, 'Riprova')));
  }
}

async function entra() {
  try { await api('GET', 'verifica'); } catch (e) {
    return mostraAccesso(e instanceof ErroreChiave ? 'Sessione scaduta: entra di nuovo.' : e.message);
  }
  document.querySelector('#accesso').hidden = true;
  document.querySelector('#app').hidden = false;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  await aggiornaContatori();
  disegna();
  clearInterval(timer);
  timer = setInterval(aggiornaContatori, 60000);
}

document.querySelector('#form-accesso').addEventListener('submit', async evento => {
  evento.preventDefault();
  const campo = document.querySelector('#chiave');
  const stato = document.querySelector('#accesso-stato');
  const ricorda = document.querySelector('#ricorda').checked;
  stato.textContent = 'Controllo…';
  try {
    const r = await fetch('/api/accesso', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({chiave: campo.value.trim(), ricorda, nome: navigator.userAgent.includes('Mobile') ? 'Telefono' : 'Computer'})});
    const dati = await r.json().catch(() => ({}));
    if (!r.ok) { stato.textContent = r.status === 401 ? 'Chiave non accettata.' : dati.errore || 'Accesso non riuscito.'; return; }
    chiave.salva(dati.gettone, ricorda);
  } catch (e) { stato.textContent = 'Il server non risponde: controlla la connessione.'; return; }
  campo.value = '';
  await entra();
});
document.querySelector('#esci').addEventListener('click', async () => { try { await api('POST', 'esci', {}); } catch (e) { /* esce comunque */ } mostraAccesso(); });
document.querySelector('#apri-menu').addEventListener('click', evento => {
  const aperto = document.querySelector('#menu').classList.toggle('aperto');
  evento.currentTarget.setAttribute('aria-expanded', String(aperto));
});
window.addEventListener('hashchange', () => { if (!document.querySelector('#app').hidden) disegna(); });
window.addEventListener('pannello:contatori', aggiornaContatori);

if (chiave.leggi()) entra(); else mostraAccesso();
