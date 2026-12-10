'use strict';
/* Pif (pife). Mesma divisão do mau-mau: REGRAS em funções puras, TELA só desenha. Usa o baralho.js. */

/* ---------- 1. Regras (mude aqui as "regras da casa") ---------- */
const REGRAS_PIF = { mao: 9, baralhos: 2 };

// Um "jogo" é: trinca (mesmo número, naipes diferentes) ou sequência (mesmo naipe). Mínimo 3 cartas.
function jogoValido(cartas) {
  if (cartas.length < 3) return false;
  const [primeira] = cartas;
  if (cartas.every(c => c.v === primeira.v)) return new Set(cartas.map(c => c.n)).size === cartas.length;
  if (!cartas.every(c => c.n === primeira.n)) return false;
  const seguidas = posicoes => new Set(posicoes).size === posicoes.length && Math.max(...posicoes) - Math.min(...posicoes) === posicoes.length - 1;
  const pos = cartas.map(c => VALORES.indexOf(c.v));
  return seguidas(pos) || seguidas(pos.map(p => p || VALORES.length));   // o Ás vale antes do 2 ou depois do Rei
}

// Acha a melhor forma de separar a mão em jogos (testa todas as combinações com máscara de bits)
function melhorArranjo(mao) {
  const separar = mascara => mao.filter((_, i) => mascara & (1 << i));
  const validos = [];
  for (let m = 1; m < 1 << mao.length; m++) if (jogoValido(separar(m))) validos.push(m);
  const memo = new Map([[0, { total: 0, grupos: [] }]]);
  const resolver = mascara => {
    if (memo.has(mascara)) return memo.get(mascara);
    const bit = mascara & -mascara;
    let melhor = resolver(mascara ^ bit);                          // opção 1: essa carta fica solta
    for (const g of validos) {
      if (!(g & bit) || (g & mascara) !== g) continue;             // opção 2: ela entra num jogo
      const resto = resolver(mascara ^ g), total = resto.total + separar(g).length;
      if (total > melhor.total) melhor = { total, grupos: [g, ...resto.grupos] };
    }
    memo.set(mascara, melhor);
    return melhor;
  };
  const { total, grupos } = resolver((1 << mao.length) - 1);
  const usadas = grupos.reduce((a, g) => a | g, 0);
  return { total, grupos: grupos.map(separar), soltas: mao.filter((_, i) => !(usadas & (1 << i))) };
}
const bateu = mao => melhorArranjo(mao).total === mao.length;

function novoEstadoPif(jogadores, baralho) {
  const monte = [...baralho];
  const maos = Array.from({ length: jogadores }, () => monte.splice(0, REGRAS_PIF.mao));
  return { maos, monte, lixo: [monte.pop()], vez: 0, fase: 'comprar', doLixo: null, vencedor: null };
}

function comprarPif(e, origem) {
  if (e.vencedor !== null || e.fase !== 'comprar') return null;
  let { monte, lixo } = e;
  if (origem === 'monte' && !monte.length) { monte = embaralhar(lixo.slice(0, -1)); lixo = lixo.slice(-1); }
  const pilha = origem === 'lixo' ? lixo : monte;
  const carta = pilha.at(-1);
  if (!carta) return null;
  return { ...e, monte: origem === 'monte' ? monte.slice(0, -1) : monte, lixo: origem === 'lixo' ? lixo.slice(0, -1) : lixo,
    maos: e.maos.map((m, i) => i === e.vez ? [...m, carta] : m), fase: 'descartar', doLixo: origem === 'lixo' ? carta : null };
}

function descartarPif(e, carta) {
  // não vale pegar do lixo e devolver a mesma carta
  if (e.vencedor !== null || e.fase !== 'descartar' || carta === e.doLixo || !e.maos[e.vez].includes(carta)) return null;
  const mao = e.maos[e.vez].filter(c => c !== carta);
  const venceu = bateu(mao);
  return { ...e, maos: e.maos.map((m, i) => i === e.vez ? mao : m), lixo: [...e.lixo, carta], fase: 'comprar', doLixo: null,
    vencedor: venceu ? e.vez : null, vez: venceu ? e.vez : (e.vez + 1) % e.maos.length };
}

// Qual carta descartar para vencer agora? (undefined = ainda não dá)
const cartaDeBater = e => e.fase === 'descartar' ? e.maos[e.vez].find(c => c !== e.doLixo && bateu(e.maos[e.vez].filter(x => x !== c))) : undefined;

/* ---------- 2. Computador (só olha a própria mão e a carta de cima do lixo) ---------- */
// "Quase jogo": duas cartas que, com mais uma, formam trinca ou sequência
const combina = (a, b) => (a.v === b.v && a.n !== b.n) || (a.n === b.n && a !== b && [1, 2].includes(Math.abs(VALORES.indexOf(a.v) - VALORES.indexOf(b.v))));
function notaMao(mao) {
  const { total, soltas } = melhorArranjo(mao);
  return total * 10 + soltas.filter(a => soltas.some(b => combina(a, b))).length;
}
function melhorDescarte(mao, proibida) {
  return mao.filter(c => c !== proibida)
    .map(carta => ({ carta, nota: notaMao(mao.filter(x => x !== carta)) }))
    .reduce((a, b) => b.nota > a.nota ? b : a);
}

function compraDoComputador(e, nivel) {
  const mao = e.maos[e.vez], topo = e.lixo.at(-1);
  if (!topo) return 'monte';
  const comTopo = [...mao, topo];
  if (nivel === 'esperto') return melhorDescarte(comTopo, topo).nota > notaMao(mao) ? 'lixo' : 'monte';
  return melhorArranjo(comTopo).total > melhorArranjo(mao).total && Math.random() > .5 ? 'lixo' : 'monte';
}

function descarteDoComputador(e, nivel) {
  const vitoria = cartaDeBater(e);
  if (vitoria) return vitoria;
  const mao = e.maos[e.vez];
  if (nivel === 'esperto') return melhorDescarte(mao, e.doLixo).carta;
  const soltas = melhorArranjo(mao).soltas.filter(c => c !== e.doLixo);   // o fácil só não desmancha jogo pronto
  const opcoes = soltas.length ? soltas : mao.filter(c => c !== e.doLixo);
  return opcoes[Math.floor(Math.random() * opcoes.length)];
}

/* ---------- 3. Tela ---------- */
const CHAVE_PIF = 'pif.v1';
const ajustesPif = { pifModo: '1', pifNivel: 'facil', pifAjuda: 'sim' };
let pif = null, telaPif = null, esperaPif = null;

const pifDupla = () => ajustesPif.pifModo === 'amiga';
const pifHumano = i => pifDupla() || i === 0;
const nomePif = i => pifDupla() ? `Jogadora ${i + 1}` : i === 0 ? 'Você' : `Robô ${i}`;

function novaPif() {
  clearTimeout(esperaPif);
  try {
    const jogadores = pifDupla() ? 2 : Number(ajustesPif.pifModo) + 1;
    const baralho = Array.from({ length: REGRAS_PIF.baralhos }, criarBaralho).flat();
    pif = novoEstadoPif(jogadores, embaralhar(baralho));
    telaPif = { passe: pifDupla(), historico: ['Cartas distribuídas. Boa sorte!'] };
    $('pif-nivel').classList.toggle('hidden', pifDupla());
    desenharPif();
  } catch (erro) {
    console.error(erro);
    avisar('Não deu para começar o pif. Toque em “Outra partida”.');
  }
}

function aplicarPif(novo, frase) {
  if (!novo) return;
  const trocou = novo.vez !== pif.vez;
  pif = novo;
  telaPif = { passe: pifDupla() && trocou, historico: [...telaPif.historico, frase].slice(-3) };
  if (pif.vencedor !== null && !pifDupla()) contarResultado(CHAVE_PIF, pif.vencedor === 0);
  desenharPif();
  seguirPif();
}

const comprarNaTela = origem => {
  const carta = origem === 'lixo' && pif.lixo.at(-1);
  aplicarPif(comprarPif(pif, origem), carta ? `${nomePif(pif.vez)} pegou ${nomeCarta(carta)} do lixo.` : `${nomePif(pif.vez)} comprou do monte.`);
};
const descartarNaTela = carta => aplicarPif(descartarPif(pif, carta), `${nomePif(pif.vez)} descartou ${nomeCarta(carta)}.`);

function seguirPif() {
  clearTimeout(esperaPif);
  if (pif.vencedor !== null || pifHumano(pif.vez)) return;
  esperaPif = setTimeout(() => {
    if (pif.fase === 'comprar') comprarNaTela(compraDoComputador(pif, ajustesPif.pifNivel));
    else descartarNaTela(descarteDoComputador(pif, ajustesPif.pifNivel));
  }, 800);
}

const porNaipe = (a, b) => Object.keys(NAIPES).indexOf(a.n) - Object.keys(NAIPES).indexOf(b.n) || VALORES.indexOf(a.v) - VALORES.indexOf(b.v);

function desenharPif() {
  const fim = pif.vencedor !== null;
  const eu = pifDupla() ? pif.vez : 0;
  const minhaVez = !fim && !telaPif.passe && pif.vez === eu;
  const tinhaFoco = $('jogo-pif').contains(document.activeElement);
  const descartando = minhaVez && pif.fase === 'descartar';

  desenharRivais($('pif-rivais'), pif.maos, fim ? pif.vencedor : eu, fim ? null : pif.vez, nomePif);

  $('pif-monte').disabled = !minhaVez || pif.fase !== 'comprar';
  const topo = pif.lixo.at(-1);
  if (topo) {
    const lixo = cartaEl(topo, { tag: 'button', selo: 'lixo' });
    lixo.disabled = !minhaVez || pif.fase !== 'comprar';
    $('pif-lixo').replaceChildren(lixo);
  } else $('pif-lixo').replaceChildren(el('p', { textContent: 'Lixo vazio' }));

  $('pif-vez').textContent = fim ? `${pif.vencedor === 0 && !pifDupla() ? 'Você bateu' : `${nomePif(pif.vencedor)} bateu`}! 🏆 Veja os jogos:`
    : telaPif.passe ? `Passe o aparelho para a ${nomePif(pif.vez)}.`
    : !pifHumano(pif.vez) ? `${nomePif(pif.vez)} está pensando…`
    : pif.fase === 'comprar' ? `${pifDupla() ? `${nomePif(eu)}: c` : 'C'}ompre do monte ou pegue a do lixo.`
    : 'Agora toque na carta que quer descartar.';
  $('pif-historico').replaceChildren(...telaPif.historico.map(t => el('li', { textContent: t })));
  $('pif-passe').classList.toggle('hidden', !telaPif.passe || fim);
  $('pif-bater').classList.toggle('hidden', !(descartando && cartaDeBater(pif)));

  // no fim, mostra os jogos de quem venceu (ótimo para aprender)
  const mao = fim ? pif.maos[pif.vencedor] : telaPif.passe ? [] : pif.maos[eu];
  const botao = carta => {
    const b = cartaEl(carta, { tag: 'button' });
    b.dataset.i = mao.indexOf(carta);
    b.disabled = !descartando || carta === pif.doLixo;
    return b;
  };
  const arranjo = ajustesPif.pifAjuda === 'sim' || fim ? melhorArranjo(mao) : { grupos: [], soltas: mao };
  const lote = document.createDocumentFragment();
  for (const grupoCartas of arranjo.grupos) {
    const caixa = el('div', { className: 'jogo-pronto' }, ...[...grupoCartas].sort(porNaipe).map(botao));
    caixa.setAttribute('role', 'group');
    caixa.setAttribute('aria-label', 'Jogo pronto');
    lote.append(caixa);
  }
  lote.append(...[...arranjo.soltas].sort(porNaipe).map(botao));
  $('pif-mao').replaceChildren(lote);

  const p = lerPlacar(CHAVE_PIF);
  $('pif-placar').textContent = pifDupla() ? '' : `Suas vitórias: ${p.vitorias} · derrotas: ${p.derrotas}`;

  if (tinhaFoco && (!document.activeElement || document.activeElement === document.body || document.activeElement.disabled)) {
    $('jogo-pif').querySelector('#pif-passe:not(.hidden) button, #pif-bater:not(.hidden), #pif-monte:enabled, #pif-mao button:enabled')?.focus({ preventScroll: true });
  }
}

/* ---------- 4. Eventos ---------- */
$('pif-monte').addEventListener('click', () => comprarNaTela('monte'));
$('pif-lixo').addEventListener('click', e => { if (e.target.closest('button')) comprarNaTela('lixo'); });
$('pif-mao').addEventListener('click', e => {
  const i = e.target.closest('button')?.dataset.i;
  if (i !== undefined) descartarNaTela(pif.maos[pif.vez][Number(i)]);
});
$('pif-bater').addEventListener('click', () => { const c = cartaDeBater(pif); if (c) descartarNaTela(c); });
$('pif-pronta').addEventListener('click', () => { telaPif.passe = false; desenharPif(); $('pif-monte').focus({ preventScroll: true }); });
$('pif-outra').addEventListener('click', novaPif);
$('pif-ajustes').addEventListener('change', e => { if (e.target.name === 'pifAjuda') desenharPif(); else novaPif(); }); // ligar a ajuda não reinicia a partida

JOGOS.pif = {
  nome: 'Pif', icone: '🂡',
  ajuda: [
    'Objetivo: separar as suas 9 cartas em jogos de 3 ou mais.',
    'Trinca: mesmo número com naipes diferentes (7♥ 7♠ 7♣).',
    'Sequência: mesmo naipe em ordem (4♦ 5♦ 6♦). O Ás vale antes do 2 ou depois do Rei.',
    'Na sua vez: compre do monte OU pegue a carta do lixo. Depois toque numa carta para descartar.',
    'Quando as 9 cartas formarem jogos, você bate e vence. Os jogos prontos ganham um ✓.',
  ],
  iniciar() {
    const modo = escolha(ajustesPif, 'Jogar contra', 'pifModo', [['1','1 robô'],['2','2 robôs'],['3','3 robôs'],['amiga','Amiga']]);
    const nivel = escolha(ajustesPif, 'Robôs', 'pifNivel', [['facil','Fácil'],['esperto','Esperto']]);
    const ajuda = escolha(ajustesPif, 'Marcar jogos prontos', 'pifAjuda', [['sim','Sim'],['nao','Não']]);
    nivel.id = 'pif-nivel';
    $('pif-ajustes').replaceChildren(modo, nivel, ajuda);
    novaPif();
    seguirPif();
  },
  parar() { clearTimeout(esperaPif); },
};
