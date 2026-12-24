'use strict';
/* Arena (teste): tela, controles e desenho. As contas ficam em regras-arena.js. */
(() => {
  const R = RegrasArena, T_MAPA = RegrasEsconde.T;
  const CHAVE = 'arena.v1', CASAS_VISIVEIS = 11;
  const tela = $('arn-tela');
  const ctx = tela.getContext('2d');
  const teclas = new Set(), analogico = { x: 0, y: 0 };
  let s = null, save = null, sprite = null, efeitos = [], raf = 0, ultimo = 0, camera = null, apagarArmado = false;

  /* ---------- personagem salvo (por perfil) ---------- */
  function carregar() {   // sempre validado
    const d = Dados.ler(CHAVE) ?? {};
    const n = (v, min) => (Number.isFinite(v) && v >= min ? Math.floor(v) : min);
    return { recorde: n(d.fase, 0), fase: n(d.jogo?.fase, 1), progresso: R.validar(d.jogo) };
  }
  function salvar() {
    const ok = Dados.gravar(CHAVE, { fase: save.recorde, jogo: { fase: save.fase, ...save.progresso } });
    if (!ok) avisar('Atenção: não consegui salvar neste aparelho.');
  }
  const novoPersonagem = () => ({ recorde: save.recorde, fase: 1, progresso: { ...R.PROGRESSO } });

  function mostrar(qual) {
    for (const nome of ['inicio', 'jogo', 'melhorias']) $(`arn-${nome}`).classList.toggle('hidden', nome !== qual);
  }

  function telaInicio() {
    apagarArmado = false;
    const tem = save.fase > 1 || save.progresso.sp > 0;
    escrever('arn-inicio-texto', tem ? `Seu cavaleiro está na fase ${save.fase}. Recorde: ${save.recorde} fase(s) limpa(s).` : 'Crie seu cavaleiro e limpe a primeira fase!');
    escrever('arn-comecar', tem ? '▶️ Continuar' : '▶️ Começar');
    escrever('arn-novo', '🗑️ Novo personagem');
    $('arn-novo').classList.toggle('hidden', !tem);
    mostrar('inicio');
  }

  function telaMelhorias() {
    parar();
    const p = save.progresso, limite = R.teto(save.fase);
    escrever('arn-sp', `Você tem ${p.sp} SP. Teto de cada melhoria agora: nível ${limite}.`);
    $('arn-lista').replaceChildren(...Object.entries(R.ATRIBUTOS).map(([id, a]) => {
      const cheio = p[id] >= limite;
      const botao = el('button', { type: 'button', disabled: !R.melhorar(p, id, save.fase), textContent: cheio ? 'Máximo' : `+ ${R.custo(p[id])} SP` });
      botao.dataset.atributo = id;
      botao.setAttribute('aria-label', cheio ? `${a.nome} no máximo` : `Melhorar ${a.nome} por ${R.custo(p[id])} SP`);
      return el('li', {}, el('div', {}, el('strong', { textContent: `${a.icone} ${a.nome} · Nv.${p[id]}` }), el('small', { textContent: a.efeito })), botao);
    }));
    escrever('arn-ir', `⚔️ Ir para a fase ${save.fase}`);
    mostrar('melhorias');
  }

  /* ---------- tela ---------- */
  // Só mexe no DOM quando o texto muda (o modal observa mudanças nesta tela)
  const escrever = (id, texto) => { const e = $(id); if (e.textContent !== texto) e.textContent = texto; };
  const avisar = texto => escrever('arn-resultado', texto);

  function placar() {
    const h = s.heroi, max = R.maximos(h);
    escrever('arn-fase', `Fase ${s.fase}`);
    escrever('arn-resto', `Monstros: ${s.monstros.length} · SP ${h.sp}`);
    escrever('arn-skills', `Espada Nv.${h.skillEspada} · Defesa Nv.${h.skillDefesa}`);
    for (const id of ['hp', 'mp', 'esp']) {
      $(`arn-${id}`).max = max[id];
      $(`arn-${id}`).value = h[id];
      escrever(`arn-${id}-n`, String(Math.floor(h[id])));
    }
    $('arn-especial').disabled = Boolean(s.fim) || h.esp < R.HEROI.esp;
    $('arn-curar').disabled = Boolean(s.fim) || h.mp < R.HEROI.custoCura;
    $('arn-atacar').disabled = Boolean(s.fim);
    escrever('arn-atacar', h.alvo === null ? '⚔️ Atacar' : '🔁 Trocar alvo');
  }

  function comecar() {
    try {
      s = R.criarFase(save.fase, save.progresso);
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
    avisar('Toque em um monstro ou em Atacar.');
    placar();
    tela.focus({ preventScroll: true });
    cancelAnimationFrame(raf);
    ultimo = performance.now();
    raf = requestAnimationFrame(quadro);
  }

  function encerrar() {
    const venceu = s.fim === 'vitoria';
    if (venceu) {   // só a vitória grava: quem cai volta ao ponto em que entrou na fase
      save = { recorde: Math.max(save.recorde, s.fase), fase: s.fase + 1, progresso: R.progressoDe(s) };
      salvar();
    }
    avisar(venceu ? `🏆 Fase ${s.fase} limpa! SP: ${s.heroi.sp}` : `Você caiu na fase ${s.fase}. Tente de novo!`);
    escrever('arn-seguir', venceu ? 'Gastar pontos ➡️' : `Tentar a fase ${s.fase} de novo`);
    $('arn-seguir').classList.remove('hidden');
  }

  function reagir(eventos) {
    for (const e of eventos) {
      if (e.tipo === 'longe') avisar('Chegue mais perto para usar o especial.');
      else if (e.tipo === 'semMana') avisar('Mana insuficiente para curar.');
      else if (e.tipo === 'semAlvo') avisar('Nenhum monstro à vista.');
      else {
        const [texto, cor] = e.tipo === 'curou' ? [`+${e.valor}`, '#5cf28a'] : e.tipo === 'apanhou' ? [`-${e.valor}`, '#ff8a8a']
          : [`-${e.valor}${e.critico ? '!' : ''}`, e.critico ? '#ff9f43' : e.especial ? '#ffdf4a' : '#fff'];
        efeitos.push({ x: e.x, y: e.y - 0.5, texto, cor, ate: s.t + 0.6 });
      }
    }
    if (s.fim && $('arn-seguir').classList.contains('hidden')) encerrar();
    placar();
  }

  const ACAO = { atacar: R.proximoAlvo, especial: R.especial, curar: R.curar };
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
      if (!pausado() && !s.fim) reagir(R.atualizar(s, dt, entrada()));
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

  const CHAO = ['#4e7a48', '#466f40'], PISO = ['#b8895c', '#ad7f53'];
  function casa(i, j) {
    const m = s.mapa, tipo = m.g[j][i], par = (i + j) % 2;
    quadrado(i, j, 1.02, 1.02, (m.teto[j * m.w + i] ? PISO : CHAO)[par]);
    if (tipo === T_MAPA.PAREDE) quadrado(i, j, 1.02, 1.02, '#3d3942');
    else if (tipo === T_MAPA.ARVORE) { circulo(i + 0.5, j + 0.5, 0.46, '#254a2c'); circulo(i + 0.4, j + 0.4, 0.22, '#336339'); }
    else if (tipo === T_MAPA.CAIXA) { quadrado(i + 0.08, j + 0.08, 0.84, 0.84, '#8b5e34'); quadrado(i + 0.08, j + 0.44, 0.84, 0.12, '#6b4526'); }
    else if (tipo === T_MAPA.BARRIL) { circulo(i + 0.5, j + 0.5, 0.42, '#8b5e34'); circulo(i + 0.5, j + 0.5, 0.26, '#a8754a'); }
    else if (tipo === T_MAPA.PEDRA) circulo(i + 0.5, j + 0.5, 0.38, '#737a80');
    else if (tipo === T_MAPA.ARBUSTO) circulo(i + 0.5, j + 0.5, 0.45, '#2e6b34');
  }

  function desenhar() {
    const w = tela.clientWidth, h = tela.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !h) return;
    if (tela.width !== Math.round(w * dpr) || tela.height !== Math.round(h * dpr)) { tela.width = Math.round(w * dpr); tela.height = Math.round(h * dpr); }
    const T = w / CASAS_VISIVEIS, m = s.mapa, hr = s.heroi;
    const limitar = (v, visivel, total) => Math.max(0, Math.min(total - visivel, v - visivel / 2));
    const camX = limitar(hr.x, w / T, m.w), camY = limitar(hr.y, h / T, m.h);
    camera = { camX, camY, T };
    ctx.setTransform(dpr * T, 0, 0, dpr * T, -camX * dpr * T, -camY * dpr * T);

    for (let j = Math.floor(camY); j < Math.min(m.h, camY + h / T + 1); j++) for (let i = Math.floor(camX); i < Math.min(m.w, camX + w / T + 1); i++) casa(i, j);

    const anel = (x, y, r, cor, esp, de = 0, ate = 7) => { ctx.strokeStyle = cor; ctx.lineWidth = esp; ctx.beginPath(); ctx.arc(x, y, r, de, ate); ctx.stroke(); };
    for (const mo of s.monstros) {
      const tipo = R.MONSTROS[mo.tipo];
      if (mo.preparo > 0) { circulo(mo.x, mo.y, tipo.alcance + 0.35, '#ff444433'); anel(mo.x, mo.y, tipo.alcance + 0.35, '#ff4444', 0.08); }
      ctx.save();
      ctx.translate(mo.x, mo.y);
      ctx.scale(tipo.tam, tipo.tam);
      if (mo.feridoAte > s.t) ctx.globalAlpha = 0.5;
      DESENHOS[mo.tipo](s.t + mo.id);
      ctx.restore();
      if (mo.id === hr.alvo) {   // quadrado vermelho do alvo, como no Tibia
        const l = 0.55 * tipo.tam;
        ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 0.1; ctx.strokeRect(mo.x - l, mo.y - l, l * 2, l * 2);
      }
      quadrado(mo.x - 0.45, mo.y - 0.75 * tipo.tam, 0.9, 0.12, '#0008');
      quadrado(mo.x - 0.45, mo.y - 0.75 * tipo.tam, 0.9 * (mo.hp / mo.hpMax), 0.12, '#ff5d62');
    }

    if (hr.golpeAte > s.t) {
      if (hr.golpeEspecial) anel(hr.x, hr.y, R.HEROI.areaEspecial * 0.85, '#ffdf4a', 0.18);
      else anel(hr.x, hr.y, R.HEROI.alcance * 0.7, '#ffffffcc', 0.14, hr.ang - 0.6, hr.ang + 0.6);
    }
    if (hr.escudoAte > s.t) anel(hr.x, hr.y, 0.6, '#5cf28a', 0.08);
    PERSO.desenhar(ctx, sprite, { x: hr.x, y: hr.y, tam: 1, aro: PERSO.hex(4), ang: hr.ang, g: hr });

    if (hr.ataque > 0) {   // recarga do golpe
      quadrado(hr.x - 0.4, hr.y + 0.42, 0.8, 0.1, '#0008');
      quadrado(hr.x - 0.4, hr.y + 0.42, 0.8 * (1 - hr.ataque / R.HEROI.recargaAtaque), 0.1, '#fff');
    }

    efeitos = efeitos.filter(f => f.ate > s.t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = '#241d31';
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const f of efeitos) {
      const x = (f.x - camX) * T, y = (f.y - camY) * T - (reduz ? 0 : (0.6 - (f.ate - s.t)) * 32);
      ctx.strokeText(f.texto, x, y); ctx.fillStyle = f.cor; ctx.fillText(f.texto, x, y);
    }
  }

  /* ---------- controles ---------- */
  const MOVER = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const ACOES = { Space: 'atacar', KeyJ: 'atacar', KeyK: 'especial', KeyL: 'curar' };
  document.addEventListener('keydown', e => {
    if (!s || jogoAberto !== 'arena' || pausado() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVER.has(e.code)) { e.preventDefault(); teclas.add(e.code); }
    else if (ACOES[e.code] && !(e.code === 'Space' && e.target.closest?.('button'))) { e.preventDefault(); if (!e.repeat) agir(ACOES[e.code]); }
  });
  document.addEventListener('keyup', e => teclas.delete(e.code));
  window.addEventListener('blur', () => teclas.clear());

  esdCriarAnalogico($('arn-analogico'), v => { analogico.x = v.x; analogico.y = v.y; });   // mesmo analógico do esconde-esconde

  // pointerdown responde com o outro dedo no analógico; click com detail 0 é o teclado
  for (const acao of ['atacar', 'especial', 'curar']) {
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
    const m = s.monstros.filter(q => longe(q) < 1).sort((a, b) => longe(a) - longe(b))[0];
    if (m) { R.selecionar(s, m.id); placar(); }
  });

  $('arn-seguir').addEventListener('click', () => (s.fim === 'vitoria' ? telaMelhorias() : comecar()));
  $('arn-acampar').addEventListener('click', telaMelhorias);
  $('arn-comecar').addEventListener('click', () => (save.fase > 1 ? telaMelhorias() : comecar()));
  $('arn-ir').addEventListener('click', comecar);
  $('arn-novo').addEventListener('click', () => {
    if (!apagarArmado) { apagarArmado = true; escrever('arn-novo', 'Apagar mesmo? Toque de novo'); return; }
    save = novoPersonagem();
    salvar();
    telaInicio();
  });
  $('arn-lista').addEventListener('click', e => {   // delegação: um ouvinte para todos os botões
    const id = e.target.closest('button')?.dataset.atributo;
    const novo = id && R.melhorar(save.progresso, id, save.fase);
    if (!novo) return;
    save.progresso = novo;
    salvar();
    telaMelhorias();
    const botao = $('arn-lista').querySelector(`[data-atributo="${id}"]`);
    (botao.disabled ? $('arn-ir') : botao).focus({ preventScroll: true });
  });

  function parar() {
    cancelAnimationFrame(raf);
    s = null;
    teclas.clear();
    analogico.x = analogico.y = 0;
  }

  JOGOS.arena = {
    nome: 'Arena (teste)', icone: '⚔️',
    ajuda: [
      'Derrote todos os monstros para passar de fase. Entre as fases, gaste SP para ficar mais forte.',
      'Para atacar, toque no monstro ou no botão Atacar (Espaço ou J). O golpe se repete sozinho até ele cair. O botão troca de alvo; tocar no alvo de novo para de atacar.',
      'Celular: o analógico anda. Computador: W A S D ou setas andam, K especial, L cura.',
      'O círculo vermelho avisa que o monstro vai bater: saia de perto.',
      'O Especial acerta todos à sua volta. A barra enche atacando e apanhando.',
      'O cavaleiro fica salvo ao vencer uma fase e ao comprar melhorias.',
    ],
    iniciar() {
      parar();
      save = carregar();
      telaInicio();
    },
    parar,
  };
})();
