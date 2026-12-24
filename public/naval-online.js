'use strict';
/* Batalha naval online 1x1. A sala (src/worker.js) guarda as duas frotas em segredo e só conta o resultado de cada tiro.
   Aqui o aparelho esconde os próprios navios (como no jogo local), manda a frota pronta e desenha o que a sala devolve.
   Reaproveita a tela do naval.js (mar, lista de navios, mar pequeno). */

const NavalOnline = (() => {
  let c = null; // sala aberta neste aparelho (null = fechada)
  const CHAVE_ON = 'naval.online.v1';
  const TAMANHO = Object.fromEntries(RegrasNaval.REGRAS_NAVAL.navios);
  const SINAL_ON = { agua: '•', acerto: '✕', afundado: '✕' };
  const DESC_ON = { '': 'não atirada', agua: 'água', acerto: 'acerto', afundado: 'navio afundado', navio: 'navio' };

  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const naPartida = () => Boolean(c?.sala && c.estado?.rodada);
  const meuLado = () => c.estado?.lados?.indexOf(c.eu) ?? -1;   // 0 ou 1; -1 = assistindo
  const nomeDoAssento = j => c.conectados.find(x => x.jogador === j)?.nome || `Jogador ${j}`;

  function abrir() {
    fechar();
    c = { sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, frota: null, local: null, escolhido: null, frase: '', aviso: '', ocupado: false, registrada: 0 };
    $('nav-nivel')?.classList.add('hidden');
    desenhar();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c = null;
    if (conectada) RedeJogos.desconectar();
    $('nav-online').classList.add('hidden');
    $('nav-online').replaceChildren();
    $('jogo-naval').classList.remove('nav-lobby');
    $('nav-outra').textContent = '🔄 Outra partida';
    $('nav-outra').classList.remove('hidden');
  }

  function falhar(texto) {
    Object.assign(c, { sala: '', estado: null, frota: null, local: null, ocupado: false, aviso: texto });
    desenhar();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenhar();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: 'naval', maxJogadores: 2 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: 'naval', maxJogadores: 2, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  function receber(sala, msg) {
    if (msg.tipo === 'erro') return avisar(msg.mensagem);
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== 'naval') { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    const novaRodada = msg.estado?.rodada !== c.estado?.rodada;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado });
    if ('frota' in msg) c.frota = msg.frota;
    if (novaRodada) Object.assign(c, { local: null, escolhido: null, frase: '', frota: msg.frota ?? null });
    desenhar();
  }

  /* ---------- ações ---------- */
  const arrumando = () => c.estado?.fase === 'arrumando' && meuLado() >= 0 && !c.estado.prontos[meuLado()];

  function tocar(casa) {
    if (!c?.estado) return;
    if (arrumando()) {
      Object.assign(c, RegrasNaval.arrumar(c.local, c.escolhido, casa));
    } else if (c.estado.fase === 'jogando' && c.estado.vez === meuLado()) {
      if (!RedeJogos.enviar({ tipo: 'nav_tiro', casa, rodada: c.estado.rodada, n: c.estado.n })) return avisar('Sem conexão: o tiro não foi enviado.');
      c.enviando = c.estado.n;   // trava até a sala responder
    }
    desenhar();
  }
  function sortear() { if (!arrumando()) return; c.local = RegrasNaval.sortearFrota(); c.escolhido = null; c.frase = ''; desenhar(); }
  function pronto() {
    if (!arrumando()) return;
    if (!RedeJogos.enviar({ tipo: 'nav_frota', frota: c.local })) return avisar('Sem conexão com a sala.');
    c.frase = 'Navios escondidos! Esperando a outra pessoa…';
    desenhar();
  }
  function recomecar() { if (!RedeJogos.enviar({ tipo: 'nav_iniciar' })) avisar('Sem conexão com a sala.'); }

  /* ---------- tela ---------- */
  const frasesTiro = { agua: 'Água! 💦', acertou: 'Acertou! 💥' };
  function fraseDoUltimo(e, lado) {
    const u = e.ultimo;
    if (!u) return '';
    const quem = u.lado === lado ? 'Você' : nomeDoAssento(e.lados[u.lado]);
    return `${quem}: ${u.resultado === 'afundou' ? `Afundou o ${u.navio}! 🚢` : frasesTiro[u.resultado]}`;
  }

  function desenhar() {
    if (!c) return;
    const painel = $('nav-online'), jogo = $('jogo-naval');
    painel.classList.remove('hidden');
    if (!naPartida()) return desenharSala(painel, jogo);
    jogo.classList.remove('nav-lobby');
    painel.replaceChildren(
      el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala }), ' ', botao('🚪 Sair', () => { fechar(); novaNaval(); })));
    desenharPartida(c.estado);
  }

  function desenharSala(painel, jogo) {
    jogo.classList.add('nav-lobby');
    $('nav-outra').textContent = '🔄 Outra partida';
    if (!c.sala) {
      const campo = el('input', { id: 'nav-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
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
      ...(sou ? [botao('▶️ Começar', recomecar, { disabled: !dois })] : [el('p', { textContent: 'Quem criou a sala começa a partida.' })]),
      botao('🚪 Sair da sala', () => { fechar(); novaNaval(); }),
    );
  }

  function desenharPartida(e) {
    const lado = meuLado(), assistindo = lado < 0, eu = assistindo ? 0 : lado, alvo = 1 - eu;
    const montando = e.fase === 'arrumando', fim = e.fase === 'fim';
    const nomeOutro = nomeDoAssento(e.lados[alvo]);
    if (montando && !c.local && !assistindo) c.local = c.frota ?? RegrasNaval.sortearFrota();
    const minha = montando ? (e.prontos[eu] ? c.frota ?? c.local : c.local) : c.frota;
    const minhaVez = e.fase === 'jogando' && e.vez === lado && c.enviando !== e.n;
    const mapa = e.mapas?.[eu] ?? Array(RegrasNaval.CASAS).fill('');
    const ultimo = e.ultimo;

    // mar grande: na arrumação é o meu; na batalha é o do adversário
    [...$('nav-mar').children].forEach((casa, i) => {
      let estado = mapa[i], travada = estado !== '' || !minhaVez, marcado = false;
      if (montando) {
        const navio = minha?.find(n => n.casas.includes(i));
        estado = navio ? 'navio' : '';
        marcado = Boolean(navio) && navio.nome === c.escolhido && arrumando();
        travada = !arrumando();
      } else if (fim && !estado && e.revelada?.[alvo]?.some(n => n.casas.includes(i))) estado = 'navio';
      casa.className = `${estado}${marcado ? ' sel' : ''}${!montando && ultimo?.lado === eu && ultimo.casa === i ? ' ultimo' : ''}`;
      casa.textContent = SINAL_ON[estado] ?? '';
      casa.setAttribute('aria-disabled', String(travada));
      casa.setAttribute('aria-label', `${RegrasNaval.nomeCasa(i)}: ${DESC_ON[estado]}${marcado ? ', escolhido' : ''}`);
    });

    // lista de navios: os meus na arrumação, os do adversário na batalha
    const lista = montando ? (minha ?? []).map(n => ({ nome: n.nome, tam: n.casas.length, fora: false }))
      : RegrasNaval.REGRAS_NAVAL.navios.map(([nome, tam]) => ({ nome, tam, fora: Boolean(e.afundados?.[alvo]?.includes(nome)) }));
    $('nav-frota').classList.remove('hidden');
    $('nav-frota').replaceChildren(...lista.map(n => el('li', { className: n.fora ? 'fora' : '', textContent: `${n.nome} ${'■'.repeat(n.tam)}` })));

    // mar pequeno: onde o adversário já atirou em mim
    $('nav-meu').classList.toggle('hidden', montando);
    $('nav-titulo-meu').classList.toggle('hidden', montando);
    const recebidos = e.mapas?.[alvo] ?? [];
    [...$('nav-meu').children].forEach((casa, i) => {
      const estado = recebidos[i] || (!assistindo && minha?.some(n => n.casas.includes(i)) ? 'navio' : '');
      casa.className = `${estado}${ultimo?.lado === alvo && ultimo.casa === i ? ' ultimo' : ''}`;
      casa.textContent = SINAL_ON[estado] ?? '';
    });
    const inteiros = (minha ?? []).filter(n => !e.afundados?.[eu]?.includes(n.nome)).length;
    $('nav-meu').setAttribute('aria-label', assistindo ? `Mar de ${nomeDoAssento(e.lados[1])}` : `Meu mar: ${inteiros} navios inteiros`);

    // texto da vez
    const frase = fraseDoUltimo(e, lado);
    let texto;
    if (assistindo) texto = fim ? `${frase} ${nomeDoAssento(e.lados[e.vencedor])} venceu! 🏆` : 'Você está assistindo a partida.';
    else if (montando) texto = e.prontos[eu] ? 'Navios escondidos! Esperando a outra pessoa…' : c.frase || 'Esconda seus navios. Toque num navio para mudar.';
    else if (fim) texto = `${frase} ${e.vencedor === lado ? 'Você venceu' : `${nomeOutro} venceu`}! 🏆`;
    else texto = `${frase} ${e.vez === lado ? 'Sua vez: atire!' : `Vez de ${nomeOutro}…`}`;
    if (c.conectados.length < 2 && !fim) texto += ' (A outra pessoa saiu da sala. Espere ela voltar.)';
    $('nav-vez').textContent = texto;

    $('nav-arrumar').classList.toggle('hidden', !arrumando());
    $('nav-seguir').classList.add('hidden');
    $('nav-outra').classList.toggle('hidden', !fim || assistindo);
    $('nav-outra').textContent = '🔄 Revanche';

    if (fim && !assistindo && c.registrada !== e.rodada) {
      c.registrada = e.rodada;
      contarResultado(CHAVE_ON, e.vencedor === lado);
    }
    const p = lerPlacar(CHAVE_ON);
    $('nav-placar').textContent = assistindo ? '' : `Online · vitórias: ${p.vitorias} · derrotas: ${p.derrotas}`;
  }

  return { abrir, fechar, tocar, sortear, pronto, recomecar, aberta: () => Boolean(c) };
})();
