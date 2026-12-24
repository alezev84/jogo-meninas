'use strict';
/* Siga as Luzes: 8 botões com luz e som. Modos: memória, ritmo, pegue a luz e piano.
   O som é gerado pelo navegador (Web Audio API): nenhum arquivo para baixar. */

const LZ_CHAVE = 'luzes.v1';
const LZ_BOTOES = [   // ordem de leitura na grade 3x3 (o meio é o botão de começar)
  { nota: 'Dó',  hz: 261.63, cor: '#e53950', tecla: 'q' },
  { nota: 'Ré',  hz: 293.66, cor: '#f57c1f', tecla: 'w' },
  { nota: 'Mi',  hz: 329.63, cor: '#f2b90c', tecla: 'e' },
  { nota: 'Fá',  hz: 349.23, cor: '#2fa84f', tecla: 'a' },
  { nota: 'Sol', hz: 392.00, cor: '#0e9fc4', tecla: 'd' },
  { nota: 'Lá',  hz: 440.00, cor: '#2f62d9', tecla: 'z' },
  { nota: 'Si',  hz: 493.88, cor: '#7e47c9', tecla: 'x' },
  { nota: 'Dó²', hz: 523.25, cor: '#d9569b', tecla: 'c' },
];
const LZ_MODOS = {
  memoria: { nome: '🧠 Memória', meta: 4,  unidade: 'passos' },
  ritmo:   { nome: '🥁 Ritmo',   meta: 3,  unidade: 'ritmos' },
  pegue:   { nome: '⚡ Pegue a luz', meta: 10, unidade: 'luzes' },
  piano:   { nome: '🎹 Piano' },
};
const LZ_PEGUE_MS = 30000;
const lzAjustes = { lzModo: 'memoria', lzQtd: '4' };
const lz = { sessao: 0, fase: 'parado', seq: [], pos: 0, pontos: 0, vidas: 3, toques: [], alvo: -1, audio: null, mudo: false, relogios: new Set() };

/* ---------- Regras (funções puras) ---------- */
const lzSortear = (usados, anterior = -1, rng = Math.random) => {
  const opcoes = usados.filter(i => i !== anterior);
  return opcoes[Math.floor(rng() * opcoes.length)];
};
// Ritmo: intervalos entre toques, em ms. Curto = 300, longo = 650.
const lzRitmo = (batidas, rng = Math.random) => Array.from({ length: batidas - 1 }, () => (rng() < .5 ? 300 : 650));
// Confere o "desenho" do ritmo com folga generosa: cada intervalo pode variar 40% (mínimo 180 ms).
const lzRitmoConfere = (pedido, tempos) => tempos.length === pedido.length + 1 &&
  pedido.every((ms, i) => Math.abs((tempos[i + 1] - tempos[i]) - ms) <= Math.max(180, ms * .4));

/* ---------- Som e luz ---------- */
function lzSom(hz, ms = 280, tipo = 'triangle') {
  if (lz.mudo) return;
  try {
    lz.audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (lz.audio.state === 'suspended') lz.audio.resume();
    const t = lz.audio.currentTime, osc = lz.audio.createOscillator(), vol = lz.audio.createGain();
    osc.type = tipo; osc.frequency.value = hz;
    vol.gain.setValueAtTime(.0001, t);
    vol.gain.exponentialRampToValueAtTime(.25, t + .02);
    vol.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000);
    osc.connect(vol).connect(lz.audio.destination);
    osc.start(t); osc.stop(t + ms / 1000);
  } catch (erro) { console.error(erro); }   // sem som, o jogo continua pelas luzes
}
const lzBotao = i => $('lz-mesa').querySelector(`[data-i="${i}"]`);
function lzDepois(ms, fazer) {
  const r = setTimeout(() => { lz.relogios.delete(r); fazer(); }, ms);
  lz.relogios.add(r);
}
function lzAcender(i, ms = 280) {
  const b = lzBotao(i);
  if (!b) return;
  b.classList.add('aceso');
  lzSom(LZ_BOTOES[i].hz, ms);
  setTimeout(() => b.classList.remove('aceso'), ms);
}

/* ---------- Partida ---------- */
const lzUsados = () => lzAjustes.lzModo === 'memoria' && lzAjustes.lzQtd === '4' ? [0, 2, 5, 7] : LZ_BOTOES.map((_, i) => i);
const lzChaveRecorde = () => lzAjustes.lzModo === 'memoria' ? `memoria${lzAjustes.lzQtd}` : lzAjustes.lzModo;
const lzTexto = (id, t) => { $(id).textContent = t; };
function lzRecorde() {
  const r = Dados.ler(LZ_CHAVE)?.recordes?.[lzChaveRecorde()];
  return Number.isFinite(r) ? r : 0;
}
function lzSalvar(extra) {
  const salvo = Dados.ler(LZ_CHAVE) ?? {};
  if (!Dados.gravar(LZ_CHAVE, { ...salvo, ...extra })) avisar('Este navegador não deixou salvar.');
}

function lzParar() {
  lz.sessao++;
  lz.relogios.forEach(clearTimeout); lz.relogios.clear();
  clearInterval(lz.contador);
  lz.fase = 'parado'; lz.alvo = -1;
  $('lz-mesa').querySelectorAll('.aceso').forEach(b => b.classList.remove('aceso'));
}

function lzPreparar() {
  lzParar();
  const piano = lzAjustes.lzModo === 'piano', usados = lzUsados();
  $('lz-qtd').classList.toggle('hidden', lzAjustes.lzModo !== 'memoria');
  $('lz-placar').classList.toggle('hidden', piano);
  $('lz-comecar').disabled = piano;
  lzTexto('lz-comecar', piano ? '🎹' : '▶');
  lz.pontos = 0;
  lzTexto('lz-pontos', '0'); lzTexto('lz-recorde', String(lzRecorde()));
  LZ_BOTOES.forEach((_, i) => { lzBotao(i).disabled = !usados.includes(i); });
  lzTexto('lz-status', piano ? 'Toque à vontade e invente sua música.' : 'Toque em ▶ para começar.');
}

function lzPontuar() {
  lz.pontos++;
  lzTexto('lz-pontos', String(lz.pontos));
}

function lzFim(motivo) {
  lzParar();
  const modo = LZ_MODOS[lzAjustes.lzModo], recorde = lz.pontos > lzRecorde();
  if (recorde) lzSalvar({ recordes: { ...(Dados.ler(LZ_CHAVE)?.recordes ?? {}), [lzChaveRecorde()]: lz.pontos } });
  lzTexto('lz-recorde', String(lzRecorde()));
  lzTexto('lz-comecar', '🔄');
  const festa = lz.pontos >= modo.meta;   // só comemora (e dá moedas) a partir da meta
  lzTexto('lz-status', `${festa ? '🎉 ' : ''}${motivo} Você fez ${lz.pontos} ${modo.unidade}.${festa && recorde ? ' Novo recorde!' : ''}`);
}

function lzErrou() {
  lzSom(110, 500, 'sawtooth');
  lzFim('Ops, não era esse.');
}

/* Memória */
function lzMostrarSequencia() {
  lz.fase = 'ouvindo'; lz.pos = 0;
  lzTexto('lz-status', '👀 Veja e escute…');
  const passo = Math.max(320, 620 - lz.seq.length * 25);
  lz.seq.forEach((i, n) => lzDepois(500 + n * passo, () => lzAcender(i, passo * .7)));
  lzDepois(500 + lz.seq.length * passo, () => { lz.fase = 'vez'; lzTexto('lz-status', '👉 Sua vez! Repita.'); });
}
function lzProximoPasso() {
  lz.seq.push(lzSortear(lzUsados(), lz.seq.at(-2) === lz.seq.at(-1) ? lz.seq.at(-1) : -1));   // no máximo 2 iguais seguidos
  lzMostrarSequencia();
}

/* Ritmo: um botão só; o que vale é o intervalo entre os toques */
function lzTocarRitmo() {
  lz.fase = 'ouvindo'; lz.toques = [];
  lzTexto('lz-status', `👂 Escute o ritmo… (vidas: ${'❤️'.repeat(lz.vidas)})`);
  let quando = 600;
  [0, ...lz.seq].forEach(ms => { quando += ms; lzDepois(quando, () => lzAcender(4, 160)); });
  lzDepois(quando + 500, () => { lz.fase = 'vez'; lzTexto('lz-status', `👉 Repita no botão azul: ${lz.seq.length + 1} toques.`); });
}
function lzNovoRitmo() {
  lz.seq = lzRitmo(Math.min(8, 3 + Math.floor(lz.pontos / 2)));
  lzTocarRitmo();
}
function lzToqueRitmo(agora) {
  lz.toques.push(agora);
  if (lz.toques.length <= lz.seq.length) return;
  lz.fase = 'ouvindo';
  if (lzRitmoConfere(lz.seq, lz.toques)) {
    lzPontuar();
    lzTexto('lz-status', '✅ Isso! Próximo…');
    lzDepois(700, lzNovoRitmo);
  } else if (--lz.vidas > 0) {
    lzTexto('lz-status', '❌ Quase! Escute de novo.');
    lzDepois(900, lzTocarRitmo);
  } else lzFim('Acabaram as vidas.');
}

/* Pegue a luz */
function lzNovaLuz() {
  lzBotao(lz.alvo)?.classList.remove('aceso');
  lz.alvo = lzSortear(lzUsados(), lz.alvo);
  lzBotao(lz.alvo).classList.add('aceso');
  const vez = ++lz.pos;
  lzDepois(Math.max(650, 1400 - lz.pontos * 30), () => { if (vez === lz.pos) lzNovaLuz(); });   // demorou: a luz muda
}
function lzIniciarPegue() {
  lz.fase = 'vez';
  const fim = performance.now() + LZ_PEGUE_MS;
  let ultimo = -1;
  const tique = () => {
    const s = Math.ceil((fim - performance.now()) / 1000);
    if (s <= 0) return lzFim('Tempo!');
    if (s !== ultimo) { ultimo = s; lzTexto('lz-status', `⏱️ ${s} s: toque na luz acesa!`); }
  };
  lz.contador = setInterval(tique, 200);
  tique(); lzNovaLuz();
}

function lzComecar() {
  lzPreparar();
  lz.seq = []; lz.pos = 0; lz.vidas = 3;
  ({ memoria: lzProximoPasso, ritmo: lzNovoRitmo, pegue: lzIniciarPegue })[lzAjustes.lzModo]?.();
}

function lzTocar(i) {
  if (lzBotao(i)?.disabled) return;
  const modo = lzAjustes.lzModo;
  if (modo === 'piano') return lzAcender(i, 420);
  if (lz.fase !== 'vez') return;
  if (modo === 'ritmo') { lzAcender(4, 160); return lzToqueRitmo(performance.now()); }
  if (modo === 'pegue') {
    if (i !== lz.alvo) return lzSom(110, 150, 'sawtooth');   // errar só faz perder tempo
    lzSom(LZ_BOTOES[i].hz, 160);
    lzPontuar();
    return lzNovaLuz();
  }
  if (i !== lz.seq[lz.pos]) return lzErrou();
  lzAcender(i);
  if (++lz.pos < lz.seq.length) return;
  lz.fase = 'ouvindo';
  lzPontuar();
  lzDepois(600, lzProximoPasso);
}

/* ---------- Tela ---------- */
function lzMontar() {
  if ($('lz-mesa').childElementCount) return;
  const botoes = LZ_BOTOES.map((b, i) => {
    const n = el('button', { type: 'button', className: 'lz-botao', ariaLabel: `${b.nota}, tecla ${b.tecla.toUpperCase()}` },
      el('span', { textContent: b.nota }), el('small', { textContent: b.tecla.toUpperCase(), ariaHidden: 'true' }));
    n.dataset.i = i;
    n.style.setProperty('--cor', b.cor);
    return n;
  });
  botoes.splice(4, 0, el('button', { type: 'button', id: 'lz-comecar', className: 'lz-centro', ariaLabel: 'Começar', textContent: '▶', onclick: lzComecar }));
  $('lz-mesa').append(...botoes);
  const qtd = escolha(lzAjustes, 'Botões', 'lzQtd', [['4', '4 (fácil)'], ['8', '8']]);
  qtd.id = 'lz-qtd';
  $('lz-ajustes').append(escolha(lzAjustes, 'Modo', 'lzModo', Object.entries(LZ_MODOS).map(([id, m]) => [id, m.nome])), qtd);
  $('lz-ajustes').addEventListener('change', lzPreparar);
}
function lzSomTela() {
  lzTexto('lz-som', lz.mudo ? '🔇 Som desligado' : '🔊 Som ligado');
  $('lz-som').setAttribute('aria-pressed', String(!lz.mudo));
}

// Toque/mouse respondem já no apertar (importante para o ritmo); teclado (Enter/espaço) chega como click sem detalhe.
const lzAlvo = e => e.target.closest('.lz-botao')?.dataset.i;
$('lz-mesa').addEventListener('pointerdown', e => { if (e.button === 0 && lzAlvo(e) !== undefined) lzTocar(Number(lzAlvo(e))); });
$('lz-mesa').addEventListener('click', e => { if (e.detail === 0 && lzAlvo(e) !== undefined) lzTocar(Number(lzAlvo(e))); });
document.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || jogoAberto !== 'luzes' || !$('jogo-luzes').getClientRects().length || document.querySelector('dialog[open]')) return;
  const i = LZ_BOTOES.findIndex(b => b.tecla === e.key.toLowerCase());
  if (i >= 0) { e.preventDefault(); lzTocar(i); }
});
// Saiu da tela no meio da partida: para tudo, sem contar como erro.
const lzInterromper = () => { if (jogoAberto === 'luzes' && lz.fase !== 'parado') lzPreparar(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) lzInterromper(); });
window.addEventListener('hashchange', lzInterromper);
$('lz-som').addEventListener('click', () => { lz.mudo = !lz.mudo; lzSalvar({ mudo: lz.mudo }); lzSomTela(); });

JOGOS.luzes = {
  nome: 'Siga as Luzes', icone: '🎵',
  ajuda: [
    'Memória: veja a sequência de luzes e sons e repita na mesma ordem. A cada acerto ela cresce.',
    'Ritmo: escute e repita no botão azul, com as mesmas pausas. Você tem 3 vidas.',
    'Pegue a luz: toque no botão aceso o mais rápido que puder, durante 30 segundos.',
    'Piano: toque livre.',
    'No computador, use as teclas Q W E, A D, Z X C. Se não ouvir nada no iPhone, confira o botão de silencioso.',
  ],
  iniciar() { lz.mudo = Boolean(Dados.ler(LZ_CHAVE)?.mudo); lzMontar(); lzSomTela(); lzPreparar(); },
  parar() { lzParar(); },
};
