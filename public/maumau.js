'use strict';
/* Mau-mau. As REGRAS são funções puras (recebem o estado e devolvem um novo). A TELA só desenha o estado. */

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
const mauOnline = () => ajustesMau.mauModo === 'online';
const euMau = () => mauOnline() ? CartasOnline.eu() : emDupla() ? mau.vez : 0;   // de quem é a mão mostrada
const nomeMau = i => mauOnline() ? CartasOnline.nome(i) : emDupla() ? `Jogadora ${i + 1}` : i === 0 ? 'Você' : `Robô ${i}`;

// Monta o estado da tela a partir do que a sala manda: só a minha mão vem aberta
function mauDaSala(v) {
  const maos = v.qtd.map((q, i) => i === v.eu ? v.mao : Array(q));
  mau = { maos, monte: Array(v.monteQtd), mesa: v.mesaQtd > 1 ? [null, v.topo] : [v.topo], naipe: v.naipe, vez: v.vez,
    acumulado: v.acumulado, comprou: v.mao[v.comprouI] ?? null, vencedor: v.vencedor };
  telaMau = { avisou: Boolean(telaMau?.avisou) && v.vez === v.eu, valete: null, passe: false, historico: v.historico };
  desenharMau();
}

// Toda jogada passa por aqui: no online vai para a sala; no aparelho, aplica na hora
function jogarMau(carta, jogada) {
  if (mauOnline()) return CartasOnline.enviar({ acao: 'jogar', i: mau.maos[mau.vez].indexOf(carta), naipe: jogada.naipe, avisou: jogada.avisou });
  aplicarMau(jogarCarta(mau, carta, jogada), jogada);
}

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
  const quem = mau.vez;
  const frase = fraseMau(mau, novo, jogada, nomeMau);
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
  const eu = euMau();
  const minhaVez = !fim && !telaMau.passe && mau.vez === eu;
  const tinhaFoco = $('jogo-maumau').contains(document.activeElement);

  desenharRivais($('mau-rivais'), mau.maos, eu, fim ? null : mau.vez, nomeMau);

  $('mau-descarte').replaceChildren(cartaEl(mau.mesa.at(-1), { selo: REGRAS_MAU.selos[mau.mesa.at(-1).v] }));
  entradaSuave($('mau-descarte'));
  const naipe = NAIPES[mau.naipe];
  $('mau-naipe').textContent = `Naipe da vez: ${naipe.simbolo} ${naipe.nome}${mau.acumulado ? ` · ataque de +${mau.acumulado}!` : ''}`;

  const monte = $('mau-monte');
  monte.disabled = !minhaVez || Boolean(mau.comprou) || Boolean(telaMau.valete);
  monte.textContent = mau.acumulado ? `Comprar ${mau.acumulado}` : mau.monte.length || mau.mesa.length > 1 ? 'Comprar' : 'Monte vazio';

  $('mau-vez').textContent = fim ? (mau.vencedor === 0 && !emDupla() && !mauOnline() ? 'Você venceu! 🏆' : `${nomeMau(mau.vencedor)} venceu! 🏆`)
    : telaMau.passe ? `Passe o aparelho para a ${nomeMau(mau.vez)}.`
    : mauOnline() && mau.vez !== eu ? `Vez de ${nomeMau(mau.vez)}…`
    : !mauOnline() && !humano(mau.vez) ? `${nomeMau(mau.vez)} está pensando…`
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
  entradaSuave($('mau-mao'));
  $('mau-mao').classList.toggle('minha-vez', minhaVez);

  const aviso = $('mau-avisar');
  aviso.disabled = !minhaVez || mau.maos[eu].length !== 2;
  aviso.setAttribute('aria-pressed', String(telaMau.avisou));
  $('mau-passar').classList.toggle('hidden', !(minhaVez && mau.comprou));

  const p = lerPlacar(CHAVE_MAU);
  $('mau-placar').textContent = emDupla() || mauOnline() ? '' : `Suas vitórias: ${p.vitorias} · derrotas: ${p.derrotas}`;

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
  jogarMau(carta, { carta, avisou: telaMau.avisou });
});
$('mau-naipes').addEventListener('click', e => {
  const naipe = e.target.closest('button')?.dataset.naipe;
  if (!naipe || !telaMau.valete) return;
  jogarMau(telaMau.valete, { carta: telaMau.valete, naipe, avisou: telaMau.avisou });
});
$('mau-naipes').append(...Object.entries(NAIPES).map(([id, n]) => {
  const botao = el('button', { type: 'button', textContent: `${n.simbolo} ${n.nome}` });
  botao.dataset.naipe = id;
  return botao;
}));
$('mau-monte').addEventListener('click', () => mauOnline() ? CartasOnline.enviar({ acao: 'comprar' }) : aplicarMau(comprar(mau)));
$('mau-passar').addEventListener('click', () => mauOnline() ? CartasOnline.enviar({ acao: 'passar' }) : aplicarMau(passarVez(mau)));
$('mau-avisar').addEventListener('click', () => { telaMau.avisou = !telaMau.avisou; desenharMau(); });
$('mau-pronta').addEventListener('click', () => { telaMau.passe = false; desenharMau(); $('mau-mao').querySelector('button:enabled')?.focus({ preventScroll: true }); });
function modoMau() {
  CartasOnline.fechar();
  if (!mauOnline()) return novaMau();
  clearTimeout(esperaMau);
  mau = telaMau = null;
  $('mau-nivel').classList.add('hidden');
  $('mau-placar').textContent = '';
  CartasOnline.abrir('maumau', mauDaSala);
}
$('mau-outra').addEventListener('click', () => mauOnline() ? CartasOnline.comecar() : novaMau());
$('mau-ajustes').addEventListener('change', modoMau);

JOGOS.maumau = {
  nome: 'Mau-mau', icone: '🃏',
  ajuda: [
    'Jogue uma carta do mesmo naipe ou do mesmo número da carta da mesa. Quem ficar sem cartas vence.',
    'Sem carta boa? Toque em “Comprar”.',
    '7: o próximo compra 2. Se ele também tiver um 7, passa o ataque adiante (+4, +6…).',
    'Ás: o próximo perde a vez. Dama: inverte a ordem (com 2 jogadores, pula).',
    'Valete: pode jogar a qualquer hora (menos sob ataque do 7) e você escolhe o naipe.',
    'Com 2 cartas, toque em “Mau-mau!” ANTES de jogar. Se esquecer, compra 2.',
    'Online: de 2 a 4, cada um no seu aparelho, vendo só as próprias cartas.',
  ],
  iniciar() {
    const modo = escolha(ajustesMau, 'Jogar contra', 'mauModo', [['1','1 robô'],['2','2 robôs'],['3','3 robôs'],['amiga','Amiga'], ['online','Online']]);
    const nivel = escolha(ajustesMau, 'Robôs', 'mauNivel', [['facil','Fácil'],['esperto','Esperto']]);
    nivel.id = 'mau-nivel';
    $('mau-ajustes').replaceChildren(modo, nivel);
    modoMau();
  },
  parar() { clearTimeout(esperaMau); CartasOnline.fechar(); },
};
