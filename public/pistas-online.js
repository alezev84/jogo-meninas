'use strict';
/* 3 Pistas online (2 pessoas). A sala (src/worker.js) sorteia as palavras, guarda a resposta e só libera cada dica na hora certa.
   Aqui o aparelho manda a resposta e desenha o que a sala devolve (reaproveita a tela do pistas.js, inclusive a narração). */

const PistasOnline = (() => {
  let c = null; // sala aberta neste aparelho (null = fechada)
  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const naPartida = () => Boolean(c?.sala && c.estado?.rodada);
  const meuLado = () => c.estado?.lados?.indexOf(c.eu) ?? -1;   // 0 ou 1; -1 = assistindo
  const nomeDoAssento = j => c.conectados.find(x => x.jogador === j)?.nome || `Jogador ${j}`;
  const nomeDoLado = l => (l === meuLado() ? 'Você' : nomeDoAssento(c.estado.lados[l]));
  const MARCA = ['🟣', '🟠'];

  function abrir() {
    fechar();
    c = { sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, aviso: '', ocupado: false, falado: -1 };
    desenhar();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c = null;
    if (conectada) RedeJogos.desconectar();
    $('ps-online').classList.add('hidden');
    $('ps-online').replaceChildren();
    $('ps-jogo').classList.add('hidden');
    $('ps-fim').classList.add('hidden');
    $('ps-form').classList.remove('hidden');
    $('ps-passar').classList.remove('hidden');
  }

  function falhar(texto) {
    psCalar();
    Object.assign(c, { sala: '', estado: null, ocupado: false, aviso: texto, falado: -1 });
    desenhar();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenhar();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: 'pistas', maxJogadores: 2 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: 'pistas', maxJogadores: 2, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  function receber(sala, msg) {
    if (msg.tipo === 'erro') { avisar(msg.mensagem); c.enviando = false; if (naPartida()) desenharPartida(c.estado); return; }
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== 'pistas') { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') {
      c.eu = msg.jogador;
      // conta à sala quais palavras este aparelho já viu, para a sala sortear palavras novas
      RedeJogos.enviar({ tipo: 'pis_vistas', lista: Dados.ler(PS_CHAVE)?.vistos ?? [] });
    }
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado });
    if (msg.estado?.seq !== undefined && msg.estado.seq !== c.vistoSeq) c.enviando = false;
    desenhar();
  }

  /* ---------- ações ---------- */
  function pedir(msg) {
    if (!RedeJogos.enviar({ ...msg, n: c.estado.n, seq: c.estado.seq })) return avisar('Sem conexão com a sala.');
    c.enviando = true;   // trava até a sala responder (evita toque duplo)
    desenharPartida(c.estado);
  }
  const responder = texto => { if (!naPartida() || c.enviando) return; if (!texto.trim()) return void ($('ps-retorno').textContent = 'Escreva uma resposta primeiro.'); pedir({ tipo: 'pis_resposta', texto }); };
  const passar = () => { if (naPartida() && !c.enviando) pedir({ tipo: 'pis_passar' }); };
  const seguir = () => { if (naPartida() && !c.enviando) pedir({ tipo: 'pis_seguir' }); };
  function comecar() {
    const ok = RedeJogos.enviar({ tipo: 'pis_iniciar', categoria: psAjustes.psCategoria, nivel: Number(psAjustes.psNivel), rodadas: Number(psAjustes.psRodadas) });
    if (!ok) avisar('Sem conexão com a sala.');
  }

  /* ---------- tela ---------- */
  function desenhar() {
    if (!c) return;
    const painel = $('ps-online');
    painel.classList.remove('hidden');
    if (!naPartida()) return desenharSala(painel);
    $('ps-ajustes').classList.add('hidden');
    painel.replaceChildren(el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala }), ' ', botao('🚪 Sair', sair)));
    desenharPartida(c.estado);
  }

  function sair() { fechar(); psAjustesTela(); }

  function desenharSala(painel) {
    $('ps-jogo').classList.add('hidden');
    $('ps-fim').classList.add('hidden');
    $('ps-ajustes').classList.remove('hidden');
    if (!c.sala) {
      const campo = el('input', { id: 'ps-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
      painel.replaceChildren(
        el('p', { role: 'status', textContent: c.ocupado ? 'Conectando…' : c.aviso || 'Crie uma sala ou digite o código de quem criou.' }),
        botao('✨ Criar sala', () => entrar(''), { disabled: c.ocupado }),
        el('form', { className: 'direcoes dois', onsubmit: e => { e.preventDefault(); if (campo.value.trim()) entrar(campo.value); else campo.focus(); } },
          campo, el('button', { type: 'submit', textContent: '🔗 Entrar', disabled: c.ocupado })),
      );
      return;
    }
    const sou = c.eu === c.anfitriao, dois = c.conectados.length >= 2;
    painel.replaceChildren(
      el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala })),
      el('p', { role: 'status', textContent: dois ? `${c.conectados.map(x => x.nome).join(' e ')} na sala.` : 'Passe o código. Esperando a outra pessoa…' }),
      ...(sou ? [el('p', { textContent: 'Escolha categoria, nível e rodadas acima.' }), botao('▶️ Começar', comecar, { disabled: !dois })]
        : [el('p', { textContent: 'Quem criou a sala escolhe as opções e começa.' })]),
      botao('🚪 Sair da sala', sair),
    );
  }

  // Frase do que acabou de acontecer (a sala manda só quem, o tipo e a palavra digitada)
  function fraseDoUltimo(e) {
    const u = e.ultimo;
    if (!u) return { tela: '', fala: '' };
    const quem = nomeDoLado(u.j);
    if (u.tipo === 'acertou') return { tela: `✅ ${quem} acertou! Era “${e.resposta}”. +${u.pontos} ponto${u.pontos > 1 ? 's' : ''}.`, fala: `${quem === 'Você' ? 'Você acertou' : `${quem} acertou`}! Era ${e.resposta}.` };
    const base = u.tipo === 'errou' ? `❌ ${quem}: “${u.texto}” não é a resposta.` : `⏭ ${quem} passou a vez.`;
    return u.fim ? { tela: `${base} Acabaram as dicas. Ninguém acertou desta vez.`, fala: 'Acabaram as dicas. Ninguém acertou.' } : { tela: base, fala: 'Não é essa.' };
  }

  function desenharPartida(e) {
    const lado = meuLado(), fim = e.fase === 'fim', minhaVez = !e.acabou && !fim && e.turno?.j === lado && !c.enviando;
    $('ps-fim').classList.toggle('hidden', !fim);
    $('ps-jogo').classList.toggle('hidden', fim);
    const [a, b] = e.placar, nomes = [0, 1].map(nomeDoLado);
    if (fim) {
      const venc = a === b ? 'Empate! 🤝' : `${nomes[a > b ? 0 : 1]} venceu! 🏆`;
      $('ps-resultado').textContent = `🎉 ${venc} (${nomes[0]} ${a} × ${b} ${nomes[1]})`;
      $('ps-outra').textContent = '🔄 Revanche';
      $('ps-outra').classList.toggle('hidden', lado < 0);
      c.vistoSeq = e.seq;
      return;
    }
    $('ps-rodada').textContent = `Rodada ${e.n + 1} de ${e.total}`;
    $('ps-placar').textContent = `${MARCA[0]} ${nomes[0]} ${a} × ${b} ${nomes[1]} ${MARCA[1]}`;
    $('ps-categoria').textContent = `A palavra secreta é ${e.categoria}.`;
    $('ps-vez').textContent = e.acabou ? '' : e.turno.j === lado ? 'Sua vez!' : `Vez de ${nomes[e.turno.j]}`;
    const reveladas = e.dicas.length;
    [...$('ps-dicas').children].forEach((li, k) => {
      const aberta = k < reveladas;
      li.textContent = aberta ? e.dicas[k] : `🔒 Dica ${k + 1}: ainda escondida`;
      li.dataset.aberta = aberta;
      li.dataset.nova = !e.acabou && k === e.turno.dica;
    });
    if (e.acabou && e.ultimo?.tipo === 'acertou' && c.marcada !== `${e.rodada}-${e.n}`) {   // só as acertadas saem da fila
      c.marcada = `${e.rodada}-${e.n}`;
      psMarcarVisto(e.resposta);
    }
    const { tela, fala } = fraseDoUltimo(e);
    $('ps-retorno').textContent = tela;
    $('ps-form').classList.toggle('hidden', e.acabou || e.turno.j !== lado);
    $('ps-passar').classList.toggle('hidden', e.acabou || e.turno.j !== lado);
    $('ps-passar').textContent = '⏭ Passar a vez';
    $('ps-seguir').classList.toggle('hidden', !e.acabou || lado < 0);
    $('ps-seguir').textContent = e.n + 1 >= e.total ? '🏁 Ver resultado' : 'Próxima rodada →';
    psMostrarVoz();
    if (minhaVez) { $('ps-resposta').value = ''; if (c.vistoSeq !== e.seq) $('ps-resposta').focus({ preventScroll: true }); }
    else if (e.acabou && lado >= 0 && c.vistoSeq !== e.seq) $('ps-seguir').focus({ preventScroll: true });

    // narração: só uma vez por mudança da sala
    if (c.falado !== e.seq) {
      c.falado = e.seq;
      const dica = e.dicas.length - 1;
      const vez = e.turno.j === lado ? 'Sua vez. ' : `Vez de ${nomes[e.turno.j]}. `;
      if (e.acabou) psFalar(fala);
      else if (!e.ultimo) psFalar(`${$('ps-categoria').textContent} ${vez}Dica ${dica + 1}: ${e.dicas[dica]}`);
      else psFalar(`${fala} ${vez}${e.t === 3 ? 'Última chance!' : `Dica ${dica + 1}: ${e.dicas[dica]}`}`);
    }
    c.vistoSeq = e.seq;
  }

  return { abrir, fechar, responder, passar, seguir, recomecar: comecar, aberta: () => Boolean(c) };
})();
