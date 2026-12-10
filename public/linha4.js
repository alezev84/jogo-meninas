'use strict';
/* 4 em linha. Tabuleiro = vetor de 42 casas (0 vazia, 1 ou 2). Regras em funções puras. */

const COLS4 = 7, LINS4 = 6;

function casaLivre(tab, col) {
  for (let l = LINS4 - 1; l >= 0; l--) if (!tab[l * COLS4 + col]) return l * COLS4 + col;
  return -1;
}
function soltar(tab, col, quem) {
  const i = casaLivre(tab, col);
  return i < 0 ? null : tab.map((v, j) => j === i ? quem : v);
}
// Devolve as 4 casas vencedoras, ou null
function quatro(tab) {
  for (let l = 0; l < LINS4; l++) for (let c = 0; c < COLS4; c++) {
    const quem = tab[l * COLS4 + c];
    if (!quem) continue;
    for (const [dl, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      const casas = [0,1,2,3].map(k => [l + dl * k, c + dc * k]);
      if (casas.every(([y, x]) => y < LINS4 && x >= 0 && x < COLS4 && tab[y * COLS4 + x] === quem)) return casas.map(([y, x]) => y * COLS4 + x);
    }
  }
  return null;
}

// Computador. Fácil: só aproveita a própria vitória. Esperto: também bloqueia e evita armadilhas.
function jogadaDoComputador(tab, nivel) {
  const livres = [...Array(COLS4).keys()].filter(c => casaLivre(tab, c) >= 0);
  const ganha = (t, quem) => livres.find(c => { const n = soltar(t, c, quem); return n && quatro(n); });
  const vitoria = ganha(tab, 2);
  if (vitoria !== undefined) return vitoria;
  if (nivel === 'esperto') {
    const bloqueio = ganha(tab, 1);
    if (bloqueio !== undefined) return bloqueio;
    const seguras = livres.filter(c => ganha(soltar(tab, c, 2), 1) === undefined);
    // prefere o centro, com um pouco de sorte
    const peso = c => Math.abs(3 - c) + Math.random() * 1.5;
    return (seguras.length ? seguras : livres).map(c => [peso(c), c]).sort((a, b) => a[0] - b[0])[0][1];
  }
  return livres[Math.floor(Math.random() * livres.length)];
}

const ajustes4 = { ligaModo: 'facil' };
let liga = null, espera4 = null;
const nome4 = quem => quem === 1 ? '🟣 Jogador 1' : ajustes4.ligaModo === 'dois' ? '🟠 Jogador 2' : '🟠 Computador';

function novaLiga() {
  clearTimeout(espera4);
  liga = { tab: Array(COLS4 * LINS4).fill(0), vez: 1, fim: false };
  desenhar4();
}

function desenhar4() {
  const vencedoras = quatro(liga.tab) ?? [];
  [...$('liga-mesa').children].forEach((coluna, c) => {
    const nomes = [];
    [...coluna.children].forEach((furo, l) => {
      const i = l * COLS4 + c, v = liga.tab[i];
      furo.dataset.v = v;
      furo.classList.toggle('venceu', vencedoras.includes(i));
      if (v) nomes.push(v === 1 ? 'roxa' : 'laranja');
    });
    coluna.ariaLabel = `Coluna ${c + 1}: ${nomes.length ? nomes.reverse().join(', ') : 'vazia'}`;
    coluna.disabled = liga.fim || casaLivre(liga.tab, c) < 0 || (ajustes4.ligaModo !== 'dois' && liga.vez === 2);
  });
  $('liga-vez').textContent = vencedoras.length ? `${nome4(liga.tab[vencedoras[0]])} venceu! 🏆`
    : liga.fim ? 'Empate! 🤝' : `Vez: ${nome4(liga.vez)}`;
}

function jogar4(col) {
  const tab = soltar(liga.tab, col, liga.vez);
  if (!tab || liga.fim) return;
  liga = { tab, vez: 3 - liga.vez, fim: Boolean(quatro(tab)) || tab.every(Boolean) };
  desenhar4();
  if (!liga.fim && liga.vez === 2 && ajustes4.ligaModo !== 'dois') espera4 = setTimeout(() => jogar4(jogadaDoComputador(liga.tab, ajustes4.ligaModo)), 600);
}

$('liga-mesa').replaceChildren(...Array.from({ length: COLS4 }, (_, c) => {
  const coluna = el('button', { type: 'button', className: 'coluna' }, ...Array.from({ length: LINS4 }, () => el('span', { className: 'furo' })));
  coluna.dataset.col = c;
  return coluna;
}));
$('liga-mesa').addEventListener('click', e => { const c = e.target.closest('button')?.dataset.col; if (c !== undefined) jogar4(Number(c)); });
$('liga-ajustes').addEventListener('change', e => { ajustes4.ligaModo = e.target.value; novaLiga(); });
$('liga-outra').addEventListener('click', novaLiga);

JOGOS.linha4 = {
  nome: '4 em linha', icone: '🔴',
  ajuda: ['Toque numa coluna para soltar a sua ficha. Ela cai até o fundo.', 'Cada um joga uma vez.', 'Vence quem alinhar 4 fichas: deitadas, em pé ou na diagonal.', 'Dica: olhe também o que o outro está montando!'],
  iniciar() {
    $('liga-ajustes').replaceChildren(escolha(ajustes4, 'Jogar contra', 'ligaModo', [['facil','Fácil'],['esperto','Esperto'],['dois','Amiga']]));
    novaLiga();
  },
  parar() { clearTimeout(espera4); },
};
