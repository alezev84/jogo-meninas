'use strict';
/* Esconde na casa online (2 a 4 pessoas). Reaproveita casa, móveis, física e desenho do esconde-casa.js.
   Princípio: cada aparelho anda sozinho (resposta imediata) e só manda cômodo/posição quando muda (nada quando está parado ou escondido).
   A sala (src/worker.js) guarda quem está em cada esconderijo, confere os pedidos (olhar, ver, pique) e só mostra a cada um quem está à vista. */

const CAS_NET_INTERVALO = 160;   // ms entre posições enviadas
const CAS_NET_CORES = { 1: '#e5484d', 2: '#0091ff', 3: '#f2a900', 4: '#2fa84f' };

const CasOnline = (() => {
  let c = null;   // sala aberta neste aparelho (null = fechada)
  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const nomeDe = j => c.conectados.find(x => x.jogador === j)?.nome || `Jogador ${j}`;
  const enviar = msg => RedeJogos.enviar(msg);

  function abrir() {
    fechar();
    c = { looks: {}, enviouPerso: false, avisoPerso: '', sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, aviso: '', ocupado: false };
    desenharSala();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c = null;
    if (conectada) RedeJogos.desconectar();
    if (cas?.online) casParar();
    $('cas-outra').textContent = '🔄 Jogar de novo';
  }

  function sair() { fechar(); casAjustesTela(); }
  const aberta = () => Boolean(c);

  function falhar(texto) {
    Object.assign(c, { sala: '', estado: null, ocupado: false, aviso: texto });
    if (cas?.online) casParar();
    $('cas-jogo').classList.add('hidden'); $('cas-ajustes').classList.remove('hidden');
    desenharSala();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenharSala();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: 'casa', maxJogadores: 4 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: 'casa', maxJogadores: 4, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  /* ---------- mensagens da sala ---------- */
  function receber(sala, msg) {
    if (msg.tipo === 'erro') return avisar(msg.mensagem);
    if (msg.tipo === 'perso_nao') { c.avisoPerso = 'Essa cor acabou de ser escolhida por outra pessoa. Escolha outra.'; c.enviouPerso = false; return cas?.online ? undefined : desenharSala(); }
    if (msg.tipo === 'cas') return posicoes(msg);
    if (msg.tipo === 'cas_reenviar') return reenviar();
    if (msg.tipo === 'cas_olhar_res') return resultadoOlhar(msg);
    if (msg.tipo === 'cas_esc_nao') { if (cas?.online) { cas.voce.esconde = null; casAviso('Já tem alguém escondido aí! Procure outro lugar.'); } return; }
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== 'casa') { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado, looks: msg.looks ?? {} });
    if (c.looks[c.eu]) c.avisoPerso = '';
    else if (!c.enviouPerso && msg.estado?.fase !== 'contagem' && msg.estado?.fase !== 'jogando') {   // primeira vez na sala: já entra com uma roupa e a primeira cor livre
      c.enviouPerso = true; enviar(PERSO.mensagem(0, PERSO.corLivre(c.looks, c.eu, c.conectados)));
    }
    if (msg.tipo === 'estado') sincronizar(msg);
    if (!cas?.online) desenharSala();
  }

  function sincronizar(msg) {
    const e = c.estado;
    if (!e?.rodada || e.jogo !== 'casa') return;
    if (e.fase !== 'fim' && (!cas?.online || cas.rodada !== e.rodada)) comecarRodada(e);
    if (!cas?.online || cas.rodada !== e.rodada) return;
    if (typeof msg.t === 'number' && e.fase !== 'fim') cas.t = msg.t;
    // achados e salvos, na ordem
    e.achados.forEach((j, k) => {
      const g = cas.gente.find(x => x.id === j);
      if (!g || g.achado) return;
      g.achado = true; g.esconde = null; g.ordem = k + 1; cas.achados = Math.max(cas.achados, k + 1);
      if (g.eu) casAviso(`Você foi achado${k === 0 ? ' primeiro' : ''}! 👁 Agora é só assistir a rodada.`);
      else if (cas.procura) casAviso(`Você achou ${g.nome}! Faltam ${casVivos().length}.`);
      else casAviso(`${g.nome} foi achado(a).${cas.voce.achado ? '' : ' Você ainda está escondido!'}`);
    });
    e.salvos.forEach(j => {
      const g = cas.gente.find(x => x.id === j);
      if (!g || g.salvo) return;
      g.salvo = true; g.esconde = null; cas.salvos++;
      casAviso(g.eu ? 'Você chegou ao pique! 🏆' : `${g.nome} chegou ao pique! Faltam ${casVivos().length}.`);
    });
    cas.confirmar = cas.confirmar && !cas.confirmar.h.achado ? cas.confirmar : null;
    if (e.fase === 'fim' && !cas.fim) terminar(e);
  }

  function comecarRodada(e) {
    casParar();
    const souProc = e.procurador === c.eu, idx = j => e.jogadores.indexOf(j);
    const aparencia = j => { const reg = c.looks?.[j]; return reg ? { cor: PERSO.hex(reg.c), sprite: PERSO.doRegistro(reg) } : { cor: '#888', sprite: PERSO.aleatorio(j, j % PERSO_CORES.length) }; };
    const nova = (j, extra = {}) => ({ id: j, nome: j === c.eu ? 'Você' : nomeDe(j), ...aparencia(j), papel: j === e.procurador ? 'procurador' : 'escondido',
      x: 4 + 2.5 * idx(j), y: CAS_CHAO, vy: 0, noChao: true, face: 1, comodo: 'sala', esconde: null, salvo: false, achado: false, visto: 0, ordem: 0,
      visivel: true, alvoX: 0, alvoY: 0, alvoC: 'sala', ...extra });
    const voce = nova(c.eu, { eu: true });
    const outros = e.jogadores.filter(j => j !== c.eu).map(j => nova(j));
    cas = { online: true, rodada: e.rodada, voce, gente: [voce, ...outros], procura: souProc, fase: 'esconder', t: Math.max(0, (e.jogoDesde - Date.now()) / 1000), fim: false,
      ultimo: performance.now(), verificando: null, confirmar: null, vazios: {}, achados: 0, salvos: 0, cam: 'sala', envio: { t: 0, x: -1, y: -1, c: '' }, aviso: '' };
    for (const g of outros) { g.alvoX = g.x; g.alvoY = g.y; }
    $('cas-ajustes').classList.add('hidden'); $('cas-jogo').classList.remove('hidden'); $('cas-outra').classList.add('hidden');
    casAviso(souProc ? 'Os outros estão se escondendo! Espere a contagem.' : `Corra e se esconda! ${nomeDe(e.procurador)} vai procurar. Ou chegue ao pique 🏁.`);
    casDesenharComodos();
    cas.raf = requestAnimationFrame(casQuadro);
  }

  function posicoes(msg) {
    if (!cas?.online) return;
    if (msg.fase === 'contagem' || msg.fase === 'jogando') { cas.t = msg.t; mudarFase(msg.fase === 'jogando' ? 'procurar' : 'esconder'); }
    const vistos = new Set();
    for (const p of msg.p ?? []) {
      const g = cas.gente.find(x => x.id === p.j);
      if (!g) continue;
      vistos.add(g.id);
      if (!g.visivel) { g.comodo = p.c; g.x = p.x; g.y = p.y; }   // acabou de aparecer: sem deslizar de longe
      if (g.comodo !== p.c) { g.comodo = p.c; g.x = p.x; g.y = p.y; }
      g.visivel = true; g.alvoX = p.x; g.alvoY = p.y; g.face = p.f; g.esconde = p.h ?? null;
    }
    for (const g of cas.gente) if (!g.eu && !vistos.has(g.id)) g.visivel = false;
  }

  function mudarFase(nova) {
    if (cas.fase === nova || cas.fim) return;
    cas.fase = nova;
    if (nova === 'procurar') casAviso(cas.procura ? 'Pode procurar! Chegue perto de um esconderijo e toque em Olhar.' : 'Lá vem o procurador! Fique escondido ou corra para o pique 🏁.');
  }

  function reenviar() {   // a sala acordou e perdeu as posições: manda de novo onde estou e se estou escondido
    if (!cas?.online) return;
    const v = cas.voce;
    cas.envio.x = -1;
    if (v.esconde) enviar({ tipo: 'cas_esc', id: v.esconde, c: v.comodo, x: v.x });
  }

  function resultadoOlhar({ id, j }) {
    if (!cas?.online || !cas.procura) return;
    const h = j && cas.gente.find(x => x.id === j);
    if (h) { cas.confirmar = { h, ate: 6 }; casAviso(`Tem alguém aqui! Toque em "Achei ${h.nome}!"`); }
    else { cas.vazios[id] = 25; casAviso('Ninguém aqui. Procure em outro lugar.'); }
  }

  function terminar(e) {
    const eu = cas.voce, total = e.jogadores.length - 1, achados = e.achados.length;
    let t;
    if (e.motivo === 'saiu') t = 'Alguém saiu da sala. Rodada encerrada 🏁';
    else if (cas.procura) t = e.motivo === 'todos' && !e.salvos.length ? 'Você achou todos! 🏆' : `Acabou! Você achou ${achados} de ${total}${e.salvos.length ? ` (${e.salvos.length} no pique)` : ''} 🏁`;
    else if (eu.achado) t = 'Você foi achado! 🏁';
    else t = eu.salvo ? 'Você chegou ao pique! 🏆' : 'Você não foi achado! 🏆';
    cas.fim = true; cas.fase = 'fim'; cas.verificando = null; cas.confirmar = null;
    const prox = e.achados[0] ?? null;
    casAviso(prox !== null && e.motivo !== 'saiu' ? `${t} Próximo a procurar: ${prox === c.eu ? 'você' : nomeDe(prox)}.` : t);
    $('cas-outra').textContent = '🔄 Próxima rodada';
    $('cas-outra').classList.remove('hidden');
    $('cas-outra').focus({ preventScroll: true });
  }

  /* ---------- ações ---------- */
  function outra() { if (!enviar({ tipo: 'cas_iniciar' })) avisar('Sem conexão com a sala.'); }
  function comecar() { if (!enviar({ tipo: 'cas_iniciar' })) avisar('Sem conexão com a sala.'); }

  function acao() {   // o que o botão grande faz agora (mesmo desenho do modo local)
    const v = cas.voce;
    if (cas.fim || v.achado || v.salvo || (cas.procura && cas.fase === 'esconder')) return null;
    const porta = casPorta(v), e = casPerto(v);
    const irPorta = porta && { rotulo: `🚪 Ir para ${CAS_COMODOS[porta.para].nome}`, fazer: () => casIrPara(v, porta.para) };
    if (!cas.procura) {
      if (v.esconde) return { rotulo: '🚪 Sair do esconderijo', fazer: () => { v.esconde = null; enviar({ tipo: 'cas_esc', id: null }); casAviso('Você saiu do esconderijo.'); } };
      if (e) return { rotulo: `🙈 Esconder ${casDica(e)}`, fazer: () => { v.esconde = e.id; v.x = e.x; enviar({ tipo: 'cas_esc', id: e.id, c: v.comodo, x: e.x }); casAviso(`Escondido: ${e.nome}. Fique quietinho!`); } };
      return irPorta || null;
    }
    if (cas.confirmar) { const h = cas.confirmar.h; return { rotulo: `✋ Achei ${h.nome}!`, fazer: () => { enviar({ tipo: 'cas_achei', j: h.id, c: v.comodo, x: Math.round(v.x * 100) / 100 }); cas.confirmar = null; } }; }
    if (cas.verificando) return null;
    if (e) return { rotulo: `🔍 Olhar ${casDica(e)}`, fazer: () => { cas.verificando = { e, comodo: v.comodo, t: 0, dur: e.esforco }; casAviso(CAS_AJUSTES.casDicas === 'sim' ? `Olhando ${e.nome.toLowerCase()}…` : 'Olhando…'); } };
    return irPorta || null;
  }

  function enviarPosicao(agora) {
    const v = cas.voce, env = cas.envio;
    if (v.achado || v.salvo || v.esconde || (cas.fase === 'esconder' && cas.procura)) return;
    const mudou = Math.abs(v.x - env.x) > 0.03 || Math.abs(v.y - env.y) > 0.03 || v.comodo !== env.c;
    if (!mudou || agora - env.t < CAS_NET_INTERVALO) return;   // parado: não manda nada
    if (enviar({ tipo: 'cas_pos', c: v.comodo, x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, f: v.face })) Object.assign(env, { t: agora, x: v.x, y: v.y, c: v.comodo });
  }

  function atualizar(dt) {
    const v = cas.voce;
    cas.t = Math.max(0, cas.t - dt);
    if (cas.fase === 'esconder' && cas.t <= 0) mudarFase('procurar');
    const parado = v.esconde || v.achado || v.salvo || cas.verificando || (cas.procura && cas.fase === 'esconder');
    if (!parado) casFisica(v, dt, casEntrada.esq, casEntrada.dir, casEntrada.pulo);
    if (casEntrada.acao) { casEntrada.acao = false; const a = acao(); if (a) a.fazer(); }
    if (cas.verificando) {   // o procurador examina um esconderijo; a sala diz se tem alguém
      const ver = cas.verificando; ver.t += dt;
      if (ver.t >= ver.dur) { cas.verificando = null; enviar({ tipo: 'cas_olhar', c: ver.comodo, id: ver.e.id, x: Math.round(v.x * 100) / 100 }); }
    }
    if (cas.confirmar && (cas.confirmar.ate -= dt) <= 0) cas.confirmar = null;
    for (const k in cas.vazios) if ((cas.vazios[k] -= dt) <= 0) delete cas.vazios[k];
    const k = 1 - Math.exp(-dt * 14);   // suaviza o movimento dos outros entre uma mensagem e outra
    for (const g of cas.gente) {
      if (g.eu || !g.visivel) continue;
      g.x += (g.alvoX - g.x) * k; g.y += (g.alvoY - g.y) * k;
      if (cas.procura && cas.fase === 'procurar' && g.papel === 'escondido' && !g.achado && !g.salvo && !g.esconde && g.comodo === v.comodo) {
        g.visto += dt;   // procurador só precisa ver: depois de ~0,5 s à vista, pede para a sala confirmar
        if (g.visto >= CAS_FISICA.aberto && !g.pedido) { g.pedido = true; enviar({ tipo: 'cas_ver', j: g.id, c: v.comodo, x: Math.round(v.x * 100) / 100 }); setTimeout(() => { g.pedido = false; }, 1500); }
      } else g.visto = Math.max(0, g.visto - dt);
    }
    if (!cas.procura && cas.fase === 'procurar' && !v.esconde && !v.achado && !v.salvo && v.comodo === 'sala' && Math.abs(v.x - CAS_COMODOS.sala.pique.x) < 0.9 && !cas.pedidoPique) {
      cas.pedidoPique = true; enviar({ tipo: 'cas_pique', c: v.comodo, x: Math.round(v.x * 100) / 100 }); setTimeout(() => { if (cas) cas.pedidoPique = false; }, 1500);
    }
    enviarPosicao(performance.now());
  }
  window.casAtualizarOnline = atualizar;

  /* ---------- tela da sala (antes da partida) ---------- */
  function desenharSala() {
    if (!c) return;
    const painel = $('cas-ajustes');
    $('cas-jogo').classList.add('hidden'); painel.classList.remove('hidden');
    if (!c.sala) {
      const campo = el('input', { id: 'cas-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
      painel.replaceChildren(
        el('p', { role: 'status', textContent: c.ocupado ? 'Conectando…' : c.aviso || 'Crie uma sala ou digite o código de quem criou. Dá para jogar de 2 a 4 pessoas.' }),
        botao('✨ Criar sala', () => entrar(''), { disabled: c.ocupado }),
        el('form', { className: 'direcoes dois', onsubmit: e => { e.preventDefault(); if (campo.value.trim()) entrar(campo.value); else campo.focus(); } },
          campo, el('button', { type: 'submit', textContent: '🔗 Entrar', disabled: c.ocupado })),
        botao('⬅ Voltar', sair),
      );
      return;
    }
    const sou = c.eu === c.anfitriao, dois = c.conectados.length >= 2;
    painel.replaceChildren(
      el('p', { className: 'corrida-sala' }, 'Sala ', el('strong', { textContent: c.sala })),
      el('p', { role: 'status', textContent: dois ? `${c.conectados.map(x => x.nome).join(', ')} na sala.` : 'Passe o código para os amigos entrarem. Esperando…' }),
      PERSO.painel({ looks: c.looks, eu: c.eu, conectados: c.conectados, aviso: c.avisoPerso, escolher: (r, k) => enviar(PERSO.mensagem(r, k)), pronto: ok => enviar({ tipo: 'perso_ok', ok }) }),
      escolha(CAS_AJUSTES, 'Dicas nos esconderijos (só no seu aparelho)', 'casDicas', [['nao', '🕵️ Sem dicas'], ['sim', '💡 Com dicas']]),
      ...(sou ? [botao('▶️ Começar', comecar, { disabled: !dois || !PERSO.todosProntos(c) }), ...(PERSO.todosProntos(c) ? [] : [el('p', { textContent: `Esperando ficar pronto: ${PERSO.quemFalta(c).join(', ')}.` })])] : [el('p', { textContent: 'Quem criou a sala começa a partida. A cada rodada, outra pessoa procura.' })]),
      botao('🚪 Sair da sala', sair),
    );
  }

  return { abrir, fechar, sair, aberta, outra, acao };
})();
