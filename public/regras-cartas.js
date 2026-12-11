'use strict';
/* Regras dos jogos de cartas: funções puras, sem tela.
   O MESMO arquivo roda no aparelho (jogo local) e na sala (src/worker.js, jogo online). */

function misturarCartas(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- Baralho ---------- */
const NAIPES = {
  copas:   { simbolo: '♥︎', nome: 'copas',   vermelho: true },
  espadas: { simbolo: '♠︎', nome: 'espadas', vermelho: false },
  ouros:   { simbolo: '♦︎', nome: 'ouros',   vermelho: true },
  paus:    { simbolo: '♣︎', nome: 'paus',    vermelho: false },
};
const VALORES = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const NOME_VALOR = { A: 'Ás', J: 'Valete', Q: 'Dama', K: 'Rei' };

const criarBaralho = () => Object.keys(NAIPES).flatMap(n => VALORES.map(v => ({ v, n })));
const nomeCarta = c => `${NOME_VALOR[c.v] ?? c.v} de ${NAIPES[c.n].nome}`;

/* ========== MAU-MAU ========== */
/* ---------- 1. Regras (mude aqui as "regras da casa") ---------- */
const REGRAS_MAU = { mao: 7, penalidade: 2, selos: { 7: '+2', A: '⛔ pula', Q: '↺ volta', J: '🎨 naipe' } };

const proximo = (e, passos = 1) => {
  const total = e.maos.length;
  return (((e.vez + e.sentido * passos) % total) + total) % total;
};

function novoEstadoMau(jogadores, baralho) {
  const monte = [...baralho];
  const maos = Array.from({ length: jogadores }, () => monte.splice(0, REGRAS_MAU.mao));
  // a primeira carta da mesa nunca é uma carta de poder
  const [primeira] = monte.splice(monte.findIndex(c => !REGRAS_MAU.selos[c.v]), 1);
  return { maos, monte, mesa: [primeira], naipe: primeira.n, vez: 0, sentido: 1, acumulado: 0, comprou: null, parados: 0, vencedor: null };
}

function podeJogar(e, carta) {
  if (e.comprou) return carta === e.comprou;          // depois de comprar, só vale a carta comprada
  if (e.acumulado) return carta.v === '7';            // sob ataque, só outro 7 defende
  return carta.v === 'J' || carta.n === e.naipe || carta.v === e.mesa.at(-1).v;
}

// Tira "qtd" cartas do monte para o jogador; se o monte acabar, reembaralha a mesa
function darCartas(e, quem, qtd) {
  let monte = [...e.monte], mesa = e.mesa;
  const novas = [];
  for (let i = 0; i < qtd; i++) {
    if (!monte.length && mesa.length > 1) { monte = misturarCartas(mesa.slice(0, -1)); mesa = mesa.slice(-1); }
    if (!monte.length) break;
    novas.push(monte.pop());
  }
  return { estado: { ...e, monte, mesa, maos: e.maos.map((m, i) => i === quem ? [...m, ...novas] : m) }, novas };
}

function jogarCarta(e, carta, { naipe, avisou } = {}) {
  const quem = e.vez;
  if (e.vencedor !== null || !e.maos[quem].includes(carta) || !podeJogar(e, carta)) return null;
  let n = {
    ...e,
    maos: e.maos.map((m, i) => i === quem ? m.filter(c => c !== carta) : m),
    mesa: [...e.mesa, carta],
    naipe: carta.v === 'J' ? naipe ?? carta.n : carta.n,
    acumulado: e.acumulado + (carta.v === '7' ? 2 : 0),
    sentido: carta.v === 'Q' ? -e.sentido : e.sentido,
    comprou: null, parados: 0,
  };
  const restam = n.maos[quem].length;
  if (!restam) return { ...n, vencedor: quem };
  if (restam === 1 && !avisou) n = darCartas(n, quem, REGRAS_MAU.penalidade).estado;
  // Ás pula o próximo; com 2 jogadores, a Dama também
  const pula = carta.v === 'A' || (carta.v === 'Q' && n.maos.length === 2);
  return { ...n, vez: proximo(n, pula ? 2 : 1) };
}

function passarVez(e, parado = false) {
  const parados = parado ? e.parados + 1 : 0;
  // trava rara: sem cartas para comprar e ninguém consegue jogar -> vence quem tem menos
  if (parados >= e.maos.length) {
    const tamanhos = e.maos.map(m => m.length);
    return { ...e, vencedor: tamanhos.indexOf(Math.min(...tamanhos)) };
  }
  return { ...e, comprou: null, parados, vez: proximo(e) };
}

function comprar(e) {
  if (e.vencedor !== null || e.comprou) return null;
  const { estado, novas } = darCartas(e, e.vez, e.acumulado || 1);
  if (e.acumulado) return passarVez({ ...estado, acumulado: 0 });
  if (!novas.length) return passarVez(estado, true);
  // a carta comprada só fica na vez se combinar com a mesa (testar ANTES de marcar como "comprou")
  return podeJogar(estado, novas[0]) ? { ...estado, comprou: novas[0], parados: 0 } : passarVez(estado);
}

// Conta o que aconteceu numa jogada (histórico da mesa)
function fraseMau(antes, depois, jogada, nome) {
  const quem = antes.vez, tinha = antes.maos[quem].length;
  if (jogada) {
    let frase = `${nome(quem)}: ${nomeCarta(jogada.carta)}.`;
    if (jogada.carta.v === 'J') frase += ` Pediu ${NAIPES[depois.naipe].nome}.`;
    if (tinha === 2) frase += jogada.avisou ? ' “Mau-mau!” 📣' : ` Esqueceu de dizer mau-mau: +${REGRAS_MAU.penalidade}!`;
    return frase;
  }
  const ganhou = depois.maos[quem].length - tinha;
  return ganhou ? `${nome(quem)} comprou ${ganhou} carta${ganhou > 1 ? 's' : ''}.` : `${nome(quem)} passou a vez.`;
}

/* ========== PIF ========== */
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
  if (origem === 'monte' && !monte.length) { monte = misturarCartas(lixo.slice(0, -1)); lixo = lixo.slice(-1); }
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

globalThis.RegrasCartas = {
  NAIPES, nomeCarta, criarBaralho, misturarCartas,
  REGRAS_MAU, novoEstadoMau, jogarCarta, comprar, passarVez, fraseMau,
  REGRAS_PIF, novoEstadoPif, comprarPif, descartarPif,
};
