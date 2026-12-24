'use strict';
/* Corrida de perguntas online, usada pelo quiz e pela tabuada.
   Quem manda no placar e no tempo é a sala (src/worker.js); aqui só mostramos e enviamos respostas.
   Cada jogo entra com um item em CORRIDAS: { campos(), gerar(total), sortearDepois? } */

const QTDS_CORRIDA = ['8', '10', '15'];
const ajustesCorrida = { corQtd: '10', corMateria: 'misto', corAno: 'facil', corNivel: 'facil', corCr: 'facil' };

const CORRIDAS = {
  quiz: {
    campos: () => [
      escolha(ajustesCorrida, 'Matéria', 'corMateria', Object.entries(MATERIAS)),
      escolha(ajustesCorrida, 'Nível', 'corAno', ANOS),
    ],
    gerar: total => sortearPerguntas(ajustesCorrida.corMateria, ajustesCorrida.corAno, total),
  },
  tabuada: {
    campos: () => [escolha(ajustesCorrida, 'Nível', 'corNivel', Object.entries(NIVEIS).map(([id, n]) => [id, n.nome]))],
    gerar: total => sortearContas(ajustesCorrida.corNivel, total).map(([a, b]) => ({ texto: `${a} × ${b}`, certa: String(a * b) })),
  },
  cronometro: {
    rodadas: CR_RODADAS,   // quantidade fixa: não mostra a escolha "Perguntas"
    campos: () => [escolha(ajustesCorrida, 'Nível', 'corCr', Object.entries(CR_NIVEIS).map(([id, n]) => [id, n.nome]))],
    gerar: () => crAlvos().map(s => ({ texto: `Pare em ${crSeg(s * 1000).slice(0, -1)} s`, certa: '', alvo: s * 1000, nivel: ajustesCorrida.corCr })),
  },
};

const Corrida = (() => {
  let c = null; // estado da corrida aberta neste aparelho (null = fechada)

  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const meuPlacar = () => c.estado?.placar?.[c.eu];
  const total = () => c.estado?.perguntas?.length ?? 0;
  const conectado = j => c.conectados.some(x => x.jogador === Number(j));
  const acabou = () => c.estado?.fase === 'jogando' &&
    Object.entries(c.estado.placar).every(([j, p]) => p.n >= total() || !conectado(j));

  function meuApelido() {
    const p = Dados.perfis();
    return p.lista.find(x => x.id === p.ativo)?.apelido ?? '';
  }

  function abrir(id) {
    fechar();
    const secao = $(`jogo-${id}`);
    const painel = el('div', { className: 'pilha corrida' });
    secao.append(painel);
    secao.classList.add('em-corrida');
    c = { id, secao, painel, sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, rodada: 0, trava: false, largada: 0, resposta: '', aviso: '', ocupado: false, chave: '' };
    desenhar();
  }

  function fechar() {
    if (!c) return;
    clearInterval(c.relogio);
    clearTimeout(c.espera);
    c.painel.remove();
    c.secao.classList.remove('em-corrida');
    const estavaNaSala = c.sala || c.ocupado;
    c = null;
    if (estavaNaSala) RedeJogos.desconectar();
  }

  const voltar = () => { const { id } = c; fechar(); JOGOS[id].iniciar(); };

  /* ---------- Sala ---------- */
  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenhar();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: c.id, maxJogadores: 4 })).codigo;
      if (sessao !== c) return;
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; c.estado = null; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: c.id, maxJogadores: 4, nome: meuApelido() });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  function falhar(texto) {
    c.ocupado = false; c.aviso = texto; c.chave = '';
    desenhar();
  }

  function receber(sala, msg) {
    if (msg.tipo === 'erro') return avisar(msg.mensagem);
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== c.id) {
      RedeJogos.desconectar();
      c.sala = '';
      return falhar('Esse código é de outro jogo.');
    }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado });
    if (c.estado?.fase === 'jogando' && c.estado.rodada !== c.rodada) novaRodada(msg.faltam ?? 0);
    desenhar();
  }

  function novaRodada(faltam) {
    c.rodada = c.estado.rodada;
    c.resposta = ''; c.trava = false; c.chave = ''; c.inicioCr = 0;
    c.largada = performance.now() + faltam;
    clearTimeout(c.espera);
    clearInterval(c.relogio);
    c.relogio = setInterval(tique, 200);
  }

  function tique() {
    const resta = c.largada - performance.now();
    const alvo = c.painel.querySelector('[data-relogio]');
    if (resta <= 0 && c.painel.querySelector('.contagem')) return desenhar();
    if (alvo) alvo.textContent = resta > 0 ? String(Math.ceil(resta / 1000)) : `⏱️ ${Math.floor(-resta / 1000)}s`;
  }

  function comecar() {
    if (c.conectados.length < 2) return avisar('Espere pelo menos mais 1 pessoa entrar na sala.');
    try {
      const qtd = CORRIDAS[c.id].rodadas ?? Number(ajustesCorrida.corQtd);
      const perguntas = CORRIDAS[c.id].gerar(qtd);
      if (!perguntas.length) throw new Error('sem perguntas');
      if (perguntas.length < qtd) avisar(`Essa matéria tem ${perguntas.length} perguntas. Use "Misturado" para ${qtd}.`);
      if (!RedeJogos.enviar({ tipo: 'corrida_iniciar', perguntas })) avisar('Sem conexão com a sala.');
    } catch (erro) {
      console.error(erro);
      avisar('Não achei perguntas para essa escolha.');
    }
  }

  /* ---------- Resposta ---------- */
  function responder(valor, origem) {
    const eu = meuPlacar();
    if (c.trava || !eu || eu.n >= total() || performance.now() < c.largada) return;
    const p = c.estado.perguntas[eu.n];
    if (!RedeJogos.enviar({ tipo: 'corrida_resposta', rodada: c.rodada, n: eu.n, resposta: valor })) return avisar('Sem conexão com a sala.');
    c.trava = true;
    const certo = valor === p.certa;
    const entregaResposta = c.id !== 'quiz';   // no quiz quem erra não vê a certa (a pergunta volta mais tarde)
    c.painel.querySelectorAll('.respostas button, .teclado button').forEach(b => {
      b.disabled = true;
      if (b.dataset.opcao === p.certa && (certo || entregaResposta)) { b.classList.add('certa'); b.textContent = `✅ ${p.certa}`; }
    });
    if (!certo && origem) { origem.classList.add('errada'); origem.textContent = `❌ ${valor}`; }
    c.painel.querySelector('[data-retorno]').textContent = certo ? 'Acertou!' : entregaResposta ? `Quase! Era: ${p.certa}` : 'Não foi dessa vez.';
    if (c.id === 'quiz' && certo) marcarVista(p.texto);
    c.espera = setTimeout(() => { c.trava = false; c.resposta = ''; c.chave = ''; desenhar(); }, 900);
  }

  function teclar(tecla) {
    if (c.trava) return;
    if (tecla === 'ok') { if (c.resposta) responder(String(Number(c.resposta))); return; }
    if (tecla === 'apagar') c.resposta = c.resposta.slice(0, -1);
    else if (c.resposta.length < 5) c.resposta += tecla;
    const visor = c.painel.querySelector('.conta [data-visor]');
    if (visor) visor.textContent = c.resposta || '?';
  }

  /* ---------- Telas ---------- */
  function ordenar() {
    return Object.entries(c.estado.placar)
      .map(([j, p]) => ({ ...p, jogador: Number(j), terminou: p.n >= total() }))
      .sort((a, b) => b.terminou - a.terminou || b.acertos - a.acertos || a.tempo - b.tempo);
  }
  const nomeDe = p => p.jogador === c.eu ? `${p.nome} (você)` : p.nome;

  function andamento() {
    return el('ul', { className: 'corrida-lista' }, ...Object.entries(c.estado.placar).map(([j, p]) => el('li', {},
      el('span', { textContent: nomeDe({ ...p, jogador: Number(j) }) }),
      el('progress', { max: total(), value: p.n, ariaLabel: `${p.nome}: ${p.n} de ${total()} respondidas` }),
      el('span', { textContent: p.n >= total() ? '🏁' : conectado(j) ? `${p.n}/${total()}` : 'saiu' }),
    )));
  }

  function telaEntrada() {
    const campo = el('input', { id: 'corrida-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
    return [
      el('p', { role: 'status', textContent: c.ocupado ? 'Conectando…' : c.aviso || 'Crie uma sala ou digite o código de quem criou.' }),
      botao('✨ Criar sala', () => entrar(''), { disabled: c.ocupado }),
      el('form', { className: 'direcoes dois', onsubmit: e => { e.preventDefault(); if (campo.value.trim()) entrar(campo.value); else campo.focus(); } },
        campo, el('button', { type: 'submit', textContent: '🔗 Entrar', disabled: c.ocupado })),
    ];
  }

  const campoQtd = () => CORRIDAS[c.id].rodadas ? [] : [escolha(ajustesCorrida, 'Perguntas', 'corQtd', QTDS_CORRIDA.map(q => [q, q]))];
  const resultado = p => c.id === 'cronometro' ? `erro total ${crSeg(p.tempo)} s` : `${p.acertos}/${total()} em ${segundos(p.tempo)}`;

  /* ---------- Cronômetro: o tempo é medido neste aparelho ---------- */
  function telaCronometro(eu) {
    const p = c.estado.perguntas[eu.n];
    const visivel = CR_NIVEIS[p.nivel].visivelMs > 0;
    const relogio = el('p', { className: 'cr-relogio', ariaHidden: 'true', textContent: '0,00' });
    const retorno = el('p', { role: 'status' });
    retorno.dataset.retorno = '';
    const rodar = () => {   // continua de onde estava se a tela for redesenhada
      if (!c?.inicioCr || !relogio.isConnected) return;
      relogio.textContent = visivel ? crSeg(performance.now() - c.inicioCr) : '? ? ?';
      requestAnimationFrame(rodar);
    };
    const b = botao(c.inicioCr ? '⏹ PARAR' : '▶ Começar', () => {
      if (c.trava) return;
      if (!c.inicioCr) { c.inicioCr = performance.now(); b.textContent = '⏹ PARAR'; rodar(); return; }
      const medido = performance.now() - c.inicioCr;
      if (!RedeJogos.enviar({ tipo: 'corrida_resposta', rodada: c.rodada, n: eu.n, resposta: medido })) return avisar('Sem conexão com a sala.');
      c.inicioCr = 0; c.trava = true; b.disabled = true;
      relogio.textContent = crSeg(medido);
      retorno.textContent = `Erro de ${crSeg(crErro(p.alvo, medido))} s. ${crComentario(crErro(p.alvo, medido))}`;
      c.espera = setTimeout(() => { c.trava = false; c.chave = ''; desenhar(); }, 1500);
    }, { className: 'cr-botao' });
    requestAnimationFrame(rodar);
    return [el('p', { textContent: `Rodada ${eu.n + 1} de ${total()}` }), el('p', { className: 'cr-alvo', textContent: p.texto }), relogio, b, retorno];
  }

  function telaSala() {
    const lidero = c.eu === c.anfitriao;
    return [
      el('p', { role: 'status', textContent: c.conectados.length < 2 ? 'Passe o código. Esperando mais alguém…' : `${c.conectados.length} na sala` }),
      el('ul', { className: 'corrida-lista' }, ...c.conectados.map(x => el('li', {}, el('span', { textContent: nomeDe(x) })))),
      ...(c.eu === 0 ? [el('p', { textContent: 'A sala está cheia: você só assiste.' })]
        : lidero ? [
          ...CORRIDAS[c.id].campos(),
          ...campoQtd(),
          botao('▶️ Começar corrida', comecar, { disabled: c.conectados.length < 2 }),
        ] : [el('p', { textContent: 'Quem criou a sala escolhe o nível e dá a largada.' })]),
    ];
  }

  function telaPergunta(eu) {
    const p = c.estado.perguntas[eu.n];
    const topo = el('p', {}, `Pergunta ${eu.n + 1} de ${total()} · Acertos: ${eu.acertos} · `, el('span', { textContent: '⏱️ 0s' }));
    topo.lastChild.dataset.relogio = '';
    const retorno = el('p', { role: 'status' });
    retorno.dataset.retorno = '';
    if (p.opcoes) {
      return [topo, el('h3', { textContent: p.texto }), el('div', { className: 'pilha respostas' }, ...p.opcoes.map(o => {
        const b = botao(o, () => responder(o, b));
        b.dataset.opcao = o;
        return b;
      })), retorno];
    }
    const visor = el('span', { textContent: '?' });
    visor.dataset.visor = '';
    const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'apagar', '0', 'ok'];
    return [topo, el('p', { className: 'conta', ariaLive: 'polite' }, `${p.texto} = `, visor),
      el('div', { className: 'teclado' }, ...teclas.map(t => botao({ apagar: '⌫', ok: 'OK' }[t] ?? t, () => teclar(t), t === 'apagar' ? { ariaLabel: 'Apagar' } : {}))),
      retorno];
  }

  function telaFim() {
    const ordem = ordenar();
    const [a, b] = ordem;
    const empate = b && b.terminou === a.terminou && a.acertos === b.acertos && a.tempo === b.tempo;
    return [
      el('h3', { role: 'status', textContent: empate ? 'Empate! 🤝' : `${nomeDe(a)} venceu! 🏆` }),
      el('ol', { className: 'corrida-lista' }, ...ordem.map((p, i) => el('li', {},
        el('span', { textContent: `${i + 1}º ${nomeDe(p)}` }),
        el('span', { textContent: p.terminou ? resultado(p) : 'não terminou' }),
      ))),
      ...(c.eu === c.anfitriao ? [
        ...CORRIDAS[c.id].campos(),
        ...campoQtd(),
        botao('🔄 Outra corrida', comecar, { disabled: c.conectados.length < 2 }),
      ] : [el('p', { textContent: 'Espere quem criou a sala começar outra.' })]),
    ];
  }

  function desenhar() {
    if (!c) return;
    const eu = c.sala ? meuPlacar() : null;
    const correndo = c.sala && c.estado?.fase === 'jogando';
    const tela = !c.sala ? 'entrada'
      : !correndo ? 'sala'
        : acabou() ? 'fim'
          : !eu ? 'fora'
            : performance.now() < c.largada ? 'contagem'
              : eu.n >= total() && !c.trava ? 'esperando' : 'pergunta';

    // Durante a resposta, só o progresso dos outros muda: não redesenha a pergunta.
    if (c.trava && tela !== 'fim' && c.sala) { c.painel.querySelector('.andamento')?.replaceChildren(andamento()); return; }
    const chave = JSON.stringify([tela, c.conectados, c.anfitriao, c.aviso, c.ocupado, c.rodada, eu?.n]);
    if (chave === c.chave) { c.painel.querySelector('.andamento')?.replaceChildren(...(correndo ? [andamento()] : [])); return; }
    c.chave = chave;

    const lista = () => el('div', { className: 'andamento' }, andamento());
    const conteudo = {
      entrada: telaEntrada,
      sala: telaSala,
      fim: telaFim,
      fora: () => [el('p', { role: 'status', textContent: 'A corrida já começou. Você entra na próxima!' }), lista()],
      contagem: () => {
        const n = el('p', { className: 'conta contagem', role: 'timer', textContent: '3' });
        n.dataset.relogio = '';
        return [el('p', { textContent: 'Prepare-se!' }), n];
      },
      esperando: () => [el('p', { role: 'status', textContent: `Você terminou: ${resultado(eu)}. Esperando os outros…` }), lista()],
      pergunta: () => [...(c.id === 'cronometro' ? telaCronometro(eu) : telaPergunta(eu)), lista()],
    }[tela]();

    c.painel.replaceChildren(
      ...(c.sala ? [el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala }))] : []),
      ...conteudo,
      botao(c.sala ? '🚪 Sair da sala' : '← Voltar', voltar),
    );
  }

  document.addEventListener('keydown', e => {
    if (!c || e.ctrlKey || e.metaKey || !c.painel.querySelector('.teclado')) return;
    const tecla = /^\d$/.test(e.key) ? e.key : { Backspace: 'apagar', Enter: 'ok' }[e.key];
    if (!tecla || (e.key === 'Enter' && e.target.closest('button'))) return;
    e.preventDefault();
    teclar(tecla);
  });

  return { abrir, fechar };
})();
