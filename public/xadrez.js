'use strict';
/* Xadrez. Regras: chess.js (biblioteca). Computador: busca simples com notas de material. */

const ChessJogo = ChessLib.Chess;
const NOMES_PECA = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'rainha', k: 'rei' };
const VALOR = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

/* ---------- Peças em pixel art 16x16 (contorno automático) ---------- */
const DESENHO_PECA = {
  p: (g, c) => { oval(g, c, 8, 5, 3, 3); ret(g, c, 6, 8, 4, 1); ret(g, c, 5, 9, 6, 4); },
  r: (g, c) => { [3, 7, 11].forEach(x => ret(g, c, x, 2, 2, 3)); ret(g, c, 3, 4, 10, 2); ret(g, c, 5, 6, 6, 7); },
  n: (g, c) => { ret(g, c, 5, 6, 6, 7); ret(g, c, 4, 3, 6, 4); ret(g, c, 2, 5, 3, 2); ret(g, c, 9, 2, 2, 2); ret(g, '#2f2630', 6, 4, 1, 1); },
  b: (g, c) => { oval(g, c, 8, 6, 3, 4); ret(g, c, 7, 1, 2, 2); ret(g, c, 6, 10, 4, 3); ret(g, '#2f2630', 8, 4, 1, 3); },
  q: (g, c) => {
    [[2, 3], [5, 1], [8, 0], [11, 1], [14, 3]].forEach(([x, y]) => oval(g, c, x, y + 1, 1.5, 1.5));
    ret(g, c, 4, 3, 8, 2); ret(g, '#e8578b', 7, 3, 2, 2);
    for (let y = 5; y <= 11; y++) { const m = 2 + (y - 5) * .5; ret(g, c, Math.round(8 - m), y, Math.round(m * 2), 1); }
    ret(g, c, 3, 12, 10, 1); },
  k: (g, c) => { ret(g, c, 7, 0, 2, 5); ret(g, c, 6, 1, 4, 2); ret(g, c, 4, 5, 8, 3); ret(g, c, 5, 8, 6, 5); },
};
const spritesXadrez = new Map();
function spritePeca(tipo, cor) {
  const chave = tipo + cor;
  if (!spritesXadrez.has(chave)) {
    const tela = el('canvas', { width: 16, height: 16 });
    const g = tela.getContext('2d', { willReadFrequently: true });
    const corpo = cor === 'w' ? '#fff8ee' : '#4a3f6b';
    DESENHO_PECA[tipo](g, corpo);
    ret(g, corpo, 3, 13, 10, 2);
    contornar(g);
    spritesXadrez.set(chave, tela);
  }
  return spritesXadrez.get(chave);
}

/* ---------- Computador ---------- */
function nota(jogo, prof = 0) { // positiva = bom para as brancas; mate mais rápido vale mais
  if (jogo.isCheckmate()) return (jogo.turn() === 'w' ? -1 : 1) * (99999 + prof);
  if (jogo.isDraw()) return 0;
  let total = 0;
  jogo.board().forEach((linha, y) => linha.forEach((p, x) => {
    if (!p) return;
    const centro = 3 - Math.max(Math.abs(3.5 - x), Math.abs(3.5 - y)) + 3; // leve gosto pelo centro
    total += (p.color === 'w' ? 1 : -1) * (VALOR[p.type] + (p.type === 'p' || p.type === 'n' ? centro * 4 : 0));
  }));
  return total;
}
// Capturas primeiro: a busca corta mais ramos e fica bem mais rápida
const ordenar = lista => lista.sort((a, b) => (b.captured ? VALOR[b.captured] : 0) - (a.captured ? VALOR[a.captured] : 0));
function buscar(jogo, prof, alfa, beta) {
  if (!prof || jogo.isGameOver()) return nota(jogo, prof);
  if (performance.now() > limiteTempo) throw 'tempo';
  const brancas = jogo.turn() === 'w';
  let melhor = brancas ? -Infinity : Infinity;
  for (const m of ordenar(jogo.moves({ verbose: true }))) {
    jogo.move(m);
    let v;
    try { v = buscar(jogo, prof - 1, alfa, beta); } finally { jogo.undo(); } // desfaz mesmo se o tempo acabar
    if (brancas) { melhor = Math.max(melhor, v); alfa = Math.max(alfa, v); } else { melhor = Math.min(melhor, v); beta = Math.min(beta, v); }
    if (beta <= alfa) break;
  }
  return melhor;
}
let limiteTempo = Infinity;
function melhorJogada(jogo, lista, prof) {
  const sinal = jogo.turn() === 'w' ? 1 : -1;
  let melhor = null, notaMelhor = -Infinity;
  for (const m of lista) {
    jogo.move(m);
    let v;
    try { v = sinal * buscar(jogo, prof, -Infinity, Infinity) + Math.random() * 6; } // desempate aleatório
    finally { jogo.undo(); }
    if (v > notaMelhor) { notaMelhor = v; melhor = m; }
  }
  return melhor;
}
// Fácil: ao acaso, mas gosta de capturar. Médio: pensa 2 jogadas. Difícil: tenta 3, com limite de tempo (aparelhos lentos).
function jogadaXadrez(jogo, nivel) {
  const lista = embaralhar(jogo.moves({ verbose: true }));
  if (nivel === 'facil') return lista.find(m => m.captured && Math.random() < .6) ?? lista[0];
  ordenar(lista);
  let melhor = melhorJogada(jogo, lista, 1);
  if (nivel === 'dificil') {
    limiteTempo = performance.now() + 1500;
    try { melhor = melhorJogada(jogo, lista, 2); } catch (erro) { if (erro !== 'tempo') throw erro; } finally { limiteTempo = Infinity; }
  }
  return melhor;
}

/* ---------- Tela ---------- */
const ajustesXadrez = { xadModo: 'facil', xadTempo: '0' };
const TEMPOS_X = [['0', 'Sem relógio'], ['3', '3 min'], ['5', '5 min'], ['10', '10 min']];
let minhaCor = 'w', jogoXadrez = null, escolhidaX = null, destinosX = [], pensando = false, esperaX = null;
const LETRAS = 'abcdefgh';

/* ---------- Relógio (2 no mesmo aparelho e online) ---------- */
// resta = ms de cada cor no instante "desde"; correndo = cor cujo tempo está passando (ou null)
let relogioX = null, tiqueX = null;
const restaX = c => Math.max(0, relogioX.resta[c] - (relogioX.correndo === c ? performance.now() - relogioX.desde : 0));
const tempoEsgotadoX = () => relogioX && ['w', 'b'].find(c => restaX(c) <= 0);

function mostrarRelogioX() {
  const caixa = $('xad-relogio');
  caixa.classList.toggle('hidden', !relogioX);
  if (!relogioX) return;
  [...caixa.children].forEach(n => {
    const c = n.dataset.cor, s = Math.ceil(restaX(c) / 1000);
    n.textContent = `${c === 'w' ? '⚪' : '⚫'} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    n.classList.toggle('correndo', relogioX.correndo === c);
  });
}

function ligarRelogioX(resta, correndo) {
  clearInterval(tiqueX);
  relogioX = resta ? { resta: { ...resta }, correndo, desde: performance.now() } : null;
  mostrarRelogioX();
  if (!relogioX || !correndo) return;
  tiqueX = setInterval(() => {
    mostrarRelogioX();
    if (restaX(correndo) > 0) return;
    clearInterval(tiqueX);
    if (ajustesXadrez.xadModo === 'dois') { escolhidaX = null; destinosX = []; desenharXadrez(); }
  }, 250);
}

function montarTabuleiroX() {
  const casas = [];
  const virado = minhaCor === 'b' && ajustesXadrez.xadModo !== 'dois'; // jogando de pretas: tabuleiro de cabeça para baixo
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const b = el('button', { type: 'button', className: `casax ${(x + y) % 2 ? 'escura' : 'clara'}` });
    b.dataset.sq = virado ? LETRAS[7 - x] + (y + 1) : LETRAS[x] + (8 - y);
    casas.push(b);
  }
  $('xad-mesa').replaceChildren(...casas);
}

function desenharXadrez() {
  const j = jogoXadrez, fim = j.isGameOver();
  const rei = j.inCheck() ? j.board().flat().find(p => p?.type === 'k' && p.color === j.turn())?.square : null;
  const ultima = j.history({ verbose: true }).at(-1);
  [...$('xad-mesa').children].forEach(b => {
    const sq = b.dataset.sq, p = j.get(sq);
    b.replaceChildren(...(p ? [Object.assign(spritePeca(p.type, p.color).cloneNode(), {})] : []));
    if (p) b.firstChild.getContext('2d').drawImage(spritePeca(p.type, p.color), 0, 0);
    b.classList.toggle('sel', sq === escolhidaX);
    b.classList.toggle('dest', destinosX.includes(sq));
    b.classList.toggle('xeque', sq === rei);
    b.classList.toggle('ultima', Boolean(ultima) && (sq === ultima.from || sq === ultima.to));
    b.ariaLabel = `${sq}: ${p ? `${NOMES_PECA[p.type]} ${p.color === 'w' ? 'branco' : 'preto'}` : 'vazia'}${destinosX.includes(sq) ? ', jogada possível' : ''}`;
  });
  const modo = ajustesXadrez.xadModo;
  const quem = c => `${c === 'w' ? '⚪' : '⚫'} ${modo === 'dois' ? (c === 'w' ? 'Brancas' : 'Pretas') : modo === 'online' ? XadrezOnline.nomeDaCor(c) : (c === minhaCor ? 'Você' : 'Computador')}`;
  const semTempo = modo === 'dois' && tempoEsgotadoX();
  $('xad-vez').textContent = semTempo ? `⏰ Tempo! ${quem(semTempo === 'w' ? 'b' : 'w')} venceu! 🏆`
    : modo === 'online' && XadrezOnline.porTempo() ? `⏰ Tempo! ${quem(XadrezOnline.porTempo())} venceu! 🏆`
    : j.isCheckmate() ? `Xeque-mate! ${quem(j.turn() === 'w' ? 'b' : 'w')} venceu! 🏆`
    : fim ? 'Empate! 🤝' : `Vez: ${quem(j.turn())}${j.inCheck() ? ' — XEQUE!' : ''}`;
}

function novoXadrez() {
  clearTimeout(esperaX);
  if (ajustesXadrez.xadModo === 'dois') minhaCor = 'w';
  jogoXadrez = new ChessJogo(); escolhidaX = null; destinosX = []; pensando = false;
  const ms = ajustesXadrez.xadModo === 'dois' ? Number(ajustesXadrez.xadTempo) * 60000 : 0;
  ligarRelogioX(ms ? { w: ms, b: ms } : null, null); // começa a contar no primeiro lance
  montarTabuleiroX(); desenharXadrez();
  if (!['dois', 'online'].includes(ajustesXadrez.xadModo) && minhaCor === 'b') vezDoComputador(); // as brancas (computador) abrem
}

function vezDoComputador() {
  if (jogoXadrez.isGameOver()) return;
  pensando = true;
  // setTimeout deixa a tela atualizar antes de o computador "pensar"
  esperaX = setTimeout(() => {
    try { jogoXadrez.move(jogadaXadrez(jogoXadrez, ajustesXadrez.xadModo)); }
    catch (erro) { console.error(erro); avisar('O computador se confundiu. Tente de novo.'); }
    pensando = false; desenharXadrez();
  }, 500);
}

$('xad-mesa').addEventListener('click', e => {
  const sq = e.target.closest('button')?.dataset.sq;
  if (!sq || pensando || jogoXadrez.isGameOver()) return;
  const dois = ajustesXadrez.xadModo === 'dois', online = ajustesXadrez.xadModo === 'online';
  if (!dois && jogoXadrez.turn() !== minhaCor) return;
  if (dois && tempoEsgotadoX()) return;
  if (online && !XadrezOnline.possoJogar()) return;
  if (destinosX.includes(sq)) {
    // peão que chega ao fim vira rainha (automático)
    jogoXadrez.move({ from: escolhidaX, to: sq, promotion: 'q' });
    const de = escolhidaX;
    escolhidaX = null; destinosX = [];
    if (dois && relogioX) {
      const mexeu = jogoXadrez.turn() === 'w' ? 'b' : 'w';
      const resta = { w: restaX('w'), b: restaX('b') };
      ligarRelogioX(resta, jogoXadrez.isGameOver() ? null : mexeu === 'w' ? 'b' : 'w');
    }
    desenharXadrez();
    if (online) XadrezOnline.enviar(de, sq);
    else if (!dois) vezDoComputador();
    return;
  }
  const p = jogoXadrez.get(sq);
  if (p?.color === jogoXadrez.turn()) { escolhidaX = sq; destinosX = jogoXadrez.moves({ square: sq, verbose: true }).map(m => m.to); }
  else { escolhidaX = null; destinosX = []; }
  desenharXadrez();
});
function montarAjustesX() {
  $('xad-ajustes').replaceChildren(
    escolha(ajustesXadrez, 'Jogar contra', 'xadModo', [['facil', 'Fácil'], ['medio', 'Médio'], ['dificil', 'Difícil'], ['dois', 'Amiga'], ['online', 'Online']]),
    ...(ajustesXadrez.xadModo === 'dois' ? [escolha(ajustesXadrez, 'Tempo de cada uma', 'xadTempo', TEMPOS_X)] : []),
  );
}
function aplicarModoX() {
  const online = ajustesXadrez.xadModo === 'online';
  $('xad-botoes').classList.toggle('hidden', online);
  $('xad-vez').classList.toggle('hidden', online);
  $('xad-mesa').classList.toggle('hidden', online);
  XadrezOnline.fechar();
  minhaCor = 'w'; novoXadrez();
  if (online) XadrezOnline.abrir();
}
$('xad-ajustes').addEventListener('change', e => {
  const nome = e.target.name;
  montarAjustesX();
  document.querySelector(`#xad-ajustes input[name="${nome}"]:checked`)?.focus({ preventScroll: true });
  aplicarModoX();
});
// cada nova partida troca de lado e vira o tabuleiro
$('xad-outra').addEventListener('click', () => { if (ajustesXadrez.xadModo !== 'dois') minhaCor = minhaCor === 'w' ? 'b' : 'w'; novoXadrez(); });
$('xad-desfazer').addEventListener('click', () => {
  if (pensando || !jogoXadrez.history().length) return;
  if (tempoEsgotadoX()) return;
  jogoXadrez.undo();
  const contraPc = ajustesXadrez.xadModo !== 'dois';
  if (!contraPc && relogioX) ligarRelogioX({ w: restaX('w'), b: restaX('b') }, jogoXadrez.turn());
  if (contraPc && jogoXadrez.turn() !== minhaCor && jogoXadrez.history().length) jogoXadrez.undo(); // desfaz a jogada do computador também
  escolhidaX = null; destinosX = []; desenharXadrez();
  if (contraPc && jogoXadrez.turn() !== minhaCor) vezDoComputador();
});

JOGOS.xadrez = {
  nome: 'Xadrez', icone: '♟️',
  ajuda: ['Toque numa peça sua: as casas onde ela pode ir ficam marcadas. Toque numa delas para mover.', 'Peão: anda 1 casa para frente (2 na primeira vez) e captura na diagonal. Se chegar ao outro lado, vira rainha.', 'Torre: em linha reta. Bispo: na diagonal. Rainha: nas duas. Rei: 1 casa em qualquer direção.', 'Cavalo: pula em “L” e passa por cima das outras peças.', 'Xeque é quando o rei está ameaçado. Xeque-mate é quando ele não tem como escapar: fim de jogo!', 'O botão Desfazer volta a última jogada.', 'Com relógio, quem ficar sem tempo perde. Online: crie uma sala e passe o código.'],
  iniciar() { montarAjustesX(); aplicarModoX(); },
  parar() { clearTimeout(esperaX); clearInterval(tiqueX); pensando = false; XadrezOnline.fechar(); },
};
