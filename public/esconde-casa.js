'use strict';
/* Esconde-esconde na casa (vista lateral) — protótipo local. 2 cômodos (sala e quarto), 3 esconderijos em cada, um pique.
   Quem procura só precisa VER para achar. Quem está dentro de um esconderijo só é achado se o procurador olhar ali.
   Quem se esconde pode correr até o pique para se salvar (antes de ser visto).
   Desenhos provisórios feitos em código (formas simples): troque em casDesenhar/casMovel por imagens depois. */

const CAS_L = 16, CAS_A = 9, CAS_CHAO = 8;   // cada cômodo mede 16 x 9; o chão fica na altura 8
const CAS_FISICA = { grav: 26, pulo: 9.7, vel: 4.6, velBot: 3.1, aberto: 0.5 };
const CAS_TEMPOS = { esconder: 30, procurar: 150 };
const CAS_AJUSTES = { casPapel: 'procura', casDicas: 'nao' };   // sem dicas: nada marca os esconderijos, só o botão que aparece perto deles
const CAS_BOTS = [{ nome: 'Bia', cor: '#d94545' }, { nome: 'Duda', cor: '#3d8bd4' }, { nome: 'Lia', cor: '#35a67a' }];
const CAS_COR_BOT = { Bia: 0, Duda: 4, Lia: 5, 'Robô': 2 };   // posição em PERSO_CORES
/* Casa em fila: Banheiro — Quarto — Sala — Cozinha — Quintal. Cada porta liga ao cômodo vizinho.
   `tipo` escolhe o desenho do móvel em casMovel; `fundo` = não dá para subir; esconderijo `y` = altura dos pés. */
const CAS_ORDEM = ['banheiro', 'quarto', 'sala', 'cozinha', 'quintal'];
const CAS_COMODOS = {
  banheiro: {
    nome: 'Banheiro', icone: '🚿', parede: '#d4eef0', faixa: '#a9d6db', chao: '#9fb7bd',
    portas: [{ x: 15, para: 'quarto' }],
    moveis: [
      { tipo: 'banheira', x: 2, w: 4.2, top: 1.3, cor: '#f4f7fa' },
      { tipo: 'vaso', x: 7.2, w: 1.1, top: 1, cor: '#ffffff' },
      { tipo: 'armarioB', x: 9.2, w: 2.2, top: 2.2, cor: '#c98f5b' },
      { tipo: 'cesto', x: 12.2, w: 1.3, top: 1.5, cor: '#d9b06b' },
    ],
    esconderijos: [
      { id: 'banheira', nome: 'Na banheira (cortina)', x: 4.1, y: 0, esforco: 1 },
      { id: 'pia', nome: 'Debaixo da pia', x: 10.3, y: 0, esforco: 1 },
      { id: 'cesto', nome: 'Atrás do cesto', x: 12.85, y: 0, esforco: 0.9 },
    ],
  },
  quarto: {
    nome: 'Quarto', icone: '🛏️', parede: '#d9e0f2', faixa: '#b9c4e4', chao: '#a98763',
    portas: [{ x: 1, para: 'banheiro' }, { x: 15, para: 'sala' }],
    moveis: [
      { tipo: 'cama', x: 2.6, w: 3.8, top: 1, cor: '#6c8ad6' },
      { tipo: 'bau', x: 6.6, w: 2, top: 2.5, cor: '#b0793f' },
      { tipo: 'guarda', x: 10, w: 2.8, top: 3.6, cor: '#8a5a33' },
    ],
    esconderijos: [
      { id: 'cama', nome: 'Debaixo da cama', x: 4.5, y: 0, esforco: 1 },
      { id: 'bau', nome: 'Dentro do baú', x: 7.6, y: 2.5, esforco: 1.3 },
      { id: 'guarda', nome: 'Dentro do guarda-roupa', x: 11.4, y: 0, esforco: 1.4 },
      { id: 'topo', nome: 'Em cima do guarda-roupa', x: 11.4, y: 3.6, esforco: 1.2 },
    ],
  },
  sala: {
    nome: 'Sala', icone: '🛋️', parede: '#e9dcc0', faixa: '#d8c49a', chao: '#b98f5a',
    portas: [{ x: 1, para: 'quarto' }, { x: 15, para: 'cozinha' }],
    pique: { x: 8.6 },
    moveis: [
      { tipo: 'sofa', x: 2.6, w: 3, top: 1.1, cor: '#b5544b' },
      { tipo: 'estante', x: 5.3, w: 1.8, top: 2.6, cor: '#8f5f31' },
      { tipo: 'janela', x: 10.6, w: 1.8, top: 5, cor: '#7aa2e8', fundo: true },
      { tipo: 'planta', x: 13, w: 1, top: 1.3, cor: '#3f9a52' },
    ],
    esconderijos: [
      { id: 'sofa', nome: 'Atrás do sofá', x: 4.1, y: 0, esforco: 0.9 },
      { id: 'estante', nome: 'Em cima da estante', x: 6.2, y: 2.6, esforco: 1.2 },
      { id: 'cortina', nome: 'Atrás da cortina', x: 11.5, y: 0, esforco: 0.9 },
      { id: 'planta', nome: 'Atrás da planta', x: 13.5, y: 0, esforco: 0.9 },
    ],
  },
  cozinha: {
    nome: 'Cozinha', icone: '🍳', parede: '#f3e4b8', faixa: '#e2cd8a', chao: '#c9a56a',
    portas: [{ x: 1, para: 'sala' }, { x: 15, para: 'quintal' }],
    moveis: [
      { tipo: 'mesa', x: 2.6, w: 3, top: 1.2, cor: '#a8723a' },
      { tipo: 'geladeira', x: 6.9, w: 1.7, top: 2.9, cor: '#e8eef2' },
      { tipo: 'bancada', x: 9.6, w: 4.2, top: 1.4, cor: '#c9d3d9' },
    ],
    esconderijos: [
      { id: 'mesa', nome: 'Debaixo da mesa', x: 4.1, y: 0, esforco: 0.9 },
      { id: 'geladeira', nome: 'Em cima da geladeira', x: 7.75, y: 2.9, esforco: 1.2 },
      { id: 'atrasgel', nome: 'Atrás da geladeira', x: 7.75, y: 0, esforco: 1 },
      { id: 'pia', nome: 'Dentro do armário da pia', x: 12.2, y: 0, esforco: 1.3 },
    ],
  },
  quintal: {
    nome: 'Quintal', icone: '🌳', ceu: true, parede: '#9fd8f2', faixa: '#7ec06a', chao: '#6fae4f',
    portas: [{ x: 1, para: 'cozinha' }],
    moveis: [
      { tipo: 'arbusto', x: 2.8, w: 2.2, top: 1.4, cor: '#2f8f46' },
      { tipo: 'casinha', x: 7, w: 2.6, top: 1.9, cor: '#c0583b' },
      { tipo: 'arvore', x: 11.6, w: 2.2, top: 5, cor: '#7a5230', fundo: true },
    ],
    esconderijos: [
      { id: 'arbusto', nome: 'Atrás do arbusto', x: 3.9, y: 0, esforco: 0.9 },
      { id: 'casinha', nome: 'Dentro da casinha', x: 8.3, y: 0, esforco: 1.2 },
      { id: 'casinhatopo', nome: 'Em cima da casinha', x: 8.3, y: 1.9, esforco: 1 },
      { id: 'arvore', nome: 'Atrás da árvore', x: 12.7, y: 0, esforco: 0.9 },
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
    : [CAS_BOTS[0], CAS_BOTS[2]].map((b, k) => novo(b.nome, b.cor, { papel: 'escondido', x: 10 + k, plano: null, atraso: 1 + Math.random() * 3, corre: Math.random() < 0.4 })).concat(novo('Robô', '#8a5cf5', { papel: 'procurador', x: 8, ordemBusca: [], plano: null }));
  [voce, ...bots].forEach((g, i) => { g.sprite = g.eu ? PERSO.sprite(PERSO.meuLook()) : PERSO.aleatorio(i + 5, CAS_COR_BOT[g.nome] ?? 0); });   // o seu avatar; robôs sorteados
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
const casDica = e => (CAS_AJUSTES.casDicas === 'sim' ? e.nome : 'aqui');
const casNome = id => CAS_TODOS_ESCONDERIJOS.find(e => e.id === id)?.nome ?? '';

const casVizinho = (de, ate) => CAS_ORDEM[CAS_ORDEM.indexOf(de) + Math.sign(CAS_ORDEM.indexOf(ate) - CAS_ORDEM.indexOf(de))];
function casIrPara(p, comodo) {   // vai para o cômodo (vizinho pela porta, ou direto pelos botões do topo) e chega pela porta de volta
  if (p.comodo === comodo) return;
  const portas = CAS_COMODOS[comodo].portas;
  const porta = portas.find(q => q.para === casVizinho(comodo, p.comodo)) ?? portas[0];
  p.comodo = comodo; p.x = porta.x + (porta.x > CAS_L / 2 ? -0.9 : 0.9); p.y = CAS_CHAO; p.vy = 0; p.noChao = true;
}
function casPorta(p) { return CAS_COMODOS[p.comodo].portas.find(q => Math.abs(q.x - p.x) < 0.95 && p.noChao); }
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
  if (cas.online) return CasOnline.acao();
  const v = cas.voce;
  if (cas.fase === 'esconder' && cas.procura) return null;
  if (v.papel === 'escondido') {
    if (v.esconde) return { rotulo: '🚪 Sair do esconderijo', fazer: () => { v.esconde = null; casAviso('Você saiu do esconderijo.'); } };
    const e = casPerto(v);
    if (e && !casOcupante(v.comodo, e.id)) return { rotulo: `🙈 Esconder ${casDica(e)}`, fazer: () => { v.esconde = e.id; v.x = e.x; casAviso(`Escondido: ${e.nome}. Fique quietinho!`); } };
    const porta = casPorta(v);
    if (porta) return { rotulo: `🚪 Ir para ${CAS_COMODOS[porta.para].nome}`, fazer: () => casIrPara(v, porta.para) };
    return null;
  }
  if (cas.confirmar) { const h = cas.confirmar.h; return { rotulo: `✋ Achei ${h.nome}!`, fazer: () => { casAchar(h, v); cas.confirmar = null; } }; }
  if (cas.verificando) return null;
  const e = casPerto(v);
  if (e) return { rotulo: `🔍 Olhar ${casDica(e)}`, fazer: () => { cas.verificando = { e, comodo: v.comodo, t: 0, dur: e.esforco }; casAviso(CAS_AJUSTES.casDicas === 'sim' ? `Olhando ${e.nome.toLowerCase()}…` : 'Olhando…'); } };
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
  if (p.comodo !== comodo) { const prox = casVizinho(p.comodo, comodo), porta = CAS_COMODOS[p.comodo].portas.find(q => q.para === prox); if (casAndarAte(p, porta.x, dt)) casIrPara(p, prox); return false; }
  return casAndarAte(p, x, dt);
}
function casBotEscondido(b, dt) {
  if (b.achado || b.salvo) return;
  if (!b.plano) {   // só esconderijos no chão: os de cima ficam para as pessoas
    const chao = CAS_TODOS_ESCONDERIJOS.filter(e => e.y === 0 && !casOcupante(e.comodo, e.id));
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
    if (!s.ordemBusca.length) {
      const dist = e => Math.abs(CAS_ORDEM.indexOf(e.comodo) - CAS_ORDEM.indexOf(s.comodo));
      s.ordemBusca = CAS_TODOS_ESCONDERIJOS.map(e => ({ e, k: dist(e) * 3 + Math.random() * 4 })).sort((a, b) => a.k - b.k).map(o => o.e);
    }
    s.plano = { alvo: s.ordemBusca.shift(), tempo: 25 };
  }
  s.plano.tempo -= dt;
  const { alvo } = s.plano;
  if (casRotaAte(s, alvo.comodo, alvo.x, dt)) { if (alvo.y > 0) { s.y = CAS_CHAO - alvo.y; s.vy = 0; s.noChao = true; }   // o robô também "sobe" nos móveis altos
      cas.verificando = { e: alvo, comodo: alvo.comodo, t: 0, dur: alvo.esforco + 0.4 }; s.plano = null; }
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
  if (cas.online) return casAtualizarOnline(dt);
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
  if (comodo.ceu) { casCirc(c, 13.5, 1.4, 0.8, '#ffe27a'); for (const [nx, ny] of [[3, 1.6], [8, 1.1]]) { casCirc(c, nx, ny, 0.5, '#fff'); casCirc(c, nx + 0.6, ny + 0.1, 0.4, '#fff'); casCirc(c, nx - 0.5, ny + 0.15, 0.35, '#fff'); } c.fillStyle = comodo.faixa; c.fillRect(0, CAS_CHAO - 1.2, CAS_L, 1.2); }
  else { c.fillStyle = comodo.faixa; c.fillRect(0, CAS_CHAO - 1.6, CAS_L, 0.25); }
  c.fillStyle = comodo.chao; c.fillRect(0, CAS_CHAO, CAS_L, CAS_A - CAS_CHAO);
  c.fillStyle = '#0002'; c.fillRect(0, CAS_CHAO, CAS_L, 0.08);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const p of comodo.portas) casDesenharPorta(c, p.x);
  if (comodo.pique) {   // pique: poste com bandeira
    const px = comodo.pique.x; casRet(c, px - 0.06, CAS_CHAO - 2.2, 0.12, 2.2, '#5f6b73', 0.03);
    c.fillStyle = '#e5484d'; c.beginPath(); c.moveTo(px + 0.06, CAS_CHAO - 2.2); c.lineTo(px + 1.1, CAS_CHAO - 1.85); c.lineTo(px + 0.06, CAS_CHAO - 1.5); c.fill();
    c.fillStyle = '#ffffff55'; c.beginPath(); c.ellipse(px, CAS_CHAO + 0.2, 0.9, 0.18, 0, 0, 6.283); c.fill();
    c.font = '700 0.32px system-ui'; c.fillStyle = '#241d31'; c.fillText('PIQUE', px, CAS_CHAO + 0.55); }
  for (const m of [...comodo.moveis].sort((a, b) => (b.fundo ? 1 : 0) - (a.fundo ? 1 : 0))) casMovel(c, m);
  // marcas dos esconderijos
  for (const e of comodo.esconderijos) {
    const px = e.x, py = CAS_CHAO - e.y - 0.1;
    const vazio = cas.vazios[e.id] > 0, perto = cas.voce.comodo === ver && casPerto(cas.voce)?.id === e.id;
    const dica = CAS_AJUSTES.casDicas === 'sim';
    if (vazio || dica) { c.font = '700 0.5px system-ui'; c.fillStyle = vazio ? '#2fa84f' : perto ? '#ffd23f' : '#241d3199'; c.fillText(vazio ? '✔' : cas.procura ? '?' : '🙈', px, py - 2.05); }
    if (perto && dica) { c.strokeStyle = '#ffd23f'; c.lineWidth = 0.07; c.setLineDash([0.25, 0.2]); c.strokeRect(px - 0.85, py - 1.95, 1.7, 2.05); c.setLineDash([]); }
  }
  // quem aparece: o que está à mostra no cômodo (escondidos só aparecem para si mesmos)
  const lista = cas.gente.filter(g => g.comodo === ver && g.visivel !== false && (!g.esconde || g.eu || cas.voce.achado || cas.voce.salvo) && !g.salvo).sort((a, b) => a.y - b.y);
  const usados = [];
  for (const g of lista) {
    const tam = 1.7, cinza = g.achado;
    const nivel = usados.filter(u => Math.abs(u - g.x) < 1.5).length; usados.push(g.x);
    esdPersonagem(c, g.x, g.y - 0.2 * tam, g.face > 0 ? 0 : Math.PI, cinza ? '#9a9aa6' : g.cor, { procurador: g.papel === 'procurador', tam, alfa: g.esconde ? 0.45 : cinza ? 0.7 : 1, sprite: g.sprite, g, lateral: true, cinza });
    c.font = '700 0.34px system-ui'; c.fillStyle = '#241d31'; c.fillText(g.achado ? `👁 ${g.ordem}º ${g.nome}` : g.nome, g.x, g.y - (g.sprite ? 2.2 : 1.45) - nivel * 0.4);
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
/* Móveis desenhados em código (formas simples). Para usar arte própria, troque o corpo de casMovel por drawImage. */
function casRet(c, x, y, w, h, cor, r = 0.08) { c.fillStyle = cor; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function casCirc(c, x, y, r, cor) { c.fillStyle = cor; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); }
function casMovel(c, m) {
  const { x, w, top, cor } = m, y = CAS_CHAO - top, base = CAS_CHAO, meio = x + w / 2, sombra = '#00000026', brilho = '#ffffff40';
  c.save();
  switch (m.tipo) {
    case 'sofa':
      casRet(c, x, y, w, top, cor, 0.25); casRet(c, x + 0.15, y - 0.55, w - 0.3, 0.75, '#c8665c', 0.3);
      casRet(c, x + 0.2, y + 0.1, w * 0.42, top * 0.55, '#cf7168', 0.18); casRet(c, x + w * 0.52, y + 0.1, w * 0.42, top * 0.55, '#cf7168', 0.18);
      casRet(c, x + 0.1, base - 0.15, 0.2, 0.15, '#4a2f1d', 0); casRet(c, x + w - 0.3, base - 0.15, 0.2, 0.15, '#4a2f1d', 0); break;
    case 'estante':
      casRet(c, x, y, w, top, '#8f5f31', 0.1);
      for (let k = 0; k < 3; k++) { casRet(c, x + 0.12, y + 0.2 + k * (top - 0.4) / 3, w - 0.24, 0.07, '#5f3c1c', 0); }
      ['#e5484d', '#0091ff', '#ffd23f', '#2fa84f', '#8a5cf5', '#ff8a3d'].forEach((k, i) => casRet(c, x + 0.2 + (i % 3) * 0.45, y + 0.28 + Math.floor(i / 3) * 0.8 - (i % 2) * 0.05, 0.3, 0.52 - 0.0, k, 0.03)); break;
    case 'janela':   // janela com cortina
      casRet(c, x, y - 0.4, w, 2.6, '#cfe8ff', 0.1); casRet(c, x + w / 2 - 0.04, y - 0.4, 0.08, 2.6, '#fff', 0);
      c.fillStyle = '#e46b8f'; c.beginPath(); c.moveTo(x - 0.35, y - 0.6); c.lineTo(x + 0.55, y - 0.6); c.quadraticCurveTo(x + 0.2, y + 1.2, x + 0.55, base); c.lineTo(x - 0.35, base); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x + w + 0.35, y - 0.6); c.lineTo(x + w - 0.55, y - 0.6); c.quadraticCurveTo(x + w - 0.2, y + 1.2, x + w - 0.55, base); c.lineTo(x + w + 0.35, base); c.closePath(); c.fill(); break;
    case 'planta':
      casRet(c, x + 0.1, base - 0.7, w - 0.2, 0.7, '#c0583b', 0.1);
      for (const [dx, dy, r] of [[0.5, -1.3, 0.5], [0.15, -1, 0.4], [0.85, -1, 0.4], [0.5, -0.85, 0.45]]) casCirc(c, x + dx, base + dy + 0.2, r, '#3f9a52'); break;
    case 'cama':
      casRet(c, x, base - 0.75, w, 0.75, '#6a4a2b', 0.1); casRet(c, x + 0.1, y, w - 0.2, 0.5, '#e9edf7', 0.2);
      casRet(c, x + 1.3, y - 0.02, w - 1.5, 0.56, cor, 0.2); casRet(c, x + 0.2, y - 0.2, 0.9, 0.38, '#fff', 0.18);
      casRet(c, x - 0.1, y - 0.8, 0.28, base - y + 0.8, '#6a4a2b', 0.08); casRet(c, x + w - 0.18, y - 0.3, 0.28, base - y + 0.3, '#6a4a2b', 0.08); break;
    case 'bau':
      casRet(c, x, y, w, top, cor, 0.14); casRet(c, x, y, w, 0.3, '#8c5c2b', 0.1); casRet(c, x + w / 2 - 0.12, y + 0.35, 0.24, 0.3, '#ffd23f', 0.05);
      c.fillStyle = sombra; c.fillRect(x, base - 0.1, w, 0.1); break;
    case 'guarda':
      casRet(c, x, y, w, top, cor, 0.1); casRet(c, x + 0.15, y + 0.15, w / 2 - 0.2, top - 0.3, '#a06c3c', 0.06); casRet(c, x + w / 2 + 0.05, y + 0.15, w / 2 - 0.2, top - 0.3, '#a06c3c', 0.06);
      casCirc(c, x + w / 2 - 0.2, y + top / 2, 0.07, '#f1c9a0'); casCirc(c, x + w / 2 + 0.2, y + top / 2, 0.07, '#f1c9a0'); break;
    case 'mesa':
      casRet(c, x, y, w, 0.25, cor, 0.08); casRet(c, x + 0.2, y + 0.25, 0.22, top - 0.25, '#7e5328', 0.02); casRet(c, x + w - 0.42, y + 0.25, 0.22, top - 0.25, '#7e5328', 0.02);
      casCirc(c, x + w * 0.3, y - 0.12, 0.2, '#fff'); casRet(c, x + w * 0.6, y - 0.32, 0.3, 0.32, '#e5484d', 0.06); break;
    case 'geladeira':
      casRet(c, x, y, w, top, cor, 0.12); casRet(c, x + 0.05, y + top * 0.35, w - 0.1, 0.05, '#9fb0ba', 0); casRet(c, x + w - 0.3, y + 0.3, 0.07, 0.5, '#7b8a93', 0.03); casRet(c, x + w - 0.3, y + top * 0.35 + 0.25, 0.07, 0.6, '#7b8a93', 0.03); break;
    case 'bancada':
      casRet(c, x, y, w, top, '#b8c4cc', 0.06); casRet(c, x - 0.05, y - 0.05, w + 0.1, 0.18, '#8e9ba3', 0.05);
      for (let k = 0; k < 2; k++) casRet(c, x + 0.2 + k * (w / 2), y + 0.3, w / 2 - 0.4, top - 0.4, '#a5b2bb', 0.05);
      casRet(c, x + 0.4, y - 0.4, 1.0, 0.35, '#5f6b73', 0.06); casCirc(c, x + w - 0.8, y - 0.15, 0.17, '#ff8a3d'); casCirc(c, x + w - 0.4, y - 0.15, 0.17, '#e5484d'); break;
    case 'banheira':
      casRet(c, x, y, w, top, '#f4f7fa', 0.35); casRet(c, x + 0.25, y + 0.15, w - 0.5, 0.3, '#9ed8f0', 0.15);
      for (let k = 0; k < 4; k++) casCirc(c, x + 0.6 + k * 0.9, y - 0.05 - (k % 2) * 0.2, 0.18, '#ffffffcc'); break;
    case 'vaso':
      casRet(c, x + 0.1, y - 0.7, w - 0.2, 0.9, '#fff', 0.15); casRet(c, x, y + 0.1, w + 0.1, 0.4, '#eef2f5', 0.15); casRet(c, x + 0.2, base - 0.5, w - 0.3, 0.5, '#dfe6ea', 0.1); break;
    case 'armarioB':
      casRet(c, x, y, w, top, cor, 0.08); casRet(c, x + 0.15, y + 0.15, w / 2 - 0.2, top - 0.3, '#d8a773', 0.05); casRet(c, x + w / 2 + 0.05, y + 0.15, w / 2 - 0.2, top - 0.3, '#d8a773', 0.05);
      casRet(c, x + w * 0.2, y - 0.6, w * 0.6, 0.6, '#cfeaf2', 0.06); break;
    case 'cesto':
      casRet(c, x, y, w, top, cor, 0.2); c.fillStyle = '#00000022'; for (let k = 1; k < 4; k++) c.fillRect(x, y + k * top / 4, w, 0.04);
      casRet(c, x + 0.1, y - 0.2, w - 0.2, 0.35, '#e46b8f', 0.15); break;
    case 'arbusto':
      for (const [dx, dy, r] of [[0.5, 0.7, 0.75], [1.1, 0.6, 0.85], [1.7, 0.7, 0.7]]) casCirc(c, x + dx, base - dy, r, cor);
      casCirc(c, x + 0.7, base - 1.0, 0.1, '#ff6b8a'); casCirc(c, x + 1.5, base - 1.2, 0.1, '#ffd23f'); break;
    case 'casinha':
      casRet(c, x, y + 0.5, w, top - 0.5, cor, 0.06); c.fillStyle = '#7a3a28'; c.beginPath(); c.moveTo(x - 0.2, y + 0.55); c.lineTo(x + w / 2, y - 0.3); c.lineTo(x + w + 0.2, y + 0.55); c.closePath(); c.fill();
      c.fillStyle = '#2b1d14'; c.beginPath(); c.arc(x + w / 2, base - 0.55, 0.5, Math.PI, 0); c.lineTo(x + w / 2 + 0.5, base); c.lineTo(x + w / 2 - 0.5, base); c.closePath(); c.fill(); break;
    case 'arvore':
      casRet(c, x + w / 2 - 0.3, base - 3.2, 0.6, 3.2, '#7a5230', 0.1);
      for (const [dx, dy, r] of [[0, -4, 1.2], [-0.9, -3.4, 1], [0.9, -3.4, 1], [0, -3.2, 1.1]]) casCirc(c, meio + dx, base + dy, r, '#2f8f46');
      casCirc(c, meio - 0.5, base - 4.1, 0.12, '#e5484d'); casCirc(c, meio + 0.7, base - 3.5, 0.12, '#e5484d'); break;
    default: casRet(c, x, y, w, top, cor, 0.1);
  }
  if (top > 0 && !m.fundo) { c.fillStyle = brilho; c.fillRect(x + 0.05, y - 0.01, w - 0.1, 0.05); }
  c.restore();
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
    escolha(CAS_AJUSTES, 'Dicas nos esconderijos', 'casDicas', [['nao', '🕵️ Sem dicas'], ['sim', '💡 Com dicas']]),
    el('button', { type: 'button', id: 'cas-comecar', textContent: '▶️ Começar', onclick: casIniciar }),
    el('button', { type: 'button', id: 'cas-online', textContent: '🌐 Jogar online com amigos', onclick: () => CasOnline.abrir() }),
  );
}

document.addEventListener('keydown', e => casTecla(e, true));
document.addEventListener('keyup', e => casTecla(e, false));
casSegurar($('cas-esq'), 'esq'); casSegurar($('cas-dir'), 'dir'); casSegurar($('cas-pulo'), 'pulo');
$('cas-acao').addEventListener('click', () => { casEntrada.acao = true; });
$('cas-tela').addEventListener('pointerdown', casToqueNaTela);
$('cas-outra').addEventListener('click', () => (cas?.online ? CasOnline.outra() : casAjustesTela()));
$('cas-sair').addEventListener('click', () => (cas?.online || CasOnline.aberta() ? CasOnline.sair() : casAjustesTela()));

JOGOS.casa = {
  nome: 'Esconde na casa', icone: '🏠',
  ajuda: [
    'Protótipo: casa vista de lado com 5 cômodos em fila (banheiro, quarto, sala, cozinha e quintal) e quase 20 esconderijos. O pique 🏁 fica na sala.',
    'Procurando: espere a contagem (30 s). Depois, ande até um esconderijo e toque em Olhar. Se alguém estiver lá, toque em "Achei!". Quem você vê andando por aí é achado na hora.',
    'Se escondendo: chegue perto de um esconderijo e toque em Esconder, ou corra até o pique 🏁 para se salvar. Se o procurador te vir, acabou.',
    'Controles: ◀ ▶ andam, ⬆ pula (suba nos móveis!), o botão grande faz a ação. No computador: A D ou setas andam, W ou espaço pulam, E ou Enter fazem a ação.',
    'Os botões dos cômodos, no topo, levam você direto para lá.',
  ],
  iniciar() { casAjustesTela(); },
  parar() { CasOnline.fechar(); casParar(); },
};
