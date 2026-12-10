'use strict';
/* Mau-mau. As REGRAS são funções puras (recebem o estado e devolvem um novo). A TELA só desenha o estado. */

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
    if (!monte.length && mesa.length > 1) { monte = embaralhar(mesa.slice(0, -1)); mesa = mesa.slice(-1); }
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

/* ---------- 2. Computador (só enxerga a própria mão e a QUANTIDADE de cartas dos outros) ---------- */
function naipeFavorito(mao) {
  const conta = naipe => mao.filter(c => c.n === naipe && c.v !== 'J').length;
  return Object.keys(NAIPES).reduce((a, b) => conta(b) > conta(a) ? b : a);
}

function escolhaDoComputador(e, nivel) {
  const mao = e.maos[e.vez];
  const validas = mao.filter(c => podeJogar(e, c));
  if (!validas.length) return null;
  let carta = validas[Math.floor(Math.random() * validas.length)];
  if (nivel === 'esperto') {
    const perigo = e.maos[proximo(e)].length <= 3;
    const nota = c => mao.filter(x => x.n === c.n).length                    // livra-se do naipe que tem mais
      + (['7', 'A'].includes(c.v) ? (perigo ? 20 : -1) : 0)                  // guarda o ataque para a hora certa
      - (c.v === 'J' ? 10 : 0);                                              // o Valete é o salva-vidas
    carta = validas.reduce((a, b) => nota(b) > nota(a) ? b : a);
  }
  const resto = mao.filter(c => c !== carta);
  // o fácil às vezes esquece de avisar
  return { carta, naipe: naipeFavorito(resto), avisou: nivel === 'esperto' || Math.random() > .3 };
}

/* ---------- 3. Tela ---------- */
const CHAVE_MAU = 'maumau.v1';
const ajustesMau = { mauModo: '1', mauNivel: 'facil' };
let mau = null;          // estado das regras
let telaMau = null;      // estado só da tela: aviso armado, escolha de naipe, histórico
let esperaMau = null;

const emDupla = () => ajustesMau.mauModo === 'amiga';
const humano = i => emDupla() || i === 0;
const nomeMau = i => emDupla() ? `Jogadora ${i + 1}` : i === 0 ? 'Você' : `Robô ${i}`;

function novaMau() {
  clearTimeout(esperaMau);
  try {
    const jogadores = emDupla() ? 2 : Number(ajustesMau.mauModo) + 1;
    mau = novoEstadoMau(jogadores, embaralhar(criarBaralho()));
    telaMau = { avisou: false, valete: null, passe: emDupla(), historico: ['Cartas distribuídas. Boa sorte!'] };
    $('mau-nivel').classList.toggle('hidden', emDupla());
    desenharMau();
    seguirMau();
  } catch (erro) {
    console.error(erro);
    avisar('Não deu para começar o mau-mau. Toque em “Outra partida”.');
  }
}

// Aplica uma jogada já validada pelas regras e conta o que aconteceu
function aplicarMau(novo, jogada) {
  if (!novo) return;
  const quem = mau.vez, antes = mau.maos[quem].length, depois = novo.maos[quem].length;
  let frase;
  if (jogada) {
    frase = `${nomeMau(quem)}: ${nomeCarta(jogada.carta)}.`;
    if (jogada.carta.v === 'J') frase += ` Pediu ${NAIPES[novo.naipe].nome}.`;
    if (antes === 2) frase += jogada.avisou ? ' “Mau-mau!” 📣' : ` Esqueceu de dizer mau-mau: +${REGRAS_MAU.penalidade}!`;
  } else {
    const ganhou = depois - antes;
    frase = ganhou ? `${nomeMau(quem)} comprou ${ganhou} carta${ganhou > 1 ? 's' : ''}.` : `${nomeMau(quem)} passou a vez.`;
  }
  const trocou = novo.vez !== quem;
  mau = novo;
  telaMau = { avisou: jogada || trocou ? false : telaMau.avisou, valete: null, passe: emDupla() && trocou, historico: [...telaMau.historico, frase].slice(-3) };
  if (mau.vencedor !== null && !emDupla()) contarResultado(CHAVE_MAU, mau.vencedor === 0);
  desenharMau();
  seguirMau();
}

function seguirMau() {
  clearTimeout(esperaMau);
  if (mau.vencedor !== null || humano(mau.vez)) return;
  esperaMau = setTimeout(() => {
    const jogada = escolhaDoComputador(mau, ajustesMau.mauNivel);
    if (jogada) aplicarMau(jogarCarta(mau, jogada.carta, jogada), jogada);
    else aplicarMau(mau.comprou ? passarVez(mau) : comprar(mau));
  }, 1100);
}

function desenharMau() {
  const fim = mau.vencedor !== null;
  const eu = emDupla() ? mau.vez : 0;                 // de quem é a mão mostrada
  const minhaVez = !fim && !telaMau.passe && mau.vez === eu;
  const tinhaFoco = $('jogo-maumau').contains(document.activeElement);

  desenharRivais($('mau-rivais'), mau.maos, eu, fim ? null : mau.vez, nomeMau);

  $('mau-descarte').replaceChildren(cartaEl(mau.mesa.at(-1), { selo: REGRAS_MAU.selos[mau.mesa.at(-1).v] }));
  const naipe = NAIPES[mau.naipe];
  $('mau-naipe').textContent = `Naipe da vez: ${naipe.simbolo} ${naipe.nome}${mau.acumulado ? ` · ataque de +${mau.acumulado}!` : ''}`;

  const monte = $('mau-monte');
  monte.disabled = !minhaVez || Boolean(mau.comprou) || Boolean(telaMau.valete);
  monte.textContent = mau.acumulado ? `Comprar ${mau.acumulado}` : mau.monte.length || mau.mesa.length > 1 ? 'Comprar' : 'Monte vazio';

  $('mau-vez').textContent = fim ? (mau.vencedor === 0 && !emDupla() ? 'Você venceu! 🏆' : `${nomeMau(mau.vencedor)} venceu! 🏆`)
    : telaMau.passe ? `Passe o aparelho para a ${nomeMau(mau.vez)}.`
    : !humano(mau.vez) ? `${nomeMau(mau.vez)} está pensando…`
    : mau.comprou ? 'Jogue a carta comprada ou passe a vez.'
    : `${emDupla() ? `Vez da ${nomeMau(mau.vez)}` : 'Sua vez'}!`;
  $('mau-historico').replaceChildren(...telaMau.historico.map(t => el('li', { textContent: t })));

  $('mau-passe').classList.toggle('hidden', !telaMau.passe || fim);
  $('mau-naipes').classList.toggle('hidden', !telaMau.valete);

  // Mão: ordenada por naipe para a criança achar mais fácil. data-i aponta para a posição original
  const ordemNaipe = Object.keys(NAIPES);
  const mao = telaMau.passe ? [] : mau.maos[eu]
    .map((carta, i) => ({ carta, i }))
    .sort((a, b) => ordemNaipe.indexOf(a.carta.n) - ordemNaipe.indexOf(b.carta.n) || VALORES.indexOf(a.carta.v) - VALORES.indexOf(b.carta.v));
  const lote = document.createDocumentFragment();
  for (const { carta, i } of mao) {
    const botao = cartaEl(carta, { tag: 'button', selo: REGRAS_MAU.selos[carta.v] });
    botao.dataset.i = i;
    botao.disabled = !minhaVez || Boolean(telaMau.valete) || !podeJogar(mau, carta);
    lote.append(botao);
  }
  $('mau-mao').replaceChildren(lote);

  const aviso = $('mau-avisar');
  aviso.disabled = !minhaVez || mau.maos[eu].length !== 2;
  aviso.setAttribute('aria-pressed', String(telaMau.avisou));
  $('mau-passar').classList.toggle('hidden', !(minhaVez && mau.comprou));

  const p = lerPlacar(CHAVE_MAU);
  $('mau-placar').textContent = emDupla() ? '' : `Suas vitórias: ${p.vitorias} · derrotas: ${p.derrotas}`;

  // acessibilidade: quem joga pelo teclado não perde o foco quando a mão é redesenhada
  if (tinhaFoco && (!document.activeElement || document.activeElement === document.body || document.activeElement.disabled)) {
    $('jogo-maumau').querySelector('#mau-passe:not(.hidden) button, #mau-naipes:not(.hidden) button, #mau-mao button:enabled, #mau-monte:enabled')?.focus({ preventScroll: true });
  }
}

/* ---------- 4. Eventos (delegação: um ouvinte para a mão inteira) ---------- */
$('mau-mao').addEventListener('click', e => {
  const indice = e.target.closest('button')?.dataset.i;
  if (indice === undefined) return;
  const carta = mau.maos[mau.vez][Number(indice)];
  if (carta.v === 'J' && mau.maos[mau.vez].length > 1) { telaMau.valete = carta; desenharMau(); $('mau-naipes').querySelector('button').focus(); return; }
  const jogada = { carta, avisou: telaMau.avisou };
  aplicarMau(jogarCarta(mau, carta, jogada), jogada);
});
$('mau-naipes').addEventListener('click', e => {
  const naipe = e.target.closest('button')?.dataset.naipe;
  if (!naipe || !telaMau.valete) return;
  const jogada = { carta: telaMau.valete, naipe, avisou: telaMau.avisou };
  aplicarMau(jogarCarta(mau, jogada.carta, jogada), jogada);
});
$('mau-naipes').append(...Object.entries(NAIPES).map(([id, n]) => {
  const botao = el('button', { type: 'button', textContent: `${n.simbolo} ${n.nome}` });
  botao.dataset.naipe = id;
  return botao;
}));
$('mau-monte').addEventListener('click', () => aplicarMau(comprar(mau)));
$('mau-passar').addEventListener('click', () => aplicarMau(passarVez(mau)));
$('mau-avisar').addEventListener('click', () => { telaMau.avisou = !telaMau.avisou; desenharMau(); });
$('mau-pronta').addEventListener('click', () => { telaMau.passe = false; desenharMau(); $('mau-mao').querySelector('button:enabled')?.focus({ preventScroll: true }); });
$('mau-outra').addEventListener('click', novaMau);
$('mau-ajustes').addEventListener('change', novaMau);

JOGOS.maumau = {
  nome: 'Mau-mau', icone: '🃏',
  ajuda: [
    'Jogue uma carta do mesmo naipe ou do mesmo número da carta da mesa. Quem ficar sem cartas vence.',
    'Sem carta boa? Toque em “Comprar”.',
    '7: o próximo compra 2. Se ele também tiver um 7, passa o ataque adiante (+4, +6…).',
    'Ás: o próximo perde a vez. Dama: inverte a ordem (com 2 jogadores, pula).',
    'Valete: pode jogar a qualquer hora (menos sob ataque do 7) e você escolhe o naipe.',
    'Com 2 cartas, toque em “Mau-mau!” ANTES de jogar. Se esquecer, compra 2.',
  ],
  iniciar() {
    const modo = escolha(ajustesMau, 'Jogar contra', 'mauModo', [['1','1 robô'],['2','2 robôs'],['3','3 robôs'],['amiga','Amiga']]);
    const nivel = escolha(ajustesMau, 'Robôs', 'mauNivel', [['facil','Fácil'],['esperto','Esperto']]);
    nivel.id = 'mau-nivel';
    $('mau-ajustes').replaceChildren(modo, nivel);
    novaMau();
  },
  parar() { clearTimeout(esperaMau); },
};
