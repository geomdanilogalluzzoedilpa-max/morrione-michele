-- Questionario a passi: tipo di attività, dimensione, zona e urgenza (JSON). Le richieste precedenti restano valide.
ALTER TABLE richieste ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';
