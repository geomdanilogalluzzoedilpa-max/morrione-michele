import {h, riempi} from './ui.js';

const SEZIONI = [
  ['Come si usa ogni giorno', [
    ['Arriva una richiesta', 'Se hai attivato le notifiche, il telefono ti avvisa. Apri Richieste: le nuove hanno l’etichetta "nuova". Aprendo una richiesta la segni come letta e vedi le risposte, le note e lo storico.'],
    ['Rispondere', 'Chi scrive lascia almeno un recapito: telefono o email. Nella richiesta trovi i pulsanti "Chiama", "Scrivi su WhatsApp" e "Rispondi via email" (compaiono solo se c’è il recapito). WhatsApp ed email partono con un testo già scritto, scelto dal modello, che puoi cambiare. Lo stato passa a "Contattata".'],
    ['Contatti sul sito', 'In "Dati dell’impresa" scrivi email, PEC, telefono, WhatsApp e indirizzo. Compaiono nella pagina Contatti e nella privacy; se lasci un campo vuoto non viene mostrato. Il questionario funziona anche senza.'],
    ['Seguire il cliente', 'Cambia lo stato man mano: In valutazione, Contattata, Preventivo, Cliente, Chiusa o Persa. Fissa una data in "Da richiamare il": quel giorno la richiesta compare nella Home e riceverai una notifica. Le note sono solo tue.'],
    ['Cercare ed esportare', 'In Richieste puoi cercare per nome, telefono, email o testo e filtrare per stato. "Scarica CSV" crea un file per Excel con le richieste che vedi.'],
    ['Spam', 'In "Registro delle azioni" puoi bloccare un’email o un dominio: le richieste da lì sembrano accettate ma non ti arrivano.']]],
  ['Privacy e registri: cosa fa il sistema e cosa devi fare tu', [
    ['Registro dei consensi', 'Si compila da solo: ogni richiesta registra chi, quando, quale versione dell’informativa e l’impronta del testo accettato. Non devi fare nulla, solo scaricarlo se serve. Si conserva 5 anni.'],
    ['Quando cambi l’informativa', 'Se modifichi privacy.html e ripubblichi il sito, vai in Consensi → "Versioni dell’informativa" e registra cosa è cambiato. Così ogni consenso riporta la versione giusta.'],
    ['Registro dei trattamenti', 'È l’elenco di quali dati tratti e perché (art. 30). È già compilato per l’impresa Morrione Michele. Rileggilo una volta l’anno e ogni volta che aggiungi una funzione, un fornitore o un nuovo tipo di dato: deve dire la verità. Premi Salva dopo ogni modifica.'],
    ['Se qualcuno chiede i suoi dati', 'Una persona può chiederti di vedere, correggere, cancellare o portare altrove i suoi dati. Hai 1 mese per rispondere. Registra la richiesta in "Diritti degli interessati" (il sistema ti avvisa prima della scadenza), cerca la persona per email, scarica o cancella i dati, poi segna la richiesta come evasa e scrivi cosa hai fatto.'],
    ['Se succede un problema ai dati', 'Per esempio perdi il telefono con il pannello aperto, o mandi una mail con dati alla persona sbagliata. Apri "Violazioni dei dati": cambia subito la chiave, segna l’ora in cui l’hai saputo, registra i fatti. Entro 72 ore decidi se notificare il Garante (garanteprivacy.it). Si registra sempre, anche se non si notifica, scrivendo il motivo.'],
    ['Cancellazione automatica', 'Le richieste si cancellano da sole dopo il periodo scelto in Impostazioni (di partenza 12 mesi). I consensi dopo 5 anni, il registro delle azioni dopo 12 mesi.']]],
  ['Visite al sito', [
    ['Quante persone visitano il sito', 'In "Visite" vedi quante pagine vengono aperte ogni giorno, quali sono le più viste e quante richieste arrivano rispetto ai visitatori. Il conteggio è anonimo: nessun cookie, nessun indirizzo IP salvato, robot esclusi, e chi ha attivato "Do Not Track" non viene contato.'],
    ['Come leggere i numeri', 'I visitatori distinti sono contati giorno per giorno, quindi la stessa persona che torna in giorni diversi conta più volte. Le tue visite al sito contano come quelle di tutti. Il conteggio parte dal giorno in cui pubblichi questa versione.'],
    ['Dopo la pubblicazione', 'Il conteggio è un trattamento nuovo: in Consensi → "Versioni dell’informativa" registra "Aggiunto il conteggio anonimo delle visite" e, in Trattamenti, controlla che compaia la voce "Visite al sito" (se avevi già salvato il registro, aggiungila a mano).']]],
  ['Manutenzione del sito', [
    ['Mettere il sito in manutenzione', 'In Manutenzione spunta "Sito in manutenzione", scrivi il messaggio e salva. I visitatori vedono una pagina di avviso e non possono inviare richieste; tu continui a usare il pannello. Per riaprire togli la spunta.'],
    ['Programmarla', 'Scegli inizio e fine: da due settimane prima compare un avviso sul sito, all’ora scelta il sito si chiude da solo e si riapre alla fine.']]],
  ['Notifiche', [
    ['Attivarle', 'Da Notifiche premi "Attiva le notifiche" su ogni dispositivo che vuoi avvisare (telefono, computer). Su iPhone prima aggiungi il pannello alla schermata Home da Safari. Le notifiche non contengono email né testi delle richieste.'],
    ['Non arrivano', 'Controlla che il browser le consenta, premi "Invia una prova", e toglie e riattiva il dispositivo se serve.']]],
  ['Sicurezza', [
    ['La chiave del pannello', 'Tienila solo tu, in un posto sicuro; non mandarla in chat né per email. Dopo 8 tentativi sbagliati l’accesso si blocca per 15 minuti. "Ricordami su questo dispositivo" la salva nel browser: usalo solo sui tuoi dispositivi.'],
    ['Cambiare la chiave', 'Apri il prompt dei comandi nella cartella dell’app e lancia "node strumenti/installa.mjs --nuova-chiave". Quella vecchia smette subito di funzionare. Fallo se perdi un dispositivo.']]],
  ['Copia di sicurezza', [
    ['Farla', 'Impostazioni → "Copia di sicurezza": scegli una password (almeno 10 caratteri) e scarica il file .dgbackup. È cifrato nel tuo browser: senza la password nessuno lo apre, nemmeno io, e la password non si recupera. Conservalo fuori dal pannello (cloud personale, chiavetta). Falla almeno una volta al mese: la Home e una notifica te lo ricordano.'],
    ['Ripristinarla', 'Impostazioni → "Ripristina da una copia": scegli il file, scrivi la password e conferma. I dati attuali vengono sostituiti da quelli del file; fai prima una copia di quelli di adesso.']]],
  ['Aggiornare il sito', [
    ['Dopo una modifica', 'Nel prompt dei comandi, nella cartella dell’app: "node strumenti/installa.mjs". Non perde richieste né registri. Il comando lancia prima le prove e si ferma se qualcosa non va.']]],
  ['Promemoria periodici', [
    ['Ogni giorno', 'Guarda la Home: "Da fare" raccoglie richiami, richieste senza risposta, richieste privacy e violazioni aperte.'],
    ['Ogni anno', 'Rileggi il registro dei trattamenti e l’informativa. Controlla che i testi dicano ancora la verità e che i fornitori siano gli stessi.'],
    ['Prima del primo cliente', 'Sistema gli aspetti fiscali e contrattuali e poi aggiorna l’informativa con i dati del titolare. Registra la nuova versione in Consensi.']]]
];

export async function mostra(vista) {
  riempi(vista, h('h1', {}, 'Guida'),
    h('p', {class: 'piccolo'}, 'Cosa fa il pannello, cosa si compila da solo e cosa tocca a te.'),
    SEZIONI.map(([titolo, voci]) => h('section', {class: 'scheda'}, h('h2', {}, titolo),
      voci.map(([d, testo], i) => h('details', {}, h('summary', {}, d), h('p', {}, testo))))));
}
