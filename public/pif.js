'use strict';
/* Pif (pife). Mesma divisão do mau-mau: REGRAS em funções puras, TELA só desenha. Usa o baralho.js. */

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
const pifOnline = () => ajustesPif.pifModo === 'online';
const euPif = () => pifOnline() ? CartasOnline.eu() : pifDupla() ? pif.vez : 0;
const nomePif = i => pifOnline() ? CartasOnline.nome(i) : pifDupla() ? `Jogadora ${i + 1}` : i === 0 ? 'Você' : `Robô ${i}`;

// Monta o estado da tela a partir do que a sala manda (a mão de quem bate é mostrada no fim)
function pifDaSala(v) {
  const maos = v.qtd.map((q, i) => i === v.vencedor ? v.maoVencedora : i === v.eu ? v.mao : Array(q));
  pif = { maos, monte: Array(v.monteQtd), lixo: v.topoLixo ? [v.topoLixo] : [], vez: v.vez, fase: v.fase,
    doLixo: v.mao[v.doLixoI] ?? null, vencedor: v.vencedor };
  telaPif = { passe: false, historico: v.historico };
  desenharPif();
}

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
  if (pifOnline()) return CartasOnline.enviar({ acao: 'comprar', origem });
  const carta = origem === 'lixo' && pif.lixo.at(-1);
  aplicarPif(comprarPif(pif, origem), carta ? `${nomePif(pif.vez)} pegou ${nomeCarta(carta)} do lixo.` : `${nomePif(pif.vez)} comprou do monte.`);
};
const descartarNaTela = carta => pifOnline()
  ? CartasOnline.enviar({ acao: 'descartar', i: pif.maos[pif.vez].indexOf(carta) })
  : aplicarPif(descartarPif(pif, carta), `${nomePif(pif.vez)} descartou ${nomeCarta(carta)}.`);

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
  const eu = euPif();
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
  entradaSuave($('pif-lixo'));

  $('pif-vez').textContent = fim ? `${pif.vencedor === 0 && !pifDupla() && !pifOnline() ? 'Você bateu' : `${nomePif(pif.vencedor)} bateu`}! 🏆 Veja os jogos:`
    : telaPif.passe ? `Passe o aparelho para a ${nomePif(pif.vez)}.`
    : pifOnline() && pif.vez !== eu ? `Vez de ${nomePif(pif.vez)}…`
    : !pifOnline() && !pifHumano(pif.vez) ? `${nomePif(pif.vez)} está pensando…`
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
  entradaSuave($('pif-mao'));
  $('pif-mao').classList.toggle('minha-vez', minhaVez);

  const p = lerPlacar(CHAVE_PIF);
  $('pif-placar').textContent = pifDupla() || pifOnline() ? '' : `Suas vitórias: ${p.vitorias} · derrotas: ${p.derrotas}`;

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
function modoPif() {
  CartasOnline.fechar();
  if (!pifOnline()) { novaPif(); return seguirPif(); }
  clearTimeout(esperaPif);
  pif = telaPif = null;
  $('pif-nivel').classList.add('hidden');
  $('pif-placar').textContent = '';
  CartasOnline.abrir('pif', pifDaSala);
}
$('pif-outra').addEventListener('click', () => pifOnline() ? CartasOnline.comecar() : novaPif());
$('pif-ajustes').addEventListener('change', e => { if (e.target.name !== 'pifAjuda') modoPif(); else if (pif) desenharPif(); }); // ligar a ajuda não reinicia a partida

JOGOS.pif = {
  nome: 'Pif', icone: '🂡',
  ajuda: [
    'Objetivo: separar as suas 9 cartas em jogos de 3 ou mais.',
    'Trinca: mesmo número com naipes diferentes (7♥ 7♠ 7♣).',
    'Sequência: mesmo naipe em ordem (4♦ 5♦ 6♦). O Ás vale antes do 2 ou depois do Rei.',
    'Na sua vez: compre do monte OU pegue a carta do lixo. Depois toque numa carta para descartar.',
    'Quando as 9 cartas formarem jogos, você bate e vence. Os jogos prontos ganham um ✓.',
    'Online: de 2 a 4, cada um no seu aparelho, vendo só as próprias cartas.',
  ],
  iniciar() {
    const modo = escolha(ajustesPif, 'Jogar contra', 'pifModo', [['1','1 robô'],['2','2 robôs'],['3','3 robôs'],['amiga','Amiga'], ['online','Online']]);
    const nivel = escolha(ajustesPif, 'Robôs', 'pifNivel', [['facil','Fácil'],['esperto','Esperto']]);
    const ajuda = escolha(ajustesPif, 'Marcar jogos prontos', 'pifAjuda', [['sim','Sim'],['nao','Não']]);
    nivel.id = 'pif-nivel';
    $('pif-ajustes').replaceChildren(modo, nivel, ajuda);
    modoPif();
  },
  parar() { clearTimeout(esperaPif); CartasOnline.fechar(); },
};
