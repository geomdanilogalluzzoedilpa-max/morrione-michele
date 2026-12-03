const area = document.querySelector('#area');
const esigenza = document.querySelector('#esigenza');
const status = document.querySelector('#status');
const brief = document.querySelector('#brief');
const onlineRequest = document.querySelector('#online-request');
// Casella di contatto (provvisoria: sostituire con quella dedicata quando sarà pronta).
const contactEmail = 'geom.danilogalluzzo@gmail.com';

const form = document.querySelector('#questionario');
const passi = [...document.querySelectorAll('.passo')];
const nomiPassi = ['Chi sei', 'Cosa ti serve', 'Quanto è urgente', 'Controlla e invia'];
let passoCorrente = 0;

const valoriScelti = name => [...form.querySelectorAll(`input[name="${name}"]:checked:not(:disabled)`)].map(input => input.value);

// Mostra solo le domande dell'area scelta; quelle nascoste non vengono inviate
function aggiornaArea() {
  const scelta = area.value;
  document.querySelectorAll('.blocco-area').forEach(blocco => {
    const attivo = blocco.dataset.area === scelta;
    blocco.hidden = !attivo;
    blocco.querySelectorAll('input').forEach(input => { input.disabled = !attivo; });
  });
  const conStrumenti = scelta === 'Supporto operativo per l’edilizia' || scelta === 'Servizi digitali';
  const strumenti = document.querySelector('.blocco-strumenti');
  strumenti.hidden = !conStrumenti;
  strumenti.querySelectorAll('input').forEach(input => { input.disabled = !conStrumenti; });
}

function mostraPasso(numero, spostaFocus = true) {
  passoCorrente = numero;
  passi.forEach((passo, i) => { passo.hidden = i !== numero; });
  document.querySelector('#passo-etichetta').textContent = `Passo ${numero + 1} di ${passi.length} · ${nomiPassi[numero]}`;
  document.querySelectorAll('.barra-passi span').forEach((barra, i) => barra.classList.toggle('attivo', i <= numero));
  status.textContent = '';
  if (onlineRequest && numero !== passi.length - 1) onlineRequest.hidden = true;
  if (spostaFocus) {
    const primo = passi[numero].querySelector('select, input:not(:disabled), textarea');
    form.scrollIntoView({behavior: 'smooth', block: 'start'});
    primo?.focus({preventScroll: true});
  }
}

// Controlla un passo; restituisce { messaggio, campo } oppure null se è tutto a posto
function controllaPasso(numero) {
  const manca = (messaggio, campo) => ({messaggio, campo});
  if (numero === 0) {
    if (!document.querySelector('#attivita').value) return manca('Scegli che attività hai.', document.querySelector('#attivita'));
    if (!valoriScelti('dimensione').length) return manca('Indica quante persone lavorano nella tua attività.', form.querySelector('input[name="dimensione"]'));
  }
  if (numero === 1) {
    if (!area.value) return manca('Scegli di cosa vuoi parlarmi.', area);
    const conDomande = area.value !== 'Altro o da definire';
    if (conDomande && !valoriScelti('obiettivi').length) return manca('Scegli almeno una cosa di cui hai bisogno.', form.querySelector('.blocco-area:not([hidden]) input'));
    if (area.value === 'Servizi digitali' && !valoriScelti('utenti').length) return manca('Indica chi userà lo strumento.', form.querySelector('input[name="utenti"]'));
    if (conDomande && !valoriScelti('strumenti').length) return manca('Indica cosa usi oggi per questo lavoro.', form.querySelector('.blocco-strumenti input'));
    if (esigenza.value.trim().length < 10) return manca('Scrivi in poche parole quale passaggio ti fa perdere più tempo.', esigenza);
  }
  if (numero === 2 && !valoriScelti('urgenza').length) return manca('Indica quando ti serve.', form.querySelector('input[name="urgenza"]'));
  return null;
}

function vaiAlPasso(numero) {
  mostraPasso(numero);
}
function segnalaErrore(problema, numero) {
  if (passoCorrente !== numero) mostraPasso(numero, false);
  status.textContent = problema.messaggio;
  problema.campo?.focus();
}

area?.addEventListener('change', aggiornaArea);
if (area) {
  // I pulsanti dei servizi portano qui con l'area già scelta (contatti.html?area=...)
  const areaScelta = new URLSearchParams(location.search).get('area');
  if (areaScelta && [...area.options].some(option => option.value === areaScelta)) area.value = areaScelta;
  aggiornaArea();
}

form?.querySelectorAll('[data-avanti]').forEach(pulsante => pulsante.addEventListener('click', () => {
  const problema = controllaPasso(passoCorrente);
  if (problema) return segnalaErrore(problema, passoCorrente);
  vaiAlPasso(passoCorrente + 1);
}));
form?.querySelectorAll('[data-indietro]').forEach(pulsante => pulsante.addEventListener('click', () => vaiAlPasso(passoCorrente - 1)));

const etichetteElenco = [
  ['obiettivi', 'Di cosa ho bisogno'],
  ['utenti', 'Chi userà lo strumento'],
  ['strumenti', 'Cosa uso oggi']
];

form?.addEventListener('submit', event => {
  event.preventDefault();
  for (let i = 0; i < passi.length - 1; i++) {
    const problema = controllaPasso(i);
    if (problema) return segnalaErrore(problema, i);
  }
  const zona = document.querySelector('#zona').value.trim();
  const righe = [
    'DG Solutions – Il mio progetto', '',
    'Attività: ' + document.querySelector('#attivita').value + (zona ? ' (' + zona + ')' : ''),
    'Persone che ci lavorano: ' + valoriScelti('dimensione')[0],
    'Area di interesse: ' + area.value
  ];
  for (const [name, titolo] of etichetteElenco) {
    const scelti = valoriScelti(name);
    if (scelti.length) righe.push('', titolo + ':', ...scelti.map(valore => '– ' + valore));
  }
  righe.push('', 'Il passaggio che mi fa perdere più tempo:', esigenza.value.trim(), '', 'Quando mi serve: ' + valoriScelti('urgenza')[0]);
  brief.value = righe.join('\n');
  mostraPasso(3);
});

document.querySelector('#draft-email')?.addEventListener('click', () => {
  if (!contactEmail) {
    status.textContent = 'La casella dedicata è in preparazione.';
    return;
  }
  window.location.href = 'mailto:' + contactEmail +
    '?subject=' + encodeURIComponent('Richiesta progetto – DG Solutions') +
    '&body=' + encodeURIComponent(brief.value);
});

document.querySelector('#choose-online')?.addEventListener('click', () => {
  onlineRequest.hidden = false;
  document.querySelector('#reply-email').focus();
});

onlineRequest?.addEventListener('submit', async event => {
  event.preventDefault();
  const onlineStatus = document.querySelector('#online-status');
  const button = onlineRequest.querySelector('button[type="submit"]');
  const payload = {
    email: document.querySelector('#reply-email').value.trim(),
    consenso: document.querySelector('#consenso').checked,
    sito: document.querySelector('#sito').value,
    area: area.value,
    attivita: document.querySelector('#attivita').value,
    dimensione: valoriScelti('dimensione')[0] || '',
    zona: document.querySelector('#zona').value.trim(),
    obiettivi: valoriScelti('obiettivi'),
    utenti: valoriScelti('utenti')[0] || '',
    strumenti: valoriScelti('strumenti'),
    urgenza: valoriScelti('urgenza')[0] || '',
    dettagli: esigenza.value.trim(),
    riepilogo: brief.value
  };
  button.disabled = true;
  onlineStatus.textContent = 'Invio in corso…';
  try {
    const response = await fetch('/api/richieste', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.errore || 'Invio non riuscito.');
    onlineStatus.textContent = 'Richiesta ricevuta. Ti ricontatto all’indirizzo indicato.';
    onlineRequest.querySelectorAll('input, button').forEach(element => { element.disabled = true; });
  } catch (error) {
    const offline = error instanceof TypeError;
    onlineStatus.textContent = offline
      ? 'Non riesco a collegarmi: controlla la connessione oppure usa la bozza email.'
      : 'Invio non riuscito: ' + error.message + '. Puoi usare la bozza email.';
    button.disabled = false;
  }
});

const directEmailLink = document.querySelector('#contact-email');
if (directEmailLink && contactEmail) {
  directEmailLink.href = 'mailto:' + contactEmail;
  directEmailLink.textContent = contactEmail;
  directEmailLink.hidden = false;
  document.querySelector('#email-pending').hidden = true;
}

const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const mobileNavigation = window.matchMedia('(max-width: 900px)');

function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
}

menuButton.addEventListener('click', () => {
  const expanded = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!expanded));
});
navigation.addEventListener('click', event => {
  if (event.target.closest('a') && mobileNavigation.matches) {
    closeMenu();
    menuButton.focus({preventScroll: true});
  }
});
document.querySelector('.top').addEventListener('keydown', event => {
  if (event.key === 'Escape' && mobileNavigation.matches && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});
mobileNavigation.addEventListener('change', closeMenu);
document.documentElement.classList.add('menu-ready');

if ('IntersectionObserver' in window && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const imageObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      imageObserver.unobserve(entry.target);
    }
  }, {threshold: 0.12});
  document.querySelectorAll('.service-art').forEach(image => imageObserver.observe(image));
}

// Avviso di manutenzione programmata: compare nelle due settimane prima dell'interruzione
fetch('/api/stato', {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(stato => {
  if (!stato || !stato.programmata) return;
  const {da, a, messaggio} = stato.programmata;
  const formato = {dateStyle: 'long', timeStyle: 'short'};
  const quando = new Date(da).toLocaleString('it-IT', formato) + (a ? ' al ' + new Date(a).toLocaleString('it-IT', formato) : '');
  const banner = document.createElement('div');
  banner.className = 'avviso-sito';
  banner.setAttribute('role', 'status');
  banner.textContent = messaggio + ' Dal ' + quando + '.';
  document.body.prepend(banner);
}).catch(() => {});
