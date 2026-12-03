// Installazione guidata di DG Solutions su Cloudflare, in un colpo solo. Uso (dalla cartella dell'app):
//   node strumenti/installa.mjs               installa (o aggiorna) tutto
//   node strumenti/installa.mjs --prova       mostra cosa farebbe, senza toccare niente
//   node strumenti/installa.mjs --nuova-chiave   genera una nuova chiave del pannello
// Serve Node.js 20 o più recente e un account Cloudflare gratuito. Si può rilanciare in sicurezza:
// per aggiornare il sito dopo una modifica basta lanciarlo di nuovo.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RADICE = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROVA = process.argv.includes("--prova");
const NUOVA = process.argv.includes("--nuova-chiave");
const NOME_KV = "dg_richieste", NOME_DB = "dg-solutions";
const FILE_CHIAVE = join(RADICE, "CHIAVE-PANNELLO.txt");
const CONFIG = join(RADICE, "wrangler.jsonc");
const UUID_DB = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const UUID = /[0-9a-f]{32}/i;

const passo = (n, testo) => console.log(`\n[${n}] ${testo}`);
const fine = (messaggio) => { console.error("\n✗ " + messaggio); process.exit(1); };

// Esegue wrangler. interattivo = può chiedere cose all'utente (accesso dal browser). Ritorna { ok, testo }.
function wrangler(argomenti, { interattivo = false, input } = {}) {
  const comando = "npx --yes wrangler " + argomenti.join(" ");
  if (PROVA) { console.log("   (prova) " + comando.replace("npx --yes ", "npx ") + (input ? "   [con un valore segreto]" : "")); return { ok: true, testo: "", prova: true }; }
  const r = spawnSync(comando, {
    cwd: RADICE, encoding: "utf8", shell: true, input,
    stdio: interattivo ? "inherit" : ["pipe", "pipe", "pipe"],
    env: { ...process.env, CI: interattivo ? process.env.CI : "true", WRANGLER_SEND_METRICS: "false" }
  });
  const testo = (r.stdout || "") + (r.stderr || "");
  if (!interattivo && testo.trim()) console.log(testo.trim().split("\n").map((l) => "   " + l).join("\n"));
  return { ok: r.status === 0, testo };
}

const chiaveCasuale = (lunghezza) => {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < lunghezza; i++) s += A[randomInt(A.length)];
  return s;
};

console.log("Installazione di DG Solutions su Cloudflare" + (PROVA ? "  [PROVA: non cambia niente]" : ""));

// 0. Programmi necessari e prova del server
passo(0, "Controllo del computer");
if (Number(process.versions.node.split(".")[0]) < 20) fine("Serve Node.js 20 o più recente (nodejs.org). Quello installato è " + process.versions.node);
if (!existsSync(join(RADICE, "node_modules", "wrangler")) && !PROVA) {
  console.log("   Scarico lo strumento di pubblicazione (una volta sola)…");
  const r = spawnSync("npm install --no-audit --no-fund", { cwd: RADICE, stdio: "inherit", shell: true });
  if (r.status !== 0) fine("Non riesco a scaricare gli strumenti. Controlla la connessione e riprova.");
}
if (!PROVA) {
  const prova = spawnSync("node", [join(RADICE, "test", "prova_convalida.mjs")], { encoding: "utf8" });
  if (prova.status !== 0) fine("La prova del server non passa, non pubblico:\n" + (prova.stderr || prova.stdout));
}
console.log("   Ok.");

// 1. Accesso a Cloudflare
passo(1, "Accesso a Cloudflare");
const chi = wrangler(["whoami"]);
if (!PROVA && (!chi.ok || /not authenticated|not logged in/i.test(chi.testo))) {
  console.log("   Si apre il browser: accedi (o crea l'account gratuito) e premi «Allow».");
  if (!wrangler(["login"], { interattivo: true }).ok) fine("Accesso non riuscito. Riprova con: npx wrangler login");
}

// 2. Database (D1) e vecchio archivio (KV)
passo(2, "Database delle richieste (D1)");
let idDb = null;
const info = wrangler(["d1", "info", NOME_DB, "--json"]);
const trovato = info.testo.match(/"(?:uuid|database_id)"\s*:\s*"([0-9a-f-]{36})"/i);
if (trovato) { idDb = trovato[1]; console.log("   Esiste già, lo riuso."); }
else {
  const creato = wrangler(["d1", "create", NOME_DB]);
  const m = creato.testo.match(UUID_DB);
  if (!PROVA && !m) fine("Non riesco a creare il database. Leggi il messaggio qui sopra.");
  idDb = m ? m[0] : "ID-DEL-DATABASE";
}
console.log("   Collegato (" + idDb + ").");

passo(3, "Archivio precedente (KV, solo per importare le vecchie richieste)");
let idKv = null;
const elenco = wrangler(["kv", "namespace", "list"]);
try {
  const spazi = JSON.parse(elenco.testo.slice(elenco.testo.indexOf("[")));
  const mio = spazi.find((s) => s.title === NOME_KV || s.title.endsWith("-" + NOME_KV));
  if (mio) { idKv = mio.id; console.log("   Esiste già, lo riuso."); }
} catch (e) { /* elenco non leggibile: si prova a crearlo */ }
if (!idKv) {
  const creato = wrangler(["kv", "namespace", "create", NOME_KV]);
  const m = creato.testo.match(/"id"\s*:\s*"([0-9a-f]{32})"/i) || creato.testo.match(UUID);
  if (!PROVA && !m) fine("Non riesco a creare l'archivio. Leggi il messaggio qui sopra.");
  idKv = m ? (m[1] || m[0]) : "ID-DELL-ARCHIVIO";
}
if (!PROVA) {
  let configurazione = readFileSync(CONFIG, "utf8");
  configurazione = configurazione.replace(/("database_id"\s*:\s*)"[^"]*"/, `$1"${idDb}"`);
  configurazione = configurazione.replace(/("binding"\s*:\s*"RICHIESTE"\s*,\s*"id"\s*:\s*)"[^"]*"/, `$1"${idKv}"`);
  writeFileSync(CONFIG, configurazione);
}
console.log("   Collegato (" + idKv + ").");

passo(4, "Tabelle del database");
if (!wrangler(["d1", "migrations", "apply", NOME_DB, "--remote"]).ok) fine("Non riesco a preparare il database. Leggi il messaggio qui sopra.");

// 5. Pubblicazione
passo(5, "Pubblicazione del sito, del server e del pannello");
const pubblica = wrangler(["deploy"]);
if (!pubblica.ok) fine("La pubblicazione non è riuscita. Leggi il messaggio qui sopra.");
const indirizzo = (pubblica.testo.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) || [])[0] || (PROVA ? "https://dg-solutions.TUONOME.workers.dev" : null);

// 4. Chiave del pannello
passo(6, "Chiave del pannello");
let chiave = null;
if (existsSync(FILE_CHIAVE) && !NUOVA) {
  console.log("   Già impostata (file CHIAVE-PANNELLO.txt). Per cambiarla: --nuova-chiave");
  chiave = (readFileSync(FILE_CHIAVE, "utf8").match(/CHIAVE_PANNELLO\s*=\s*(\S+)/) || [])[1] || null;
} else {
  chiave = chiaveCasuale(40);
  if (!wrangler(["secret", "put", "CHIAVE_PANNELLO"], { input: chiave + "\n" }).ok) {
    fine("Non riesco a impostare la chiave. Puoi farlo a mano: Cloudflare → Workers → dg-solutions → Impostazioni → Variabili e segreti → CHIAVE_PANNELLO.");
  }
  if (!PROVA) {
    writeFileSync(FILE_CHIAVE, `DG Solutions - chiave del pannello (${new Date().toISOString().slice(0, 10)})\nServe per entrare in /pannello. Tienila per te: non va in chat, per email né su GitHub.\n\nCHIAVE_PANNELLO = ${chiave}\n`);
    console.log(`\n   ┌─ CHIAVE DEL PANNELLO ─────────────────────────────────────────────┐\n   │  ${chiave}  │\n   └───────────────────────────────────────────────────────────────────┘`);
    console.log("   Salvata nel file CHIAVE-PANNELLO.txt (non finisce su GitHub).");
  }
}

// 5. Controllo finale
passo(7, "Controllo finale");
if (!indirizzo) fine("Non ho trovato l'indirizzo pubblicato. Controllalo su Cloudflare → Workers → dg-solutions.");
if (PROVA) console.log("   (prova) controllo di " + indirizzo + ": sito, pannello, chiave, database");
else {
  console.log("   Attendo qualche secondo che Cloudflare sia pronto…");
  await new Promise((r) => setTimeout(r, 8000));
  const ok = [];
  const controlla = async (nome, percorso, intestazioni, atteso) => {
    try {
      const r = await fetch(indirizzo + percorso, { headers: intestazioni });
      const bene = r.status === atteso;
      console.log(`   ${bene ? "✓" : "✗"} ${nome} (${r.status})`);
      ok.push(bene);
    } catch (e) { console.log(`   ✗ ${nome} (nessuna risposta)`); ok.push(false); }
  };
  await controlla("Il sito si apre", "/", {}, 200);
  await controlla("Il pannello rifiuta chi non ha la chiave", "/api/richieste", {}, 401);
  if (chiave) await controlla("Il pannello accetta la tua chiave", "/api/verifica", { Authorization: "Bearer " + chiave }, 200);
  if (ok.includes(false)) console.log("\n   Qualcosa non torna: aspetta un minuto e rilancia il comando. Se persiste, copia i messaggi qui sopra.");
}

console.log(`\n✓ Fatto.\n\n  Sito:      ${indirizzo}/\n  Pannello:  ${indirizzo}/pannello\n\nProssimo passo: entra nel pannello con la chiave (CHIAVE-PANNELLO.txt), attiva le notifiche, e se avevi richieste nel vecchio archivio: Impostazioni → Importa le richieste precedenti.\nPer aggiornare il sito dopo una modifica: node strumenti/installa.mjs`);
