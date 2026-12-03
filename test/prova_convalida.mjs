// Prova veloce della convalida delle richieste (non serve la rete): node test/prova_convalida.mjs
import { convalida } from '../server/richieste.js';
import assert from 'node:assert/strict';

const valida = {
  email: 'Cliente@Example.com', consenso: true, sito: '', area: 'Servizi digitali',
  attivita: 'Impresa edile', dimensione: '2-5 persone', zona: 'Sciacca', urgenza: 'Entro un mese',
  obiettivi: ['Seguire commesse o interventi'], utenti: 'Un gruppo di lavoro', strumenti: ['Fogli di calcolo'],
  dettagli: 'Ricopio le misure ogni settimana', riepilogo: 'DG Solutions – Il mio progetto'
};
const ok = convalida(valida).dati;
assert.ok(ok);
assert.equal(ok.email, 'cliente@example.com');
assert.ok(convalida({ ...valida, consenso: false }).errore, 'senza consenso');
assert.ok(convalida({ ...valida, sito: 'spam' }).errore, 'campo esca');
assert.ok(convalida({ ...valida, email: 'non-email' }).errore, 'email');
assert.ok(convalida({ ...valida, area: 'Altro' }).errore, 'area');
assert.ok(convalida({ ...valida, obiettivi: ['inventato'] }).errore, 'risposta inventata');
assert.ok(convalida({ ...valida, utenti: 'boh' }).errore, 'utenti');
assert.ok(convalida({ ...valida, urgenza: '' }).errore, 'urgenza obbligatoria');
assert.ok(convalida({ ...valida, attivita: 'Astronauta' }).errore, 'attività inventata');
assert.ok(convalida({ ...valida, dettagli: 'poco' }).errore, 'testo troppo corto');
assert.ok(convalida({ ...valida, area: 'Supporto operativo per l’edilizia' }).errore, 'bisogno di un’altra area');
assert.ok(convalida({ ...valida, area: 'Supporto operativo per l’edilizia', obiettivi: ['Documenti e pratiche'] }).dati, 'edilizia valida');
assert.equal(convalida(valida).dati.extra.zona, 'Sciacca');
assert.ok(convalida({ ...valida, riepilogo: '' }).errore, 'riepilogo');
assert.ok(convalida(null).errore, 'vuota');
console.log('Convalida: tutte le prove passate');
