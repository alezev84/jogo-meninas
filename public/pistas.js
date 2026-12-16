'use strict';
/* Jogo das 3 pistas: a cada dica nova a resposta fica mais fácil, mas vale menos pontos (3, 2, 1).
   Solo ou duelo no mesmo aparelho. Regras em regras-pistas.js; itens em banco-pistas.js. */

const { PIS, pisConfere, pisTurnos, pisPontos } = RegrasPistas;
const PS_CHAVE = 'pistas.v1';
const psAjustes = { psJogadores: '1', psCategoria: 'misto', psNivel: '1', psRodadas: '5', psVoz: '1' };
let ps = null; // partida atual

/* ---------- Sorteio (prefere itens que ainda não saíram neste aparelho) ---------- */
function psSortear(categoria, total, nivel = 2) {
  const vistos = new Set(Dados.ler(PS_CHAVE)?.vistos ?? []);
  // Fácil (1): só palavras conhecidas; Difícil (2): inclui as raras
  const pool = PISTAS_BANCO.filter(i => (categoria === 'misto' || i.cat === categoria) && i.nivel <= nivel);
  return embaralhar(pool).sort((a, b) => vistos.has(a.resposta) - vistos.has(b.resposta)).slice(0, total);
}
function psMarcarVisto(resposta) {
  const dados = Dados.ler(PS_CHAVE) ?? {};
  const vistos = [...(dados.vistos ?? []).filter(r => r !== resposta), resposta].slice(-150);
  Dados.gravar(PS_CHAVE, { ...dados, vistos });
}

/* ---------- Narração (voz do próprio aparelho: sem custo e sem internet) ---------- */
const psTemVoz = 'speechSynthesis' in window;
function psFalar(texto) {
  if (!psTemVoz || psAjustes.psVoz !== '1') return;
  try {
    speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(texto);
    fala.lang = 'pt-BR'; fala.rate = 0.95;
    const vozes = speechSynthesis.getVoices();
    fala.voice = vozes.find(v => v.lang === 'pt-BR') ?? vozes.find(v => v.lang.startsWith('pt')) ?? null;
    speechSynthesis.speak(fala);
  } catch { /* sem voz disponível: o jogo segue só com texto */ }
}
const psCalar = () => { if (psTemVoz) speechSynthesis.cancel(); };
function psSalvarVoz() {
  const dados = Dados.ler(PS_CHAVE) ?? {};
  Dados.gravar(PS_CHAVE, { ...dados, voz: psAjustes.psVoz });
}
function psMostrarVoz() {
  const botao = $('ps-som'), ligada = psAjustes.psVoz === '1';
  botao.classList.toggle('hidden', !psTemVoz);
  botao.textContent = ligada ? '🔊 Som ligado' : '🔇 Som desligado';
  botao.setAttribute('aria-pressed', String(ligada));
}

/* ---------- Partida ---------- */
function psComecar() {
  const jogadores = Number(psAjustes.psJogadores);
  const itens = psSortear(psAjustes.psCategoria, Number(psAjustes.psRodadas), Number(psAjustes.psNivel));
  if (!itens.length) return avisar('Não achei itens para essa escolha.');
  psSalvarVoz();
  ps = { jogadores, itens, n: 0, placar: [0, 0], turnos: [], t: 0, acabou: false, inicio: 0 };
  $('ps-ajustes').classList.add('hidden');
  $('ps-fim').classList.add('hidden');
  $('ps-jogo').classList.remove('hidden');
  psRodada();
}

function psRodada() {
  ps.inicio = ps.n % 2;                    // no duelo, quem começa alterna a cada rodada
  ps.turnos = pisTurnos(ps.jogadores, ps.inicio);
  ps.t = 0; ps.acabou = false;
  $('ps-retorno').textContent = '';
  $('ps-seguir').classList.add('hidden');
  $('ps-form').classList.remove('hidden');
  $('ps-resposta').value = '';
  psAtualizar();
  $('ps-resposta').focus({ preventScroll: true });
  psFalar(`${$('ps-categoria').textContent} ${psFalaVez()}Dica 1: ${ps.itens[ps.n].dicas[0]}`);
}

const psNomeJogador = j => (j ? '🟠 Jogador 2' : '🟣 Jogador 1');
const psFalaVez = () => (ps.jogadores === 2 ? `Vez do jogador ${ps.turnos[ps.t].j + 1}. ` : '');

function psAtualizar() {
  const item = ps.itens[ps.n], turno = ps.turnos[ps.t];
  $('ps-rodada').textContent = `Rodada ${ps.n + 1} de ${ps.itens.length}`;
  $('ps-placar').textContent = ps.jogadores === 2 ? `🟣 ${ps.placar[0]} × ${ps.placar[1]} 🟠` : `Pontos: ${ps.placar[0]}`;
  $('ps-categoria').textContent = `A palavra secreta é ${PISTAS_FRASES[item.cat]}.`;
  psMostrarVoz();
  $('ps-vez').textContent = ps.acabou ? '' : ps.jogadores === 2 ? `Vez de ${psNomeJogador(turno.j)}` : '';
  // as 3 dicas ficam sempre na tela; as ainda não reveladas aparecem trancadas
  const reveladas = ps.acabou ? 3 : turno.dica + 1;
  [...$('ps-dicas').children].forEach((li, k) => {
    const aberta = k < reveladas;
    li.textContent = aberta ? item.dicas[k] : `🔒 Dica ${k + 1}: ainda escondida`;
    li.dataset.aberta = aberta;
    li.dataset.nova = !ps.acabou && k === turno.dica;
  });
  $('ps-passar').textContent = ps.jogadores === 2 ? '⏭ Passar a vez' : turno.dica < 2 ? '💡 Próxima dica' : '🏳️ Desistir';
}

function psResponder(texto) {
  if (PistasOnline.aberta()) return PistasOnline.responder(texto);
  if (!ps || ps.acabou) return;
  const item = ps.itens[ps.n], turno = ps.turnos[ps.t];
  if (!texto.trim()) { $('ps-retorno').textContent = 'Escreva uma resposta primeiro.'; return; }
  if (pisConfere(texto, item)) {
    const pontos = pisPontos(turno.dica);
    ps.placar[turno.j] += pontos;
    const quem = ps.jogadores === 2 ? psNomeJogador(turno.j) + ' acertou' : 'Acertou';
    return psFimRodada(`✅ ${quem}! Era “${item.resposta}”. +${pontos} ponto${pontos > 1 ? 's' : ''}.`, `${quem.replace(/[🟣🟠] /u, '')}! Era ${item.resposta}.`, true);
  }
  psErrou(`❌ “${texto.trim()}” não é a resposta.`);
}

function psErrou(prefixo) {
  if (ps.t + 1 >= ps.turnos.length) return psFimRodada(`${prefixo} Acabaram as dicas. ${ps.jogadores === 2 ? 'Ninguém acertou' : 'Você não acertou'} desta vez.`);
  const anterior = ps.turnos[ps.t];
  ps.t++;
  const turno = ps.turnos[ps.t];
  psAtualizar();
  $('ps-resposta').value = '';
  const aviso = turno.dica !== anterior.dica ? `Dica ${turno.dica + 1}: ${ps.itens[ps.n].dicas[turno.dica]}` : 'Última chance!';
  $('ps-retorno').textContent = `${prefixo} ${ps.jogadores === 2 ? `Agora é a vez de ${psNomeJogador(turno.j)}. ` : ''}${aviso}`;
  psFalar(`${turno.dica !== anterior.dica || ps.jogadores === 2 ? 'Não é essa. ' : ''}${psFalaVez()}${aviso}`);
  $('ps-resposta').focus({ preventScroll: true });
}

// A resposta só aparece para quem acertou. Se ninguém acertou, a palavra não é entregue e volta para a fila de sorteio.
function psFimRodada(mensagem, fala, acertou = false) {
  ps.acabou = true;
  if (acertou) psMarcarVisto(ps.itens[ps.n].resposta);
  psAtualizar();
  $('ps-retorno').textContent = mensagem;
  psFalar(fala ?? `Acabaram as dicas. ${ps.jogadores === 2 ? 'Ninguém acertou' : 'Você não acertou'} desta vez.`);
  $('ps-form').classList.add('hidden');
  const ultima = ps.n + 1 >= ps.itens.length;
  $('ps-seguir').textContent = ultima ? '🏁 Ver resultado' : 'Próxima rodada →';
  $('ps-seguir').classList.remove('hidden');
  $('ps-seguir').focus({ preventScroll: true });
}

function psTerminar() {
  $('ps-jogo').classList.add('hidden');
  const [a, b] = ps.placar, maximo = ps.itens.length * PIS.pontos[0];
  let texto;
  if (ps.jogadores === 2) texto = a === b ? `Empate! 🤝 (${a} × ${b})` : `${psNomeJogador(a > b ? 0 : 1)} venceu! 🏆 (${a} × ${b})`;
  else {
    const chave = `solo${ps.itens.length}${psAjustes.psNivel === "2" ? "d" : ""}`, dados = Dados.ler(PS_CHAVE) ?? {}, recordes = dados.recordes ?? {};
    const melhor = a > (recordes[chave] ?? -1);
    if (melhor) { recordes[chave] = a; if (!Dados.gravar(PS_CHAVE, { ...dados, recordes })) avisar('Este navegador não deixou salvar o recorde.'); }
    texto = `Você fez ${a} de ${maximo} pontos.${melhor ? ' Novo recorde! 🏆' : ` Seu recorde: ${recordes[chave]}.`}`;
  }
  $('ps-resultado').textContent = `🎉 ${texto}`;
  $('ps-fim').classList.remove('hidden');
  $('ps-outra').focus({ preventScroll: true });
}

/* ---------- Eventos ---------- */
$('ps-form').addEventListener('submit', e => { e.preventDefault(); psResponder($('ps-resposta').value); });
$('ps-passar').addEventListener('click', () => {
  if (PistasOnline.aberta()) return PistasOnline.passar();
  if (!ps || ps.acabou) return;
  const ultimoTurno = ps.t + 1 >= ps.turnos.length;
  psErrou(ultimoTurno ? '🏳️ Sem resposta.' : ps.jogadores === 2 ? `${psNomeJogador(ps.turnos[ps.t].j)} passou a vez.` : '💡 Dica nova!');
});
$('ps-seguir').addEventListener('click', () => { if (PistasOnline.aberta()) return PistasOnline.seguir(); if (++ps.n >= ps.itens.length) psTerminar(); else psRodada(); });
$('ps-outra').addEventListener('click', () => (PistasOnline.aberta() ? PistasOnline.recomecar() : psAjustesTela()));
$('ps-som').addEventListener('click', () => {
  psAjustes.psVoz = psAjustes.psVoz === '1' ? '0' : '1';
  psSalvarVoz(); psMostrarVoz();
  if (psAjustes.psVoz === '0') psCalar(); else psFalar('Som ligado.');
});

/* ---------- Ajustes ---------- */
function psAjustesTela() {
  psCalar();
  psAjustes.psVoz = Dados.ler(PS_CHAVE)?.voz ?? psAjustes.psVoz;
  $('ps-jogo').classList.add('hidden');
  $('ps-fim').classList.add('hidden');
  $('ps-ajustes').classList.remove('hidden');
  $('ps-ajustes').replaceChildren(
    escolha(psAjustes, 'Quem joga', 'psJogadores', [['1', 'Sozinho'], ['2', 'Duelo'], ['online', 'Online']]),
    escolha(psAjustes, 'Categoria', 'psCategoria', [['misto', 'Misturado'], ...Object.entries(PISTAS_CATEGORIAS)]),
    ...(psTemVoz ? [escolha(psAjustes, 'Narração (voz)', 'psVoz', [['1', 'Ligada'], ['0', 'Desligada']])] : []),
    escolha(psAjustes, 'Nível', 'psNivel', [['1', 'Fácil: palavras conhecidas'], ['2', 'Difícil: inclui palavras raras']]),
    escolha(psAjustes, 'Rodadas', 'psRodadas', PIS.rodadas.map(n => [String(n), String(n)])),
    el('button', { type: 'button', id: 'ps-comecar', textContent: '▶️ Começar', onclick: psComecar }),
  );
  psAplicarModo();
}

// Online: o botão Começar sai e entra o painel da sala (só reage à troca de "Quem joga")
function psAplicarModo() {
  const online = psAjustes.psJogadores === 'online';
  $('ps-comecar').classList.toggle('hidden', online);
  if (online) { if (!PistasOnline.aberta()) PistasOnline.abrir(); } else PistasOnline.fechar();
}
$('ps-ajustes').addEventListener('change', e => { if (e.target.name === 'psJogadores') psAplicarModo(); });

// as 3 dicas são criadas uma vez
$('ps-dicas').replaceChildren(...[0, 1, 2].map(() => el('li')));
$('ps-resposta').maxLength = PIS.maxTexto;

JOGOS.pistas = {
  nome: '3 Pistas', icone: '🕵️',
  ajuda: [
    'Tem uma coisa secreta! Você recebe uma dica de cada vez.',
    'Acertar na 1ª dica vale 3 pontos, na 2ª vale 2 e na 3ª vale 1.',
    'A resposta precisa ser exata, escrita certinha, sem errar nenhuma letra. Acento e letra maiúscula não importam.',
    'Se errar, aparece a próxima dica.',
    'No duelo, cada um tenta na sua vez. Quem não souber pode passar a vez.',
    'Online: uma pessoa cria a sala e passa o código; a outra entra com ele. Quem criou escolhe as opções e começa.',
  ],
  iniciar() { psAjustesTela(); },
  parar() { psCalar(); PistasOnline.fechar(); ps = null; },
};
