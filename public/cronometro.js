'use strict';
/* Cronômetro: pare o relógio no tempo pedido, sem trapacear. Nível = quanto tempo o relógio fica visível.
   Para criar outro nível, é só acrescentar uma linha em CR_NIVEIS. */

const CR_CHAVE = 'cronometro.v1';
const CR_RODADAS = 5;
const CR_NIVEIS = {
  facil:   { nome: 'Fácil: relógio sempre visível', visivelMs: Infinity },
  dificil: { nome: 'Difícil: não aparece',          visivelMs: 0 },
};
const crAjustes = { crNivel: 'facil' };
let cr = null; // partida atual

/* ---------- Regras (funções puras) ---------- */
// Alvos entre 3,0 e 10,0 s, de meio em meio segundo. `rng` aceita um gerador com semente (corrida online depois).
const crAlvos = (rng = Math.random, qtd = CR_RODADAS) => Array.from({ length: qtd }, () => 3 + Math.floor(rng() * 15) / 2);
const crErro = (alvoMs, medidoMs) => Math.abs(medidoMs - alvoMs);
const crSeg = ms => (ms / 1000).toFixed(2).replace('.', ',');
function crComentario(erroMs) {
  if (erroMs <= 50) return '🎯 Perfeito!';
  if (erroMs <= 200) return '🔥 Quase lá!';
  if (erroMs <= 500) return '👍 Bom!';
  return '🙂 Tente de novo!';
}

/* ---------- Recordes (menor erro total, por nível) ---------- */
const crRecordes = () => Dados.ler(CR_CHAVE) ?? {};

/* ---------- Tela ---------- */
function crNova() {
  cancelAnimationFrame(cr?.quadro);
  cr = { nivel: crAjustes.crNivel, alvos: crAlvos(), rodada: 0, erros: [], inicio: 0, quadro: 0, fim: false };
  $('cr-lista').replaceChildren();
  $('cr-status').textContent = '';
  $('cr-outra').classList.add('hidden');
  crRodada();
}

function crRodada() {
  const alvo = cr.alvos[cr.rodada];
  cr.inicio = 0;
  $('cr-rodada').textContent = `${cr.rodada + 1} de ${CR_RODADAS}`;
  $('cr-alvo').textContent = `Pare em ${crSeg(alvo * 1000).slice(0, -1)} s`;
  $('cr-relogio').textContent = '0,00';
  $('cr-relogio').classList.remove('escondido');
  $('cr-botao').textContent = '▶ Começar';
  $('cr-recorde').textContent = crRecordeTexto();
  $('cr-botao').focus({ preventScroll: true });
}

function crRecordeTexto() {
  const r = crRecordes()[cr.nivel];
  return r == null ? '—' : `${crSeg(r)} s de erro`;
}

function crQuadro() {
  const decorrido = performance.now() - cr.inicio;
  const visivel = decorrido <= CR_NIVEIS[cr.nivel].visivelMs;
  const rel = $('cr-relogio');
  rel.classList.toggle('escondido', !visivel);
  rel.textContent = visivel ? crSeg(decorrido) : '? ? ?';
  cr.quadro = requestAnimationFrame(crQuadro);
}

function crToque() {
  if (!cr || cr.fim) return;
  if (!cr.inicio) {                       // começar
    cr.inicio = performance.now();
    $('cr-botao').textContent = '⏹ PARAR';
    cr.quadro = requestAnimationFrame(crQuadro);
    return;
  }
  const medido = performance.now() - cr.inicio;   // parar: o tempo é medido neste aparelho
  cancelAnimationFrame(cr.quadro);
  const alvoMs = cr.alvos[cr.rodada] * 1000, erro = crErro(alvoMs, medido);
  cr.erros.push(erro);
  $('cr-relogio').classList.remove('escondido');
  $('cr-relogio').textContent = crSeg(medido);
  $('cr-lista').append(el('li', { textContent: `Rodada ${cr.rodada + 1}: pediu ${crSeg(alvoMs)} s, parou em ${crSeg(medido)} s (erro ${crSeg(erro)} s) ${crComentario(erro)}` }));
  cr.inicio = 0;
  if (++cr.rodada < CR_RODADAS) {
    $('cr-botao').textContent = '➡ Próxima rodada';
    cr.proxima = true;
    return;
  }
  crFim();
}

function crFim() {
  cr.fim = true;
  const total = cr.erros.reduce((a, b) => a + b, 0), recs = crRecordes(), anterior = recs[cr.nivel];
  const melhor = anterior == null || total < anterior;
  if (melhor) {
    recs[cr.nivel] = total;
    if (!Dados.gravar(CR_CHAVE, recs)) avisar('Este navegador não deixou salvar o recorde.');
  }
  $('cr-recorde').textContent = crRecordeTexto();
  $('cr-botao').textContent = '✔ Fim';
  $('cr-status').textContent = `🎉 Erro total: ${crSeg(total)} s.${melhor ? ' Novo recorde! 🏆' : ''}`;
  $('cr-outra').classList.remove('hidden');
  $('cr-outra').focus({ preventScroll: true });
}

$('cr-botao').addEventListener('click', () => {
  if (cr?.proxima) { cr.proxima = false; crRodada(); return; }
  crToque();
});
$('cr-outra').addEventListener('click', crNova);

function crAjustesTela() {
  const caixa = $('cr-ajustes');
  caixa.replaceChildren(escolha(crAjustes, 'Nível', 'crNivel', Object.entries(CR_NIVEIS).map(([id, x]) => [id, x.nome])));
  caixa.append(el('button', { type: 'button', textContent: '🏁 Corrida online', onclick: () => Corrida.abrir('cronometro') }));
  caixa.onchange = crNova;
}

JOGOS.cronometro = {
  nome: 'Cronômetro', icone: '⏱️',
  ajuda: [
    'O jogo pede um tempo, por exemplo “Pare em 5,0 s”.',
    'Toque em Começar e depois em PARAR quando achar que passou esse tempo.',
    'Quanto mais perto do tempo pedido, melhor. Ganha quem tiver o menor erro total nas 5 rodadas.',
    'Corrida online: mesmos tempos para todos, cada um no seu aparelho.',
    'Fácil: o relógio aparece. Difícil: não aparece — conte de cabeça!',
  ],
  iniciar() { crAjustesTela(); crNova(); },
  parar() { Corrida.fechar(); cancelAnimationFrame(cr?.quadro); },
};
