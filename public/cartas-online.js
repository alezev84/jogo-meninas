'use strict';
/* Sala online do mau-mau e do pif. A sala (src/worker.js) embaralha, guarda as mãos e confere as jogadas;
   cada aparelho recebe só a própria mão (a "visão") e o jogo desenha com a mesma tela de sempre. */

const CartasOnline = (() => {
  let c = null; // sala aberta neste aparelho (null = fechada)

  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const lidero = () => c.eu === c.anfitriao;
  const botaoOutra = () => $(c.jogo === 'maumau' ? 'mau-outra' : 'pif-outra');

  function abrir(jogo, aplicar) {
    fechar();
    const painel = el('div', { className: 'pilha corrida' });
    const secao = $(`jogo-${jogo}`);
    secao.append(painel);
    c = { jogo, aplicar, secao, painel, sala: '', eu: 0, anfitriao: 1, conectados: [], visao: null, rodada: 0, desenhada: '', aviso: '', ocupado: false };
    desenhar();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c.painel.remove();
    c.secao.classList.remove('sem-mesa');
    botaoOutra().classList.remove('hidden');
    c = null;
    if (conectada) RedeJogos.desconectar();
  }

  function falhar(texto) {
    Object.assign(c, { sala: '', visao: null, desenhada: '', ocupado: false, aviso: texto });
    desenhar();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenhar();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: c.jogo, maxJogadores: 4 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: c.jogo, maxJogadores: 4, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  function receber(sala, msg) {
    if (msg.tipo === 'erro') return avisar(msg.mensagem);
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== c.jogo) { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [] });
    if (msg.visao) { c.visao = msg.visao; c.rodada = msg.estado.rodada; }
    desenhar();
    // só redesenha a mesa quando algo mudou nela (senão apagaria a escolha de naipe, por exemplo)
    const chave = JSON.stringify([c.rodada, c.visao, c.conectados]);
    if (c.visao && c.visao.eu >= 0 && chave !== c.desenhada) { c.desenhada = chave; c.aplicar(c.visao); }
  }

  const comecar = () => {
    if (c.conectados.length < 2) return avisar('Espere a outra pessoa entrar na sala.');
    if (!RedeJogos.enviar({ tipo: 'cartas_iniciar' })) avisar('Sem conexão com a sala.');
  };

  function enviar(jogada) {
    if (!RedeJogos.enviar({ tipo: 'cartas_jogada', rodada: c.rodada, n: c.visao.n, ...jogada })) avisar('Sem conexão: a jogada não foi enviada.');
  }

  function nome(i) {
    if (i === c.visao.eu) return 'Você';
    const saiu = !c.conectados.some(x => x.jogador === c.visao.assentos[i]);
    return c.visao.nomes[i] + (saiu ? ' (saiu)' : '');
  }

  function desenhar() {
    const jogando = c.sala && c.visao && c.visao.eu >= 0;
    c.secao.classList.toggle('sem-mesa', !jogando);
    botaoOutra().classList.toggle('hidden', !(jogando && lidero()));
    const sair = botao('🚪 Sair da sala', modoLocal);

    if (!c.sala) {
      const campo = el('input', { maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
      c.painel.replaceChildren(
        el('p', { role: 'status', textContent: c.ocupado ? 'Conectando…' : c.aviso || 'Crie uma sala ou digite o código de quem criou.' }),
        botao('✨ Criar sala', () => entrar(''), { disabled: c.ocupado }),
        el('form', { className: 'direcoes dois', onsubmit: e => { e.preventDefault(); if (campo.value.trim()) entrar(campo.value); else campo.focus(); } },
          campo, el('button', { type: 'submit', textContent: '🔗 Entrar', disabled: c.ocupado })),
      );
      return;
    }
    const codigo = el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala }));
    if (jogando) { c.painel.replaceChildren(codigo, botao('🚪 Sair da sala', modoLocal)); return; }
    c.painel.replaceChildren(
      codigo,
      el('p', { role: 'status', textContent: c.visao ? 'A partida já começou. Você entra na próxima!' : c.conectados.length < 2 ? 'Passe o código. Esperando mais alguém…' : `${c.conectados.length} na sala` }),
      el('ul', { className: 'corrida-lista' }, ...c.conectados.map(x => el('li', { textContent: x.jogador === c.eu ? `${x.nome} (você)` : x.nome }))),
      ...(lidero() ? [botao('▶️ Dar as cartas', comecar, { disabled: c.conectados.length < 2 })]
        : [el('p', { textContent: 'Quem criou a sala dá as cartas.' })]),
      sair,
    );
  }

  // Sai da sala e volta para a tela de opções do jogo
  function modoLocal() { const { jogo } = c; fechar(); JOGOS[jogo].iniciar(); }

  return { abrir, fechar, enviar, comecar, nome, eu: () => c?.visao?.eu ?? -1 };
})();
