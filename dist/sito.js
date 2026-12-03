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
