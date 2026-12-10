'use strict';
/* Jogo 2048 */

const CHAVE_2048 = 'meu2048.v1';
const TAM = 4;

// Função pura: empurra uma linha para o começo e junta os iguais (cada peça junta uma vez só)
function juntar(linha) {
  const nums = linha.filter(Boolean);
  const saida = [];
  let pontos = 0;
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] === nums[i + 1]) { saida.push(nums[i] * 2); pontos += nums[i] * 2; i++; }
    else saida.push(nums[i]);
  }
  while (saida.length < linha.length) saida.push(0);
  return { saida, pontos };
}

// Índices de cada linha ou coluna, já na ordem do movimento
const faixas = direcao => Array.from({ length: TAM }, (_, i) => {
  const f = Array.from({ length: TAM }, (_, j) => (direcao === 'esq' || direcao === 'dir') ? i * TAM + j : j * TAM + i);
  return direcao === 'dir' || direcao === 'baixo' ? f.reverse() : f;
});

function mover(casas, direcao) {
  const novas = [...casas];
  let pontos = 0;
  for (const faixa of faixas(direcao)) {
    const r = juntar(faixa.map(i => casas[i]));
    faixa.forEach((i, j) => { novas[i] = r.saida[j]; });
    pontos += r.pontos;
  }
  return { casas: novas, pontos, mudou: novas.some((v, i) => v !== casas[i]) };
}
const acabou = casas => ['esq', 'dir', 'cima', 'baixo'].every(d => !mover(casas, d).mudou);

function sortearPeca(casas) {
  const vazias = casas.flatMap((v, i) => v ? [] : [i]);
  if (vazias.length) casas[vazias[Math.floor(Math.random() * vazias.length)]] = Math.random() < .9 ? 2 : 4;
}

function novaPartida(recorde = 0) {
  const casas = Array(TAM * TAM).fill(0);
  sortearPeca(casas); sortearPeca(casas);
  return { casas, pontos: 0, recorde, venceu: false };
}

function carregarPartida() {
  const d = Dados.ler(CHAVE_2048);
  const valida = d?.casas?.length === TAM * TAM && d.casas.every(Number.isInteger) && Number.isInteger(d.pontos) && Number.isInteger(d.recorde);
  return valida ? d : novaPartida();
}
let partida = carregarPartida();
const salvarPartida = () => { if (!Dados.gravar(CHAVE_2048, partida)) avisar('Este navegador não deixou salvar o recorde.'); };

function desenharPartida() {
  $('tabuleiro').replaceChildren(...partida.casas.map(v => {
    const casa = el('div', { className: 'casa', textContent: v || '' });
    casa.dataset.v = Math.min(v, 2048);
    return casa;
  }));
  $('tabuleiro').setAttribute('aria-label', 'Tabuleiro: ' + Array.from({ length: TAM }, (_, i) =>
    `linha ${i + 1}: ${partida.casas.slice(i * TAM, i * TAM + TAM).map(v => v || 'vazio').join(', ')}`).join('; '));
  $('pontos').textContent = partida.pontos;
  $('recorde').textContent = partida.recorde;
  $('fim').textContent = acabou(partida.casas) ? 'Sem jogadas! Toque em “Novo jogo”.' : partida.venceu ? 'Você fez 2048! 🏆 Pode continuar.' : '';
}

function jogar(direcao) {
  const r = mover(partida.casas, direcao);
  if (!r.mudou) return;
  sortearPeca(r.casas);
  partida.casas = r.casas;
  partida.pontos += r.pontos;
  partida.recorde = Math.max(partida.recorde, partida.pontos);
  partida.venceu ||= r.casas.includes(2048);
  salvarPartida(); desenharPartida();
}

/* ---------- Controles: teclado, botões e deslizar o dedo ---------- */
const SETAS = { arrowup: 'cima', w: 'cima', arrowdown: 'baixo', s: 'baixo', arrowleft: 'esq', a: 'esq', arrowright: 'dir', d: 'dir' };
document.addEventListener('keydown', e => {
  const direcao = SETAS[e.key.toLowerCase()];
  if (!direcao || e.ctrlKey || e.metaKey || jogoAberto !== '2048') return;
  e.preventDefault(); jogar(direcao);
});
$('direcoes').addEventListener('click', e => { const d = e.target.closest('button')?.dataset.dir; if (d) jogar(d); });

let inicio = null;
$('tabuleiro').addEventListener('pointerdown', e => { inicio = [e.clientX, e.clientY]; $('tabuleiro').setPointerCapture(e.pointerId); });
$('tabuleiro').addEventListener('pointerup', e => {
  if (!inicio) return;
  const dx = e.clientX - inicio[0], dy = e.clientY - inicio[1];
  inicio = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  jogar(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'dir' : 'esq') : (dy > 0 ? 'baixo' : 'cima'));
});

$('novo-jogo').addEventListener('click', () => {
  const anterior = partida;
  partida = novaPartida(partida.recorde);
  salvarPartida(); desenharPartida();
  avisar('Novo jogo!', () => { partida = anterior; salvarPartida(); desenharPartida(); });
});

desenharPartida();

JOGOS['2048'] = {
  nome: '2048', icone: '🔢',
  ajuda: ['Deslize o dedo, use as setas ou os botões.', 'Todos os números andam juntos para o lado escolhido.', 'Dois números iguais que se encostam viram um só, com o dobro.', 'Tente chegar ao 2048. Acaba quando não houver mais jogada.'],
};
