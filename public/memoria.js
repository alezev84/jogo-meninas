'use strict';
/* Jogo da memória. As regras (funções puras) não tocam na tela:
   no online, basta enviar o número da carta virada. */

const CHAVE_MEMORIA = 'memoria.v1';

const novaMemoria = (figuras, jogadores) => ({
  cartas: embaralhar([...figuras, ...figuras]), viradas: [], achadas: [],
  jogadores, vez: 0, pares: [0, 0], tentativas: 0,
});

function virar(e, i) {
  if (e.viradas.length === 2 || e.viradas.includes(i) || e.achadas.includes(i)) return e;
  const viradas = [...e.viradas, i];
  if (viradas.length < 2) return { ...e, viradas };
  const tentativas = e.tentativas + 1;
  if (e.cartas[viradas[0]] !== e.cartas[viradas[1]]) return { ...e, viradas, tentativas };
  const pares = e.pares.map((p, j) => j === e.vez ? p + 1 : p);
  return { ...e, viradas: [], achadas: [...e.achadas, ...viradas], pares, tentativas };
}
// Errou: desvira e passa a vez
const desvirar = e => ({ ...e, viradas: [], vez: (e.vez + 1) % e.jogadores });

/* ---------- Figuras: reaproveitam a arte do avatar e do quarto ---------- */
const comRoupa = (id) => c => desenharAvatar(c, vestir(PADRAO, 'roupa', id));
const cabeca = (tipo, id) => c => {
  const tela = novaTela(); desenharAvatar(tela, vestir({ ...PADRAO, cabelo: 'chanel' }, tipo, id));
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(tela, 8, 0, 48, 48, 0, 0, 64, 64);
};
const movel = (tipo, modelo, cor) => c => {
  const s = sprite({ tipo, modelo, cor }), k = Math.min(64 / s.width, 64 / s.height);
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(s, (64 - s.width * k) / 2, (64 - s.height * k) / 2, s.width * k, s.height * k);
};
const TEMAS = {
  moda: { nome: 'Moda', figuras: () => [
    ...[['camiseta','Camiseta'],['vestido','Vestido'],['jardineira','Jardineira'],['imperio','1810'],['babados','1840'],['baile','1880'],['melindrosa','1920'],['poa','1950'],['sino','1970'],['agasalho','1980']]
      .map(([id, nome]) => [nome, comRoupa(id)]),
    ['Chapelão', cabeca('acessorio','chapeu')], ['Chapéu florido', cabeca('acessorio','florido')], ['Boina', cabeca('acessorio','boina')],
    ['Pena', cabeca('acessorio','pena')], ['Laço', cabeca('acessorio','laco')], ['Óculos gatinho', cabeca('oculos','gatinho')],
  ] },
  quarto: { nome: 'Quarto', figuras: () => [
    ['Cama', movel('cama','simples',0)], ['Cama de dossel', movel('cama','dossel',1)], ['Guarda-roupa', movel('armario','portas',3)],
    ['Armário com espelho', movel('armario','espelho',4)], ['Abajur', movel('mesa','abajur',6)], ['Gaveteiro', movel('mesa','gaveta',5)],
    ['Poltrona', movel('poltrona','poltrona',2)], ['Puff', movel('poltrona','puff',7)], ['Folhagem', movel('planta','folhas',4)],
    ['Flor', movel('planta','flor',0)], ['Computador', movel('computador','mesa',1)], ['Notebook', movel('computador','notebook',5)],
    ['Tapete redondo', movel('tapete','redondo',3)], ['Tapete listrado', movel('tapete','listrado',1)],
    ['Gatinho', c => camada(c.getContext('2d', { willReadFrequently: true }), g => {
      for (let y = 8; y < 24; y++) ret(g, '#f0a030', 14, y, (y - 6) * .8, 1, true);
      oval(g, '#f0a030', 32, 34, 22, 19); ret(g, '#2f2630', 21, 28, 5, 7, true); ret(g, '#e8578b', 29, 39, 6, 3); ret(g, '#fff', 12, 40, 10, 1, true); })],
    ['Sol', c => camada(c.getContext('2d', { willReadFrequently: true }), g => {
      ret(g, '#f0a030', 29, 4, 6, 56); ret(g, '#f0a030', 4, 29, 56, 6); oval(g, '#f2c72e', 32, 32, 19, 19); ret(g, '#2f2630', 24, 27, 4, 5, true); ret(g, '#d94545', 27, 40, 10, 3); })],
  ] },
};

/* ---------- Tela ---------- */
const ajustesMemoria = { cartas: '16', tema: 'moda', memJogadores: '1' };
let memoria = null, figurasEmUso = new Map(), esperaMemoria = null;

function montarAjustesMemoria() {
  const escolha = (titulo, nome, itens) => grupo(titulo, 'grade', itens.map(([v, r]) => radio(nome, v, ajustesMemoria[nome] === v, el('span', { textContent: r }))));
  $('mem-ajustes').replaceChildren(
    escolha('Cartas', 'cartas', [['8','8'],['16','16'],['32','32']]),
    escolha('Tema', 'tema', [...Object.entries(TEMAS).map(([id, t]) => [id, t.nome]), ['misto','Misturado']]),
    escolha('Quem joga', 'memJogadores', [['1','Sozinho'],['2','Duas pessoas']]),
    el('button', { type: 'button', id: 'mem-comecar', textContent: '▶️ Começar' }),
  );
}

function comecarMemoria() {
  try {
    const { tema, cartas, memJogadores: jogadores } = ajustesMemoria;
    const todas = tema === 'misto' ? Object.values(TEMAS).flatMap(t => t.figuras()) : TEMAS[tema].figuras();
    figurasEmUso = new Map(embaralhar(todas).slice(0, Number(cartas) / 2));
    memoria = novaMemoria([...figurasEmUso.keys()], Number(jogadores));
    $('mem-mesa').replaceChildren(...memoria.cartas.map((nome, i) => {
      const tela = novaTela(); figurasEmUso.get(nome)(tela);
      const carta = el('button', { type: 'button', className: 'carta' }, tela, el('span', { textContent: nome }));
      carta.dataset.i = i;
      return carta;
    }));
    $('mem-mesa').classList.toggle('muitas', cartas === '32');
    $('mem-ajustes').classList.add('hidden'); $('mem-partida').classList.remove('hidden');
    desenharMemoria();
  } catch (erro) { console.error(erro); avisar('Não consegui montar as cartas. Tente de novo.'); }
}

function desenharMemoria() {
  const e = memoria;
  [...$('mem-mesa').children].forEach((carta, i) => {
    const aberta = e.viradas.includes(i) || e.achadas.includes(i);
    carta.classList.toggle('aberta', aberta);
    carta.classList.toggle('achada', e.achadas.includes(i));
    carta.ariaLabel = `Carta ${i + 1}: ${aberta ? e.cartas[i] : 'virada para baixo'}`;
  });
  const recorde = Dados.ler(CHAVE_MEMORIA)?.[e.cartas.length];
  $('mem-placar').textContent = e.jogadores === 1
    ? `Tentativas: ${e.tentativas}${recorde ? ` · Recorde: ${recorde}` : ''}`
    : `🟣 Jogador 1: ${e.pares[0]}   🟠 Jogador 2: ${e.pares[1]}`;
  $('mem-vez').textContent = e.achadas.length === e.cartas.length ? fimMemoria(e)
    : e.jogadores === 2 ? `Vez do ${e.vez ? '🟠 Jogador 2' : '🟣 Jogador 1'}` : 'Encontre os pares!';
}

function fimMemoria(e) {
  if (e.jogadores === 2) {
    const [a, b] = e.pares;
    return a === b ? 'Empate! 🤝' : `Jogador ${a > b ? 1 : 2} venceu! 🏆`;
  }
  const recordes = Dados.ler(CHAVE_MEMORIA) ?? {};
  const total = e.cartas.length;
  if (!recordes[total] || e.tentativas < recordes[total]) Dados.gravar(CHAVE_MEMORIA, { ...recordes, [total]: e.tentativas });
  return `Parabéns! Você terminou em ${e.tentativas} tentativas 🎉`;
}

$('mem-ajustes').addEventListener('change', e => { ajustesMemoria[e.target.name] = e.target.value; });
$('mem-ajustes').addEventListener('click', e => { if (e.target.id === 'mem-comecar') comecarMemoria(); });
$('mem-mesa').addEventListener('click', e => {
  const carta = e.target.closest('.carta');
  if (!carta) return;
  const antes = memoria;
  memoria = virar(memoria, Number(carta.dataset.i));
  if (memoria === antes) return;
  desenharMemoria();
  if (memoria.viradas.length === 2) esperaMemoria = setTimeout(() => { memoria = desvirar(memoria); desenharMemoria(); }, 1200);
});
$('mem-outra').addEventListener('click', () => JOGOS.memoria.iniciar());

JOGOS.memoria = {
  nome: 'Memória', icone: '🃏',
  ajuda: ['Toque em duas cartas para virar.', 'Se forem iguais, o par fica aberto e você joga de novo.', 'Se forem diferentes, elas desviram. Com duas pessoas, passa a vez.', 'Vence quem achar mais pares. Sozinho, tente usar menos tentativas!'],
  iniciar() { this.parar(); montarAjustesMemoria(); $('mem-ajustes').classList.remove('hidden'); $('mem-partida').classList.add('hidden'); },
  parar() { clearTimeout(esperaMemoria); },
};
