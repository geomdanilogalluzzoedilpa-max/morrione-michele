-- Questionario dell'impresa: nome, cognome facoltativo e telefono. L'email diventa facoltativa (basta uno tra email e telefono).
ALTER TABLE richieste ADD COLUMN nome TEXT NOT NULL DEFAULT '';
ALTER TABLE richieste ADD COLUMN cognome TEXT NOT NULL DEFAULT '';
ALTER TABLE richieste ADD COLUMN telefono TEXT NOT NULL DEFAULT '';
CREATE INDEX richieste_telefono ON richieste (telefono);
