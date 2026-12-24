'use strict';
/* Xadrez online. A sala (src/worker.js) guarda lances e relógio; aqui o tabuleiro é remontado a partir deles. */

const XadrezOnline = (() => {
  let c = null; // sala aberta neste aparelho (null = fechada)
  const ajustes = { xadTempoOnline: '0' };

  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const minhaCorOnline = () => c.estado?.brancas === c.eu ? 'w' : c.estado?.pretas === c.eu ? 'b' : null;
  const naPartida = () => Boolean(c?.sala && c.estado?.rodada);
  const nomeDe = j => j === c.eu ? 'Você' : c.conectados.find(x => x.jogador === j)?.nome ?? `Jogador ${j} (saiu)`;

  function abrir() {
    c = { sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, aviso: '', ocupado: false };
    $('xad-online').classList.remove('hidden');
    desenhar();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c = null;
    if (conectada) RedeJogos.desconectar();
    $('xad-online').classList.add('hidden');
    $('xad-online').replaceChildren();
  }

  function falhar(texto) {
    Object.assign(c, { sala: '', estado: null, ocupado: false, aviso: texto });
    mostrarTabuleiro(false);
    ligarRelogioX(null);
    desenhar();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenhar();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: 'xadrez', maxJogadores: 4 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: 'xadrez', maxJogadores: 4, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  function receber(sala, msg) {
    if (msg.tipo === 'erro') return avisar(msg.mensagem);
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== 'xadrez') { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado });
    if (naPartida()) remontar(msg.relogio);
    desenhar();
  }

  function mostrarTabuleiro(sim) {
    $('xad-mesa').classList.toggle('hidden', !sim);
    $('xad-vez').classList.toggle('hidden', !sim);
  }

  function remontar(resta) {
    const e = c.estado;
    jogoXadrez = new ChessJogo();
    try { e.lances.forEach(l => jogoXadrez.move({ from: l.de, to: l.para, promotion: 'q' })); }
    catch (erro) { console.error(erro); avisar('Chegou um lance inválido. Comecem outra partida.'); }
    const cor = minhaCorOnline() ?? 'w';
    if (cor !== minhaCor || !$('xad-mesa').children.length) { minhaCor = cor; montarTabuleiroX(); }
    escolhidaX = null; destinosX = [];
    mostrarTabuleiro(true);
    ligarRelogioX(resta, e.fase === 'jogando' ? jogoXadrez.turn() : null);
    desenharXadrez();
  }

  function comecar() {
    if (c.conectados.length < 2) return avisar('Espere a outra pessoa entrar na sala.');
    if (!RedeJogos.enviar({ tipo: 'xadrez_iniciar', minutos: Number(ajustes.xadTempoOnline) })) avisar('Sem conexão com a sala.');
  }

  function enviar(de, para) {
    const fim = jogoXadrez.isCheckmate() ? 'mate' : jogoXadrez.isGameOver() ? 'empate' : null;
    const ok = RedeJogos.enviar({ tipo: 'xadrez_jogada', rodada: c.estado.rodada, n: c.estado.lances.length, de, para, fim });
    if (!ok) avisar('Sem conexão: o lance não foi enviado.');
  }

  function desenhar() {
    if (!c) return;
    const painel = $('xad-online');
    const sair = () => { fechar(); aplicarModoX(); };
    if (!c.sala) {
      const campo = el('input', { id: 'xad-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
      painel.replaceChildren(
        el('p', { role: 'status', textContent: c.ocupado ? 'Conectando…' : c.aviso || 'Crie uma sala ou digite o código de quem criou.' }),
        botao('✨ Criar sala', () => entrar(''), { disabled: c.ocupado }),
        el('form', { className: 'direcoes dois', onsubmit: e => { e.preventDefault(); if (campo.value.trim()) entrar(campo.value); else campo.focus(); } },
          campo, el('button', { type: 'submit', textContent: '🔗 Entrar', disabled: c.ocupado })),
      );
      return;
    }
    const jogando = c.estado?.fase === 'jogando';
    const cor = minhaCorOnline();
    const lidero = c.eu === c.anfitriao;
    painel.replaceChildren(
      el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala })),
      el('p', { role: 'status', textContent: jogando ? (cor ? `Você joga com as ${cor === 'w' ? 'brancas ⚪' : 'pretas ⚫'}` : 'Você está assistindo.')
        : c.conectados.length < 2 ? 'Passe o código. Esperando a outra pessoa…' : `${c.conectados.length} na sala` }),
      ...(jogando ? [] : lidero ? [
        escolha(ajustes, 'Tempo de cada uma', 'xadTempoOnline', TEMPOS_X),
        botao(c.estado?.rodada ? '🔄 Revanche (troca de cor)' : '▶️ Começar', comecar, { disabled: c.conectados.length < 2 }),
      ] : [el('p', { textContent: 'Quem criou a sala escolhe o tempo e começa.' })]),
      botao('🚪 Sair da sala', sair),
    );
  }

  return {
    abrir, fechar, enviar,
    possoJogar: () => naPartida() && c.estado.fase === 'jogando' && c.estado.lances.length === jogoXadrez.history().length && minhaCorOnline() === jogoXadrez.turn(),
    porTempo: () => c?.estado?.motivo === 'tempo' ? c.estado.vencedor : null,
    nomeDaCor: cor => naPartida() ? nomeDe(cor === 'w' ? c.estado.brancas : c.estado.pretas) : '',
  };
})();
