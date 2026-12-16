'use strict';
/* Quiz. Perguntas escritas em perguntas.js; problemas de matemática gerados por código. */

const CHAVE_QUIZ = 'quiz.v1';
const POR_PARTIDA = 8;
const MATERIAS = { portugues: 'Português', matematica: 'Matemática', ciencias: 'Ciências', geografia: 'Geografia', historia: 'História', conhecimentos_gerais: 'Conhecimentos gerais', misto: 'Misturado' };
// Nível = quais séries do banco entram. Fácil: 2ª série (+ algumas da 3ª); Médio: 3ª e 4ª; Difícil: 5ª e 6ª.
const NIVEIS_QUIZ = {
  facil:   { nome: 'Fácil',   series: ['2'], extra: { serie: '3', fracao: 0.25 } },
  medio:   { nome: 'Médio',   series: ['3', '4'] },
  dificil: { nome: 'Difícil', series: ['5', '6'] },
};
const ANOS = Object.entries(NIVEIS_QUIZ).map(([id, n]) => [id, n.nome]);

// Cada molde devolve [enunciado, resposta]
const MOLDES = {
  facil: [
    () => { const a = inteiro(5, 20), b = inteiro(2, 9); return [`Lia tinha ${a} figurinhas e ganhou ${b}. Com quantas ficou?`, a + b]; },
    () => { const a = inteiro(12, 30), b = inteiro(2, 9); return [`Havia ${a} balas no pote e comeram ${b}. Quantas sobraram?`, a - b]; },
    () => { const a = inteiro(2, 5), b = inteiro(2, 5); return [`São ${a} caixas com ${b} lápis cada. Quantos lápis há?`, a * b]; },
  ],
  medio: [
    () => { const a = inteiro(12, 60), b = inteiro(11, 39); return [`Lia tinha ${a} figurinhas e ganhou ${b}. Com quantas ficou?`, a + b]; },
    () => { const a = inteiro(40, 90), b = inteiro(11, 39); return [`Havia ${a} balas no pote e comeram ${b}. Quantas sobraram?`, a - b]; },
    () => { const a = inteiro(3, 8), b = inteiro(2, 6); return [`São ${a} caixas com ${b} lápis cada. Quantos lápis há?`, a * b]; },
    () => { const a = inteiro(2, 5), b = inteiro(3, 9); return [`${a * b} biscoitos divididos por ${a} crianças. Quantos para cada uma?`, b]; },
  ],
  dificil: [
    () => { const q = inteiro(3, 9), p = inteiro(4, 18), n = Math.ceil(q * p / 50) * 50 + 50; return [`Davi comprou ${q} cadernos de R$ ${p} e pagou com R$ ${n}. Qual foi o troco, em reais?`, n - q * p]; },
    () => { const d = inteiro(3, 6), parte = inteiro(4, 12); return [`Quanto é 1/${d} de ${d * parte}?`, parte]; },
    () => { const pct = [10, 25, 50][inteiro(0, 2)], v = inteiro(2, 12) * 20; return [`Um brinquedo custa R$ ${v} e está com ${pct}% de desconto. De quanto é o desconto, em reais?`, v * pct / 100]; },
    () => { const a = inteiro(4, 15), b = inteiro(3, 12); return [`Um retângulo mede ${a} m por ${b} m. Qual é o perímetro, em metros?`, 2 * (a + b)]; },
    () => { const a = inteiro(4, 15), b = inteiro(3, 12); return [`Uma sala mede ${a} m por ${b} m. Qual é a área, em metros quadrados?`, a * b]; },
  ],
};
function problema(ano) {
  const molde = MOLDES[ano][inteiro(0, MOLDES[ano].length - 1)];
  const [texto, certa] = molde();
  const opcoes = new Set([certa]);
  while (opcoes.size < 4) { const n = certa + inteiro(-10, 10); if (n > 0) opcoes.add(n); }
  return [texto, ...[...opcoes].map(String)];
}

function bancoDoNivel(materia, nivel) {
  const { series, extra } = NIVEIS_QUIZ[nivel];
  const lista = series.flatMap(s => BANCO[materia]?.[s] ?? []);
  if (!extra) return lista;
  const sobra = embaralhar(BANCO[materia]?.[extra.serie] ?? []);
  return lista.concat(sobra.slice(0, Math.ceil(lista.length * extra.fracao)));
}

// Prefere perguntas que ainda não apareceram neste aparelho
function sortearPerguntas(materia, ano, total = POR_PARTIDA) {
  const materias = materia === 'misto' ? Object.keys(MATERIAS).filter(m => m !== 'misto') : [materia];
  const vistas = new Set(Dados.ler(CHAVE_QUIZ)?.vistas ?? []);
  let fila = materias.flatMap(m => m === 'matematica'
    ? [...bancoDoNivel(m, ano), ...Array.from({ length: materia === 'misto' ? 3 : 12 }, () => problema(ano))]   // banco + problemas gerados por código
    : bancoDoNivel(m, ano));
  fila = embaralhar(fila).sort((a, b) => vistas.has(a[0]) - vistas.has(b[0]));
  return embaralhar(fila.slice(0, total)).map(([texto, certa, ...erradas]) => ({ texto, certa, opcoes: embaralhar([certa, ...erradas]) }));
}
function marcarVista(texto) {
  const dados = Dados.ler(CHAVE_QUIZ) ?? {};
  const vistas = [...(dados.vistas ?? []).filter(t => t !== texto), texto].slice(-150);
  Dados.gravar(CHAVE_QUIZ, { vistas });
}

const ajustesQuiz = { quizMateria: 'misto', quizJogadores: '1', quizAno0: 'facil', quizAno1: 'dificil' };
let quiz = null;

function montarAjustesQuiz() {
  const dois = ajustesQuiz.quizJogadores === '2';
  $('quiz-ajustes').replaceChildren(
    escolha(ajustesQuiz, 'Matéria', 'quizMateria', Object.entries(MATERIAS)),
    escolha(ajustesQuiz, 'Quem joga', 'quizJogadores', [['1', 'Sozinho'], ['2', 'Duelo']]),
    escolha(ajustesQuiz, dois ? 'Nível do 🟣 Jogador 1' : 'Nível', 'quizAno0', ANOS),
    ...(dois ? [escolha(ajustesQuiz, 'Nível do 🟠 Jogador 2', 'quizAno1', ANOS)] : []),
    el('button', { type: 'button', id: 'quiz-comecar', textContent: '▶️ Começar' }),
    el('button', { type: 'button', textContent: '🏁 Corrida online', onclick: () => Corrida.abrir('quiz') }),
  );
}
const mostrarQuiz = parte => ['quiz-ajustes', 'quiz-pronto', 'quiz-pergunta', 'quiz-fim'].forEach(id => $(id).classList.toggle('hidden', id !== parte));

function vezNoQuiz() {
  const j = quiz.resultados.length;
  quiz.atual = { perguntas: sortearPerguntas(ajustesQuiz.quizMateria, quiz.anos[j]), n: 0, acertos: 0, tempo: 0 };
  $('quiz-quem').textContent = `${j ? '🟠 Jogador 2' : '🟣 Jogador 1'}, está pronto?`;
  mostrarQuiz('quiz-pronto');
}

function perguntarQuiz() {
  const t = quiz.atual, p = t.perguntas[t.n];
  $('quiz-progresso').textContent = `Pergunta ${t.n + 1} de ${t.perguntas.length} · Acertos: ${t.acertos}`;
  $('quiz-texto').textContent = p.texto;
  $('quiz-retorno').textContent = '';
  $('quiz-opcoes').replaceChildren(...p.opcoes.map(o => el('button', { type: 'button', textContent: o })));
  $('quiz-seguir').classList.add('hidden');
  mostrarQuiz('quiz-pergunta');
  t.desde = performance.now();
}

$('quiz-opcoes').addEventListener('click', e => {
  const botao = e.target.closest('button');
  if (!botao || botao.disabled) return;
  const t = quiz.atual, p = t.perguntas[t.n];
  t.tempo += performance.now() - t.desde; // o tempo para durante a correção
  const certo = botao.textContent === p.certa;
  if (certo) t.acertos++;
  // Quem errou NÃO vê a resposta certa: a pergunta volta mais tarde e o jogo não entrega respostas de graça.
  [...$('quiz-opcoes').children].forEach(b => { b.disabled = true; });
  if (certo) { botao.classList.add('certa'); botao.textContent = `✅ ${p.certa}`; }
  else { botao.classList.add('errada'); botao.textContent = `❌ ${botao.textContent}`; }
  $('quiz-retorno').textContent = certo ? 'Acertou!' : 'Não foi dessa vez. Essa pergunta pode voltar mais tarde.';
  if (certo) marcarVista(p.texto);   // só as acertadas saem da fila; as erradas voltam
  // quem avança é a criança: dá tempo de ler o resultado
  $('quiz-seguir').classList.remove('hidden');
  $('quiz-seguir').focus({ preventScroll: true });
});

$('quiz-seguir').addEventListener('click', () => {
  const t = quiz.atual;
  if (++t.n < t.perguntas.length) return perguntarQuiz();
  quiz.resultados.push({ acertos: t.acertos, tempo: t.tempo });
  if (quiz.resultados.length < quiz.anos.length) return vezNoQuiz();
  const linhas = quiz.resultados.map((r, j) => `${quiz.anos.length > 1 ? (j ? '🟠 Jogador 2: ' : '🟣 Jogador 1: ') : ''}${r.acertos}/${POR_PARTIDA} em ${segundos(r.tempo)}`);
  if (quiz.anos.length > 1) { const d = melhor(...quiz.resultados); linhas.push(d === 0 ? 'Empate! 🤝' : `Jogador ${d < 0 ? 1 : 2} venceu! 🏆`); }
  $('quiz-resultado').replaceChildren(...linhas.map(texto => el('p', { textContent: texto })));
  mostrarQuiz('quiz-fim');
});

$('quiz-ajustes').addEventListener('change', e => {
  if (e.target.name === 'quizJogadores') { montarAjustesQuiz(); document.querySelector('#quiz-ajustes input[name="quizJogadores"]:checked').focus(); }
});
$('quiz-ajustes').addEventListener('click', e => {
  if (e.target.id !== 'quiz-comecar') return;
  quiz = { anos: [ajustesQuiz.quizAno0, ajustesQuiz.quizAno1].slice(0, Number(ajustesQuiz.quizJogadores)), resultados: [] };
  try { vezNoQuiz(); } catch (erro) { console.error(erro); avisar('Não achei perguntas para essa escolha.'); }
});
$('quiz-ir').addEventListener('click', perguntarQuiz);
$('quiz-outra').addEventListener('click', () => JOGOS.quiz.iniciar());

JOGOS.quiz = {
  nome: 'Quiz', icone: '🧠',
  ajuda: ['São 8 perguntas. Toque na resposta que achar certa.', 'Depois de ler a correção, toque em Continuar.', 'No duelo, cada um joga a sua vez, no seu nível.', 'Corrida online: todos respondem ao mesmo tempo, cada um no seu aparelho.', 'Ganha quem acertar mais. Se empatar, vale o menor tempo.'],
  iniciar() { this.parar(); quiz = null; montarAjustesQuiz(); mostrarQuiz('quiz-ajustes'); },
  parar() { Corrida.fechar(); },
};
