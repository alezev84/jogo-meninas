'use strict';
/* Arena (teste): tela, controles e desenho. As contas ficam em regras-arena.js. */
(() => {
  const R = RegrasArena, E = RegrasEsconde;
  const CHAVE = 'arena.v1', CASAS_VISIVEIS = 11, NOME_PADRAO = 'Vila do Carvalho';
  const tela = $('arn-tela');
  const ctx = tela.getContext('2d');
  const teclas = new Set(), analogico = { x: 0, y: 0 };
  let s = null, save = null, sprite = null, efeitos = [], raf = 0, ultimo = 0, camera = null, apagarArmado = false, naAventura = false, vendaArmada = '', modoLoja = 'comprar', rugido = null, proximoRugido = 0;

  /* ---------- personagem salvo (por perfil) ---------- */
  const limparNome = v => (typeof v === 'string' && v.replace(/\s+/g, ' ').trim().slice(0, 24)) || NOME_PADRAO;
  function carregar() {   // sempre validado
    const d = Dados.ler(CHAVE) ?? {};
    const n = (v, min) => (Number.isFinite(v) && v >= min ? Math.floor(v) : min);
    return { recorde: n(d.fase, 0), ajuda: d.ajuda === true, som: d.som !== false, fase: n(d.jogo?.fase, 1), progresso: R.validar(d.jogo), vila: limparNome(d.vila) };
  }
  function salvar() {
    const ok = Dados.gravar(CHAVE, { fase: save.recorde, ajuda: save.ajuda, som: save.som, vila: save.vila, jogo: { fase: save.fase, ...save.progresso } });
    if (!ok) avisar('Atenção: não consegui salvar neste aparelho.');
  }
  // XP, SP e itens ficam salvos mesmo se o cavaleiro cair ou sair no meio
  function guardar() {
    if (!s) return;
    save.progresso = R.progressoDe(s);
    salvar();
  }
  const novoPersonagem = () => ({ recorde: save.recorde, ajuda: save.ajuda, som: save.som, vila: save.vila, fase: 1, progresso: { ...R.PROGRESSO } });

  /* ---------- sons: criados na hora pelo navegador, sem arquivos ---------- */
  const SONS = {   // [onda, frequência inicial, final, duração, volume]
    golpe: ['square', 220, 90, 0.08, 0.05], apanhou: ['sawtooth', 140, 60, 0.15, 0.07], ouro: ['sine', 1200, 1800, 0.12, 0.06],
    curou: ['sine', 500, 900, 0.25, 0.06], nivel: ['triangle', 440, 1320, 0.5, 0.1], rugido: ['sawtooth', 110, 45, 0.6, 0.07],
  };
  let audio = null;
  function tocar(nome) {
    if (!save?.som) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume();
      const [onda, de, ate, dura, volume] = SONS[nome], agora = audio.currentTime;
      const fonte = audio.createOscillator(), ganho = audio.createGain();
      fonte.type = onda;
      fonte.frequency.setValueAtTime(de, agora);
      fonte.frequency.exponentialRampToValueAtTime(ate, agora + dura);
      ganho.gain.setValueAtTime(volume, agora);
      ganho.gain.exponentialRampToValueAtTime(0.001, agora + dura);
      fonte.connect(ganho).connect(audio.destination);
      fonte.start(agora);
      fonte.stop(agora + dura);
    } catch (erro) {
      console.warn('Arena: sem som', erro);   // o jogo segue mudo
      save.som = false;
    }
  }
  const SOM_DO_EVENTO = { acertou: 'golpe', apanhou: 'apanhou', ouro: 'ouro', curou: 'curou', nivel: 'nivel' };
  const tocarEventos = eventos => new Set(eventos.map(e => SOM_DO_EVENTO[e.tipo]).filter(Boolean)).forEach(tocar);
  function mostrarSom() {
    document.querySelectorAll('.arn-som').forEach(b => {
      b.textContent = `${save.som ? '🔊' : '🔇'} Som: ${save.som ? 'ligado' : 'desligado'}`;
      b.setAttribute('aria-pressed', String(save.som));
    });
  }

  /* ---------- mochila: aberta no acampamento ou no meio da fase (o jogo pausa) ---------- */
  const SVG = 'http://www.w3.org/2000/svg';
  function icone(item) {
    const svg = document.createElementNS(SVG, 'svg'), caminho = document.createElementNS(SVG, 'path');
    svg.setAttribute('viewBox', '0 0 512 512');
    svg.setAttribute('aria-hidden', 'true');
    caminho.setAttribute('d', IconesArena[item.tipo]);
    caminho.setAttribute('fill', item.cor);
    svg.append(caminho);
    return svg;
  }
  function listarItens() {
    const p = s ? s.heroi : save.progresso;
    const ordem = Object.keys(R.ITENS);
    const quantos = p.itens.reduce((conta, id) => conta.set(id, (conta.get(id) ?? 0) + 1), new Map());
    const itens = [...new Set(p.itens)].map(R.lerItem).sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo) || b.n - a.n);
    $('arn-itens').replaceChildren(...itens.map(item => {
      const usando = p[item.lugar] === item.id, fixo = usando && item.lugar === 'arma';
      const bloqueado = !usando && item.nivel > R.nivelDe(p.xp);
      const botao = el('button', { type: 'button', disabled: fixo || bloqueado, textContent: fixo ? 'Em uso' : usando ? 'Tirar' : bloqueado ? `Nível ${item.nivel}` : 'Usar' });
      botao.dataset.item = item.id;
      botao.setAttribute('aria-label', bloqueado ? `${item.nome}: precisa do nível ${item.nivel}` : `${botao.textContent}: ${item.nome}`);
      return el('li', { className: usando ? 'arn-usando' : '' }, icone(item),
        el('div', {}, el('strong', { textContent: quantos.get(item.id) > 1 ? `${item.nome} ×${quantos.get(item.id)}` : item.nome }), el('small', { textContent: item.efeito })), botao);
    }));
  }
  function abrirMochila() {
    teclas.clear();
    analogico.x = analogico.y = 0;
    listarItens();
    $('arn-mochila').showModal();
  }
  function trocarItem(id) {
    const p = s ? s.heroi : save.progresso, novo = R.equipar(p, id);
    if (!novo) return;
    if (s) {
      Object.assign(p, { arma: novo.arma, escudo: novo.escudo, armadura: novo.armadura });
      p.hp = Math.min(p.hp, R.maximos(p).hp);
      guardar();
      placar();
    } else {
      save.progresso = novo;
      salvar();
    }
    listarItens();
    const botao = $('arn-itens').querySelector(`[data-item="${id}"]`);
    (botao.disabled ? $('arn-mochila').querySelector('form button') : botao).focus();
  }

  /* ---------- tela cheia: a classe faz o leiaute; o navegador esconde as barras dele quando deixa (iPhone não deixa) ---------- */
  const emTelaCheia = () => $('jogo-arena').classList.contains('arn-cheia');
  async function telaCheia(ligar) {
    if (ligar === emTelaCheia()) return;
    $('jogo-arena').classList.toggle('arn-cheia', ligar);
    $('jogo-arena').classList.remove('arn-com-menu');
    escrever('arn-cheia', ligar ? '✖ Sair da tela cheia' : '⛶ Tela cheia');
    $('arn-menu-abrir').setAttribute('aria-expanded', 'false');
    try {
      if (ligar) {
        await document.documentElement.requestFullscreen?.();
        await screen.orientation?.lock?.('landscape');
      } else if (document.fullscreenElement) await document.exitFullscreen();
    } catch (erro) {
      console.info('Arena: o navegador não deixou usar tudo da tela cheia', erro);   // o leiaute cheio continua valendo
    }
  }
  function mostrar(qual) {
    if (qual !== 'jogo') telaCheia(false);
    for (const nome of ['inicio', 'jogo', 'melhorias']) $(`arn-${nome}`).classList.toggle('hidden', nome !== qual);
  }

  function telaInicio() {
    apagarArmado = false;
    naAventura = false;
    const p = save.progresso, tem = save.fase > 1 || p.xp > 0 || p.sp > 0 || p.ouro > 0;
    escrever('arn-inicio-texto', tem ? `Seu cavaleiro está no nível ${R.nivelDe(p.xp)}. 💰 ${p.ouro} de ouro.` : 'Crie seu cavaleiro! Comece pela vila.');
    escrever('arn-novo', '🗑️ Novo personagem');
    $('arn-novo').classList.toggle('hidden', !tem);
    mostrarSeta();
    mostrarSom();
    nomearBotoes();
    mostrar('inicio');
  }
  function nomearBotoes() {
    escrever('arn-vila-inicio', `🛖 ${save.vila}`);
  }

  // Seta de ajuda: opcional, fica salva no perfil
  function mostrarSeta() {
    document.querySelectorAll('.arn-seta').forEach(b => {
      b.textContent = `🧭 Seta de ajuda: ${save.ajuda ? 'ligada' : 'desligada'}`;
      b.setAttribute('aria-pressed', String(save.ajuda));
    });
  }

  /* ---------- pergaminho (o jogo pausa enquanto ele está aberto) ---------- */
  function abrirPergaminho(titulo, texto) {
    const d = $('arn-pergaminho');
    $('arn-per-titulo').textContent = titulo;
    $('arn-per-texto').textContent = texto;
    teclas.clear();
    analogico.x = analogico.y = 0;
    if (!d.open) d.showModal();
  }

  /* ---------- conversa com quem mora na vila: as falas e opções ficam nas regras ---------- */
  function conversar(id) {
    const npc = R.NPCS[id];
    escrever('arn-npc-nome', `${npc.nome}, ${npc.cargo}`);
    escrever('arn-npc-fala', id === 'admin' ? `Bem-vindo à ${save.vila}! Sobre o que quer saber?` : npc.fala);
    $('arn-nome-form').classList.add('hidden');
    $('arn-npc-opcoes').replaceChildren(...npc.opcoes.map((o, k) => {
      const botao = el('button', { type: 'button', textContent: o.rotulo });
      botao.dataset.npc = id;
      botao.dataset.opcao = k;
      return botao;
    }));
    teclas.clear();
    analogico.x = analogico.y = 0;
    $('arn-npc').showModal();
  }
  // A conversa sobre a missão troca as opções por uma só ação: aceitar ou receber
  function falarDaMissao(agradecimento = '') {
    const h = s.heroi, m = R.missaoAtual(h), premio = `${m.ouro} de ouro e ${m.xp} XP${m.premioItem ? ', mais um equipamento' : ''}`;
    const acao = !h.missaoAtiva ? ['aceitar', '✅ Aceitar missão'] : R.missaoCumprida(h) ? ['receber', '🎁 Receber prêmio'] : null;
    escrever('arn-npc-fala', agradecimento + (!h.missaoAtiva ? `${m.pedido} Derrote ${m.n} × ${m.nome}. Pago ${premio}.`
      : acao ? `Você conseguiu! Aqui está o combinado: ${premio}.` : `Ainda faltam ${m.n - h.missaoFeitos} × ${m.nome}. Vale ${premio}.`));
    const botoes = [];
    if (acao) {
      const botao = el('button', { type: 'button', textContent: acao[1] });
      botao.dataset.missao = acao[0];
      botoes.push(botao);
    }
    $('arn-npc-opcoes').replaceChildren(...botoes);
    (botoes[0] ?? $('arn-npc').querySelector('form[method=dialog] button')).focus();
  }
  function agirNaMissao(acao) {
    if (acao === 'aceitar') {
      R.aceitarMissao(s);
      falarDaMissao('Combinado! ');
    } else {
      const eventos = R.receberMissao(s);
      const ganhos = eventos.filter(e => e.tipo === 'quest').map(e => e.texto).join(' ');
      reagir(eventos);
      falarDaMissao(`Muito obrigada! ${ganhos ? `${ganhos} ` : ''}Tenho outro pedido. `);
    }
    guardar();
    placar();
  }

  /* ---------- loja do mercador (o jogo pausa enquanto ela está aberta) ---------- */
  function linhaDaLoja(desenho, nome, detalhe, texto, dados, desligado) {
    const botao = el('button', { type: 'button', textContent: texto, disabled: desligado });
    Object.assign(botao.dataset, dados);
    botao.setAttribute('aria-label', `${texto}: ${nome}`);
    return el('li', {}, desenho, el('div', {}, el('strong', { textContent: nome }), el('small', { textContent: detalhe })), botao);
  }
  function listarLoja() {
    const p = s.heroi;
    escrever('arn-loja-titulo', modoLoja === 'comprar' ? '🧪 Comprar poções' : '💰 Vender itens');
    escrever('arn-loja-ouro', `Você tem ${p.ouro} de ouro.`);
    const linhas = modoLoja === 'comprar'
      ? Object.entries(R.POCOES).map(([tipo, po]) => linhaDaLoja(el('span', { textContent: po.icone, ariaHidden: 'true' }), po.nome,
        `${po.efeito} · você tem ${p[po.campo]} de ${R.MAX_POCOES}`, `${po.preco} ouro`, { pocao: tipo }, !R.comprar(p, tipo)))
      : [...new Set(p.itens)].filter(id => R.sobrando(p, id) > 0).map(id => {
        const item = R.lerItem(id);
        return linhaDaLoja(icone(item), item.nome, `${item.efeito} · pode vender ${R.sobrando(p, id)}`,
          vendaArmada === id ? 'Vender mesmo?' : `+${R.precoDeVenda(id)} ouro`, { venda: id }, false);
      });
    $('arn-loja-itens').replaceChildren(...linhas);
    $('arn-loja-vazio').classList.toggle('hidden', linhas.length > 0);
  }
  function abrirLoja(modo) {
    modoLoja = modo;
    vendaArmada = '';
    listarLoja();
    $('arn-loja').showModal();
  }
  function negociar({ pocao, venda }) {
    // o último exemplar de um item pede um segundo toque
    if (venda && vendaArmada !== venda && !s.heroi.itens.includes(venda, s.heroi.itens.indexOf(venda) + 1)) vendaArmada = venda;
    else {
      const novo = pocao ? R.comprar(s.heroi, pocao) : R.vender(s.heroi, venda);
      if (!novo) return;
      const { ouro, pocaoVida, pocaoMana, itens } = novo;
      Object.assign(s.heroi, { ouro, pocaoVida, pocaoMana, itens });
      vendaArmada = '';
      guardar();
      placar();
    }
    listarLoja();
    const botao = $('arn-loja-itens').querySelector(pocao ? `[data-pocao="${pocao}"]` : `[data-venda="${venda}"]`);
    (botao && !botao.disabled ? botao : $('arn-loja').querySelector('form button')).focus();
  }

  function telaMelhorias() {
    if (s) naAventura = s.modo === 'fase';   // só quem veio da Aventura segue direto para ela
    parar();
    $('arn-ir').classList.toggle('hidden', !naAventura);
    const p = save.progresso, nivel = R.nivelDe(p.xp);
    escrever('arn-sp', `Você tem ${p.sp} SP. Cada melhoria vai até o seu nível (${nivel}); depois do 10º ponto, fica mais cara.`);
    $('arn-lista').replaceChildren(...Object.entries(R.ATRIBUTOS).map(([id, a]) => {
      const cheio = R.noTeto(p, id);
      const botao = el('button', { type: 'button', disabled: !R.melhorar(p, id), textContent: cheio ? 'Máximo' : `+ ${R.custo(p[id])} SP` });
      botao.dataset.atributo = id;
      botao.setAttribute('aria-label', cheio ? `${a.nome} no máximo` : `Melhorar ${a.nome} por ${R.custo(p[id])} SP`);
      return el('li', {}, el('div', {}, el('strong', { textContent: `${a.icone} ${a.nome} · Nv.${p[id]}` }), el('small', { textContent: id === 'esquiva' ? `${a.efeito} (hoje: ${(100 * R.chanceEsquiva(p)).toFixed(1).replace('.', ',')}%)` : a.efeito })), botao);
    }));
    escrever('arn-ir', `🗺️ Continuar a Aventura: fase ${save.fase}`);
    mostrar('melhorias');
  }

  /* ---------- tela ---------- */
  // Só mexe no DOM quando o texto muda (o modal observa mudanças nesta tela)
  const escrever = (id, texto) => { const e = $(id); if (e.textContent !== texto) e.textContent = texto; };
  const avisar = texto => escrever('arn-resultado', texto);

  function placar() {
    const h = s.heroi, max = R.maximos(h);
    escrever('arn-fase', s.modo === 'fase' ? `Fase ${s.fase} · ${s.andares[s.andar].nome}` : s.modo === 'vila' ? save.vila : s.andares[s.andar].nome);
    const q = s.quest, nivel = R.nivelDe(h.xp);
    const meta = s.modo === 'vila' ? (s.seguro ? '🛖 Vila (segura)' : '⚔️ Campo de caça')
      : s.modo === 'salao' ? 'Escolha um portal'
      : s.modo === 'mina' ? `⛏️ Bichos: ${s.monstros.length} · XP ${Math.round(100 * R.fatorXp(nivel, R.CACADAS[s.cacada].andares[s.andar].nivel))}%`
      : s.chefe ? (s.modo === 'circuito' ? `Bichos: ${s.monstros.length}` : '👑 Derrote o chefe')
      : q ? `🕯️ ${q.altares.filter(a => a.cheio).length}/3${q.mochila ? ` (+${q.mochila} na mochila)` : ''}${q.chave ? ' 🔑' : ''}`
      : `Chefe: ${s.abates}/${s.meta}`;
    escrever('arn-resto', `${meta} · SP ${h.sp} · 💰 ${h.ouro}`);
    const m = h.missaoAtiva ? R.missaoAtual(h) : null;
    $('arn-missao').classList.toggle('hidden', !m);
    if (m) escrever('arn-missao', R.missaoCumprida(h) ? '📜 Missão cumprida! Volte à Dona Amora.' : `📜 ${m.nome} ${h.missaoFeitos}/${m.n}`);
    for (const [tipo, po] of Object.entries(R.POCOES)) {
      escrever(`arn-po-${tipo}`, `${po.icone} ${tipo === 'vida' ? 'Vida' : 'Mana'} ×${h[po.campo]}`);
      $(`arn-po-${tipo}`).disabled = Boolean(s.fim) || h[po.campo] < 1;
    }
    escrever('arn-skills', `Nível ${nivel} (XP ${h.xp - R.xpDoNivel(nivel)}/${R.xpDoNivel(nivel + 1) - R.xpDoNivel(nivel)}) · Luta ${R.nivelSkill(h.golpes)} · Defesa ${R.nivelSkill(h.pancadas)}`);
    for (const id of ['hp', 'mp', 'esp']) {
      $(`arn-${id}`).max = max[id];
      $(`arn-${id}`).value = h[id];
      escrever(`arn-${id}-n`, String(Math.floor(h[id])));
    }
    const cargas = Math.floor(h.esp / R.HEROI.esp), cabem = max.esp / R.HEROI.esp;
    if (cabem > 1) escrever('arn-esp-n', `${cargas}/${cabem}`);
    escrever('arn-especial', cabem > 1 ? `💥 Especial ×${cargas}` : '💥 Especial');
    $('arn-especial').disabled = Boolean(s.fim) || h.esp < R.HEROI.esp || h.pausaEspecial > 0;
    $('arn-curar').disabled = Boolean(s.fim) || h.mp < R.HEROI.custoCura;
    $('arn-atacar').disabled = Boolean(s.fim);
    escrever('arn-atacar', h.alvo === null ? '⚔️ Atacar' : '🔁 Trocar alvo');
  }

  // onde = 'fase', 'vila', 'salao' ou a dificuldade de um portal
  function comecar(onde = 'fase', chegada) {
    const deOndeVim = s?.modo;
    guardar();
    try {
      s = onde === 'fase' ? R.criarFase(save.fase, save.progresso)
        : onde === 'vila' ? R.criarVila(save.progresso, chegada ?? (deOndeVim === 'salao' ? 'caverna' : 'inicio'))
        : Object.hasOwn(R.CACADAS, onde) ? R.criarMina(save.progresso, undefined, onde)
        : onde === 'salao' ? R.criarSalao(save.progresso) : R.criarCircuito(onde, save.progresso);
      sprite = PERSO.sprite(PERSO.vestir(PERSO.meuLook(), 3, 4));   // o seu avatar, de azul
    } catch (erro) {
      console.error('Arena:', erro);
      s = null;
      mostrar('inicio');
      escrever('arn-inicio-texto', 'Não deu para montar a arena. Recarregue a página e tente de novo.');
      return;
    }
    efeitos = [];
    teclas.clear();
    mostrar('jogo');
    $('arn-seguir').classList.add('hidden');
    rugido = null;
    proximoRugido = 1.5;
    avisar('');
    $('arn-dica').classList.toggle('hidden', s.modo === 'vila');
    if (s.modo === 'vila') avisar(`${save.vila}: chegue perto das pessoas para conversar.`);
    else if (s.modo === 'mina') abrirPergaminho(R.CACADAS[s.cacada].titulo, R.dica(s));
    else if (s.modo === 'salao') abrirPergaminho('Caverna dos portais', R.dica(s));
    else if (s.modo === 'circuito') abrirPergaminho(`Circuito ${R.DIFICULDADES[s.dif].nome.toLowerCase()}`, R.dica(s));
    else if (s.quest) abrirPergaminho(`Fase ${s.fase}: missão`, 'Algo estranho aconteceu nesta floresta. Há um pergaminho no chão, logo acima de você: passe por cima para ler.');
    else abrirPergaminho(`Fase ${s.fase}: caçada`, R.dica(s));
    placar();
    tela.focus({ preventScroll: true });
    cancelAnimationFrame(raf);
    ultimo = performance.now();
    raf = requestAnimationFrame(quadro);
  }

  function encerrar(premio = '') {
    const venceu = s.fim === 'vitoria', naFase = s.modo === 'fase';
    if (venceu && naFase) save = { ...save, recorde: Math.max(save.recorde, s.fase), fase: s.fase + 1 };
    guardar();
    avisar(venceu ? `🏆 ${naFase ? `Fase ${s.fase} limpa` : `Circuito ${R.DIFICULDADES[s.dif].nome.toLowerCase()} vencido`}! SP: ${s.heroi.sp}. ${premio}`
      : `Você caiu. O que ganhou está salvo. Tente de novo!`);
    escrever('arn-seguir', s.modo === 'vila' || s.modo === 'mina' ? 'Voltar à vila 🛖' : !naFase ? 'Voltar aos portais 🌀' : venceu ? 'Gastar pontos ➡️' : `Tentar a fase ${s.fase} de novo`);
    $('arn-seguir').classList.remove('hidden');
  }

  function reagir(eventos) {
    const portal = eventos.find(e => e.tipo === 'portal');
    if (portal) return comecar(portal.onde, portal.chegada);
    if (eventos.some(e => ['nivel', 'quest', 'andar'].includes(e.tipo))) guardar();
    tocarEventos(eventos);
    for (const e of eventos) {
      if (e.tipo === 'longe') avisar('Chegue mais perto para usar o especial.');
      else if (e.tipo === 'cheio') avisar(`Sua ${e.nome} já está cheia.`);
      else if (e.tipo === 'semMana') avisar('Mana insuficiente para curar.');
      else if (e.tipo === 'semAlvo') avisar('Nenhum monstro à vista.');
      else if (e.tipo === 'quest') avisar(e.texto);
      else if (e.tipo === 'npc') conversar(e.id);
      else if (e.tipo === 'pergaminho') abrirPergaminho(e.titulo, e.texto);
      else if (e.tipo === 'andar') avisar(`Você chegou em: ${e.nome}.${e.nivel ? ` Nível sugerido: ${e.nivel}.` : ''}`);
      else if (e.tipo === 'chefe') avisar(`👑 ${e.nome} apareceu em: ${e.andar}!`);
      else if (e.tipo === 'nivel') avisar(`⭐ Você subiu para o nível ${e.nivel}! Vida e mana cheias.`);
      else if (e.tipo === 'skill') avisar(`${e.nome === 'Espada' ? 'Luta' : e.nome} subiu para ${e.nivel}!`);
      else {
        const [texto, cor] = e.tipo === 'errou' ? ['Errou!', '#9fe8ff'] : e.tipo === 'curou' ? [`+${e.valor}`, '#5cf28a'] : e.tipo === 'ouro' ? [`+${e.valor} 💰`, '#ffdf4a'] : e.tipo === 'apanhou' ? [`-${e.valor}`, '#ff8a8a']
          : [`-${e.valor}${e.critico ? '!' : ''}`, e.critico ? '#ff9f43' : e.especial ? '#ffdf4a' : '#fff'];
        efeitos.push({ x: e.x, y: e.y - (e.tipo === 'ouro' ? 1.1 : 0.5), texto, cor, ate: s.t + 0.6 });
      }
    }
    if ((s.fim === 'vitoria' || s.fim === 'derrota') && $('arn-seguir').classList.contains('hidden')) encerrar(eventos.findLast(e => e.tipo === 'quest')?.texto);
    placar();
  }

  const ACAO = { atacar: R.proximoAlvo, especial: R.especial, curar: R.curar, 'po-vida': s => R.beber(s, 'vida'), 'po-mana': s => R.beber(s, 'mana') };
  const agir = acao => { if (s && !s.fim && !pausado()) reagir(ACAO[acao](s)); };
  const pausado = () => document.hidden || Boolean(document.querySelector('dialog[open]'));

  function entrada() {
    const eixo = (a, b) => (teclas.has(b) ? 1 : 0) - (teclas.has(a) ? 1 : 0);
    const x = eixo('KeyA', 'KeyD') + eixo('ArrowLeft', 'ArrowRight'), y = eixo('KeyW', 'KeyS') + eixo('ArrowUp', 'ArrowDown');
    return x || y ? { x, y } : analogico;
  }

  function quadro(agora) {
    const dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    if (s) {
      const atual = s;
      if (!pausado() && !s.fim) reagir(R.atualizar(s, dt, entrada()));
      if (s !== atual) return;   // entrou num portal: a nova partida já tem o seu próprio ciclo
      desenhar();
      raf = requestAnimationFrame(quadro);
    }
  }

  /* ---------- desenho ---------- */
  const circulo = (x, y, r, cor) => { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const quadrado = (x, y, w, h, cor) => { ctx.fillStyle = cor; ctx.fillRect(x, y, w, h); };

  // Desenhos dos monstros, em "casas" (0,0 = centro do corpo)
  const olhos = (y, sep, r) => [-sep, sep].forEach(x => { circulo(x, y, r, '#fff'); circulo(x, y, r / 2, '#241d31'); });
  const DESENHOS = {
    gosma() {
      ctx.fillStyle = '#7ccf4f'; ctx.beginPath(); ctx.ellipse(0, 0.08, 0.42, 0.32, 0, 0, 7); ctx.fill();
      olhos(0, 0.14, 0.09);
    },
    morcego(t) {
      const asa = Math.sin(t * 12) * 0.14;
      ctx.fillStyle = '#e08a2e';
      for (const l of [-1, 1]) { ctx.beginPath(); ctx.moveTo(l * 0.15, -0.05); ctx.lineTo(l * 0.6, -0.25 + asa); ctx.lineTo(l * 0.45, 0.18 + asa / 2); ctx.closePath(); ctx.fill(); }
      circulo(0, 0, 0.26, '#f0a030');
      olhos(-0.04, 0.1, 0.08);
    },
    ogro() {
      quadrado(-0.34, -0.2, 0.68, 0.56, '#b8434a');
      circulo(0, -0.22, 0.28, '#d9545b');
      quadrado(-0.24, -0.56, 0.08, 0.18, '#f3e6c8'); quadrado(0.16, -0.56, 0.08, 0.18, '#f3e6c8');
      olhos(-0.24, 0.11, 0.07);
      quadrado(-0.12, -0.08, 0.24, 0.05, '#241d31');
    },
  };

  /* Sprites: Tiny Dungeon, de Kenney (CC0). Folha de 12 colunas, 16x16. Enquanto não carrega (ou se falhar), vale o desenho em código */
  const folha = new Image();
  folha.onerror = () => console.warn('Arena: não carregou os sprites; usando os desenhos simples.');
  folha.src = 'img/tiny-dungeon.png';
  const VOADORES = new Set(['morcego', 'fantasma']);
  function figura(tipo, t) {
    if (!folha.complete || !folha.naturalWidth) return (DESENHOS[tipo.desenho] ?? DESENHOS.gosma)(t);
    const sobe = reduzMovimento.matches ? 0 : Math.sin(t * (VOADORES.has(tipo.desenho) ? 6 : 3)) * (VOADORES.has(tipo.desenho) ? 0.09 : 0.02);
    ctx.imageSmoothingEnabled = false;   // pixel art sem borrão
    ctx.drawImage(folha, (tipo.quadro % 12) * 16, Math.floor(tipo.quadro / 12) * 16, 16, 16, -0.55, -0.6 + sobe, 1.1, 1.1);
    ctx.imageSmoothingEnabled = true;
  }

  // Cores de cada andar (os desenhos são os do esconde-esconde; aqui só muda a paleta)
  const TEMAS = {
    floresta: { chao: '#8fbf6a', chao2: '#87b763' },
    outono: { chao: '#d9b26f', chao2: '#d1a966', arvore: '#b5602b', copa: '#d98232', pinheiro: '#8a4a22', pinheiro2: '#a85c2a' },
    noite: { chao: '#5f7f8c', chao2: '#597885', arvore: '#24564c', copa: '#2f7060' },
    caverna: { piso: '#6e5a4b', piso2: '#685446', parede: '#2f2620', interno: true },
    torre: { piso: '#a9adb8', piso2: '#a1a5b0', parede: '#565a68', interno: true },
  };
  function comTema(tema, desenho) {
    const antes = { ...ESD_PALETA };
    Object.assign(ESD_PALETA, TEMAS[tema]);
    try { desenho(); } finally { Object.assign(ESD_PALETA, antes); }
  }

  const reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  const anel = (x, y, r, cor, esp, de = 0, ate = 7) => { ctx.strokeStyle = cor; ctx.lineWidth = esp; ctx.beginPath(); ctx.arc(x, y, r, de, ate); ctx.stroke(); };
  const barra = (x, y, largura, alto, fracao, cor) => { quadrado(x - largura / 2, y, largura, alto, '#000a'); quadrado(x - largura / 2, y, largura * Math.max(0, fracao), alto, cor); };

  function escada(e, nome) {
    quadrado(e.x - 0.48, e.y - 0.48, 0.96, 0.96, '#3a2c22');
    for (let k = 0; k < 4; k++) quadrado(e.x - 0.4 + (e.desce ? k * 0.05 : (3 - k) * 0.05), e.y - 0.4 + k * 0.21, 0.8 - (e.desce ? k * 0.1 : (3 - k) * 0.1), 0.15, ['#e8d9b0', '#c9b78c', '#a89570', '#877456'][e.desce ? k : 3 - k]);
    esdEtiqueta(ctx, e.x, e.y - 0.8, `${e.desce ? '⬇' : '⬆'} ${nome}`);
  }

  function portal(p) {
    const { nome, cor } = p, gira = reduzMovimento.matches ? 0 : s.t * 2;
    circulo(p.x, p.y, 0.62, '#1b1426');
    for (let k = 0; k < 3; k++) anel(p.x, p.y, 0.6 - k * 0.17, cor, 0.09, gira * (k % 2 ? -1 : 1) + k, gira * (k % 2 ? -1 : 1) + k + 4.6);
    esdEtiqueta(ctx, p.x, p.y - 1.1, nome);
  }

  function castical(x, y, aceso) {
    quadrado(x - 0.18, y + 0.16, 0.36, 0.08, '#c99a1e');
    quadrado(x - 0.05, y - 0.14, 0.1, 0.32, '#f2c72e');
    quadrado(x - 0.14, y - 0.18, 0.28, 0.07, '#f2c72e');
    quadrado(x - 0.05, y - 0.36, 0.1, 0.18, '#fff6e0');
    if (aceso) circulo(x, y - 0.44, 0.09 + (reduzMovimento.matches ? 0 : Math.sin(s.t * 9 + x) * 0.015), '#ff9f2e');
  }
  const brilho = (x, y) => circulo(x, y, 0.46 + (reduzMovimento.matches ? 0 : Math.sin(s.t * 4) * 0.05), '#ffe9a866');

  function quest() {
    const q = s.quest;
    if (!q) return;
    if (s.andar === 0) q.altares.forEach(a => {
      quadrado(a.x - 0.38, a.y - 0.1, 0.76, 0.5, '#74777f');
      quadrado(a.x - 0.44, a.y - 0.2, 0.88, 0.16, '#b9bdc6');
      if (a.cheio) castical(a.x, a.y - 0.42, true);
    });
    q.itens.filter(i => i.andar === s.andar).forEach(i => {
      if (i.coisa === 'bau') {
        quadrado(i.x - 0.42, i.y - 0.2, 0.84, 0.56, '#8b5e34');
        quadrado(i.x - 0.42, i.y - (i.pego ? 0.5 : 0.3), 0.84, 0.18, '#a8754a');
        quadrado(i.x - 0.07, i.y - 0.08, 0.14, 0.18, i.pego ? '#241d31' : '#f2c72e');
      } else if (i.coisa === 'pergaminho') {
        const y = i.y + (reduzMovimento.matches ? 0 : Math.sin(s.t * 3) * 0.08);   // flutua
        brilho(i.x, y);
        quadrado(i.x - 0.24, y - 0.28, 0.48, 0.56, '#f3e2b3');
        quadrado(i.x - 0.3, y - 0.34, 0.6, 0.1, '#c9a86a'); quadrado(i.x - 0.3, y + 0.24, 0.6, 0.1, '#c9a86a');
        quadrado(i.x - 0.15, y - 0.14, 0.3, 0.05, '#7a5b32'); quadrado(i.x - 0.15, y, 0.3, 0.05, '#7a5b32');
        circulo(i.x, y + 0.15, 0.07, '#c0392b');
      } else if (!i.pego) {
        brilho(i.x, i.y);
        castical(i.x, i.y, false);
      }
    });
  }

  /* Bicho por perto, mas fora da tela: o barulho aparece na borda, do lado de onde vem (como no Tibia) */
  const BARULHOS = { gosma: 'blub…', morcego: 'iiik!', ogro: 'grrr…', rato: 'squik!', aranha: 'tsss…', fantasma: 'uuuh…', cultista: 'hmmm…' };
  function barulho(camX, camY, T, w, h) {
    const hr = s.heroi, grande = m => R.MONSTROS[m.tipo].tam > 1.4;
    const escondido = m => { const t = E.tetoEm(s.mapa, m.x, m.y); return t && t !== E.tetoEm(s.mapa, hr.x, hr.y); };
    const fora = m => m.x < camX || m.x > camX + w / T || m.y < camY || m.y > camY + h / T || escondido(m);
    if (s.t >= proximoRugido) {
      proximoRugido = s.t + 2.5 + Math.random() * 2;
      const longe = m => Math.hypot(m.x - hr.x, m.y - hr.y);
      const perto = s.monstros.filter(m => fora(m) && longe(m) < (grande(m) ? 18 : 9)).sort((a, b) => grande(b) - grande(a) || longe(a) - longe(b));
      rugido = perto.length ? { monstro: perto[0], ate: s.t + 1.6 } : null;
      if (rugido && grande(rugido.monstro)) tocar('rugido');
    }
    if (!rugido || rugido.ate < s.t || !s.monstros.includes(rugido.monstro)) return;
    const m = rugido.monstro, alto = grande(m);
    ctx.font = `italic 700 ${alto ? 22 : 16}px system-ui, sans-serif`;
    ctx.lineWidth = 4;
    const texto = alto ? 'GROOAR!' : BARULHOS[R.MONSTROS[m.tipo].desenho];
    const margem = ctx.measureText(texto).width / 2 + 10;
    const x = Math.max(margem, Math.min(w - margem, (m.x - camX) * T)), y = Math.max(28, Math.min(h - 16, (m.y - camY) * T));
    ctx.strokeText(texto, x, y);
    ctx.fillStyle = alto ? '#ff8a5c' : '#fff';
    ctx.fillText(texto, x, y);
  }

  /* Ícones desenhados no jogo. "ponta" = para onde a arma aponta no desenho original; "tam" = tamanho na mão, em casas.
     Para trocar por PNG no futuro, basta mudar desenharIcone. */
  const NA_MAO = {
    adaga: { ponta: Math.PI / 4, tam: 0.34 },
    espada: { ponta: -Math.PI / 4, tam: 0.52 },
    longa: { ponta: -Math.PI / 4, tam: 0.68 },
    machadinha: { ponta: -Math.PI / 3, tam: 0.46 },
    machado: { ponta: -Math.PI / 4, tam: 0.6 },
  };
  const caminhos = {};   // Path2D de cada ícone, criado uma vez
  function desenharIcone(item, x, y, tam, giro = 0) {
    const forma = (caminhos[item.tipo] ??= new Path2D(IconesArena[item.tipo]));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(giro);
    ctx.scale(tam / 512, tam / 512);
    ctx.translate(-256, -256);
    ctx.strokeStyle = '#241d31'; ctx.lineWidth = 40; ctx.lineJoin = 'round'; ctx.stroke(forma);
    ctx.fillStyle = item.cor; ctx.fill(forma);
    ctx.restore();
  }

  function lamina(x, y, giro, folga = 0.18) {   // arma apontando para "giro"; folga = distância do cabo até (x, y)
    const item = R.lerItem(s.heroi.arma), { ponta, tam } = NA_MAO[item.tipo], d = folga + tam * 0.45;
    desenharIcone(item, x + Math.cos(giro) * d, y + Math.sin(giro) * d, tam, giro - ponta);
  }

  function escudo(hr) {
    const item = R.lerItem(hr.escudo);
    if (!item) return;
    const x = hr.x + 0.32, y = hr.y + 0.12;
    ctx.beginPath(); ctx.moveTo(x - 0.18, y - 0.18); ctx.lineTo(x + 0.18, y - 0.18); ctx.quadraticCurveTo(x + 0.18, y + 0.14, x, y + 0.26); ctx.quadraticCurveTo(x - 0.18, y + 0.14, x - 0.18, y - 0.18); ctx.closePath();
    ctx.fillStyle = item.cor; ctx.fill();
    ctx.strokeStyle = '#241d31'; ctx.lineWidth = 0.05; ctx.stroke();
  }

  function espada(hr) {
    const golpeando = hr.golpeAte > s.t;
    const dura = hr.golpeEspecial ? R.HEROI.duracaoEspecial : R.HEROI.duracaoGolpe;
    const p = golpeando ? (reduzMovimento.matches ? 1 : 1 - (hr.golpeAte - s.t) / dura) : 0;
    const y = hr.y - 0.05;
    if (!golpeando) return lamina(hr.x - 0.24, hr.y + 0.14, -Math.PI * 0.68, 0);   // parada: sempre na mão de um lado (o escudo fica no outro)
    if (hr.golpeEspecial) {   // berserker: gira em volta do corpo, deixando fogo
      const giro = hr.ang + p * Math.PI * 2;
      for (let k = 0; k < 14; k++) {
        const a = giro - k * 0.33, r = 0.95 + (k % 3) * 0.18;
        ctx.globalAlpha = (1 - k / 14) * (reduzMovimento.matches ? 0.6 : 1);
        circulo(hr.x + Math.cos(a) * r, y + Math.sin(a) * r, 0.2 - k * 0.008, ['#ffdf4a', '#ff9f2e', '#ff5230'][k % 3]);
      }
      ctx.globalAlpha = 1;
      anel(hr.x, y, R.HEROI.areaEspecial * (0.4 + 0.5 * p), '#ff9f2e88', 0.12);
      return lamina(hr.x, y, giro);
    }
    const giro = hr.ang - 1.5 + 2.4 * p;   // golpe simples: desce num arco, com um sopro de vento
    ctx.lineCap = 'round';
    anel(hr.x, y, 0.95, '#ffffffaa', 0.16, hr.ang - 1.5, giro);
    anel(hr.x, y, 0.72, '#ffffff55', 0.08, hr.ang - 1.2, giro);
    ctx.lineCap = 'butt';
    lamina(hr.x, y, giro);
  }

  function monstro(mo, hr) {
    const tipo = R.MONSTROS[mo.tipo];
    if (mo.preparo > 0) { circulo(mo.x, mo.y, tipo.alcance + 0.35, '#ff444433'); anel(mo.x, mo.y, tipo.alcance + 0.35, '#ff4444', 0.08); }
    ctx.save();
    ctx.translate(mo.x, mo.y);
    ctx.scale(tipo.tam, tipo.tam);
    if (mo.feridoAte > s.t) ctx.globalAlpha = 0.5;
    figura(tipo, s.t + mo.id);
    if (tipo.chefe) {   // coroa
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-0.2, -0.42); ctx.lineTo(-0.2, -0.68); ctx.lineTo(-0.08, -0.54); ctx.lineTo(0, -0.72); ctx.lineTo(0.08, -0.54); ctx.lineTo(0.2, -0.68); ctx.lineTo(0.2, -0.42); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (mo.id === hr.alvo) {   // quadrado vermelho do alvo, como no Tibia
      const l = 0.55 * tipo.tam;
      ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 0.1; ctx.strokeRect(mo.x - l, mo.y - l, l * 2, l * 2);
    }
    barra(mo.x, mo.y - 0.78 * tipo.tam, tipo.chefe ? 1.8 : 0.9, tipo.chefe ? 0.18 : 0.12, mo.hp / mo.hpMax, '#ff5d62');
  }

  function desenhar() {
    const w = tela.clientWidth, h = tela.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !h) return;
    if (tela.width !== Math.round(w * dpr) || tela.height !== Math.round(h * dpr)) { tela.width = Math.round(w * dpr); tela.height = Math.round(h * dpr); }
    // em tela cheia o zoom segue a área: aparecem umas 180 casas, deitado ou em pé
    const T = emTelaCheia() ? Math.sqrt(w * h / 180) : w / CASAS_VISIVEIS, m = s.mapa, hr = s.heroi, andar = s.andares[s.andar];
    const limitar = (v, visivel, total) => Math.max(0, Math.min(total - visivel, v - visivel / 2));
    const camX = limitar(hr.x, w / T, m.w), camY = limitar(hr.y, h / T, m.h);
    camera = { camX, camY, T };
    ctx.fillStyle = '#241d31';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillRect(0, 0, tela.width, tela.height);   // mapa menor que a tela não deixa rastro
    ctx.setTransform(dpr * T, 0, 0, dpr * T, -camX * dpr * T, -camY * dpr * T);

    const visiveis = [];
    for (let j = Math.floor(camY); j < Math.min(m.h, camY + h / T + 1); j++) for (let i = Math.floor(camX); i < Math.min(m.w, camX + w / T + 1); i++) visiveis.push([i, j]);
    comTema(andar.tema, () => visiveis.forEach(([i, j]) => esdTile(ctx, m.g[j][i], i, j, (i + j) % 2, m.teto[j * m.w + i] > 0 || Boolean(TEMAS[andar.tema].interno))));
    s.caminhos.forEach(([x, y, larg, alt]) => quadrado(x, y, larg, alt, '#d8b878aa'));
    andar.escadas.forEach(e => escada(e, s.andares[e.para].nome));
    quest();
    s.portais.filter(p => (p.andar ?? s.andar) === s.andar).forEach(portal);
    s.drops.filter(d => d.andar === s.andar).forEach(d => {
      brilho(d.x, d.y);
      desenharIcone(R.lerItem(d.id), d.x, d.y, 0.76);
    });
    andar.monstros.forEach(mo => monstro(mo, hr));
    s.npcs.forEach((n, k) => {
      PERSO.desenhar(ctx, PERSO.aleatorio(k * 7 + 3, [2, 7, 4][k]), { x: n.x, y: n.y, tam: 1, aro: ['#e8578b', '#f0a030', '#4aa8ff'][k] });
      const chama = n.id === 'admin' && (!hr.missaoAtiva || R.missaoCumprida(hr));
      esdEtiqueta(ctx, n.x, n.y - 1.2, `${chama ? '❗ ' : ''}${R.NPCS[n.id].nome}`);
    });
    andar.monstros.filter(mo => R.MONSTROS[mo.tipo].guardiao).forEach(mo => esdEtiqueta(ctx, mo.x, mo.y - 1.6, R.MONSTROS[mo.tipo].nome));

    if (hr.escudoAte > s.t) anel(hr.x, hr.y, 0.6, '#5cf28a', 0.08);
    PERSO.desenhar(ctx, sprite, { x: hr.x, y: hr.y, tam: 1, aro: PERSO.hex(4), ang: hr.ang, g: hr });
    espada(hr);
    escudo(hr);

    // arbustos por cima e telhados das casas em que você não está
    const meuTeto = E.tetoEm(m, hr.x, hr.y);
    comTema(andar.tema, () => visiveis.forEach(([i, j]) => {
      const teto = m.teto[j * m.w + i];
      if (teto && teto !== meuTeto) esdTelhado(ctx, i, j);
      else if (m.g[j][i] === E.T.ARBUSTO) esdArbusto(ctx, i, j);
    }));

    // vida, mana e recarga do golpe embaixo do cavaleiro
    const max = R.maximos(hr), vida = hr.hp / max.hp;
    const piscando = vida < 0.3 && !reduzMovimento.matches && Math.floor(s.t * 4) % 2;
    barra(hr.x, hr.y + 0.46, 1.1, 0.14, vida, piscando ? '#fff' : vida < 0.3 ? '#ff2d2d' : '#4ccf5f');
    barra(hr.x, hr.y + 0.62, 1.1, 0.1, hr.mp / max.mp, '#4aa8ff');
    if (hr.ataque > 0) barra(hr.x, hr.y + 0.74, 1.1, 0.07, 1 - hr.ataque / R.recarga(hr), '#fff');

    // seta para o próximo objetivo
    const alvo = save.ajuda ? R.objetivo(s) : null;
    if (alvo && Math.hypot(alvo.x - hr.x, alvo.y - hr.y) > 4.5) {
      ctx.save();
      ctx.translate(hr.x, hr.y);
      ctx.rotate(Math.atan2(alvo.y - hr.y, alvo.x - hr.x));
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#241d31'; ctx.lineWidth = 0.06;
      ctx.beginPath(); ctx.moveTo(1.75, 0); ctx.lineTo(1.35, -0.24); ctx.lineTo(1.35, 0.24); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }

    efeitos = efeitos.filter(f => f.ate > s.t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3; ctx.strokeStyle = '#241d31';
    for (const f of efeitos) {
      const x = (f.x - camX) * T, y = (f.y - camY) * T - (reduzMovimento.matches ? 0 : (0.6 - (f.ate - s.t)) * 32);
      ctx.strokeText(f.texto, x, y); ctx.fillStyle = f.cor; ctx.fillText(f.texto, x, y);
    }
    barulho(camX, camY, T, w, h);
  }

  /* ---------- controles ---------- */
  const MOVER = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const ACOES = { Space: 'atacar', KeyJ: 'atacar', KeyK: 'especial', KeyL: 'curar', Digit1: 'po-vida', Digit2: 'po-mana' };
  document.addEventListener('keydown', e => {
    if (!s || jogoAberto !== 'arena' || pausado() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVER.has(e.code)) { e.preventDefault(); teclas.add(e.code); }
    else if (ACOES[e.code] && !(e.code === 'Space' && e.target.closest?.('button'))) { e.preventDefault(); if (!e.repeat) agir(ACOES[e.code]); }
  });
  document.addEventListener('keyup', e => teclas.delete(e.code));
  window.addEventListener('blur', () => teclas.clear());

  $('arn-cheia').addEventListener('click', () => { telaCheia(!emTelaCheia()); tela.focus({ preventScroll: true }); });
  $('arn-menu-abrir').addEventListener('click', () => {
    $('arn-menu-abrir').setAttribute('aria-expanded', String($('jogo-arena').classList.toggle('arn-com-menu')));
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) telaCheia(false); });   // saiu pelo Esc ou pelo botão voltar
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && emTelaCheia() && !document.querySelector('dialog[open]')) telaCheia(false); });
  esdCriarAnalogico($('arn-analogico'), v => { analogico.x = v.x; analogico.y = v.y; });   // mesmo analógico do esconde-esconde

  // pointerdown responde com o outro dedo no analógico; click com detail 0 é o teclado
  for (const acao of Object.keys(ACAO)) {
    const botao = $(`arn-${acao}`);
    botao.addEventListener('pointerdown', () => agir(acao));
    botao.addEventListener('click', e => { if (e.detail === 0) agir(acao); });
  }
  // toque ou clique no monstro escolhe o alvo (vale o mais perto do dedo, até 1 casa)
  tela.addEventListener('pointerdown', e => {
    if (!s || s.fim || !camera || pausado()) return;
    const r = tela.getBoundingClientRect();
    const x = camera.camX + (e.clientX - r.left) / camera.T, y = camera.camY + (e.clientY - r.top) / camera.T;
    const longe = m => Math.hypot(m.x - x, m.y - y);
    const meuTeto = E.tetoEm(s.mapa, s.heroi.x, s.heroi.y);
    const descoberto = q => { const t = E.tetoEm(s.mapa, q.x, q.y); return !t || t === meuTeto; };   // escondido sob telhado não vale
    const folga = q => Math.max(1, R.MONSTROS[q.tipo].tam * 0.6);
    const m = s.monstros.filter(q => descoberto(q) && longe(q) < folga(q)).sort((a, b) => longe(a) - longe(b))[0];
    if (m) { R.selecionar(s, m.id); placar(); }
  });

  $('arn-seguir').addEventListener('click', () => (s.modo === 'vila' || s.modo === 'mina' ? comecar('vila', 'inicio') : s.modo !== 'fase' ? comecar('salao') : s.fim === 'vitoria' ? telaMelhorias() : comecar()));
  document.querySelectorAll('.arn-vila').forEach(b => b.addEventListener('click', () => comecar('vila', 'inicio')));
  $('arn-npc-opcoes').addEventListener('click', e => {   // delegação
    const botao = e.target.closest('button');
    if (!botao) return;
    if (botao.dataset.missao) return agirNaMissao(botao.dataset.missao);
    const opcao = R.NPCS[botao.dataset.npc].opcoes[botao.dataset.opcao];
    if (opcao.acao === 'treinar') { $('arn-npc').close(); telaMelhorias(); }
    else if (opcao.acao === 'comprar' || opcao.acao === 'vender') { $('arn-npc').close(); abrirLoja(opcao.acao); }
    else if (opcao.acao === 'missao') falarDaMissao();
    else if (opcao.acao === 'renomear') {
        $('arn-nome-form').classList.remove('hidden');
        $('arn-nome').value = save.vila;
        $('arn-nome').focus();
      } else escrever('arn-npc-fala', opcao.resposta);
  });
  $('arn-loja-itens').addEventListener('click', e => {   // delegação
    const botao = e.target.closest('button');
    if (botao) negociar(botao.dataset);
  });
  $('arn-loja').addEventListener('close', () => { if (s) tela.focus({ preventScroll: true }); });
  $('arn-nome-form').addEventListener('submit', e => {
    e.preventDefault();
    save.vila = limparNome($('arn-nome').value);
    salvar();
    nomearBotoes();
    placar();
    $('arn-nome-form').classList.add('hidden');
    escrever('arn-npc-fala', `Pronto! Agora o lugar se chama ${save.vila}.`);
  });
  $('arn-npc').addEventListener('close', () => { if (s) tela.focus({ preventScroll: true }); });
  document.querySelectorAll('.arn-caverna').forEach(b => b.addEventListener('click', () => comecar('salao')));
  document.addEventListener('visibilitychange', () => { if (document.hidden) guardar(); });
  $('arn-acampar').addEventListener('click', telaMelhorias);
  $('arn-dica').addEventListener('click', () => { if (s) abrirPergaminho('Seu objetivo', R.dica(s)); });
  document.querySelectorAll('.arn-seta').forEach(b => b.addEventListener('click', () => {
    save.ajuda = !save.ajuda;
    salvar();
    mostrarSeta();
  }));
  document.querySelectorAll('.arn-som').forEach(b => b.addEventListener('click', () => {
    save.som = !save.som;
    salvar();
    mostrarSom();
    tocar('ouro');
  }));
  document.querySelectorAll('.arn-mochila-abrir').forEach(b => b.addEventListener('click', abrirMochila));
  $('arn-itens').addEventListener('click', e => {   // delegação
    const id = e.target.closest('button')?.dataset.item;
    if (id) trocarItem(id);
  });
  $('arn-pergaminho').addEventListener('close', () => { if (s) tela.focus({ preventScroll: true }); });
  $('arn-acampar-inicio').addEventListener('click', telaMelhorias);
  $('arn-ir').addEventListener('click', () => comecar());
  $('arn-novo').addEventListener('click', () => {
    if (!apagarArmado) { apagarArmado = true; escrever('arn-novo', 'Apagar mesmo? Toque de novo'); return; }
    save = novoPersonagem();
    salvar();
    telaInicio();
  });
  $('arn-lista').addEventListener('click', e => {   // delegação: um ouvinte para todos os botões
    const id = e.target.closest('button')?.dataset.atributo;
    const novo = id && R.melhorar(save.progresso, id);
    if (!novo) return;
    save.progresso = novo;
    salvar();
    telaMelhorias();
    const botao = $('arn-lista').querySelector(`[data-atributo="${id}"]`);
    (botao.disabled ? $('arn-melhorias').querySelector('.arn-vila') : botao).focus({ preventScroll: true });
  });

  function parar() {
    guardar();
    $('arn-pergaminho').close();
    $('arn-mochila').close();
    $('arn-npc').close();
    $('arn-loja').close();
    cancelAnimationFrame(raf);
    s = null;
    teclas.clear();
    analogico.x = analogico.y = 0;
  }

  JOGOS.arena = {
    nome: 'Arena (teste)', icone: '⚔️',
    ajuda: [
      'Vila: converse chegando perto das pessoas. Na vila não se luta e a vida se recupera. A leste há bichos que voltam depois de um tempo. Item no chão some em 10 minutos ou quando você sai do mapa.',
      'A Dona Amora (com ❗) tem missões: aceite, cumpra e volte para receber ouro, XP e, às vezes, um equipamento.',
      'Mina (perto do portão da vila): seis andares, cada um mais difícil e com mais XP e ouro. Para sair, volte à entrada do primeiro andar.',
      'Profundezas (portal ao sul da vila): três andares para os níveis 20, 35 e 50. O XP rende menos acima do nível 25 e em andar fraco demais para você.',
      'O especial guarda mais cargas com o nível (2 no nível 10, 3 no 20, 4 no 30), com 1,5 segundo entre um e outro.',
      '⛶ Tela cheia: no celular, vire o aparelho. O botão ☰ abre a mochila e o resto do menu.',
      'Cada bicho vencido dá ouro. Com o mercador Tião você compra poções (teclas 1 e 2 para usar) e vende equipamento sobrando.',
      'Caverna dos portais: escolha fácil, médio ou difícil, atravesse as salas e vença o chefe. Dá para repetir quantas vezes quiser.',
      'Derrotar monstros dá XP. Subir de nível deixa você mais forte e libera armas melhores.',
      'Aventura (portal a oeste da vila): derrote monstros até o chefe aparecer e vença o chefe para passar de fase.',
      'A cada 3 fases há uma missão contada em pergaminhos. Passe por cima para ler e para pegar os itens.',
      'Procure as escadas: há monstros na floresta, na caverna e, a partir da fase 3, na torre. Os barulhos na borda da tela mostram onde há bichos. Se quiser, ligue a seta de ajuda.',
      'Entre as fases, gaste SP no acampamento para ficar mais forte.',
      'Monstros às vezes deixam armas, escudos e armaduras: passe por cima para pegar e troque na Mochila. XP e itens ficam salvos mesmo se você cair.',
      'Para atacar, toque no monstro ou no botão Atacar (Espaço ou J). O golpe se repete sozinho até ele cair. O botão troca de alvo; tocar no alvo de novo para de atacar.',
      'Celular: o analógico anda. Computador: W A S D ou setas andam, K especial, L cura.',
      'O círculo vermelho avisa que o monstro vai bater: saia de perto.',
      'O Especial acerta todos à sua volta. A barra enche atacando e apanhando.',
    ],
    iniciar() {
      parar();
      save = carregar();
      telaInicio();
    },
    parar,
  };
})();
