// Pagina di manutenzione: mostra il messaggio scritto nel pannello e, se c'è, quando torna online.
fetch('/api/stato', {cache: 'no-store'}).then(r => r.json()).then(stato => {
  if (stato.messaggio) document.querySelector('#messaggio').textContent = stato.messaggio;
  if (stato.fine) {
    document.querySelector('#fine').textContent = 'Previsto il ritorno: ' +
      new Date(stato.fine).toLocaleString('it-IT', {dateStyle: 'long', timeStyle: 'short'}) + '.';
  }
  if (!stato.attiva) location.replace('/'); // il sito è tornato online
}).catch(() => {});
