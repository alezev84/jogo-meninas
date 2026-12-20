'use strict';
/* Esconde-esconde, protótipo local (vista de cima). Você procura 3 bots ou se esconde de 1 bot procurador.
   Regras de visão e movimento: regras-esconde.js. Aqui: desenho em canvas, controles (2 analógicos / teclado + mouse) e bots.
   Para trocar os desenhos por imagens depois, basta alterar as funções esdPersonagem e esdTile (um só lugar). */

const ESD = RegrasEsconde;
const ESD_AJUSTES = { esdPapel: 'procura', esdCaptura: 'ver', esdTam: 'medio', esdDens: 'normal', esdBots: '0' };
const ESD_TEMPOS = { contagem: 8, procura: 90, esconde: 60 };
const ESD_VEL = { jogador: 3.6, escondido: 3.2, procurador: 3.1 };
const ESD_VISAO_ESCONDIDO = { alcance: 5.5, fov: Math.PI * 2 };   // quem se esconde enxerga em volta, mas perto
const ESD_PALETA = { piso: '#c79f6b', piso2: '#bd9561', telhado: '#a8483c', telhado2: '#8c3a30', chao: '#d9c9a3', chao2: '#d3c29a', parede: '#6b5b73', arvore: '#2f7d4f', copa: '#3fa166', caixa: '#b9824a', caixa2: '#8f5f31', arbusto: '#6fc25a', arbusto2: '#4a9e48', arbusto3: '#a3dc7a', pinheiro: '#1f6b46', pinheiro2: '#2c8a58', barril: '#a8683a', barril2: '#7c4a26', pedra: '#9ca0a8', pedra2: '#74777f' };
const esdHash = (i, j) => (Math.imul(i + 11, 73856093) ^ Math.imul(j + 7, 19349663)) >>> 0;
const ESD_BOTS = [{ nome: 'Bia', cor: '#d94545' }, { nome: 'Duda', cor: '#3d8bd4' }, { nome: 'Leo', cor: '#f2c72e' }];
const ESD_COR_BOT = { Bia: 0, Duda: 4, Leo: 6, 'Robô': 7 };   // posição em PERSO_CORES
const ESD_COR_VOCE = '#6d3fd1';

let esd = null;   // partida atual
const esdCapturaAtual = () => (esd?.online ? esd.captura : ESD_AJUSTES.esdCaptura);
const esdEntrada = { mx: 0, my: 0, teclas: new Set(), mira: -1e9, angMira: 0, giro: 0 };

/* ---------- Desenhos (trocáveis por imagens) ---------- */
function esdPersonagem(c, x, y, ang, cor, { procurador = false, tam = 1, alfa = 1, sprite = null, g = null, lateral = false, cinza = false } = {}) {
  if (sprite) return PERSO.desenhar(c, sprite, { x, y, tam, alfa, aro: cor, procurador, ang: lateral ? null : ang, g, cinza });   // avatar do jogador (personagem.js)
  c.save(); c.globalAlpha = alfa; c.translate(x, y); c.scale(tam, tam);
  c.fillStyle = '#0003'; c.beginPath(); c.ellipse(0, 0.16, 0.34, 0.16, 0, 0, 7); c.fill();           // sombra
  c.fillStyle = cor; c.beginPath(); c.roundRect(-0.22, -0.28, 0.44, 0.5, 0.14); c.fill();               // corpo
  c.fillStyle = '#f1c9a0'; c.beginPath(); c.arc(0, -0.34, 0.2, 0, 7); c.fill();                          // cabeça
  c.fillStyle = procurador ? '#241d31' : '#5b3a1e'; c.beginPath(); c.arc(0, -0.38, 0.2, Math.PI, 0); c.fill();   // cabelo / boné
  if (procurador) { c.fillRect(-0.04, -0.4, 0.34, 0.07); }                                               // aba do boné
  c.fillStyle = '#241d31'; const ox = Math.cos(ang) * 0.09, oy = Math.sin(ang) * 0.05;                   // olhos mostram para onde olha
  c.beginPath(); c.arc(-0.07 + ox, -0.32 + oy, 0.03, 0, 7); c.arc(0.07 + ox, -0.32 + oy, 0.03, 0, 7); c.fill();
  c.restore();
}
function esdTile(c, t, i, j, tom, dentro = false) {
  const P = ESD_PALETA;
  if (t === ESD.T.PAREDE) { c.fillStyle = P.parede; c.fillRect(i, j, 1, 1); c.fillStyle = '#ffffff22'; c.fillRect(i, j, 1, 0.12); return; }
  c.fillStyle = dentro ? (tom ? P.piso : P.piso2) : tom ? P.chao : P.chao2; c.fillRect(i, j, 1, 1);
  const h = esdHash(i, j);
  if (t === ESD.T.CHAO && !dentro) {   // enfeites discretos no chão: tufos de grama e florzinhas
    if (h % 9 === 0) { c.strokeStyle = '#a89d74'; c.lineWidth = 0.04; c.beginPath(); const x = i + 0.2 + (h % 5) * 0.12, y = j + 0.7; c.moveTo(x, y); c.lineTo(x - 0.05, y - 0.16); c.moveTo(x + 0.08, y); c.lineTo(x + 0.1, y - 0.2); c.moveTo(x + 0.16, y); c.lineTo(x + 0.22, y - 0.13); c.stroke(); }
    else if (h % 31 === 0) { c.fillStyle = h % 2 ? '#f08cb0' : '#f6d55c'; c.beginPath(); c.arc(i + 0.3 + (h % 4) * 0.13, j + 0.4 + (h % 3) * 0.12, 0.055, 0, 7); c.fill(); }
    return;
  }
  if (t === ESD.T.CAIXA) {
    c.fillStyle = P.caixa2; c.fillRect(i + 0.06, j + 0.1, 0.88, 0.88); c.fillStyle = P.caixa; c.fillRect(i + 0.06, j + 0.04, 0.88, 0.8);
    c.strokeStyle = P.caixa2; c.lineWidth = 0.05; c.strokeRect(i + 0.14, j + 0.12, 0.72, 0.64); c.beginPath(); c.moveTo(i + 0.14, j + 0.12); c.lineTo(i + 0.86, j + 0.76); c.stroke();
  } else if (t === ESD.T.BARRIL) {   // visto de cima: tampa redonda com aros
    c.fillStyle = '#0000002e'; c.beginPath(); c.ellipse(i + 0.54, j + 0.62, 0.43, 0.38, 0, 0, 7); c.fill();
    c.fillStyle = P.barril2; c.beginPath(); c.arc(i + 0.5, j + 0.52, 0.43, 0, 7); c.fill();
    c.fillStyle = P.barril; c.beginPath(); c.arc(i + 0.5, j + 0.48, 0.38, 0, 7); c.fill();
    c.strokeStyle = P.barril2; c.lineWidth = 0.05; c.beginPath(); c.arc(i + 0.5, j + 0.48, 0.27, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(i + 0.14, j + 0.48); c.lineTo(i + 0.86, j + 0.48); c.stroke();
    c.fillStyle = '#ffffff40'; c.beginPath(); c.arc(i + 0.4, j + 0.36, 0.1, 0, 7); c.fill();
  } else if (t === ESD.T.PEDRA) {
    const pts = [[0.12, 0.62], [0.2, 0.28], [0.5, 0.12], [0.82, 0.3], [0.9, 0.66], [0.6, 0.88], [0.28, 0.84]];
    c.fillStyle = '#0000002a'; c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(i + x + 0.04, j + y + 0.07) : c.moveTo(i + x + 0.04, j + y + 0.07))); c.fill();
    c.fillStyle = P.pedra2; c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(i + x, j + y) : c.moveTo(i + x, j + y))); c.closePath(); c.fill();
    c.fillStyle = P.pedra; c.beginPath(); c.moveTo(i + 0.2, j + 0.3); c.lineTo(i + 0.5, j + 0.14); c.lineTo(i + 0.8, j + 0.3); c.lineTo(i + 0.6, j + 0.5); c.lineTo(i + 0.3, j + 0.52); c.closePath(); c.fill();
  } else if (t === ESD.T.ARVORE) esdArvore(c, i, j, h);
}
function esdArvore(c, i, j, h) {   // uma árvore por casa: copa redonda ou pinheiro (varia pela posição), copas se encostam e formam parede
  const P = ESD_PALETA, x = i + 0.5, y = j + 0.5;
  c.fillStyle = '#00000030'; c.beginPath(); c.ellipse(x + 0.06, y + 0.2, 0.5, 0.36, 0, 0, 7); c.fill();
  if (h % 3 === 0) {   // pinheiro: três camadas de triângulos
    c.fillStyle = '#5b3b22'; c.fillRect(x - 0.06, y + 0.3, 0.12, 0.2);
    [[0.5, 0.36, P.pinheiro], [0.38, 0.12, P.pinheiro2], [0.26, -0.1, P.pinheiro]].forEach(([w, dy, cor]) => {
      c.fillStyle = cor; c.beginPath(); c.moveTo(x, y + dy - 0.34); c.lineTo(x + w + 0.08, y + dy + 0.16); c.lineTo(x - w - 0.08, y + dy + 0.16); c.closePath(); c.fill();
    });
    c.fillStyle = '#ffffff22'; c.beginPath(); c.moveTo(x, y - 0.44); c.lineTo(x + 0.12, y - 0.22); c.lineTo(x - 0.04, y - 0.22); c.closePath(); c.fill();
  } else {   // copa arredondada, formada por bolas
    const verde = h % 2 ? P.arvore : '#2a8a58', claro = h % 2 ? P.copa : '#4cb476';
    c.fillStyle = '#5b3b22'; c.fillRect(x - 0.06, y + 0.28, 0.12, 0.2);
    c.fillStyle = verde; c.beginPath(); c.arc(x, y - 0.02, 0.5, 0, 7); c.arc(x - 0.26, y + 0.12, 0.3, 0, 7); c.arc(x + 0.26, y + 0.12, 0.3, 0, 7); c.fill();
    c.fillStyle = claro; c.beginPath(); c.arc(x - 0.1, y - 0.12, 0.3, 0, 7); c.arc(x + 0.14, y - 0.02, 0.2, 0, 7); c.fill();
    c.fillStyle = '#ffffff2e'; c.beginPath(); c.arc(x - 0.2, y - 0.22, 0.1, 0, 7); c.fill();
    if (h % 7 === 0) { c.fillStyle = '#e5484d'; c.beginPath(); c.arc(x + 0.2, y + 0.08, 0.05, 0, 7); c.arc(x - 0.22, y + 0.02, 0.05, 0, 7); c.fill(); }   // frutinhas
  }
}
function esdTelhado(c, i, j) {   // telhado de uma casa (tampa o que tem dentro enquanto você está fora)
  const P = ESD_PALETA; c.fillStyle = (i + j) % 2 ? P.telhado : P.telhado2; c.fillRect(i, j, 1, 1);
  c.fillStyle = '#ffffff1f'; c.fillRect(i, j, 1, 0.1); c.fillStyle = '#0000001f'; c.fillRect(i, j + 0.9, 1, 0.1);
}
function esdArbusto(c, i, j) {   // arbusto claro, desenhado por cima de quem está dentro
  const P = ESD_PALETA, h = esdHash(i, j); c.globalAlpha = 0.9;
  c.fillStyle = P.arbusto2; c.beginPath(); c.arc(i + 0.5, j + 0.58, 0.5, 0, 7); c.arc(i + 0.22, j + 0.6, 0.3, 0, 7); c.arc(i + 0.78, j + 0.6, 0.3, 0, 7); c.fill();
  c.fillStyle = P.arbusto; c.beginPath(); c.arc(i + 0.4, j + 0.42, 0.34, 0, 7); c.arc(i + 0.64, j + 0.48, 0.3, 0, 7); c.arc(i + 0.3, j + 0.62, 0.22, 0, 7); c.fill();
  c.fillStyle = P.arbusto3; c.beginPath(); c.arc(i + 0.36, j + 0.34, 0.14, 0, 7); c.arc(i + 0.62, j + 0.42, 0.1, 0, 7); c.fill();
  if (h % 4 === 0) { c.fillStyle = h % 8 === 0 ? '#f6d55c' : '#f08cb0'; c.beginPath(); c.arc(i + 0.3 + (h % 5) * 0.1, j + 0.55, 0.05, 0, 7); c.arc(i + 0.62, j + 0.35 + (h % 3) * 0.1, 0.05, 0, 7); c.fill(); }
  c.globalAlpha = 1;
}

/* ---------- Partida ---------- */
function esdPontoLonge(pontos, centro, d = 6) {
  let p, k = 0;
  do p = pontos.livres[Math.floor(Math.random() * pontos.livres.length)]; while (Math.hypot(p.x - centro.x, p.y - centro.y) < d && ++k < 100);
  return p;
}
function esdIniciar() {
  const mapa = ESD.criarMapa({ tam: ESD_AJUSTES.esdTam, dens: ESD_AJUSTES.esdDens, seed: Math.floor(Math.random() * 1e9) }), pontos = ESD.casas(mapa), papel = ESD_AJUSTES.esdPapel, procura = papel === 'procura';
  const sorteia = lista => lista[Math.floor(Math.random() * lista.length)];
  const longe = (p, q, d) => Math.hypot(p.x - q.x, p.y - q.y) >= d;
  const centro = mapa.centro;
  const base = { alvo: null, rota: [], espera: 0, olhar: 0, visto: 0 };
  const escondidos = ESD_BOTS.slice(0, procura ? 3 : 2).map(b => {
    let p; do p = sorteia(pontos.livres); while (!longe(p, centro, 6));
    return { ...base, ...b, x: p.x, y: p.y, ang: Math.random() * 6.28, papel: 'escondido', achado: false };
  });
  const ini = procura ? centro : esdPontoLonge(pontos, centro);
  const voce = { ...base, nome: 'Você', cor: ESD_COR_VOCE, x: ini.x, y: ini.y, ang: 0, papel: procura ? 'procurador' : 'escondido', achado: false, eu: true };
  const bot = procura ? null : { ...base, nome: 'Robô', cor: '#f0a030', x: centro.x, y: centro.y, ang: Math.PI / 2, papel: 'procurador' };
  esd = { mapa, pontos, procura, gente: [voce, ...escondidos, ...(bot ? [bot] : [])], voce, fase: 'contagem', t: ESD_TEMPOS.contagem, total: 0, fim: false, aviso: '', ultimo: performance.now() };
  esd.gente.forEach((g, k) => { g.sprite = g.eu ? PERSO.sprite(PERSO.meuLook()) : PERSO.aleatorio(k + 3, ESD_COR_BOT[g.nome] ?? 0); });   // o seu avatar; robôs sorteados
  esd.total = esd.gente.filter(g => g.papel === 'escondido' && !g.eu).length;
  $('esd-ajustes').classList.add('hidden'); $('esd-jogo').classList.remove('hidden'); $('esd-outra').classList.add('hidden');
  esdAviso(procura ? 'Os bots estão se escondendo! Espere a contagem.' : 'Corra e se esconda! O procurador vem logo.');
  cancelAnimationFrame(esd.raf); esd.raf = requestAnimationFrame(esdQuadro);
}

function esdAviso(texto) { if (esd) esd.aviso = texto; $('esd-status').textContent = texto; }
const esdProcuradores = () => esd.gente.filter(g => g.papel === 'procurador');
const esdEscondidos = () => esd.gente.filter(g => g.papel === 'escondido' && !g.achado);

function esdFinalizar(ganhou, texto) {
  esd.fim = true; esd.fase = 'fim';
  esdAviso(texto);
  $('esd-outra').classList.remove('hidden');
  $('esd-outra').focus({ preventScroll: true });
}

function esdAchar(alvo, por) {
  alvo.achado = true; alvo.ordem = esd.ordem = (esd.ordem ?? 0) + 1;
  const restantes = esdEscondidos().filter(g => !g.eu).length;
  if (alvo.eu) return esdFinalizar(false, `${por.nome === 'Você' ? '' : `${por.nome} `}achou você! Fim de jogo 🏁 (aos ${Math.round(ESD_TEMPOS.esconde - esd.t)} s)`);
  if (esd.procura) {
    if (!restantes) return esdFinalizar(true, `Você achou todos! 🏆 Faltavam ${Math.round(esd.t)} s.`);
    esdAviso(`Você achou ${alvo.nome}! Faltam ${restantes}.`);
  } else esdAviso(`${alvo.nome} foi achado(a). Você ainda está escondido!`);
}

/* ---------- Bots ---------- */
function esdBotEscondido(b, dt) {
  const { mapa, pontos } = esd, ameaca = esdProcuradores().find(p => Math.hypot(p.x - b.x, p.y - b.y) < 4.5);
  b.espera -= dt;
  if (!b.rota.length && (b.espera <= 0 || ameaca)) {
    const pool = Math.random() < 0.65 ? pontos.arbustos : pontos.cantos;
    const longeDeTodos = pool.filter(p => esdProcuradores().every(s => Math.hypot(s.x - p.x, s.y - p.y) > 6));
    const dest = longeDeTodos.length ? longeDeTodos[Math.floor(Math.random() * longeDeTodos.length)] : pool[Math.floor(Math.random() * pool.length)];
    b.rota = ESD.caminho(mapa, b, dest); b.espera = 5 + Math.random() * 6;
  }
  esdSeguirRota(b, ESD_VEL.escondido * (ameaca ? 1.1 : 0.85), dt);
}

function esdBotProcurador(b, dt) {
  const { mapa, pontos } = esd;
  const alvos = esdEscondidos();
  b.olhar -= dt;
  if (!b.rota.length) {
    b.espera -= dt;
    if (b.espera <= 0) {   // próximo ponto de busca: arbustos e portas, de preferência longe de onde já passou
      const dest = Math.random() < 0.7 ? pontos.arbustos[Math.floor(Math.random() * pontos.arbustos.length)] : pontos.livres[Math.floor(Math.random() * pontos.livres.length)];
      b.rota = ESD.caminho(mapa, b, dest); b.espera = 0.4 + Math.random() * 1.2;
    }
    b.ang += dt * 1.6;   // gira olhando em volta
  }
  const antes = { x: b.x, y: b.y };
  esdSeguirRota(b, ESD_VEL.procurador, dt, false);
  if (b.x !== antes.x || b.y !== antes.y) b.ang = Math.atan2(b.y - antes.y, b.x - antes.x) + Math.sin(performance.now() / 400) * 0.5;
  esdDetectar(b, alvos, dt, 0.35, 0.6);
}

function esdSeguirRota(b, vel, dt, virar = true) {
  if (!b.rota.length) return;
  const p = b.rota[0], d = Math.hypot(p.x - b.x, p.y - b.y);
  if (d < 0.12) { b.rota.shift(); return; }
  const passo = Math.min(vel * dt, d), dx = ((p.x - b.x) / d) * passo, dy = ((p.y - b.y) / d) * passo;
  ESD.mover(esd.mapa, b, dx, dy);
  if (virar) b.ang = Math.atan2(dy, dx);
}

// Quem procura vê alguém por tempo suficiente? (voce = tempo de reação extra quando o alvo é o jogador)
function esdDetectar(procurador, alvos, dt, tempo, tempoVoce = tempo) {
  for (const a of alvos) {
    if (a.achado || a === procurador) continue;
    if (ESD.veAlvo(esd.mapa, procurador, a)) {
      a.visto = (a.visto || 0) + dt;
      if (esd.procura && procurador.eu && ESD_AJUSTES.esdCaptura === 'toque') continue;   // no modo toque, o jogador precisa tocar
      if (a.visto >= (a.eu ? tempoVoce : tempo)) esdAchar(a, procurador);
    } else a.visto = Math.max(0, (a.visto || 0) - dt * 2);
  }
}

/* ---------- Jogador ---------- */
function esdMovimentoDoJogador() {
  const { teclas } = esdEntrada;
  let x = esdEntrada.mx, y = esdEntrada.my;
  const k = c => teclas.has(c);
  if (k('a') || k('arrowleft')) x -= 1; if (k('d') || k('arrowright')) x += 1;
  if (k('w') || k('arrowup')) y -= 1; if (k('s') || k('arrowdown')) y += 1;
  const m = Math.hypot(x, y);
  return m > 1 ? { x: x / m, y: y / m } : { x, y };
}
function esdAtualizarJogador(dt) {
  const v = esd.voce, mov = esdMovimentoDoJogador(), agora = performance.now();
  if (esd.fase === 'contagem' && esd.procura) return;   // procurador espera a contagem
  ESD.mover(esd.mapa, v, mov.x * ESD_VEL.jogador * dt, mov.y * ESD_VEL.jogador * dt);
  const giro = (esdEntrada.teclas.has('e') ? 1 : 0) - (esdEntrada.teclas.has('q') ? 1 : 0);
  if (giro) { v.ang += giro * 3 * dt; esdEntrada.mira = agora; esdEntrada.angMira = v.ang; }
  if (agora - esdEntrada.mira < 1500) v.ang = esdEntrada.angMira;                    // mira manual (analógico direito, mouse ou Q/E)
  else if (mov.x || mov.y) v.ang = Math.atan2(mov.y, mov.x);                          // sem mira: olha para onde anda
}

/* ---------- Laço do jogo ---------- */
function esdQuadro(agora) {
  if (!esd) return;
  const dt = Math.min(0.05, (agora - esd.ultimo) / 1000); esd.ultimo = agora;
  if (!esd.fim) {
    esd.t -= dt;
    if (esd.fase === 'contagem' && esd.t <= 0) { esd.fase = 'jogo'; esd.t = ESD_TEMPOS[esd.procura ? 'procura' : 'esconde']; esdAviso(esd.procura ? 'Pode procurar! Gire a visão com o analógico direito.' : 'Lá vem o procurador! Fique escondido.'); }
    esdAtualizarJogador(dt);
    for (const g of esd.gente) {
      if (g.eu || g.achado) continue;
      if (g.papel === 'escondido') { esdBotEscondido(g, dt); }
      else if (esd.fase === 'jogo') esdBotProcurador(g, dt);
    }
    if (esd.procura && esd.fase === 'jogo') esdDetectar(esd.voce, esdEscondidos().filter(g => !g.eu), dt, 0.35);
    if (esd.fase === 'jogo' && esd.t <= 0 && !esd.fim) {
      const achados = esd.total - esdEscondidos().filter(g => !g.eu).length;
      esdFinalizar(!esd.procura, esd.procura ? `Acabou o tempo! Você achou ${achados} de ${esd.total} 🏁` : 'Você não foi achado! 🏆');
    }
  }
  esdDesenhar();
  esdHud();
  esd.raf = requestAnimationFrame(esdQuadro);
}

function esdHud() {
  const e = esd, restam = esdEscondidos().filter(g => !g.eu).length;
  $('esd-tempo').textContent = e.fase === 'contagem' ? `⏳ Contagem: ${Math.ceil(Math.max(0, e.t))}` : e.fase === 'fim' ? '🏁 Fim' : `⏱ ${Math.ceil(Math.max(0, e.t))} s`;
  $('esd-achados').textContent = e.procura ? `🔎 Achados: ${e.total - restam}/${e.total}` : `🙈 Escondidos: ${restam + 1}`;
}

/* ---------- Desenho da cena ---------- */
function esdDesenhar() {
  const cv = $('esd-tela'), c = cv.getContext('2d');
  const larg = cv.clientWidth, alt = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(larg * dpr) || cv.height !== Math.round(alt * dpr)) { cv.width = Math.round(larg * dpr); cv.height = Math.round(alt * dpr); }
  const T = larg / 12, { mapa, voce } = esd, vw = larg / T, vh = alt / T;
  const camX = mapa.w <= vw ? (mapa.w - vw) / 2 : Math.max(0, Math.min(mapa.w - vw, voce.x - vw / 2));
  const camY = mapa.h <= vh ? (mapa.h - vh) / 2 : Math.max(0, Math.min(mapa.h - vh, voce.y - vh / 2));
  esd.cam = { camX, camY, T };
  c.setTransform(dpr * T, 0, 0, dpr * T, -camX * dpr * T, -camY * dpr * T);
  c.fillStyle = '#241d31'; c.fillRect(camX - 1, camY - 1, vw + 2, vh + 2);

  const i0 = Math.max(0, Math.floor(camX)), i1 = Math.min(mapa.w - 1, Math.ceil(camX + vw)), j0 = Math.max(0, Math.floor(camY)), j1 = Math.min(mapa.h - 1, Math.ceil(camY + vh));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) esdTile(c, mapa.g[j][i], i, j, (i + j) % 2, mapa.teto[j * mapa.w + i] > 0);

  // quem aparece: o jogador sempre; os outros só se o jogador (ou o time dele) os enxerga
  const verVoce = voce.papel === 'procurador' ? ESD.VISAO : ESD_VISAO_ESCONDIDO;
  const visiveis = esd.online ? esd.gente.filter(g => g.eu || (!g.achado && g.visivel)) : esd.gente.filter(g => g.eu || (!g.achado && (voce.papel === 'procurador' ? (g.papel === 'escondido' && ESD.veAlvo(mapa, voce, g)) : ESD.veAlvo(mapa, voce, g, { ...ESD.VISAO, ...ESD_VISAO_ESCONDIDO, perto: 99 }))));
  // cones dos procuradores (só aparecem dentro da luz de quem joga)
  for (const p of esdProcuradores().filter(p => !p.eu && visiveis.includes(p))) {
    const poli = ESD.poligonoVisao(mapa, p, ESD.VISAO.fov, ESD.VISAO.alcance, 24);
    c.fillStyle = '#ffd84a33'; c.beginPath(); poli.forEach((q, k) => (k ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.fill();
  }
  for (const g of [...visiveis].sort((a, b) => a.y - b.y)) {
    const noArbusto = ESD.emArbusto(mapa, g);
    esdPersonagem(c, g.x, g.y, g.ang, g.cor, { procurador: g.papel === 'procurador', alfa: noArbusto && g.eu ? 0.75 : 1, sprite: g.sprite, g });
    if (esd.procura && esdCapturaAtual() === 'toque' && !g.eu && g.papel === 'escondido') { c.strokeStyle = '#ffd84a'; c.lineWidth = 0.07; c.beginPath(); c.arc(g.x, g.y - 0.1, 0.55, 0, 7); c.stroke(); }
  }
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (mapa.g[j][i] === ESD.T.ARBUSTO) esdArbusto(c, i, j);
  // telhados: fechados por fora; ao entrar na casa o telhado some (quem já foi achado, no online, vê por cima)
  const meuTeto = ESD.tetoEm(mapa, voce.x, voce.y), vePorCima = esd.online && voce.achado;
  if (!vePorCima) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const t = mapa.teto[j * mapa.w + i]; if (t && t !== meuTeto) esdTelhado(c, i, j); }

  // anel que enche enquanto alguém está sendo visto (online): avisa quem procura e quem está sendo visto
  for (const g of esd.gente) if (g.v > 0 && !g.achado) {
    c.lineWidth = 0.12; c.strokeStyle = '#ffd23f'; c.beginPath(); c.arc(g.x, g.y, 0.62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.v); c.stroke();
  }
  // quem já foi achado fica no lugar, em cinza, com uma etiqueta "👁 1º" (ordem em que foi achado)
  for (const g of esd.gente.filter(g => g.achado && !g.eu)) esdPersonagem(c, g.x, g.y, g.ang, '#9a9aa6', { alfa: 0.8, sprite: g.sprite, cinza: true });

  // escuridão com um "buraco de luz" onde a pessoa enxerga (quem já foi achado, no online, vê tudo)
  const semNevoa = esd.online && esd.voce.achado;
  if (!semNevoa) {
  const luz = esdLuz(larg, alt, dpr), l = luz.getContext('2d');
  l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, luz.width, luz.height); l.fillStyle = 'rgba(16,12,30,0.78)'; l.fillRect(0, 0, luz.width, luz.height);
  l.setTransform(dpr * T, 0, 0, dpr * T, -camX * dpr * T, -camY * dpr * T); l.globalCompositeOperation = 'destination-out'; l.fillStyle = '#000';
  const poli = ESD.poligonoVisao(mapa, voce, voce.papel === 'procurador' ? ESD.VISAO.fov : ESD_VISAO_ESCONDIDO.fov, voce.papel === 'procurador' ? ESD.VISAO.alcance : ESD_VISAO_ESCONDIDO.alcance, 72);
  l.beginPath(); poli.forEach((q, k) => (k ? l.lineTo(q.x, q.y) : l.moveTo(q.x, q.y))); l.closePath(); l.fill();
  l.beginPath(); l.arc(voce.x, voce.y, 1.5, 0, 7); l.fill();   // um pouco de luz em volta de você
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(luz, 0, 0);
  }
  // etiquetas por cima da escuridão, para o placar de achados ficar sempre à vista
  c.setTransform(dpr * T, 0, 0, dpr * T, -camX * dpr * T, -camY * dpr * T);
  for (const g of esd.gente.filter(g => g.achado && !g.eu)) esdEtiqueta(c, g.x, g.y - 0.8, `👁 ${g.ordem}º`);
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (esd.fase === 'contagem' && esd.procura) { c.fillStyle = 'rgba(16,12,30,.6)'; c.fillRect(0, 0, cv.width, cv.height); }
}
function esdEtiqueta(c, x, y, texto) {   // pílula com texto (trocável por um sprite de olho)
  c.font = '700 0.36px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(texto).width + 0.3;
  c.fillStyle = '#241d31dd'; c.beginPath(); c.roundRect(x - w / 2, y - 0.25, w, 0.5, 0.25); c.fill();
  c.fillStyle = '#fff'; c.fillText(texto, x, y + 0.02);
}
let esdLuzCanvas = null;
function esdLuz(larg, alt, dpr) {
  esdLuzCanvas ??= document.createElement('canvas');
  const w = Math.round(larg * dpr), h = Math.round(alt * dpr);
  if (esdLuzCanvas.width !== w || esdLuzCanvas.height !== h) { esdLuzCanvas.width = w; esdLuzCanvas.height = h; }
  return esdLuzCanvas;
}

/* ---------- Controles ---------- */
function esdCriarAnalogico(base, aoMudar) {
  const knob = base.querySelector('.knob');
  let id = null, cx = 0, cy = 0;
  const raio = () => base.clientWidth * 0.32;
  const ler = e => {
    let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy), r = raio();
    if (m > r) { dx = (dx / m) * r; dy = (dy / m) * r; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const f = Math.hypot(dx, dy) / r;
    aoMudar(f < 0.18 ? { x: 0, y: 0, f: 0 } : { x: dx / r, y: dy / r, f });
  };
  base.addEventListener('pointerdown', e => {
    if (id !== null) return;
    id = e.pointerId; base.setPointerCapture(id); e.preventDefault();
    const r = base.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; ler(e);
  });
  base.addEventListener('pointermove', e => { if (e.pointerId === id) ler(e); });
  const soltar = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; aoMudar({ x: 0, y: 0, f: 0 }); };
  base.addEventListener('pointerup', soltar); base.addEventListener('pointercancel', soltar);
}
esdCriarAnalogico($('esd-esq'), v => { esdEntrada.mx = v.x; esdEntrada.my = v.y; });
esdCriarAnalogico($('esd-dir'), v => { if (v.f > 0) { esdEntrada.mira = performance.now(); esdEntrada.angMira = Math.atan2(v.y, v.x); } });

function esdTecla(e, apertou) {
  if (!esd || !$('jogo-esconde') || $('jogo-esconde').classList.contains('hidden') || e.target.closest?.('input,textarea,select')) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { e.preventDefault(); apertou ? esdEntrada.teclas.add(k) : esdEntrada.teclas.delete(k); }
  else if (apertou && (k === ' ' || k === 'enter') && !e.target.closest?.('button')) { e.preventDefault(); esdTocarMelhor(); }
}
document.addEventListener('keydown', e => esdTecla(e, true));
document.addEventListener('keyup', e => esdTecla(e, false));
window.addEventListener('blur', () => esdEntrada.teclas.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && esd && !esd.fim) esd.ultimo = performance.now(); });

// Mouse: o corpo vira para o ponteiro
$('esd-tela').addEventListener('pointermove', e => {
  if (!esd || e.pointerType !== 'mouse') return;
  const r = e.currentTarget.getBoundingClientRect(), { camX, camY, T } = esd.cam ?? { camX: 0, camY: 0, T: 1 };
  const px = r.left + (esd.voce.x - camX) * T, py = r.top + (esd.voce.y - camY) * T;
  esdEntrada.mira = performance.now(); esdEntrada.angMira = Math.atan2(e.clientY - py, e.clientX - px);
});
// Captura "tocando": toque/clique em quem está à vista (ou Espaço/Enter para o mais perto)
function esdTocarMelhor(alvo) {
  if (!esd || esd.fim || !esd.procura || esd.fase !== 'jogo' || esdCapturaAtual() !== 'toque') return;
  const alvos = esdEscondidos().filter(g => !g.eu && (!esd.online || g.visivel) && ESD.veAlvo(esd.mapa, esd.voce, g));
  const g = alvo ?? alvos.sort((a, b) => Math.hypot(a.x - esd.voce.x, a.y - esd.voce.y) - Math.hypot(b.x - esd.voce.x, b.y - esd.voce.y))[0];
  if (g && esd.online) EsdOnline.pegar(g); else if (g) esdAchar(g, esd.voce); else esdAviso('Não tem ninguém à vista para pegar.');
}
$('esd-tela').addEventListener('pointerdown', e => {
  if (!esd || !esd.cam) return;
  const r = e.currentTarget.getBoundingClientRect(), { camX, camY, T } = esd.cam;
  const x = camX + (e.clientX - r.left) / T, y = camY + (e.clientY - r.top) / T;
  const g = esdEscondidos().filter(q => !q.eu && (!esd.online || q.visivel) && ESD.veAlvo(esd.mapa, esd.voce, q)).find(q => Math.hypot(q.x - x, q.y - y) < 0.9);
  if (g) esdTocarMelhor(g);
});

function esdParar() {
  if (esd) cancelAnimationFrame(esd.raf);
  esd = null; esdEntrada.teclas.clear(); esdEntrada.mx = esdEntrada.my = 0;
}
const esdOpcoesMapa = () => [
  escolha(ESD_AJUSTES, 'Mapa', 'esdTam', [['medio', 'Médio'], ['grande', 'Grande']]),
  escolha(ESD_AJUSTES, 'Objetos no mapa', 'esdDens', [['pouco', 'Poucos'], ['normal', 'Normal'], ['muito', 'Muitos']]),
];
function esdAjustesTela() {
  EsdOnline.fechar();
  esdParar();
  $('esd-jogo').classList.add('hidden'); $('esd-ajustes').classList.remove('hidden');
  $('esd-ajustes').replaceChildren(
    escolha(ESD_AJUSTES, 'Você', 'esdPapel', [['procura', 'Procura'], ['esconde', 'Se esconde']]),
    escolha(ESD_AJUSTES, 'Pegar quem você vê', 'esdCaptura', [['ver', 'Só de ver'], ['toque', 'Tocando nele']]),
    ...esdOpcoesMapa(),
    el('button', { type: 'button', id: 'esd-comecar', textContent: '▶️ Começar', onclick: esdIniciar }),
    el('button', { type: 'button', id: 'esd-online', textContent: '🌐 Jogar online com amigos', onclick: () => EsdOnline.abrir() }),
  );
}
$('esd-outra').addEventListener('click', () => (esd?.online ? EsdOnline.outra() : esdAjustesTela()));
$('esd-sair').addEventListener('click', () => (esd?.online || EsdOnline.aberta() ? EsdOnline.sair() : esdAjustesTela()));

JOGOS.esconde = {
  nome: 'Esconde-esconde', icone: '🙈',
  ajuda: [
    'Protótipo: você contra bots, em um mapa visto de cima.',
    'Procurando: os bots se escondem durante a contagem. Depois, ache os 3 antes de acabar o tempo (90 s). Quem você vê por um instante é achado.',
    'Se escondendo: fique longe da luz amarela do procurador. Arbustos escondem você (só te acham bem de perto). Aguente 60 s.',
    'Celular: analógico esquerdo anda, direito vira o corpo (a visão). No computador: W A S D ou setas andam, o mouse (ou Q e E) vira o corpo.',
    'Casas têm telhado: por fora você não vê dentro. Entre pela porta! Fileiras de caixas têm vãos para se esconder (só se vê de frente).',
    'Caixas, árvores, arbustos e paredes bloqueiam a visão. Quem já foi achado fica cinza, com a ordem (👁 1º, 2º…).',
  ],
  iniciar() { esdAjustesTela(); },
  parar() { EsdOnline.fechar(); esdParar(); },
};
