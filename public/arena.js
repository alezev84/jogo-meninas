'use strict';
/* Arena (teste): tela, controles e desenho. As contas ficam em regras-arena.js. */
(() => {
  const R = RegrasArena, T_MAPA = RegrasEsconde.T;
  const CHAVE = 'arena.v1', CASAS_VISIVEIS = 11;
  const tela = $('arn-tela');
  const ctx = tela.getContext('2d');
  const teclas = new Set(), analogico = { x: 0, y: 0 };
  let s = null, inicio = R.PROGRESSO, sprite = null, efeitos = [], raf = 0, ultimo = 0;

  /* ---------- recorde ---------- */
  function recorde() {   // sempre validado
    const d = Dados.ler(CHAVE) ?? {};
    const n = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    return { fase: n(d.fase), sp: n(d.sp) };
  }
  function guardarRecorde() {
    const r = recorde();
    const limpas = s.fim === 'vitoria' ? s.fase : s.fase - 1;
    Dados.gravar(CHAVE, { fase: Math.max(r.fase, limpas), sp: Math.max(r.sp, s.heroi.sp) });
  }

  /* ---------- tela ---------- */
  // Só mexe no DOM quando o texto muda (o modal observa mudanças nesta tela)
  const escrever = (id, texto) => { const e = $(id); if (e.textContent !== texto) e.textContent = texto; };
  const avisar = texto => escrever('arn-resultado', texto);

  function placar() {
    const h = s.heroi;
    escrever('arn-fase', `Fase ${s.fase}`);
    escrever('arn-resto', `Monstros: ${s.monstros.length} · SP ${h.sp}`);
    escrever('arn-skills', `Espada Nv.${h.skillEspada} · Defesa Nv.${h.skillDefesa}`);
    for (const [id, v] of [['hp', h.hp], ['mp', h.mp], ['esp', h.esp]]) {
      $(`arn-${id}`).value = v;
      escrever(`arn-${id}-n`, String(Math.floor(v)));
    }
    $('arn-especial').disabled = Boolean(s.fim) || h.esp < R.HEROI.esp;
    $('arn-curar').disabled = Boolean(s.fim) || h.mp < R.HEROI.custoCura;
    $('arn-atacar').disabled = Boolean(s.fim);
  }

  function comecar(fase, progresso = R.PROGRESSO) {
    try {
      inicio = progresso;
      s = R.criarFase(fase, progresso);
      sprite = PERSO.sprite(PERSO.vestir(PERSO.meuLook(), 3, 4));   // o seu avatar, de azul
    } catch (erro) {
      console.error('Arena:', erro);
      s = null;
      $('arn-inicio-texto').textContent = 'Não deu para montar a arena. Recarregue a página e tente de novo.';
      return;
    }
    efeitos = [];
    teclas.clear();
    $('arn-inicio').classList.add('hidden');
    $('arn-jogo').classList.remove('hidden');
    $('arn-seguir').classList.add('hidden');
    avisar('Derrote todos os monstros!');
    placar();
    tela.focus({ preventScroll: true });
    cancelAnimationFrame(raf);
    ultimo = performance.now();
    raf = requestAnimationFrame(quadro);
  }

  function reagir(eventos) {
    for (const e of eventos) {
      if (e.tipo === 'longe') avisar('Chegue mais perto para usar o especial.');
      else if (e.tipo === 'semMana') avisar('Mana insuficiente para curar.');
      else {
        const [texto, cor] = e.tipo === 'curou' ? [`+${e.valor}`, '#5cf28a'] : e.tipo === 'apanhou' ? [`-${e.valor}`, '#ff8a8a'] : [`-${e.valor}`, e.especial ? '#ffdf4a' : '#fff'];
        efeitos.push({ x: e.x, y: e.y - 0.5, texto, cor, ate: s.t + 0.6 });
      }
    }
    if (s.fim && !$('arn-seguir').classList.contains('hidden')) return;
    if (s.fim) {
      guardarRecorde();
      const venceu = s.fim === 'vitoria';
      avisar(venceu ? `🏆 Fase ${s.fase} limpa! SP: ${s.heroi.sp}` : `Você caiu na fase ${s.fase}. SP: ${s.heroi.sp}`);
      $('arn-seguir').textContent = venceu ? 'Próxima fase ➡️' : `Tentar a fase ${s.fase} de novo`;
      $('arn-seguir').classList.remove('hidden');
    }
    placar();
  }

  const agir = acao => { if (s && !pausado()) reagir(acao === 'curar' ? R.curar(s) : R.atacar(s, acao === 'especial')); };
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
      quadrado(mo.x - 0.45, mo.y - 0.75 * tipo.tam, 0.9, 0.12, '#0008');
      quadrado(mo.x - 0.45, mo.y - 0.75 * tipo.tam, 0.9 * (mo.hp / mo.hpMax), 0.12, '#ff5d62');
    }

    if (hr.golpeAte > s.t) {
      const meio = hr.golpeEspecial ? Math.PI : R.HEROI.arco / 2;
      anel(hr.x, hr.y, R.HEROI.alcance * (hr.golpeEspecial ? 1.45 : 1) * 0.75, hr.golpeEspecial ? '#ffdf4a' : '#ffffffcc', 0.14, hr.ang - meio, hr.ang + meio);
    }
    if (hr.escudoAte > s.t) anel(hr.x, hr.y, 0.6, '#5cf28a', 0.08);
    PERSO.desenhar(ctx, sprite, { x: hr.x, y: hr.y, tam: 1, aro: PERSO.hex(4), ang: hr.ang, g: hr });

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
    else if (ACOES[e.code] && !(e.code === 'Space' && e.target.closest?.('button'))) { e.preventDefault(); agir(ACOES[e.code]); }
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
  $('arn-seguir').addEventListener('click', () => (s.fim === 'vitoria' ? comecar(s.fase + 1, R.progressoDe(s)) : comecar(s.fase, inicio)));
  $('arn-reiniciar').addEventListener('click', () => comecar(1));
  $('arn-comecar').addEventListener('click', () => comecar(1));

  function parar() {
    cancelAnimationFrame(raf);
    s = null;
    teclas.clear();
    analogico.x = analogico.y = 0;
  }

  JOGOS.arena = {
    nome: 'Arena (teste)', icone: '⚔️',
    ajuda: [
      'Derrote todos os monstros para passar de fase. Cada fase fica mais difícil.',
      'Celular: o analógico anda; os botões atacam e curam. Computador: W A S D ou setas andam; Espaço ou J ataca, K especial, L cura.',
      'O golpe vira sozinho para o monstro mais perto.',
      'O círculo vermelho avisa que o monstro vai bater: saia de perto.',
      'A barra Especial enche batendo e apanhando. Curar gasta Mana, recupera vida e protege por um instante.',
    ],
    iniciar() {
      parar();
      const r = recorde();
      $('arn-inicio-texto').textContent = r.fase || r.sp ? `Seu recorde: ${r.fase} fase(s) limpa(s) · ${r.sp} SP.` : 'Você ainda não tem recorde. Boa sorte!';
      $('arn-jogo').classList.add('hidden');
      $('arn-inicio').classList.remove('hidden');
    },
    parar,
  };
})();
