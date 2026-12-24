'use strict';
/* Arremesso online 1x1. A sala (src/worker.js) sorteia mundo e vento, calcula cada voo e guarda o placar.
   Aqui o aparelho só manda "item, ângulo e força" e anima o voo que a sala devolve (reaproveita a tela do arremesso.js). */

const ArremessoOnline = (() => {
  let c = null; // sala aberta neste aparelho (null = fechada)

  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const naPartida = () => Boolean(c?.sala && c.estado?.rodada);
  const meuLado = () => c.estado?.duelo?.indexOf(c.eu) ?? -1;   // 0 = esquerda, 1 = direita, -1 = assistindo
  const nomeDoAssento = j => c.conectados.find(x => x.jogador === j)?.nome || `Jogadora ${j}`;
  const usosDe = n => n ?? Infinity;   // a sala guarda "sem limite" como null

  function abrir() {
    c = { sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, aviso: '', ocupado: false, rodada: 0, ultimoN: -1, fila: [] };
    desenhar();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c = null;
    if (conectada) RedeJogos.desconectar();
    $('arr-online').classList.add('hidden');
    $('arr-online').replaceChildren();
    $('jogo-arremesso').classList.remove('arr-lobby');
  }

  function falhar(texto) {
    arrParar();
    Object.assign(c, { sala: '', estado: null, ocupado: false, aviso: texto, rodada: 0, ultimoN: -1, fila: [] });
    desenhar();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenhar();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: 'arremesso', maxJogadores: 4 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: 'arremesso', maxJogadores: 4, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  function receber(sala, msg) {
    if (msg.tipo === 'erro') {
      avisar(msg.mensagem);
      if (arr?.fase === 'enviando') { arr.fase = 'mirando'; arrDesenharPlacar(); arrAnimar(); }   // a sala recusou: pode tentar de novo
      return;
    }
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== 'arremesso') { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado });
    arrResumo();
    if (naPartida()) novoEstado(msg.estado);
    desenhar();
  }

  /* ---------- sincronização com a sala ---------- */
  function novoEstado(e) {
    if (arr && e.rodada === c.rodada) {
      if (e.n === c.ultimoN) return;   // nada novo (a sala repete o estado quando alguém entra ou sai)
      if (e.n === c.ultimoN + 1 && e.ultimo?.n === c.ultimoN) {
        c.ultimoN = e.n;
        c.fila.push(e);   // o arremesso novo entra na fila: um voo só começa depois que o anterior acabou
        return processarFila();
      }
    }
    Object.assign(c, { rodada: e.rodada, ultimoN: e.n, fila: [] });
    sincronizar(e);
  }

  function sincronizar(e) {
    clearTimeout(arrEspera);
    const novoRound = !arr || arr.rodadaSala !== e.rodada || arr.round !== e.round, eu = meuLado();
    if (!arr || arr.rodadaSala !== e.rodada) {
      const [meu] = arrBonecos();
      const outro = el('canvas', { width: 64, height: 64 });
      try { desenharAvatar(outro, validar(null)); } catch (erro) { console.error(erro); }
      arr = { bonecos: eu === 1 ? [outro, meu] : [meu, outro], cam: { x: 0, y: 0 }, item: ['ovo', 'ovo'], manchas: [] };
    }
    Object.assign(arr, {
      online: true, eu, rodadaSala: e.rodada, round: e.round, nSala: e.n, mundo: e.mundo,
      sujeira: [...e.sujeira], pintas: e.pintas.map(p => [...p]), rounds: [...e.rounds], vez: e.vez, vento: e.vento,
      estoque: e.estoque.map(o => Object.fromEntries(Object.entries(o).map(([id, n]) => [id, usosDe(n)]))),
      ovo: null, espiando: false, tiro: null, fase: e.fase === 'fim' ? 'fim' : 'mirando',
    });
    if (novoRound) Object.assign(arr, { manchas: [], cam: { x: 0, y: 0 } });
    for (const i of [0, 1]) if (!arr.estoque[i][arr.item[i]]) arr.item[i] = 'ovo';
    $('jogo-arremesso').classList.remove('arr-lobby');
    $('arr-online').classList.add('hidden');
    const ch = e.chave;
    $('arr-outra').textContent = e.fase !== 'fim' ? '🔄 Outra partida' : ch && !ch.fim ? '▶️ Próxima partida' : '🔄 Revanche';
    if (e.fase === 'fim') registrar(e);
    $('arr-vez').textContent = textoDaVez(e);
    arrDesenharPlacar();
    arrAnimar();
  }

  /* Placar só neste aparelho (por perfil): confrontos contra cada pessoa e troféus da chave.
     Ranking de verdade, entre aparelhos, depende de login (Supabase) e fica para depois. */
  const CHAVE_RANK = 'arremesso.rank.v1';
  const lerRank = () => ({ confrontos: {}, trofeus: [0, 0, 0, 0], ...Dados.ler(CHAVE_RANK) });
  function registrar(e) {
    if (arr.eu < 0 || c.registrado === `${e.rodada}`) return;
    c.registrado = `${e.rodada}`;
    const rank = lerRank(), outro = nome(1 - arr.eu), ganhei = e.vencedor === arr.eu;
    const cont = rank.confrontos[outro] ?? { v: 0, d: 0 };
    rank.confrontos[outro] = { v: cont.v + ganhei, d: cont.d + !ganhei };
    const pos = e.chave?.fim ? e.chave.podio.indexOf(c.eu) : -1;
    if (pos >= 0) rank.trofeus[pos]++;
    Dados.gravar(CHAVE_RANK, rank);
  }

  function resumoDoFim(e) {
    const ch = e.chave, rank = lerRank(), outro = arr.eu >= 0 ? nome(1 - arr.eu) : null, cont = outro && rank.confrontos[outro];
    const partes = [`${nome(e.vencedor)} venceu a partida! 🏆`];
    if (ch?.fim) {
      const [a, b, t, q] = ch.podio.map(nomeDoAssento);
      partes.push(`Final da chave: 🥇 ${a} · 🥈 ${b} · 🥉 ${t} · 4º ${q}.`);
      if (arr.eu >= 0) partes.push(`Seus troféus: 🥇${rank.trofeus[0]} 🥈${rank.trofeus[1]} 🥉${rank.trofeus[2]}.`);
    } else if (ch) {
      const prox = ch.etapas[ch.atual + 1];
      partes.push(`Próxima: ${prox.nome}, ${prox.duelo.map(nomeDoAssento).join(' × ')}.`);
    } else if (cont) partes.push(`Placar contra ${outro}: você ${cont.v} × ${cont.d}.`);
    return partes.join(' ');
  }

  function textoDaVez(e) {
    if (e.fase === 'fim') return resumoDoFim(e);
    const metros = Math.round((e.mundo.xs[1] - e.mundo.xs[0]) / ARR.porMetro);
    const falta = c.conectados.length < 2 ? ' Esperando a outra pessoa voltar…' : '';
    const de = e.vez === arr.eu ? 'Sua vez' : `Vez: ${nome(e.vez)}`;
    const etapa = e.chave ? `${e.chave.etapas[e.chave.atual].nome} · ` : '';
    return `${etapa}Round ${e.round + 1}: ${ARR_CENARIOS[e.mundo.cenario].nome}, ${metros} m. ${de}. ${arrTextoVento()}${falta}`;
  }

  function processarFila() {
    if (!c || !arr || ['voando', 'pausa'].includes(arr.fase) || !c.fila.length) return;
    const e = c.fila.shift(), { tiro } = e.ultimo;
    clearTimeout(arrEspera);
    const resta = arr.estoque[tiro.quem][tiro.item];
    Object.assign(arr, { tiro, vez: tiro.quem, vento: tiro.vento, alvoEstado: e, nSala: e.n, espiando: false,
      fase: 'voando', antes: performance.now(), sobra: 0 });
    arr.item[tiro.quem] = tiro.item;
    if (Number.isFinite(resta)) arr.estoque[tiro.quem][tiro.item] = resta - 1;
    arr.ovo = arrLancamento(arr.mundo, tiro);
    $('arr-vez').textContent = `${nome(tiro.quem)}: ${ARR_ITENS[tiro.item].icone} no ar…`;
    arrDesenharPlacar();
    arrAnimar();
  }

  // Fim do voo: o resultado vem da sala (o cálculo local serve só para desenhar o voo)
  function impacto() {
    const e = arr.alvoEstado, { tiro, bateu, dano, fimRound } = e.ultimo, quem = tiro.quem, alvo = 1 - quem;
    if (bateu !== 'fora') arr.manchas.push({ x: arr.ovo.x, y: arr.ovo.y, cor: ARR_ITENS[tiro.item].cor });
    Object.assign(arr, { sujeira: [...e.sujeira], pintas: e.pintas.map(p => [...p]), rounds: [...e.rounds], fase: 'pausa' });
    const antes = (arr.ovo.x - arr.mundo.xs[alvo]) * (quem ? -1 : 1) < 0 ? 'Caiu antes.' : 'Passou do alvo.';
    const frase = bateu === 'cabeca' ? 'Na cabeça! 🎯' : bateu === 'corpo' ? 'Acertou! 🎯' : dano ? 'Respingou! 💦'
      : bateu === 'fora' ? 'Foi longe demais!' : bateu === 'obstaculo' && arr.mundo.cenario === 'quintal' ? 'Bateu na cerca!' : antes;
    $('arr-vez').textContent = e.fase === 'fim' ? `${frase} ${nome(quem)} venceu a partida! 🏆` : fimRound ? `${frase} Round para: ${nome(quem)}.` : frase;
    arrDesenharPlacar();
    arrEspera = setTimeout(() => {
      if (!c) return;
      sincronizar(e);
      processarFila();
    }, fimRound ? 2500 : 1600);
  }

  // Chamado pelo botão "Lançar" ou pelo estilingue
  function lancar() {
    const t = arrTiroAtual();
    const ok = RedeJogos.enviar({ tipo: 'arr_tiro', rodada: arr.rodadaSala, n: arr.nSala, item: t.item, angulo: t.angulo, forca: t.forca });
    if (!ok) return avisar('Sem conexão: o arremesso não foi enviado.');
    arr.fase = 'enviando';   // o voo começa quando a sala responder
    $('arr-vez').textContent = 'Lançando…';
    arrDesenharPlacar();
  }

  function recomecar() {
    // depois da primeira partida, o formato segue o que a sala já está jogando
    const modo = c.estado?.rodada ? (c.estado.chave ? 'chave' : '1x1') : ajustesArr.arrFormato;
    if (!RedeJogos.enviar({ tipo: 'arr_iniciar', modo, cenario: ajustesArr.arrCenario })) avisar('Sem conexão com a sala.');
  }

  const nome = i => i === arr?.eu ? 'Você' : nomeDoAssento(c.estado.duelo[i]);

  function desenhar() {
    if (!c) return;
    const painel = $('arr-online');
    if (naPartida()) return;
    painel.classList.remove('hidden');
    $('jogo-arremesso').classList.add('arr-lobby');
    if (!c.sala) {
      const campo = el('input', { id: 'arr-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
      painel.replaceChildren(
        el('p', { role: 'status', textContent: c.ocupado ? 'Conectando…' : c.aviso || 'Crie uma sala ou digite o código de quem criou.' }),
        botao('✨ Criar sala', () => entrar(''), { disabled: c.ocupado }),
        el('form', { className: 'direcoes dois', onsubmit: e => { e.preventDefault(); if (campo.value.trim()) entrar(campo.value); else campo.focus(); } },
          campo, el('button', { type: 'submit', textContent: '🔗 Entrar', disabled: c.ocupado })),
      );
      return;
    }
    const lidero = c.eu === c.anfitriao;
    painel.replaceChildren(
      el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala })),
      el('p', { role: 'status', textContent: c.conectados.length < 2 ? 'Passe o código. Esperando a outra pessoa…' : `${c.conectados.length} na sala (a chave precisa de 4)` }),
      ...(lidero ? [
        escolha(ajustesArr, 'Formato', 'arrFormato', [['1x1', '1 contra 1'], ['chave', 'Chave de 4']]),
        botao('▶️ Começar', recomecar),
      ] : [el('p', { textContent: 'Quem criou a sala escolhe o formato e o cenário (em ⚙️) e começa.' })]),
      botao('🚪 Sair da sala', () => { fechar(); arrNovaPartida(); }),
    );
  }

  return {
    abrir, fechar, lancar, impacto, recomecar, nome,
    aberta: () => Boolean(c),
    rotulo: () => c?.sala ? `Online · sala ${c.sala}` : 'Online',
  };
})();
