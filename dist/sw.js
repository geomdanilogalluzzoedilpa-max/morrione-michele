// Service worker del pannello: serve solo per le notifiche push (niente copie offline dei dati).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', evento => {
  let d = {};
  try { d = evento.data.json(); } catch (e) { d = {testo: evento.data ? evento.data.text() : ''}; }
  evento.waitUntil(self.registration.showNotification(d.titolo || 'Morrione Michele', {
    body: d.testo || '', icon: '/icone/icona-192.png', badge: '/icone/icona-192.png', tag: d.tag || undefined, renotify: Boolean(d.tag), lang: 'it',
    data: {url: d.url || '/pannello'}
  }));
});

// Toccando la notifica si apre il pannello alla pagina giusta; mai un indirizzo di un altro sito
self.addEventListener('notificationclick', evento => {
  evento.notification.close();
  let destinazione = new URL(evento.notification.data?.url || '/pannello', self.location.origin);
  if (destinazione.origin !== self.location.origin) destinazione = new URL('/pannello', self.location.origin);
  evento.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(finestre => {
    const aperta = finestre.find(f => new URL(f.url).pathname.startsWith('/pannello'));
    if (aperta) { aperta.navigate(destinazione.href).catch(() => {}); return aperta.focus(); }
    return self.clients.openWindow(destinazione.href);
  }));
});
