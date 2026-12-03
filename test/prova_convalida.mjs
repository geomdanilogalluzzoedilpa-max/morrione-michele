// Prova veloce della convalida delle richieste (non serve la rete): node test/prova_convalida.mjs
import { convalida, TESTO_CONSENSO, AREE, BISOGNI, OPZIONI } from '../server/richieste.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const valida = {
  nome: 'Maria', cognome: '', email: 'Cliente@Example.com', telefono: '', consenso: true, sito: '',
  area: 'Sopralluogo', obiettivi: ['Ristrutturazione'], immobile: 'Casa o appartamento',
  comune: 'Sciacca', quando: 'Entro un mese', dettagli: 'Rifare il bagno e due stanze', riepilogo: 'Richiesta di sopralluogo'
};
const ok = convalida(valida).dati;
assert.ok(ok);
assert.equal(ok.email, 'cliente@example.com');
assert.equal(ok.extra.comune, 'Sciacca');
assert.ok(convalida({ ...valida, consenso: false }).errore, 'senza consenso');
assert.ok(convalida({ ...valida, sito: 'spam' }).errore, 'campo esca');
assert.ok(convalida({ ...valida, nome: '' }).errore, 'nome obbligatorio');
assert.ok(convalida({ ...valida, cognome: 'Rossi' }).dati, 'cognome facoltativo');
assert.ok(convalida({ ...valida, email: '', telefono: '' }).errore, 'serve un recapito');
assert.ok(convalida({ ...valida, email: '', telefono: '333 123 4567' }).dati, 'basta il telefono');
assert.ok(convalida({ ...valida, email: 'non-email' }).errore, 'email non valida');
assert.ok(convalida({ ...valida, telefono: 'abc' }).errore, 'telefono non valido');
assert.ok(convalida({ ...valida, area: 'Altro' }).errore, 'tipo di richiesta');
assert.ok(convalida({ ...valida, obiettivi: ['inventato'] }).errore, 'lavoro inventato');
assert.ok(convalida({ ...valida, obiettivi: [] }).errore, 'almeno un lavoro');
assert.ok(convalida({ ...valida, immobile: 'boh' }).errore, 'immobile');
assert.ok(convalida({ ...valida, immobile: '' }).dati, 'immobile facoltativo');
assert.ok(convalida({ ...valida, quando: '' }).errore, 'quando obbligatorio');
assert.ok(convalida({ ...valida, comune: '' }).errore, 'comune obbligatorio');
assert.ok(convalida({ ...valida, dettagli: 'poco' }).errore, 'testo troppo corto');
assert.ok(convalida({ ...valida, riepilogo: '' }).errore, 'riepilogo');
assert.ok(convalida(null).errore, 'vuota');
// Il modulo (dist/contatti.html) deve offrire esattamente le risposte che il server accetta, e il testo del consenso deve coincidere
const html = readFileSync(new URL('../dist/contatti.html', import.meta.url), 'utf8');
const valoriHtml = nome => [...html.matchAll(new RegExp(`name="${nome}" value="([^"]+)"`, 'g'))].map(m => m[1].replace(/&amp;/g, '&'));
assert.deepEqual(valoriHtml('area'), AREE, 'tipi di richiesta uguali nel modulo e nel server');
assert.deepEqual(valoriHtml('obiettivi'), BISOGNI, 'lavori uguali nel modulo e nel server');
assert.deepEqual(valoriHtml('immobile'), OPZIONI.immobile, 'immobili uguali nel modulo e nel server');
assert.deepEqual(valoriHtml('quando'), OPZIONI.quando, 'tempi uguali nel modulo e nel server');
const consenso = html.match(/id="consenso"[^>]*><span>(.*?)<\/span>/s)[1].replace(/<[^>]+>/g, '');
assert.equal(consenso, TESTO_CONSENSO, 'il testo del consenso nel modulo deve coincidere con quello del server');
console.log('Convalida: tutte le prove passate');
