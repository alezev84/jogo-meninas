'use strict';
/* Esconde-esconde na casa (vista lateral) — protótipo local. 2 cômodos (sala e quarto), 3 esconderijos em cada, um pique.
   Quem procura só precisa VER para achar. Quem está dentro de um esconderijo só é achado se o procurador olhar ali.
   Quem se esconde pode correr até o pique para se salvar (antes de ser visto).
   Desenhos provisórios feitos em código (emoji + formas): troque em casDesenhar/casMovel por imagens depois. */

const CAS_L = 16, CAS_A = 9, CAS_CHAO = 8;   // cada cômodo mede 16 x 9; o chão fica na altura 8
const CAS_FISICA = { grav: 26, pulo: 9.7, vel: 4.6, velBot: 3.1, aberto: 0.5 };
const CAS_TEMPOS = { esconder: 30, procurar: 120 };
const CAS_AJUSTES = { casPapel: 'procura' };
const CAS_BOTS = [{ nome: 'Bia', cor: '#e5484d' }, { nome: 'Duda', cor: '#0091ff' }];
const CAS_COMODOS = {
  sala: {
    nome: 'Sala', icone: '🛋️', parede: '#e9dcc0', faixa: '#d8c49a', chao: '#b98f5a',
    portas: [{ x: 15, para: 'quarto', chega: 1.9 }],
    pique: { x: 1.2 },
    moveis: [
      { x: 2.6, w: 3, top: 1.1, cor: '#b5544b', emoji: '🛋️' },
      { x: 6, w: 2, top: 2.6, cor: '#8f5f31', emoji: '📚' },
      { x: 10.2, w: 1.6, top: 5, cor: '#7aa2e8', emoji: '🪟', fundo: true },
    ],
    esconderijos: [
      { id: 'sofa', nome: 'Atrás do sofá', x: 4.1, y: 0, esforco: 0.9 },
      { id: 'estante', nome: 'Em cima da estante', x: 7, y: 2.6, esforco: 1.2 },
      { id: 'cortina', nome: 'Atrás da cortina', x: 11, y: 0, esforco: 0.9 },
    ],
  },
  quarto: {
    nome: 'Quarto', icone: '🛏️', parede: '#d9e0f2', faixa: '#b9c4e4', chao: '#a98763',
    portas: [{ x: 1, para: 'sala', chega: 14.1 }],
    moveis: [
      { x: 2.2, w: 3.8, top: 1, cor: '#6c8ad6', emoji: '🛏️' },
      { x: 6.4, w: 2, top: 2.5, cor: '#9a6b3f', emoji: '🧸' },
      { x: 10.4, w: 2.8, top: 3.6, cor: '#8a5a33', emoji: '🚪' },
    ],
    esconderijos: [
      { id: 'cama', nome: 'Debaixo da cama', x: 4.1, y: 0, esforco: 1 },
      { id: 'guarda', nome: 'Dentro do guarda-roupa', x: 11.8, y: 0, esforco: 1.4 },
      { id: 'topo', nome: 'Em cima do guarda-roupa', x: 11.8, y: 3.6, esforco: 1.2 },
    ],
  },
};
const CAS_TODOS_ESCONDERIJOS = Object.entries(CAS_COMODOS).flatMap(([c, d]) => d.esconderijos.map(e => ({ ...e, comodo: c })));
const casPlataformas = comodo => CAS_COMODOS[comodo].moveis.filter(m => !m.fundo).map(m => ({ x0: m.x, x1: m.x + m.w, topo: CAS_CHAO - m.top }));

let cas = null;   // partida atual
const casEntrada = { esq: false, dir: false, pulo: false, acao: false };

/* ---------- Física simples: anda, pula e pousa em cima dos móveis ---------- */
function casFisica(p, dt, esq, dir, pulo) {
  const dx = (dir ? 1 : 0) - (esq ? 1 : 0), vel = p.eu ? CAS_FISICA.vel : CAS_FISICA.velBot;
  if (dx) p.face = dx;
  p.x = Math.max(0.6, Math.min(CAS_L - 0.6, p.x + dx * vel * dt));
  if (pulo && p.noChao) { p.vy = -CAS_FISICA.pulo; p.noChao = false; }
  const antes = p.y;
  p.vy += CAS_FISICA.grav * dt; p.y += p.vy * dt;
  p.noChao = false;
  let piso = CAS_CHAO;
  if (p.vy >= 0) for (const pl of casPlataformas(p.comodo)) if (p.x >= pl.x0 && p.x <= pl.x1 && antes <= pl.topo + 0.02 && pl.topo < piso) piso = pl.topo;
  if (p.y >= piso) { p.y = piso; p.vy = 0; p.noChao = true; }
}
const casAltura = p => CAS_CHAO - p.y;   // altura dos pés acima do chão

/* ---------- Partida ---------- */
function casIniciar() {
  const procura = CAS_AJUSTES.casPapel === 'procura';
  const novo = (nome, cor, extra = {}) => ({ nome, cor, x: 8, y: CAS_CHAO, vy: 0, noChao: true, face: 1, comodo: 'sala', esconde: null, salvo: false, achado: false, visto: 0, ordem: 0, ...extra });
  const voce = novo('Você', '#6d3fd1', { eu: true, papel: procura ? 'procurador' : 'escondido' });
  const bots = procura ? CAS_BOTS.map((b, k) => novo(b.nome, b.cor, { papel: 'escondido', x: 6 + k * 3, plano: null, atraso: 1 + Math.random() * 4, corre: Math.random() < 0.4 }))
    : [novo(CAS_BOTS[0].nome, CAS_BOTS[0].cor, { papel: 'escondido', x: 10, plano: null, atraso: 1 + Math.random() * 3, corre: Math.random() < 0.4 }),
      novo('Robô', '#e5484d', { papel: 'procurador', x: 8, ordemBusca: [], plano: null })];
  cas = { voce, gente: [voce, ...bots], procura, fase: 'esconder', t: CAS_TEMPOS.esconder, fim: false, ultimo: performance.now(), verificando: null, confirmar: null, vazios: {}, achados: 0, salvos: 0, tocou: false, cam: 'sala' };
  voce.x = procura ? 8 : 9;
  $('cas-ajustes').classList.add('hidden'); $('cas-jogo').classList.remove('hidden'); $('cas-outra').classList.add('hidden');
  casAviso(procura ? 'Fechando os olhos… os bots estão se escondendo!' : 'Corra e se esconda! Chegue em um esconderijo ou no pique 🏁.');
  casDesenharComodos();
  cancelAnimationFrame(cas.raf); cas.raf = requestAnimationFrame(casQuadro);
}
function casParar() { if (cas) cancelAnimationFrame(cas.raf); cas = null; Object.assign(casEntrada, { esq: false, dir: false, pulo: false, acao: false }); }
function casAviso(t) { if (cas) cas.aviso = t; $('cas-status').textContent = t; }
const casProcurador = () => cas.gente.find(g => g.papel === 'procurador');
const casEscondidos = () => cas.gente.filter(g => g.papel === 'escondido');
const casVivos = () => casEscondidos().filter(g => !g.salvo && !g.achado);
const casNome = id => CAS_TODOS_ESCONDERIJOS.find(e => e.id === id)?.nome ?? '';

function casIrPara(p, comodo) {   // atravessa a porta do cômodo em que está (ou vai direto, pelos botões do topo)
  if (p.comodo === comodo) return;
  const porta = CAS_COMODOS[comodo].portas.find(q => q.para === p.comodo) ?? CAS_COMODOS[comodo].portas[0];
  p.comodo = comodo; p.x = porta.x + (porta.x > CAS_L / 2 ? -0.9 : 0.9); p.y = CAS_CHAO; p.vy = 0; p.noChao = true;
}
function casPorta(p) { return CAS_COMODOS[p.comodo].portas.find(q => Math.abs(q.x - p.x) < 0.9 && p.noChao); }
function casPerto(p) { return CAS_COMODOS[p.comodo].esconderijos.find(e => Math.abs(e.x - p.x) < 0.9 && Math.abs(casAltura(p) - e.y) < 0.5); }
const casOcupante = (comodo, id) => cas.gente.find(g => g.papel === 'escondido' && g.esconde === id && g.comodo === comodo && !g.achado);

function casAchar(h, quem) {
  if (h.achado || h.salvo) return;
  h.achado = true; h.esconde = null; h.ordem = ++cas.achados;
  casAviso(quem.eu ? `Você achou ${h.nome}! Faltam ${casVivos().length}.` : h.eu ? 'Você foi achado! 🏁' : `${quem.nome} achou ${h.nome}.`);
}
function casSalvar(h) {
  h.salvo = true; h.esconde = null; cas.salvos++;
  casAviso(h.eu ? 'Você chegou ao pique! 🏆' : `${h.nome} chegou ao pique! Faltam ${casVivos().length}.`);
}

/* ---------- Ações da pessoa ---------- */
function casAcao() {
  if (!cas || cas.fim) return;
  const v = cas.voce, a = casAcaoAtual();
  if (!a) return;
  a.fazer();
}
function casAcaoAtual() {
  const v = cas.voce;
  if (cas.fase === 'esconder' && cas.procura) return null;
  if (v.papel === 'escondido') {
    if (v.esconde) return { rotulo: '🚪 Sair do esconderijo', fazer: () => { v.esconde = null; casAviso('Você saiu do esconderijo.'); } };
    const e = casPerto(v);
    if (e && !casOcupante(v.comodo, e.id)) return { rotulo: `🙈 Esconder: ${e.nome}`, fazer: () => { v.esconde = e.id; v.x = e.x; casAviso(`Escondido: ${e.nome}. Fique quietinho!`); } };
    const porta = casPorta(v);
    if (porta) return { rotulo: `🚪 Ir para ${CAS_COMODOS[porta.para].nome}`, fazer: () => casIrPara(v, porta.para) };
    return null;
  }
  if (cas.confirmar) { const h = cas.confirmar.h; return { rotulo: `✋ Achei ${h.nome}!`, fazer: () => { casAchar(h, v); cas.confirmar = null; } }; }
  if (cas.verificando) return null;
  const e = casPerto(v);
  if (e) return { rotulo: `🔍 Olhar: ${e.nome}`, fazer: () => { cas.verificando = { e, comodo: v.comodo, t: 0, dur: e.esforco }; casAviso(`Olhando ${e.nome.toLowerCase()}…`); } };
  const porta = casPorta(v);
  if (porta) return { rotulo: `🚪 Ir para ${CAS_COMODOS[porta.para].nome}`, fazer: () => casIrPara(v, porta.para) };
  return null;
}

/* ---------- Robôs ---------- */
function casAndarAte(p, xAlvo, dt) {   // anda até x; devolve true ao chegar
  const d = xAlvo - p.x;
  if (Math.abs(d) < 0.12) return true;
  casFisica(p, dt, d < 0, d > 0, false);
  return false;
}
function casRotaAte(p, comodo, x, dt) {   // vai até a porta, troca de cômodo e anda até x
  if (p.comodo !== comodo) { const porta = CAS_COMODOS[p.comodo].portas[0]; if (casAndarAte(p, porta.x, dt)) casIrPara(p, porta.para); return false; }
  return casAndarAte(p, x, dt);
}
function casBotEscondido(b, dt) {
  if (b.achado || b.salvo) return;
  if (!b.plano) {   // só esconderijos no chão: os de cima ficam para as pessoas
    const chao = CAS_TODOS_ESCONDERIJOS.filter(e => e.y === 0);
    b.plano = { alvo: chao[Math.floor(Math.random() * chao.length)], fase: 'ir' };
  }
  b.atraso -= dt;
  if (b.atraso > 0 || b.esconde) {
    if (b.esconde && cas.fase === 'procurar' && b.corre && b.plano.fase !== 'pique') {   // às vezes arrisca correr para o pique
      b.espera = (b.espera ?? 6 + Math.random() * 12) - dt;
      if (b.espera <= 0 && casProcurador().comodo !== b.comodo) { b.esconde = null; b.plano.fase = 'pique'; }
    }
    if (!(b.plano.fase === 'pique')) return;
  }
  if (b.plano.fase === 'pique') { if (casRotaAte(b, 'sala', CAS_COMODOS.sala.pique.x, dt) && !b.salvo) casSalvar(b); return; }
  const { alvo } = b.plano;
  if (casRotaAte(b, alvo.comodo, alvo.x, dt) && !b.esconde) {
    if (!casOcupante(alvo.comodo, alvo.id)) b.esconde = alvo.id;
    else b.plano = null;
  }
}
function casBotProcurador(s, dt) {
  if (cas.fase !== 'procurar') return;
  if (cas.verificando) {   // olhando um esconderijo
    const ver = cas.verificando; ver.t += dt;
    if (ver.t >= ver.dur) { const h = casOcupante(ver.comodo, ver.e.id); cas.verificando = null; if (h) casAchar(h, s); else cas.vazios[ver.e.id] = 25; }
    return;
  }
  if (!s.plano || s.plano.tempo <= 0) {
    if (!s.ordemBusca.length) s.ordemBusca = [...CAS_TODOS_ESCONDERIJOS].sort(() => Math.random() - 0.5).sort((a, b) => (a.comodo === s.comodo ? -1 : 1) - (b.comodo === s.comodo ? -1 : 1) + (a.y ? 0.5 : 0));
    s.plano = { alvo: s.ordemBusca.shift(), tempo: 25 };
  }
  s.plano.tempo -= dt;
  const { alvo } = s.plano;
  if (casRotaAte(s, alvo.comodo, alvo.x, dt)) { cas.verificando = { e: alvo, comodo: alvo.comodo, t: 0, dur: alvo.esforco + 0.4 }; s.plano = null; }
}

/* ---------- Laço do jogo ---------- */
function casQuadro(agora) {
  if (!cas) return;
  const dt = Math.min(0.05, (agora - cas.ultimo) / 1000); cas.ultimo = agora;
  if (!cas.fim) casAtualizar(dt);
  casDesenhar(); casHud();
  cas.raf = requestAnimationFrame(casQuadro);
}
function casAtualizar(dt) {
  const v = cas.voce, proc = casProcurador();
  cas.t -= dt;
  if (cas.fase === 'esconder' && cas.t <= 0) { cas.fase = 'procurar'; cas.t = CAS_TEMPOS.procurar; casAviso(cas.procura ? 'Pode procurar! Chegue perto de um esconderijo e toque em Olhar.' : 'Lá vem o procurador! Fique escondido ou corra para o pique 🏁.'); }
  // movimento de quem joga
  const parado = v.esconde || v.achado || v.salvo || cas.verificando || (cas.procura && cas.fase === 'esconder');
  if (!parado) casFisica(v, dt, casEntrada.esq, casEntrada.dir, casEntrada.pulo);
  if (casEntrada.acao) { casEntrada.acao = false; casAcao(); }
  if (cas.verificando && v.eu && cas.procura) {   // pessoa olhando um esconderijo
    const ver = cas.verificando; ver.t += dt;
    if (ver.t >= ver.dur) {
      const h = casOcupante(ver.comodo, ver.e.id); cas.verificando = null;
      if (h) { cas.confirmar = { h, ate: 4 }; casAviso(`Tem alguém aqui! Toque em "Achei ${h.nome}!"`); }
      else { cas.vazios[ver.e.id] = 25; casAviso('Ninguém aqui. Procure em outro lugar.'); }
    }
  }
  if (cas.confirmar && (cas.confirmar.ate -= dt) <= 0) cas.confirmar = null;
  for (const k in cas.vazios) if ((cas.vazios[k] -= dt) <= 0) delete cas.vazios[k];
  // robôs
  for (const g of cas.gente) {
    if (g.eu) continue;
    if (g.papel === 'escondido') casBotEscondido(g, dt); else casBotProcurador(g, dt);
  }
  if (cas.fase !== 'procurar') return;
  for (const h of casEscondidos()) {
    if (h.achado || h.salvo) continue;
    if (!h.esconde && h.comodo === 'sala' && Math.abs(h.x - CAS_COMODOS.sala.pique.x) < 0.9) { casSalvar(h); continue; }   // pique
    if (!h.esconde && h.comodo === proc.comodo && !cas.verificando) { h.visto += dt; if (h.visto >= CAS_FISICA.aberto) casAchar(h, proc); }   // procurador só precisa ver
    else h.visto = Math.max(0, h.visto - dt);
  }
  if (!casVivos().length) casFinalizar('todos');
  else if (cas.t <= 0) casFinalizar('tempo');
}
function casFinalizar(motivo) {
  cas.fim = true; cas.fase = 'fim'; cas.verificando = null; cas.confirmar = null;
  const v = cas.voce, total = casEscondidos().length;
  let t;
  if (cas.procura) t = motivo === 'todos' && !cas.salvos ? 'Você achou todos! 🏆' : `Acabou! Você achou ${cas.achados} de ${total}${cas.salvos ? ` (${cas.salvos} chegou ao pique)` : ''} 🏁`;
  else if (v.achado) t = 'Você foi achado! 🏁';
  else t = v.salvo ? 'Você chegou ao pique! 🏆' : 'Você não foi achado! 🏆';
  casAviso(t);
  $('cas-outra').classList.remove('hidden');
}

/* ---------- Desenho ---------- */
function casDesenhar() {
  const cv = $('cas-tela'), c = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const larg = cv.clientWidth || 320, alt = larg * CAS_A / CAS_L;
  if (cv.width !== Math.round(larg * dpr) || cv.height !== Math.round(alt * dpr)) { cv.width = Math.round(larg * dpr); cv.height = Math.round(alt * dpr); }
  const T = larg / CAS_L, v = cas.voce, ver = cas.cam;
  const comodo = CAS_COMODOS[ver];
  c.setTransform(dpr * T, 0, 0, dpr * T, 0, 0);
  c.fillStyle = comodo.parede; c.fillRect(0, 0, CAS_L, CAS_A);
  c.fillStyle = comodo.faixa; c.fillRect(0, CAS_CHAO - 1.6, CAS_L, 0.25);
  c.fillStyle = comodo.chao; c.fillRect(0, CAS_CHAO, CAS_L, CAS_A - CAS_CHAO);
  c.fillStyle = '#0002'; c.fillRect(0, CAS_CHAO, CAS_L, 0.08);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const p of comodo.portas) casDesenharPorta(c, p.x);
  if (comodo.pique) { c.font = '1.1px system-ui'; c.fillText('🏁', comodo.pique.x, CAS_CHAO - 0.7); c.font = '700 0.32px system-ui'; c.fillStyle = '#241d31'; c.fillText('PIQUE', comodo.pique.x, CAS_CHAO + 0.4); }
  for (const m of [...comodo.moveis].sort((a, b) => (b.fundo ? 1 : 0) - (a.fundo ? 1 : 0))) casMovel(c, m);
  // marcas dos esconderijos
  for (const e of comodo.esconderijos) {
    const px = e.x, py = CAS_CHAO - e.y - 0.1;
    const vazio = cas.vazios[e.id] > 0, perto = cas.voce.comodo === ver && casPerto(cas.voce)?.id === e.id;
    c.font = '700 0.5px system-ui'; c.fillStyle = vazio ? '#2fa84f' : perto ? '#ffd23f' : '#241d3199';
    c.fillText(vazio ? '✔' : cas.procura ? '?' : '🙈', px, py - 2.05);
    if (perto) { c.strokeStyle = '#ffd23f'; c.lineWidth = 0.07; c.setLineDash([0.25, 0.2]); c.strokeRect(px - 0.85, py - 1.95, 1.7, 2.05); c.setLineDash([]); }
  }
  // quem aparece: o que está à mostra no cômodo (escondidos só aparecem para si mesmos)
  const lista = cas.gente.filter(g => g.comodo === ver && (!g.esconde || g.eu) && !g.salvo).sort((a, b) => a.y - b.y);
  for (const g of lista) {
    const tam = 1.7, cinza = g.achado;
    esdPersonagem(c, g.x, g.y - 0.2 * tam, g.face > 0 ? 0 : Math.PI, cinza ? '#9a9aa6' : g.cor, { procurador: g.papel === 'procurador', tam, alfa: g.esconde ? 0.45 : cinza ? 0.7 : 1 });
    c.font = '700 0.34px system-ui'; c.fillStyle = '#241d31'; c.fillText(g.achado ? `👁 ${g.ordem}º ${g.nome}` : g.nome, g.x, g.y - 1.45 * 1);
    if (!g.achado && g.visto > 0) { c.strokeStyle = '#ffd23f'; c.lineWidth = 0.1; c.beginPath(); c.arc(g.x, g.y - 0.7, 0.8, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.min(1, g.visto / CAS_FISICA.aberto)); c.stroke(); }
  }
  // barra de "olhando"
  if (cas.verificando && cas.verificando.comodo === ver) {
    const e = cas.verificando.e, f = Math.min(1, cas.verificando.t / cas.verificando.dur), x = e.x - 0.8, y = CAS_CHAO - e.y - 2.6;
    c.fillStyle = '#241d31cc'; c.fillRect(x, y, 1.6, 0.25); c.fillStyle = '#ffd23f'; c.fillRect(x, y, 1.6 * f, 0.25);
  }
  // quem procura de olhos fechados enquanto os outros se escondem
  if (cas.procura && cas.fase === 'esconder') {
    c.fillStyle = '#241d31f2'; c.fillRect(0, 0, CAS_L, CAS_A);
    c.fillStyle = '#fff'; c.font = '700 0.9px system-ui'; c.fillText(`🙈 Contando… ${Math.ceil(Math.max(0, cas.t))}`, CAS_L / 2, CAS_A / 2);
  }
}
function casDesenharPorta(c, x) {
  c.fillStyle = '#6b4a2b'; c.beginPath(); c.roundRect(x - 0.6, CAS_CHAO - 2.6, 1.2, 2.6, 0.1); c.fill();
  c.fillStyle = '#8a6240'; c.fillRect(x - 0.45, CAS_CHAO - 2.45, 0.9, 2.3); c.fillStyle = '#f1c9a0'; c.beginPath(); c.arc(x + (x > CAS_L / 2 ? -0.28 : 0.28), CAS_CHAO - 1.2, 0.08, 0, 7); c.fill();
}
function casMovel(c, m) {   // móvel provisório: retângulo + emoji (trocável por imagem)
  const y = CAS_CHAO - m.top;
  c.fillStyle = m.cor; c.beginPath(); c.roundRect(m.x, y, m.w, m.top, 0.15); c.fill();
  c.fillStyle = '#ffffff2a'; c.fillRect(m.x, y, m.w, 0.14);
  c.font = `${Math.min(1.5, m.w * 0.6)}px system-ui`; c.fillStyle = '#000'; c.fillText(m.emoji, m.x + m.w / 2, y + Math.min(m.top / 2, 0.9));
}

function casHud() {
  const v = cas.voce, proc = casProcurador(), n = casVivos().length;
  $('cas-tempo').textContent = `⏱ ${Math.max(0, Math.ceil(cas.t))} s ${cas.fase === 'esconder' ? '(escondendo)' : ''}`;
  $('cas-info').textContent = cas.procura ? `🔎 Achados: ${cas.achados}/${casEscondidos().length}${cas.salvos ? ` · 🏁 ${cas.salvos}` : ''}`
    : `👁 Procurador: ${CAS_COMODOS[proc.comodo].icone} ${CAS_COMODOS[proc.comodo].nome}`;
  const a = cas.fim ? null : casAcaoAtual(), b = $('cas-acao');
  b.textContent = a?.rotulo ?? '—'; b.disabled = !a;
  document.querySelectorAll('#cas-comodos button').forEach(x => { x.setAttribute('aria-pressed', String(x.dataset.id === cas.cam)); });
  cas.cam = v.comodo;   // a tela acompanha quem joga
}
function casDesenharComodos() {
  const barra = $('cas-comodos');
  barra.replaceChildren(...Object.entries(CAS_COMODOS).map(([id, d]) => {
    const b = el('button', {
      type: 'button', textContent: `${d.icone} ${d.nome}`,
      onclick: () => { if (cas && !cas.fim && !cas.voce.esconde && !cas.voce.achado && !cas.verificando && !(cas.procura && cas.fase === 'esconder')) casIrPara(cas.voce, id); },
    });
    b.dataset.id = id;
    return b;
  }));
}

/* ---------- Controles ---------- */
function casSegurar(botao, chave) {
  const liga = e => { e.preventDefault(); casEntrada[chave] = true; botao.setPointerCapture?.(e.pointerId); };
  const desliga = () => { casEntrada[chave] = false; };
  botao.addEventListener('pointerdown', liga);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) botao.addEventListener(ev, desliga);
}
function casTecla(e, desce) {
  if (!cas || $('jogo-casa').classList.contains('hidden') || e.target.matches('input,textarea')) return;
  const k = e.key.toLowerCase();
  const mapa = { a: 'esq', arrowleft: 'esq', d: 'dir', arrowright: 'dir', w: 'pulo', arrowup: 'pulo', ' ': 'pulo' };
  if (mapa[k]) { casEntrada[mapa[k]] = desce; e.preventDefault(); }
  else if ((k === 'e' || k === 'enter') && desce && !e.repeat) { casEntrada.acao = true; if (k === 'enter') e.preventDefault(); }
}
function casToqueNaTela(e) {   // tocar/clicar num esconderijo ou porta perto de você faz a ação
  if (!cas || cas.fim) return;
  const r = $('cas-tela').getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * CAS_L;
  const a = casAcaoAtual();
  const alvo = CAS_COMODOS[cas.voce.comodo].esconderijos.find(q => Math.abs(q.x - x) < 1.1) ?? CAS_COMODOS[cas.voce.comodo].portas.find(q => Math.abs(q.x - x) < 1);
  if (alvo && a) casEntrada.acao = true;
}
function casAjustesTela() {
  casParar();
  $('cas-jogo').classList.add('hidden'); $('cas-ajustes').classList.remove('hidden');
  $('cas-ajustes').replaceChildren(
    escolha(CAS_AJUSTES, 'Você será', 'casPapel', [['procura', '🔎 Quem procura'], ['esconde', '🙈 Quem se esconde']]),
    el('button', { type: 'button', id: 'cas-comecar', textContent: '▶️ Começar', onclick: casIniciar }),
  );
}

document.addEventListener('keydown', e => casTecla(e, true));
document.addEventListener('keyup', e => casTecla(e, false));
casSegurar($('cas-esq'), 'esq'); casSegurar($('cas-dir'), 'dir'); casSegurar($('cas-pulo'), 'pulo');
$('cas-acao').addEventListener('click', () => { casEntrada.acao = true; });
$('cas-tela').addEventListener('pointerdown', casToqueNaTela);
$('cas-outra').addEventListener('click', casAjustesTela);
$('cas-sair').addEventListener('click', casAjustesTela);

JOGOS.casa = {
  nome: 'Esconde na casa', icone: '🏠',
  ajuda: [
    'Protótipo: sala e quarto, vistos de lado. Cada cômodo tem 3 esconderijos e a sala tem o pique 🏁.',
    'Procurando: espere a contagem (30 s). Depois, ande até um esconderijo e toque em Olhar. Se alguém estiver lá, toque em "Achei!". Quem você vê andando por aí é achado na hora.',
    'Se escondendo: chegue perto de um esconderijo e toque em Esconder, ou corra até o pique 🏁 para se salvar. Se o procurador te vir, acabou.',
    'Controles: ◀ ▶ andam, ⬆ pula (suba nos móveis!), o botão grande faz a ação. No computador: A D ou setas andam, W ou espaço pulam, E ou Enter fazem a ação.',
    'Os botões Sala e Quarto levam você direto para o cômodo.',
  ],
  iniciar() { casAjustesTela(); },
  parar() { casParar(); },
};
