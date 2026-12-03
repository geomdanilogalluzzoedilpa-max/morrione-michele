// Questionario della pagina Contatti: quattro passi, controllo del testo e invio.
// Le risposte valide sono controllate anche dal server (server/richieste.js): le liste vanno aggiornate insieme.
const form = document.querySelector('#questionario');
if (form) {
  const passi = [...form.querySelectorAll('.passo')];
  const nomiPassi = ['Il lavoro', 'Dove e quando', 'I tuoi contatti', 'Controlla e invia'];
  const stato = document.querySelector('#stato');
  const campo = id => document.querySelector('#' + id);
  const scelti = nome => [...form.querySelectorAll(`input[name="${nome}"]:checked`)].map(i => i.value);
  const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,255}\.[A-Za-z]{2,}$/;
  const TELEFONO = /^\+?[0-9][0-9 ()./-]{5,24}$/;
  let corrente = 0;

  function mostraPasso(n, spostaFocus = true) {
    corrente = n;
    passi.forEach((p, i) => { p.hidden = i !== n; });
    campo('passo-etichetta').textContent = `Passo ${n + 1} di ${passi.length} · ${nomiPassi[n]}`;
    form.querySelectorAll('.barra-passi span').forEach((b, i) => b.classList.toggle('attivo', i <= n));
    stato.textContent = '';
    if (spostaFocus) {
      form.scrollIntoView({behavior: 'smooth', block: 'start'});
      passi[n].querySelector('input:not([type="hidden"]), textarea')?.focus({preventScroll: true});
    }
  }

  // Controlla un passo: restituisce { messaggio, campo } oppure null se è tutto a posto
  function controlla(n) {
    const manca = (messaggio, el) => ({messaggio, campo: el});
    if (n === 0) {
      if (!scelti('area').length) return manca('Scegli cosa ti serve.', form.querySelector('input[name="area"]'));
      if (!scelti('obiettivi').length) return manca('Scegli almeno un tipo di lavoro.', form.querySelector('input[name="obiettivi"]'));
    }
    if (n === 1) {
      if (campo('comune').value.trim().length < 2) return manca('Scrivi in che comune si trova il lavoro.', campo('comune'));
      if (!scelti('quando').length) return manca('Indica entro quando ti serve il lavoro.', form.querySelector('input[name="quando"]'));
      if (campo('dettagli').value.trim().length < 10) return manca('Descrivi il lavoro in poche parole.', campo('dettagli'));
    }
    if (n === 2) {
      const email = campo('email').value.trim(), telefono = campo('telefono').value.trim();
      if (campo('nome').value.trim().length < 2) return manca('Scrivi il tuo nome.', campo('nome'));
      if (!email && !telefono) return manca('Scrivi almeno una email o un numero di telefono.', campo('email'));
      if (email && !EMAIL.test(email)) return manca('L’email non sembra corretta.', campo('email'));
      if (telefono && !TELEFONO.test(telefono)) return manca('Il numero di telefono non sembra corretto.', campo('telefono'));
    }
    return null;
  }
  function segnala(problema, n) {
    if (corrente !== n) mostraPasso(n, false);
    stato.textContent = problema.messaggio;
    problema.campo?.focus();
  }

  form.querySelectorAll('[data-avanti]').forEach(b => b.addEventListener('click', () => {
    const problema = controlla(corrente);
    if (problema) return segnala(problema, corrente);
    mostraPasso(corrente + 1);
  }));
  form.querySelectorAll('[data-indietro]').forEach(b => b.addEventListener('click', () => mostraPasso(corrente - 1)));

  const nomeCompleto = () => [campo('nome').value.trim(), campo('cognome').value.trim()].filter(Boolean).join(' ');
  function scriviRiepilogo() {
    const richiesta = {Sopralluogo: 'Richiesta di sopralluogo', Preventivo: 'Richiesta di preventivo', Informazioni: 'Richiesta di informazioni'}[scelti('area')[0]];
    const righe = [richiesta + ' – Impresa Edile Morrione Michele', '', 'Nome: ' + nomeCompleto()];
    if (campo('email').value.trim()) righe.push('Email: ' + campo('email').value.trim());
    if (campo('telefono').value.trim()) righe.push('Telefono: ' + campo('telefono').value.trim());
    righe.push('', 'Lavori richiesti:', ...scelti('obiettivi').map(v => '– ' + v));
    if (scelti('immobile').length) righe.push('', 'Tipo di immobile: ' + scelti('immobile')[0]);
    righe.push('Comune: ' + campo('comune').value.trim(), 'Entro quando mi serve: ' + scelti('quando')[0], '', 'Descrizione:', campo('dettagli').value.trim());
    campo('riepilogo').value = righe.join('\n');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    for (let i = 0; i < passi.length - 1; i++) {
      const problema = controlla(i);
      if (problema) return segnala(problema, i);
    }
    scriviRiepilogo();
    mostraPasso(3);
  });

  // Altri modi di inviare il testo, solo se l'impresa ha indicato email o WhatsApp (dal pannello)
  (window.datiImpresa || Promise.resolve({})).then(dati => {
    const testo = () => campo('riepilogo').value;
    if (dati.email) {
      const a = campo('via-email');
      a.hidden = false;
      a.addEventListener('click', () => { a.href = 'mailto:' + dati.email + '?subject=' + encodeURIComponent('Richiesta dal sito') + '&body=' + encodeURIComponent(testo()); });
    }
    if (dati.whatsapp) {
      const a = campo('via-whatsapp');
      a.hidden = false;
      a.addEventListener('click', () => { a.href = 'https://wa.me/' + dati.whatsapp + '?text=' + encodeURIComponent(testo()); });
    }
    if (dati.email || dati.whatsapp) form.querySelector('.alternative').hidden = false;
  });

  campo('invia').addEventListener('click', async () => {
    if (!campo('consenso').checked) { stato.textContent = 'Per inviare la richiesta serve spuntare la casella della privacy.'; campo('consenso').focus(); return; }
    if (!campo('riepilogo').value.trim()) { stato.textContent = 'Il testo è vuoto: scrivi qualcosa oppure torna indietro.'; return; }
    const bottone = campo('invia');
    const dati = {
      nome: campo('nome').value.trim(), cognome: campo('cognome').value.trim(),
      email: campo('email').value.trim(), telefono: campo('telefono').value.trim(),
      consenso: true, sito: campo('sito').value,
      area: scelti('area')[0] || '', obiettivi: scelti('obiettivi'), immobile: scelti('immobile')[0] || '',
      comune: campo('comune').value.trim(), quando: scelti('quando')[0] || '',
      dettagli: campo('dettagli').value.trim(), riepilogo: campo('riepilogo').value
    };
    bottone.disabled = true;
    stato.textContent = 'Invio in corso…';
    try {
      const risposta = await fetch('/api/richieste', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(dati)});
      const esito = await risposta.json().catch(() => ({}));
      if (!risposta.ok) throw new Error(esito.errore || 'Invio non riuscito.');
      form.hidden = true;
      const grazie = campo('grazie');
      grazie.hidden = false;
      grazie.focus();
    } catch (errore) {
      stato.textContent = errore instanceof TypeError
        ? 'Non riesco a collegarmi: controlla la connessione e riprova.'
        : 'Invio non riuscito: ' + errore.message;
      bottone.disabled = false;
    }
  });
}
