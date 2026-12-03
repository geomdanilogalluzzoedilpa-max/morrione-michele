// Menu per telefono e avviso di manutenzione programmata (tutte le pagine pubbliche).
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
if (menuButton && navigation) {
  const mobileNavigation = window.matchMedia('(max-width: 900px)');
  const closeMenu = () => menuButton.setAttribute('aria-expanded', 'false');
  menuButton.addEventListener('click', () => {
    menuButton.setAttribute('aria-expanded', String(menuButton.getAttribute('aria-expanded') !== 'true'));
  });
  navigation.addEventListener('click', event => {
    if (event.target.closest('a') && mobileNavigation.matches) closeMenu();
  });
  document.querySelector('.top')?.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobileNavigation.matches && menuButton.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menuButton.focus();
    }
  });
  mobileNavigation.addEventListener('change', closeMenu);
  document.documentElement.classList.add('menu-ready');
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

// Contatti dell'impresa (compilati dal pannello): riempiono i punti della pagina segnati con data-impresa.
// Se un dato manca, quel punto resta nascosto e compare l'eventuale testo "data-impresa-vuoto".
window.datiImpresa = fetch('/api/contatti').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(dati => {
  const cifre = v => String(v).replace(/[^\d+]/g, '');
  document.querySelectorAll('[data-impresa]').forEach(el => {
    const tipo = el.dataset.impresa, valore = dati[tipo];
    if (!valore) return;
    if (tipo === 'email' || tipo === 'pec') el.href = 'mailto:' + valore;
    if (tipo === 'telefono') el.href = 'tel:' + cifre(valore);
    if (tipo === 'whatsapp') el.href = 'https://wa.me/' + valore + '?text=' + encodeURIComponent('Buongiorno, vorrei informazioni su un lavoro.');
    if (!el.dataset.testoFisso) el.textContent = tipo === 'whatsapp' ? '+' + valore : valore;
    el.hidden = false;
    el.closest('[data-voce]')?.removeAttribute('hidden');
  });
  document.querySelectorAll('[data-impresa-vuoto]').forEach(el => { el.hidden = Boolean(dati[el.dataset.impresaVuoto]); });
  document.querySelectorAll('[data-impresa-gruppo]').forEach(g => { g.hidden = !g.querySelector('[data-voce]:not([hidden])'); });
  return dati;
});
