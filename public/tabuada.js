'use strict';
/* Duelo de tabuada. Contas sorteadas por código, sem repetir na partida. */

const CHAVE_TABUADA = 'tabuada.v1';
const TOTAL_CONTAS = 10;
const NIVEIS = { facil: { nome: 'Fácil', min: 2, max: 9 }, medio: { nome: 'Médio', min: 10, max: 99 }, dificil: { nome: 'Difícil', min: 100, max: 999 } };
const inteiro = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function sortearContas(nivel, total = TOTAL_CONTAS) {
  const { min, max } = NIVEIS[nivel];
  const usadas = new Map();
  while (usadas.size < total) {
    const a = inteiro(min, max), b = inteiro(2, 9);
    // 3x4 e 4x3 contam como a mesma conta
    usadas.set([a, b].sort((x, y) => x - y).join('x'), [a, b]);
  }
  return [...usadas.values()];
}
const melhor = (a, b) => a.acertos !== b.acertos ? b.acertos - a.acertos : a.tempo - b.tempo;

const ajustesTabuada = { tabJogadores: '1', nivel0: 'facil', nivel1: 'facil' };
let duelo = null, esperaTabuada = null, relogioTabuada = null;

function montarAjustesTabuada() {
  const escolha = (titulo, nome, itens) => grupo(titulo, 'grade', itens.map(([v, r]) => radio(nome, v, ajustesTabuada[nome] === v, el('span', { textContent: r }))));
  const niveis = Object.entries(NIVEIS).map(([id, n]) => [id, n.nome]);
  const dois = ajustesTabuada.tabJogadores === '2';
  $('tab-ajustes').replaceChildren(
    escolha('Quem joga', 'tabJogadores', [['1','Sozinho'],['2','Duelo']]),
    escolha(dois ? 'Nível do 🟣 Jogador 1' : 'Nível', 'nivel0', niveis),
    ...(dois ? [escolha('Nível do 🟠 Jogador 2', 'nivel1', niveis)] : []),
    el('button', { type: 'button', id: 'tab-comecar', textContent: '▶️ Começar' }),
    el('button', { type: 'button', textContent: '🏁 Corrida online', onclick: () => Corrida.abrir('tabuada') }),
  );
}

const mostrar = parte => ['tab-ajustes', 'tab-pronto', 'tab-conta', 'tab-fim'].forEach(id => $(id).classList.toggle('hidden', id !== parte));

function prepararVez() {
  const j = duelo.resultados.length;
  duelo.atual = { contas: sortearContas(duelo.niveis[j]), n: 0, acertos: 0, tempo: 0, resposta: '' };
  $('tab-quem').textContent = `${j ? '🟠 Jogador 2' : '🟣 Jogador 1'}, está pronto?`;
  mostrar('tab-pronto');
}

function perguntar() {
  const t = duelo.atual;
  const [a, b] = t.contas[t.n];
  t.resposta = ''; t.travado = false; t.desde = performance.now();
  $('tab-progresso').textContent = `Conta ${t.n + 1} de ${TOTAL_CONTAS} · Acertos: ${t.acertos}`;
  $('tab-pergunta').textContent = `${a} × ${b}`;
  $('tab-resposta').textContent = '?';
  $('tab-retorno').textContent = '';
  mostrar('tab-conta');
  clearInterval(relogioTabuada);
  relogioTabuada = setInterval(() => { $('tab-tempo').textContent = `⏱️ ${segundos(t.tempo + performance.now() - t.desde)}`; }, 200);
}
const segundos = ms => `${(ms / 1000).toFixed(1).replace('.', ',')}s`;

function teclar(tecla) {
  const t = duelo?.atual;
  if (!t || t.travado || $('tab-conta').classList.contains('hidden')) return;
  if (tecla === 'apagar') t.resposta = t.resposta.slice(0, -1);
  else if (tecla === 'ok') return conferir();
  else if (t.resposta.length < 5) t.resposta += tecla;
  $('tab-resposta').textContent = t.resposta || '?';
}

function conferir() {
  const t = duelo.atual;
  if (!t.resposta) return;
  clearInterval(relogioTabuada);
  t.travado = true;
  t.tempo += performance.now() - t.desde; // o tempo para enquanto mostra a correção
  const [a, b] = t.contas[t.n];
  const certo = Number(t.resposta) === a * b;
  if (certo) t.acertos++;
  $('tab-retorno').textContent = certo ? '✅ Isso!' : `❌ Era ${a * b}`;
  esperaTabuada = setTimeout(() => {
    if (++t.n < TOTAL_CONTAS) return perguntar();
    duelo.resultados.push({ acertos: t.acertos, tempo: t.tempo });
    if (duelo.resultados.length < duelo.niveis.length) prepararVez(); else encerrar();
  }, certo ? 700 : 1800);
}

function encerrar() {
  const linhas = duelo.resultados.map((r, j) => `${duelo.niveis.length > 1 ? (j ? '🟠 Jogador 2: ' : '🟣 Jogador 1: ') : ''}${r.acertos}/${TOTAL_CONTAS} em ${segundos(r.tempo)}`);
  if (duelo.niveis.length === 1) {
    const [nivel] = duelo.niveis, recordes = Dados.ler(CHAVE_TABUADA) ?? {};
    const novo = !recordes[nivel] || melhor(duelo.resultados[0], recordes[nivel]) < 0;
    if (novo) Dados.gravar(CHAVE_TABUADA, { ...recordes, [nivel]: duelo.resultados[0] });
    linhas.push(novo ? '🏆 Novo recorde!' : `Recorde: ${recordes[nivel].acertos}/${TOTAL_CONTAS} em ${segundos(recordes[nivel].tempo)}`);
  } else {
    const d = melhor(...duelo.resultados);
    linhas.push(d === 0 ? 'Empate! 🤝' : `Jogador ${d < 0 ? 1 : 2} venceu! 🏆`);
  }
  $('tab-resultado').replaceChildren(...linhas.map(t => el('p', { textContent: t })));
  mostrar('tab-fim');
}

$('tab-ajustes').addEventListener('change', e => {
  ajustesTabuada[e.target.name] = e.target.value;
  if (e.target.name === 'tabJogadores') { montarAjustesTabuada(); document.querySelector(`#tab-ajustes input[name="tabJogadores"]:checked`).focus(); }
});
$('tab-ajustes').addEventListener('click', e => {
  if (e.target.id !== 'tab-comecar') return;
  const niveis = [ajustesTabuada.nivel0, ajustesTabuada.nivel1].slice(0, Number(ajustesTabuada.tabJogadores));
  duelo = { niveis, resultados: [] };
  prepararVez();
});
$('tab-ir').addEventListener('click', perguntar);
$('tab-outra').addEventListener('click', () => JOGOS.tabuada.iniciar());
$('tab-teclado').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.tecla; if (t) teclar(t); });
document.addEventListener('keydown', e => {
  if (jogoAberto !== 'tabuada' || e.ctrlKey || e.metaKey) return;
  const tecla = /^\d$/.test(e.key) ? e.key : { Backspace: 'apagar', Enter: 'ok' }[e.key];
  if (!tecla || $('tab-conta').classList.contains('hidden')) return;
  e.preventDefault(); teclar(tecla);
});

JOGOS.tabuada = {
  nome: 'Tabuada', icone: '✖️',
  ajuda: ['São 10 contas de multiplicar.', 'Digite a resposta e toque em OK.', 'Ganha quem acertar mais. Se empatar nos acertos, vale o menor tempo.', 'No duelo, cada um joga a sua vez e pode escolher o próprio nível.', 'Corrida online: todos respondem ao mesmo tempo, cada um no seu aparelho.'],
  iniciar() { this.parar(); duelo = null; montarAjustesTabuada(); mostrar('tab-ajustes'); },
  parar() { Corrida.fechar(); clearTimeout(esperaTabuada); clearInterval(relogioTabuada); },
};
