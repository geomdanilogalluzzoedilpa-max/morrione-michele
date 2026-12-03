-- Visite al sito, solo in forma anonima: numeri per giorno e per pagina. Nessun indirizzo IP, nessun cookie.
CREATE TABLE visite_giorni (
  giorno TEXT NOT NULL,
  pagina TEXT NOT NULL,
  visite INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (giorno, pagina)
);
-- Visitatori distinti del giorno
CREATE TABLE visite_unici (
  giorno TEXT PRIMARY KEY,
  unici INTEGER NOT NULL DEFAULT 0
);
-- Impronte del giorno per non contare due volte la stessa persona: cambiano ogni giorno e si cancellano dopo 24 ore
CREATE TABLE visitatori_giorno (
  impronta TEXT NOT NULL,
  giorno TEXT NOT NULL,
  PRIMARY KEY (impronta, giorno)
);
