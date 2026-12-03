-- Sessioni del pannello: la chiave si usa una sola volta per entrare; il browser conserva solo un gettone casuale.
-- Nel database resta l'impronta del gettone, non il gettone.
CREATE TABLE sessioni (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL DEFAULT '',
  creata TEXT NOT NULL,
  ultimo_uso TEXT NOT NULL,
  scade TEXT NOT NULL
);
