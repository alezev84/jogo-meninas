'use strict';
/* Esconde-esconde online (2 a 4 pessoas). Reaproveita o mapa, o desenho e os controles do esconde.js.
   Princípio: cada aparelho anda sozinho (resposta imediata, sem esperar a internet) e manda só posição e direção ~9x por segundo.
   A sala (src/worker.js) confere o movimento, decide quem viu quem e devolve a cada um só o que ele pode enxergar. */

const EsdOnline = (() => {
  let c = null;   // sala aberta neste aparelho (null = fechada)
  const CORES = { 1: '#e5484d', 2: '#0091ff', 3: '#f2a900', 4: '#2fa84f', 101: '#9b59d0', 102: '#e87ea1' };
  const INTERVALO_ENVIO = 160, BATIDA = 900;   // ms: manda se mudou; senão só um sinal de vida

  const botao = (textContent, onclick, extra = {}) => el('button', { type: 'button', textContent, onclick, ...extra });
  const nomeDe = j => c.estado?.bots?.[j] || c.conectados.find(x => x.jogador === j)?.nome || `Jogador ${j}`;

  function abrir() {
    fechar();
    c = { looks: {}, enviouPerso: false, avisoPerso: '', sala: '', eu: 0, anfitriao: 1, conectados: [], estado: null, aviso: '', ocupado: false, rodadaPronta: 0, pendente: null };
    desenharSala();
  }

  function fechar() {
    if (!c) return;
    const conectada = c.sala || c.ocupado;
    c = null;
    if (conectada) RedeJogos.desconectar();
    if (esd?.online) esdParar();
    $('esd-outra').textContent = '🔄 Jogar de novo';
  }

  function sair() { fechar(); esdAjustesTela(); }
  const aberta = () => Boolean(c);

  function falhar(texto) {
    Object.assign(c, { sala: '', estado: null, ocupado: false, aviso: texto });
    if (esd?.online) esdParar();
    $('esd-jogo').classList.add('hidden'); $('esd-ajustes').classList.remove('hidden');
    desenharSala();
  }

  async function entrar(codigo) {
    const sessao = c;
    const limpo = String(codigo || '').trim().toUpperCase();
    if (limpo && !/^[A-Z0-9]{4,8}$/.test(limpo)) return falhar('O código tem 4 letras ou números.');
    c.ocupado = true; c.aviso = ''; desenharSala();
    try {
      const sala = limpo || (await RedeJogos.criarSala({ jogo: 'esconde', maxJogadores: 4 })).codigo;
      if (sessao !== c) return;
      const p = Dados.perfis();
      await RedeJogos.conectar(sala, {
        onMensagem: msg => { if (sessao === c) receber(sala, msg); },
        onFechar: ev => { if (sessao === c && c.sala) { c.sala = ''; falhar(ev?.aviso ?? 'A conexão caiu. Entre de novo com o código.'); } },
      }, { jogo: 'esconde', maxJogadores: 4, nome: p.lista.find(x => x.id === p.ativo)?.apelido ?? '' });
    } catch (erro) {
      console.error(erro);
      if (sessao === c) falhar(erro.aviso ?? 'Não deu para conectar. Confira a internet e o código.');
    }
  }

  /* ---------- mensagens da sala ---------- */
  function receber(sala, msg) {
    if (msg.tipo === 'erro') return avisar(msg.mensagem);
    if (msg.tipo === 'perso_nao') { c.avisoPerso = 'Essa cor acabou de ser escolhida por outra pessoa. Escolha outra.'; c.enviouPerso = false; return esd?.online ? undefined : desenharSala(); }
    if (msg.tipo === 'esd_inicio') return comecarRodada(msg);
    if (msg.tipo === 'esd') return atualizarPosicoes(msg);
    if (msg.tipo !== 'boas_vindas' && msg.tipo !== 'estado') return;
    if (msg.jogo !== 'esconde') { RedeJogos.desconectar(); return falhar('Esse código é de outro jogo.'); }
    if (msg.tipo === 'boas_vindas') c.eu = msg.jogador;
    Object.assign(c, { sala, ocupado: false, aviso: '', anfitriao: msg.anfitriao, conectados: msg.jogadoresConectados ?? [], estado: msg.estado, looks: msg.looks ?? {} });
    if (c.looks[c.eu]) c.avisoPerso = '';
    else if (!c.enviouPerso && msg.estado?.fase !== 'contagem' && msg.estado?.fase !== 'jogando') {   // primeira vez na sala: já entra com uma roupa e a primeira cor livre
      c.enviouPerso = true; RedeJogos.enviar(PERSO.mensagem(0, PERSO.corLivre(c.looks, c.eu, c.conectados)));
    }
    if (msg.tipo === 'estado') sincronizar(msg);
    if (!esd?.online) desenharSala();
  }

  // estado da sala mudou (início, alguém foi achado, fim)
  function sincronizar(msg) {
    const e = c.estado;
    if (!e?.rodada) return;
    if (c.pendente?.rodada === e.rodada && esd?.rodada !== e.rodada) comecarRodada(c.pendente);   // o ponto de partida chegou antes
    if (!esd?.online || esd.rodada !== e.rodada) return;
    if (typeof msg.t === 'number' && e.fase !== 'fim') esd.t = msg.t;
    // achados, na ordem
    e.achados.forEach((j, k) => {
      const g = esd.gente.find(x => x.id === j);
      if (!g || g.achado) return;
      g.achado = true; g.ordem = k + 1; esd.ordem = Math.max(esd.ordem ?? 0, k + 1);
      if (g.eu) esdAviso(`Você foi achado${k === 0 ? ' primeiro' : ''}! 👁 Agora é só assistir a rodada.`);
      else if (esd.procura) esdAviso(`Você achou ${g.nome}! Faltam ${esd.gente.filter(x => x.papel === 'escondido' && !x.achado).length}.`);
      else esdAviso(`${g.nome} foi achado(a).${esd.voce.achado ? '' : ' Você ainda está escondido!'}`);
    });
    if (e.fase === 'fim' && !esd.fim) terminar(e);
  }

  function comecarRodada({ rodada, x, y, ang }) {
    const e = c.estado;
    if (!e || e.rodada !== rodada) { c.pendente = { rodada, x, y, ang }; return; }   // espera o estado chegar
    c.pendente = null;
    if (esd?.online && esd.rodada === rodada) return;
    esdParar();
    const mapa = ESD.criarMapa(e.mapa), souProc = e.procurador === c.eu;
    const usadas = new Set(e.jogadores.filter(j => c.looks?.[j]).map(j => c.looks[j].c)), livres = [...PERSO_CORES.keys()].filter(k => !usadas.has(k));
    const aparencia = j => {   // pessoas: o que escolheram na sala; robôs: aparência sorteada e a próxima cor livre
      const reg = c.looks?.[j];
      if (reg) return { cor: PERSO.hex(reg.c), sprite: PERSO.doRegistro(reg) };
      const k = livres.shift() ?? 0;
      return { cor: PERSO.hex(k), sprite: PERSO.aleatorio(j, k) };
    };
    const nova = (j, extra = {}) => ({ id: j, nome: j === c.eu ? 'Você' : nomeDe(j), ...aparencia(j), papel: j === e.procurador ? 'procurador' : 'escondido',
      achado: false, visto: 0, visivel: false, x: 0, y: 0, ang: 0, alvoX: 0, alvoY: 0, alvoAng: 0, ...extra });
    const voce = nova(c.eu, { x, y, ang, eu: true, visivel: true });
    const outros = e.jogadores.filter(j => j !== c.eu).map(j => nova(j));
    esd = { online: true, rodada, captura: e.captura, mapa, procura: souProc, gente: [voce, ...outros], voce, fase: 'contagem', t: Math.max(0, (e.jogoDesde - Date.now()) / 1000),
      total: e.jogadores.filter(j => j !== e.procurador && j !== c.eu).length, fim: false, aviso: '', ultimo: performance.now(), envio: { t: 0, x: -1, y: -1, ang: -9 } };
    $('esd-ajustes').classList.add('hidden'); $('esd-jogo').classList.remove('hidden'); $('esd-outra').classList.add('hidden');
    esdAviso(souProc ? 'Os outros estão se escondendo! Espere a contagem.' : `Corra e se esconda! ${nomeDe(e.procurador)} vai procurar.`);
    cancelAnimationFrame(esd.raf); esd.raf = requestAnimationFrame(quadro);
  }

  function atualizarPosicoes(msg) {
    if (!esd?.online) return;
    if (msg.fase === 'contagem' || msg.fase === 'jogando') { esd.t = msg.t; mudarFase(msg.fase === 'jogando' ? 'jogo' : 'contagem'); }
    esd.voce.v = msg.meuv ?? 0;
    for (const p of msg.p ?? []) {
      const g = esd.gente.find(x => x.id === p.j);
      if (!g) continue;
      if (p.x === undefined) { g.visivel = false; g.v = 0; continue; }
      g.v = p.v ?? 0;
      if (!g.visivel) { g.x = p.x; g.y = p.y; g.ang = p.a; }   // acabou de aparecer: sem deslizar de longe
      g.visivel = true; g.alvoX = p.x; g.alvoY = p.y; g.alvoAng = p.a;
    }
  }

  function mudarFase(nova) {
    if (esd.fase === nova || esd.fim) return;
    esd.fase = nova;
    if (nova === 'jogo') esdAviso(esd.procura ? 'Pode procurar! Gire a visão com o analógico direito.' : 'Lá vem o procurador! Fique escondido.');
  }

  function terminar(e) {
    const eu = esd.voce, achados = e.achados.length, escondidos = e.jogadores.length - 1;
    let texto;
    if (e.motivo === 'saiu') texto = 'Alguém saiu da sala. Rodada encerrada 🏁';
    else if (e.vencedor === 'procurador') texto = esd.procura ? `Você achou todos! 🏆 Faltavam ${Math.max(0, Math.round(esd.t))} s.` : `${nomeDe(e.procurador)} achou todo mundo 🏁`;
    else texto = esd.procura ? `Acabou o tempo! Você achou ${achados} de ${escondidos} 🏁` : eu.achado ? `Acabou o tempo! Os escondidos venceram 🏁 (você foi achado em ${eu.ordem}º)` : 'Você não foi achado! 🏆';
    esd.fim = true; esd.fase = 'fim';
    esdAviso(texto);
    const prox = e.achados[0] ?? null;
    if (prox !== null) esdAviso(`${texto} Próximo a procurar: ${prox === c.eu ? 'você' : nomeDe(prox)}.`);
    $('esd-outra').textContent = '🔄 Próxima rodada';
    $('esd-outra').classList.remove('hidden');
    $('esd-outra').focus({ preventScroll: true });
  }

  /* ---------- ações ---------- */
  function outra() { if (!RedeJogos.enviar({ tipo: 'esd_iniciar' })) avisar('Sem conexão com a sala.'); }
  function pegar(g) { if (!RedeJogos.enviar({ tipo: 'esd_pegar', j: g.id })) esdAviso('Sem conexão: não deu para pegar.'); }
  function comecar() { if (!RedeJogos.enviar({ tipo: 'esd_iniciar', captura: ESD_AJUSTES.esdCaptura, tam: ESD_AJUSTES.esdTam, dens: ESD_AJUSTES.esdDens, nbots: Number(ESD_AJUSTES.esdBots) })) avisar('Sem conexão com a sala.'); }

  /* ---------- laço do jogo (o aparelho manda em si mesmo) ---------- */
  function quadro(agora) {
    if (!esd?.online) return;
    const dt = Math.min(0.05, (agora - esd.ultimo) / 1000); esd.ultimo = agora;
    if (!esd.fim) {
      esd.t = Math.max(0, esd.t - dt);
      if (esd.fase === 'contagem' && esd.t <= 0) mudarFase('jogo');
      if (!esd.voce.achado) esdAtualizarJogador(dt);
      enviarPosicao(agora);
    }
    const k = 1 - Math.exp(-dt * 14);   // suaviza o movimento dos outros entre uma mensagem e outra
    for (const g of esd.gente) {
      if (g.eu || !g.visivel) continue;
      g.x += (g.alvoX - g.x) * k; g.y += (g.alvoY - g.y) * k;
      g.ang += ESD.difAngulo(g.alvoAng, g.ang) * k;
    }
    esdDesenhar();
    esdHud();
    esd.raf = requestAnimationFrame(quadro);
  }

  function enviarPosicao(agora) {
    const v = esd.voce, env = esd.envio;
    if (v.achado || (esd.fase === 'contagem' && esd.procura)) return;
    const mudou = Math.abs(v.x - env.x) > 0.02 || Math.abs(v.y - env.y) > 0.02 || Math.abs(ESD.difAngulo(v.ang, env.ang)) > 0.05;
    if (agora - env.t < (mudou ? INTERVALO_ENVIO : BATIDA)) return;
    if (RedeJogos.enviar({ tipo: 'esd_pos', x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, ang: Math.round(v.ang * 100) / 100 })) Object.assign(env, { t: agora, x: v.x, y: v.y, ang: v.ang });
  }

  /* ---------- tela da sala (antes da partida) ---------- */
  function desenharSala() {
    if (!c) return;
    const painel = $('esd-ajustes');
    $('esd-jogo').classList.add('hidden'); painel.classList.remove('hidden');
    if (!c.sala) {
      const campo = el('input', { id: 'esd-codigo', maxLength: 8, autocomplete: 'off', ariaLabel: 'Código da sala', placeholder: 'CÓDIGO' });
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
      PERSO.painel({ looks: c.looks, eu: c.eu, conectados: c.conectados, aviso: c.avisoPerso, escolher: (r, k) => RedeJogos.enviar(PERSO.mensagem(r, k)), pronto: ok => RedeJogos.enviar({ tipo: 'perso_ok', ok }) }),
      ...(sou ? [escolha(ESD_AJUSTES, 'Pegar quem você vê', 'esdCaptura', [['ver', 'Só de ver'], ['toque', 'Tocando nele']]), ...esdOpcoesMapa(),
        escolha(ESD_AJUSTES, 'Robôs jogando junto', 'esdBots', [['0', 'Nenhum'], ['1', '1 robô'], ['2', '2 robôs']]),
        botao('▶️ Começar', comecar, { disabled: !PERSO.todosProntos(c) }), ...(PERSO.todosProntos(c) ? [] : [el('p', { textContent: `Esperando ficar pronto: ${PERSO.quemFalta(c).join(', ')}.` })])]
        : [el('p', { textContent: 'Quem criou a sala começa a partida. A cada rodada, outra pessoa procura.' })]),
      botao('🚪 Sair da sala', sair),
    );
  }

  return { abrir, fechar, sair, aberta, outra, pegar };
})();
