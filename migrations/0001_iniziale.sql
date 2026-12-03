-- Impresa Morrione Michele: richieste, registri della privacy, notifiche e sicurezza del pannello.
-- Le date sono testo ISO in UTC (2026-11-30T17:51:00.000Z); "prossimo_contatto" e le scadenze sono AAAA-MM-GG.

CREATE TABLE config (
  chiave TEXT PRIMARY KEY,
  valore TEXT NOT NULL
);

CREATE TABLE richieste (
  id TEXT PRIMARY KEY,
  ricevuta TEXT NOT NULL,
  email TEXT NOT NULL,
  area TEXT NOT NULL,
  obiettivi TEXT NOT NULL DEFAULT '[]',
  utenti TEXT NOT NULL DEFAULT '',
  strumenti TEXT NOT NULL DEFAULT '[]',
  dettagli TEXT NOT NULL DEFAULT '',
  riepilogo TEXT NOT NULL,
  stato TEXT NOT NULL DEFAULT 'nuova',
  letta INTEGER NOT NULL DEFAULT 0,
  prossimo_contatto TEXT,
  primo_contatto TEXT,
  aggiornata TEXT NOT NULL,
  scade TEXT NOT NULL
);
CREATE INDEX richieste_ricevuta ON richieste (ricevuta);
CREATE INDEX richieste_email ON richieste (email);
CREATE INDEX richieste_stato ON richieste (stato);

CREATE TABLE note (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  richiesta_id TEXT NOT NULL,
  tempo TEXT NOT NULL,
  testo TEXT NOT NULL
);
CREATE INDEX note_richiesta ON note (richiesta_id);

CREATE TABLE storico (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  richiesta_id TEXT NOT NULL,
  tempo TEXT NOT NULL,
  evento TEXT NOT NULL
);
CREATE INDEX storico_richiesta ON storico (richiesta_id);

-- Registro dei consensi: la prova che il visitatore ha letto l'informativa e acconsentito (artt. 5.2 e 7.1 GDPR)
CREATE TABLE consensi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tempo TEXT NOT NULL,
  email TEXT NOT NULL,
  tipo TEXT NOT NULL,
  esito TEXT NOT NULL,
  versione TEXT NOT NULL,
  impronta TEXT NOT NULL,
  testo TEXT NOT NULL,
  richiesta_id TEXT
);
CREATE INDEX consensi_email ON consensi (email);

-- Registro delle violazioni dei dati personali (art. 33 GDPR): si compila anche se non si notifica
CREATE TABLE violazioni (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scoperta TEXT NOT NULL,
  descrizione TEXT NOT NULL,
  dati_coinvolti TEXT NOT NULL DEFAULT '',
  persone TEXT NOT NULL DEFAULT '',
  rischio TEXT NOT NULL DEFAULT 'da_valutare',
  notifica_garante TEXT NOT NULL DEFAULT 'da_decidere',
  motivo_decisione TEXT NOT NULL DEFAULT '',
  interessati_avvisati TEXT NOT NULL DEFAULT 'da_decidere',
  azioni TEXT NOT NULL DEFAULT '',
  stato TEXT NOT NULL DEFAULT 'aperta',
  creata TEXT NOT NULL,
  aggiornata TEXT NOT NULL
);

-- Registro delle richieste degli interessati (artt. 15-22 GDPR): risposta entro un mese
CREATE TABLE interessati (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ricevuta TEXT NOT NULL,
  email TEXT NOT NULL,
  diritto TEXT NOT NULL,
  descrizione TEXT NOT NULL DEFAULT '',
  scadenza TEXT NOT NULL,
  stato TEXT NOT NULL DEFAULT 'aperta',
  risposta_il TEXT,
  esito TEXT NOT NULL DEFAULT ''
);

-- Registro delle azioni: cosa è stato fatto nel pannello e quando (senza indirizzi IP)
CREATE TABLE log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tempo TEXT NOT NULL,
  evento TEXT NOT NULL,
  dettaglio TEXT NOT NULL DEFAULT ''
);
CREATE INDEX log_tempo ON log (tempo);

-- Dispositivi del titolare che ricevono le notifiche
CREATE TABLE notifiche (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  nome TEXT NOT NULL DEFAULT '',
  creata TEXT NOT NULL
);

-- Protezione dell'accesso: impronta irreversibile, cancellata dopo un giorno
CREATE TABLE accessi_falliti (
  impronta TEXT PRIMARY KEY,
  tentativi INTEGER NOT NULL DEFAULT 0,
  bloccato_fino INTEGER NOT NULL DEFAULT 0,
  ultimo INTEGER NOT NULL
);

-- Indirizzi o domini da cui non si accettano richieste
CREATE TABLE bloccate (
  valore TEXT PRIMARY KEY,
  nota TEXT NOT NULL DEFAULT '',
  creata TEXT NOT NULL
);
