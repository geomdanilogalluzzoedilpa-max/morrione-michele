import {api, campo, giorno, h, prova, riempi, scheda} from './ui.js';

const CAMPI = [['finalita', 'Finalità'], ['interessati', 'Interessati'], ['dati', 'Dati trattati'], ['base', 'Base giuridica'], ['dove', 'Dove sono'], ['destinatari', 'Destinatari'], ['extra_ue', 'Trasferimenti extra UE'], ['conservazione', 'Conservazione']];

export async function mostra(vista) {
  const reg = await api('GET', 'trattamenti');
  const titolare = h('input', {type: 'text', maxlength: 300, value: reg.titolare});
  const dpo = h('input', {type: 'text', maxlength: 300, value: reg.dpo});
  const voci = reg.voci.map(v => ({v, controlli: Object.fromEntries([['nome', h('input', {type: 'text', maxlength: 600, value: v.nome})], ...CAMPI.map(([k]) => [k, h('textarea', {rows: 2, maxlength: 600}, v[k])])])}));
  riempi(vista, h('h1', {}, 'Registro dei trattamenti'),
    h('p', {class: 'piccolo'}, `Elenco di quali dati tratti e perché (art. 30 GDPR), in forma semplificata. Ultimo aggiornamento: ${giorno(reg.aggiornato)}. Rileggilo una volta l’anno e ogni volta che cambi funzioni o fornitori: deve dire la verità.`),
    h('div', {class: 'azioni'}, h('button', {class: 'button outline', onclick: () => window.print()}, 'Stampa')),
    scheda('Titolare', campo('Titolare del trattamento', titolare), campo('Responsabile della protezione dei dati', dpo)),
    voci.map(({controlli}, i) => scheda(null, campo('Trattamento', controlli.nome), h('div', {class: 'griglia-campi'}, CAMPI.map(([k, t]) => campo(t, controlli[k]))))),
    h('div', {class: 'azioni'}, h('button', {class: 'button primary', onclick: () => prova(() => api('PUT', 'trattamenti', {titolare: titolare.value, dpo: dpo.value, voci: voci.map(({controlli}) => Object.fromEntries(Object.entries(controlli).map(([k, e]) => [k, e.value])))}), 'Registro salvato').then(() => mostra(vista))}, 'Salva')));
}
