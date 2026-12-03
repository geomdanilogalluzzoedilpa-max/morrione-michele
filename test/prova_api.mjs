// Prova completa del server con il vero D1 locale di Cloudflare: node test/prova_api.mjs
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const radice = new URL('..', import.meta.url).pathname;
const dati = mkdtempSync(join(tmpdir(), 'dg-prova-'));
const PORTA = 8788, BASE = `http://127.0.0.1:${PORTA}`, CHIAVE = 'K'.repeat(32);
let occupata = false; try { await fetch(BASE + '/api/stato'); occupata = true; } catch (e) { /* libera */ }
if (occupata) { console.error(`La porta ${PORTA} è già in uso: chiudi il server di prova rimasto aperto (pkill -f workerd).`); process.exit(1); }
const migra = spawnSync('npx', ['--yes', 'wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dati], { cwd: radice, encoding: 'utf8' });
assert.equal(migra.status, 0, migra.stdout + migra.stderr);
const server = spawn('npx', ['--yes', 'wrangler', 'dev', '--port', String(PORTA), '--persist-to', dati, '--var', `CHIAVE_PANNELLO:${CHIAVE}`], { cwd: radice, stdio: ['ignore', 'pipe', 'pipe'] });
let uscita = ''; server.stdout.on('data', d => uscita += d); server.stderr.on('data', d => uscita += d);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/api/stato')).ok) break; } catch (e) { /* non ancora pronto */ } await new Promise(r => setTimeout(r, 500)); }

const chiama = async (metodo, percorso, corpo, chiave = CHIAVE) => {
  const r = await fetch(BASE + percorso, { method: metodo, headers: { ...(chiave ? { Authorization: 'Bearer ' + chiave } : {}), 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const testo = await r.text();
  let json = null; try { json = JSON.parse(testo); } catch (e) { /* non json */ }
  return { stato: r.status, json, testo };
};
const valida = { nome: 'Maria', cognome: '', email: 'Cliente@Example.com', telefono: '', consenso: true, sito: '', area: 'Sopralluogo', obiettivi: ['Ristrutturazione', 'Intonaci'], immobile: 'Casa o appartamento', comune: 'Sciacca', quando: 'Entro un mese', dettagli: 'Rifare il bagno e intonacare due stanze', riepilogo: 'Richiesta di sopralluogo' };

try {
  // invio pubblico e controlli
  assert.equal((await chiama('POST', '/api/richieste', valida, null)).stato, 200);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, consenso: false }, null)).stato, 400);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, sito: 'x' }, null)).stato, 400);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, area: 'boh' }, null)).stato, 400);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, quando: 'boh' }, null)).stato, 400);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, nome: '' }, null)).stato, 400);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, dettagli: 'corto' }, null)).stato, 400);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, email: '', telefono: '' }, null)).stato, 400, 'serve email o telefono');
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, email: '', telefono: '333 123 4567', nome: 'Luca', cognome: 'Rossi', dettagli: 'Costruire un muro di confine' }, null)).stato, 200, 'basta il telefono');
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, telefono: 'abc' }, null)).stato, 400, 'telefono non valido');
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, obiettivi: [] }, null)).stato, 400, 'serve almeno un lavoro');

  // dati dell'impresa: pubblici in lettura, il pannello li scrive
  assert.deepEqual((await chiama('GET', '/api/contatti', undefined, null)).json, { email: '', pec: '', telefono: '', whatsapp: '', indirizzo: '' });
  assert.equal((await chiama('PUT', '/api/impresa', {}, null)).stato, 401);
  assert.equal((await chiama('PUT', '/api/impresa', { email: 'no' })).stato, 400);
  assert.equal((await chiama('PUT', '/api/impresa', { whatsapp: 'abc' })).stato, 400);
  assert.equal((await chiama('PUT', '/api/impresa', { email: 'Info@Esempio.it', telefono: '333 123 4567', whatsapp: '333 123 4567' })).stato, 200);
  const pubblici = (await chiama('GET', '/api/contatti', undefined, null)).json;
  assert.equal(pubblici.email, 'info@esempio.it'); assert.equal(pubblici.whatsapp, '393331234567');

  // il pannello vuole la chiave
  assert.equal((await chiama('GET', '/api/richieste', undefined, null)).stato, 401);
  assert.equal((await chiama('GET', '/api/riepilogo', undefined, 'sbagliata')).stato, 401);
  assert.equal((await chiama('GET', '/api/verifica')).stato, 200);

  // lista, dettaglio, stato, note, richiamo
  let { json: l } = await chiama('GET', '/api/richieste');
  assert.equal(l.richieste.length, 2);
  const maria = l.richieste.find(r => r.nome === 'Maria');
  assert.equal(maria.email, 'cliente@example.com');
  assert.deepEqual(maria.extra, { immobile: 'Casa o appartamento', quando: 'Entro un mese', comune: 'Sciacca' });
  assert.equal(l.richieste.find(r => r.telefono === '333 123 4567').email, '');
  assert.equal(maria.letta, false);
  const id = maria.id;
  let d = (await chiama('GET', '/api/richieste/' + id)).json;
  assert.equal(d.richiesta.letta, true);
  assert.equal((await chiama('PATCH', '/api/richieste/' + id, { stato: 'boh' })).stato, 400);
  assert.equal((await chiama('PATCH', '/api/richieste/' + id, { stato: 'contattata', prossimo_contatto: '2020-01-01' })).stato, 200);
  assert.equal((await chiama('POST', `/api/richieste/${id}/note`, { testo: 'Chiamato, richiamare' })).stato, 200);
  d = (await chiama('GET', '/api/richieste/' + id)).json;
  assert.equal(d.richiesta.stato, 'contattata');
  assert.equal(d.note.length, 1);
  assert.ok(d.storico.some(s => s.evento.includes('Nuova') || s.evento.includes('Stato')));
  assert.equal((await chiama('GET', '/api/richieste?q=bagno')).json.richieste.length, 1);
  assert.equal((await chiama('GET', '/api/richieste?q=123')).json.richieste.length, 1, 'ricerca per telefono');
  assert.equal((await chiama('GET', '/api/richieste?stato=persa')).json.richieste.length, 0);
  assert.equal((await chiama('GET', '/api/richieste?richiamo=1')).json.richieste.length, 1);
  const riep = (await chiama('GET', '/api/riepilogo')).json;
  assert.equal(riep.totale, 2);
  assert.equal(riep.richiami.length, 1);
  assert.equal(riep.limite_giornaliero.usate, 2);

  // registro dei consensi
  const cons = (await chiama('GET', '/api/consensi')).json.consensi;
  assert.equal(cons.length, 2);
  assert.equal(cons[0].esito, 'accettato');
  assert.equal(cons[0].versione, '2026-12-03');
  assert.equal(cons[0].impronta.length, 64);
  const v = (await chiama('POST', '/api/informativa', { nota: 'Aggiunta sezione' })).json.versioni;
  assert.equal(v.length, 2);

  // violazioni: per chiudere serve decidere sulla notifica
  const viol = { scoperta: new Date().toISOString(), descrizione: 'Telefono smarrito', rischio: 'presente' };
  assert.equal((await chiama('POST', '/api/violazioni', viol)).stato, 200);
  let vl = (await chiama('GET', '/api/violazioni')).json.violazioni;
  assert.equal(vl.length, 1);
  assert.equal((await chiama('PUT', '/api/violazioni/' + vl[0].id, { ...viol, stato: 'chiusa' })).stato, 400);
  assert.equal((await chiama('PUT', '/api/violazioni/' + vl[0].id, { ...viol, stato: 'chiusa', notifica_garante: 'no', motivo_decisione: 'Dispositivo bloccato e cifrato' })).stato, 200);
  assert.equal((await chiama('POST', '/api/violazioni', { ...viol, scoperta: 'ieri' })).stato, 400);

  // richieste degli interessati: accesso, cancellazione
  assert.equal((await chiama('POST', '/api/interessati', { email: 'cliente@example.com', diritto: 'cancellazione' })).stato, 200);
  assert.equal((await chiama('POST', '/api/interessati', { email: 'a@b.it', diritto: 'inventato' })).stato, 400);
  const tutti = (await chiama('GET', '/api/interessati')).json.interessati;
  assert.equal(tutti[0].stato, 'aperta');
  const esp = (await chiama('GET', '/api/interessati/dati?email=cliente@example.com')).json;
  assert.equal(esp.richieste.length, 1); assert.equal(esp.consensi.length, 1);
  const canc = (await chiama('DELETE', '/api/interessati/dati?email=cliente@example.com')).json;
  assert.equal(canc.richieste_cancellate, 1);
  assert.equal((await chiama('GET', '/api/richieste')).json.richieste.length, 1, 'resta solo la richiesta con il telefono');
  const tel = encodeURIComponent('333 123 4567');
  assert.equal((await chiama('GET', '/api/interessati/dati?email=' + tel)).json.richieste.length, 1, 'si trova anche per telefono');
  assert.equal((await chiama('DELETE', '/api/interessati/dati?email=' + tel)).json.richieste_cancellate, 1);
  assert.equal((await chiama('GET', '/api/richieste')).json.richieste.length, 0);
  const dopoCanc = (await chiama('GET', '/api/consensi')).json.consensi;
  assert.equal(dopoCanc.length, 2);
  assert.ok(dopoCanc[0].email.startsWith('cancellato-'));
  assert.equal((await chiama('PATCH', '/api/interessati/' + tutti[0].id, { stato: 'evasa', esito: 'Dati cancellati' })).stato, 200);

  // trattamenti
  const t = (await chiama('GET', '/api/trattamenti')).json;
  assert.ok(t.voci.length >= 5);
  t.voci[0].conservazione = '6 mesi';
  assert.equal((await chiama('PUT', '/api/trattamenti', t)).stato, 200);
  assert.equal((await chiama('GET', '/api/trattamenti')).json.voci[0].conservazione, '6 mesi');

  // indirizzi bloccati: la richiesta sembra accettata ma non entra
  assert.equal((await chiama('POST', '/api/bloccate', { valore: 'spam.example' })).stato, 200);
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, email: 'x@spam.example' }, null)).stato, 200);
  assert.equal((await chiama('GET', '/api/richieste')).json.richieste.length, 0);

  // manutenzione: il sito mostra l'avviso, le richieste si fermano, il pannello resta aperto
  assert.equal((await chiama('GET', '/api/stato', undefined, null)).json.attiva, false);
  assert.equal((await fetch(BASE + '/')).status, 200);
  assert.equal((await chiama('PUT', '/api/manutenzione', { attiva: true, messaggio: 'Torno alle 18' })).stato, 200);
  const man = await fetch(BASE + '/');
  assert.equal(man.status, 503);
  assert.ok((await man.text()).includes('manutenzione'));
  assert.equal((await fetch(BASE + '/pannello.html')).status, 200);
  assert.equal((await fetch(BASE + '/style.css')).status, 200);
  assert.equal((await chiama('POST', '/api/richieste', valida, null)).stato, 503);
  assert.equal((await chiama('GET', '/api/richieste')).stato, 200);
  assert.equal((await chiama('PUT', '/api/manutenzione', { attiva: false, da: '2030-01-01T10:00:00Z', a: '2030-01-01T12:00:00Z' })).stato, 200);
  assert.equal((await chiama('PUT', '/api/manutenzione', { attiva: false, da: '2030-01-01T10:00:00Z' })).stato, 400);
  assert.equal((await chiama('PUT', '/api/manutenzione', { attiva: false })).stato, 200);
  await new Promise(r => setTimeout(r, 100));
  const ora = await chiama('PUT', '/api/manutenzione', { attiva: false, da: new Date(Date.now() + 3600e3).toISOString(), a: new Date(Date.now() + 7200e3).toISOString(), messaggio_programmato: 'Aggiornamento' });
  assert.equal(ora.json.stato.attiva, false);
  assert.ok(ora.json.stato.programmata, 'banner di preavviso');
  assert.equal((await chiama('PUT', '/api/manutenzione', { attiva: false })).stato, 200);

  // impostazioni e pulizia
  assert.equal((await chiama('PUT', '/api/impostazioni', { conservazione_mesi: 99, giorni_richiesta_ferma: 3 })).stato, 400);
  assert.equal((await chiama('PUT', '/api/impostazioni', { conservazione_mesi: 6, giorni_richiesta_ferma: 5, avvisi_nuove: true })).stato, 200);
  assert.equal((await chiama('POST', '/api/pulisci', {})).stato, 200);
  assert.ok((await chiama('GET', '/api/log')).json.log.length > 5);

  // notifiche: chiave pubblica e iscrizione non valida
  assert.ok((await chiama('GET', '/api/notifiche/chiave')).json.chiave.length > 60);
  assert.equal((await chiama('POST', '/api/notifiche/iscrivi', { iscrizione: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } } })).stato, 400);

  // visite anonime: robot e Do Not Track esclusi, stesso visitatore contato una volta
  const apri = async (percorso, intestazioni) => (await fetch(BASE + percorso, { headers: intestazioni })).status;
  const BROWSER = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36' };
  assert.equal(await apri('/', BROWSER), 200);
  assert.equal(await apri('/', BROWSER), 200);
  assert.equal(await apri('/contatti', BROWSER), 200);
  assert.equal(await apri('/', { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }), 200);
  assert.equal(await apri('/', { ...BROWSER, DNT: '1' }), 200);
  assert.equal(await apri('/', { ...BROWSER, 'Sec-GPC': '1' }), 200);
  assert.equal(await apri('/', { 'User-Agent': 'Mozilla/5.0 Firefox/120' }), 200);
  assert.equal(await apri('/pannello', BROWSER), 200);
  await new Promise(r => setTimeout(r, 800));
  const vis = (await chiama('GET', '/api/visite?giorni=7')).json;
  assert.equal(vis.totali.visite, 4, 'due home + contatti dello stesso visitatore + una home di un altro');
  assert.equal(vis.totali.unici, 2, 'visitatori distinti');
  assert.equal(vis.pagine.find(p => p.pagina === 'Home').visite, 3);
  assert.ok(!vis.pagine.some(p => /pannello/i.test(p.pagina)), 'il pannello non si conta');
  assert.equal(vis.giorni_elenco.length, 7);
  assert.equal((await chiama('GET', '/api/visite', undefined, null)).stato, 401, 'serve la chiave');
  assert.equal((await chiama('POST', '/api/pulisci', {})).stato, 200);
  assert.equal((await chiama('GET', '/api/visite?giorni=7')).json.totali.visite, 4, 'la pulizia tiene i numeri recenti');

  // sessioni: la chiave serve solo per entrare
  assert.equal((await chiama('POST', '/api/accesso', { chiave: 'sbagliata' + 'x'.repeat(30) }, null)).stato, 401);
  const acc = await chiama('POST', '/api/accesso', { chiave: CHIAVE, ricorda: false, nome: 'Prova' }, null);
  assert.equal(acc.stato, 200);
  assert.ok(acc.json.gettone.startsWith('ses_'));
  const GETTONE = acc.json.gettone;
  assert.equal((await chiama('GET', '/api/riepilogo', undefined, GETTONE)).stato, 200);
  assert.equal((await chiama('GET', '/api/riepilogo', undefined, 'ses_' + 'a'.repeat(64))).stato, 401);
  const sess = (await chiama('GET', '/api/sessioni', undefined, GETTONE)).json.sessioni;
  assert.ok(sess.some(s => s.corrente && s.nome === 'Prova'));
  assert.equal((await chiama('POST', '/api/esci', {}, GETTONE)).stato, 200);
  assert.equal((await chiama('GET', '/api/riepilogo', undefined, GETTONE)).stato, 401, 'dopo esci');
  const acc2 = await chiama('POST', '/api/accesso', { chiave: CHIAVE, ricorda: true }, null);
  const acc3 = await chiama('POST', '/api/accesso', { chiave: CHIAVE }, null);
  assert.equal((await chiama('POST', '/api/sessioni/chiudi-tutte', {}, acc2.json.gettone)).json.chiuse >= 2, true);
  assert.equal((await chiama('GET', '/api/riepilogo', undefined, acc3.json.gettone)).stato, 401, 'dopo chiudi-tutte');
  assert.equal((await chiama('GET', '/api/riepilogo')).stato, 200, 'la chiave resta valida');

  // copia di sicurezza e ripristino
  assert.equal((await chiama('POST', '/api/richieste', { ...valida, email: 'backup@example.com' }, null)).stato, 200);
  assert.equal((await chiama('POST', '/api/violazioni', { scoperta: new Date().toISOString(), descrizione: 'Prova backup' })).stato, 200);
  const copia = (await chiama('GET', '/api/backup')).json;
  assert.equal(copia.app, 'morrione-michele');
  assert.equal(copia.tabelle.richieste.length, 1);
  assert.ok(copia.tabelle.violazioni.length >= 1);
  assert.ok(copia.config.trattamenti);
  assert.ok(!JSON.stringify(copia).includes('vapid'), 'niente chiavi segrete nella copia');
  assert.equal((await chiama('GET', '/api/riepilogo')).json.giorni_dal_backup, 0);
  const idCopia = copia.tabelle.richieste[0].id;
  await chiama('DELETE', '/api/richieste/' + idCopia);
  assert.equal((await chiama('GET', '/api/richieste')).json.richieste.length, 0);
  assert.equal((await chiama('POST', '/api/ripristina', { app: 'altro' })).stato, 400);
  assert.equal((await chiama('POST', '/api/ripristina', { ...copia, tabelle: { ...copia.tabelle, sessioni: [] } })).stato, 400, 'tabella sconosciuta');
  assert.equal((await chiama('POST', '/api/ripristina', { ...copia, tabelle: { ...copia.tabelle, note: [{ id: 1, evil: 'x' }] } })).stato, 400, 'colonna sconosciuta');
  assert.equal((await chiama('GET', '/api/violazioni')).json.violazioni.length >= 1, true, 'un ripristino rifiutato non tocca i dati');
  const rip = await chiama('POST', '/api/ripristina', copia);
  assert.equal(rip.stato, 200);
  const dopo = (await chiama('GET', '/api/richieste')).json.richieste;
  assert.equal(dopo.length, 1);
  assert.equal(dopo[0].email, 'backup@example.com');
  assert.equal(dopo[0].id, idCopia);
  assert.ok((await chiama('GET', '/api/consensi')).json.consensi.length >= 1);

  // blocco dopo troppi tentativi sbagliati
  for (let i = 0; i < 8; i++) await chiama('GET', '/api/riepilogo', undefined, 'sbagliata');
  assert.equal((await chiama('GET', '/api/riepilogo')).stato, 429, 'blocco');
  console.log('API: tutte le prove passate');
} catch (e) {
  console.error('FALLITA:', e.message, (e.stack.match(/prova_api.mjs:(\d+)/) || [])[0]); console.error(uscita.split('\n').slice(-25).join('\n')); process.exitCode = 1;
} finally { server.kill('SIGKILL'); spawnSync('pkill', ['-f', 'workerd']); setTimeout(() => process.exit(process.exitCode || 0), 500); }
