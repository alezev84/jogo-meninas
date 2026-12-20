'use strict';
/* Esconde-esconde (vista de cima): regras puras, sem tela. Mapa em grade; cada casa mede 1 x 1.
   Será usado pelo aparelho e, no online, também pela sala (mesmas contas de visão para os dois). */
globalThis.RegrasEsconde = (() => {
  const T = { CHAO: 0, PAREDE: 1, ARVORE: 2, CAIXA: 3, ARBUSTO: 4, BARRIL: 5, PEDRA: 6 };
  const SOLIDO = new Set([T.PAREDE, T.ARVORE, T.CAIXA, T.BARRIL, T.PEDRA]);   // não dá para andar nem enxergar através
  const LARGURA = 30, ALTURA = 20;
  const VISAO = { alcance: 7, fov: Math.PI * 0.56, perto: 0.9, arbusto: 1.5 };   // procurador: ~100° de visão

  const TAMANHOS = { medio: [30, 20], grande: [44, 30] };
  const DENSIDADES = { pouco: 0.6, normal: 1, muito: 1.6 };
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* Mapa a partir de { tam, dens, seed }: o mesmo trio gera sempre o mesmo mapa (o aparelho e a sala montam iguais).
     Tem casa central com telhado, cabanas (mapas maiores/mais cheios), árvores, arbustos, caixas e "nichos":
     fileiras de caixas com vãos de uma casa onde dá para entrar e ficar (só se vê de frente). */
  function criarMapa(cfg = {}) {
    const tam = Object.hasOwn(TAMANHOS, cfg.tam) ? cfg.tam : 'medio', dens = Object.hasOwn(DENSIDADES, cfg.dens) ? cfg.dens : 'normal';
    const seed = Number.isFinite(Number(cfg.seed)) ? Number(cfg.seed) >>> 0 : 1, rand = rng(seed);
    const [W, H] = TAMANHOS[tam], mult = DENSIDADES[dens], area = (W * H) / 600;
    const g = Array.from({ length: H }, () => Array(W).fill(T.CHAO)), teto = new Uint8Array(W * H);
    const bloco = (x, y, w, h, t) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = t; };
    const sorteio = (a, b) => a + Math.floor(rand() * (b - a + 1));
    const livre = (x, y, w, h, margem = 1) => {
      for (let j = y - margem; j < y + h + margem; j++) for (let i = x - margem; i < x + w + margem; i++) {
        if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || g[j][i] !== T.CHAO || teto[j * W + i]) return false;
      }
      return true;
    };
    const colocar = (w, h, margem, fazer, tentativas = 40) => {
      for (let k = 0; k < tentativas; k++) { const x = sorteio(2, W - w - 2), y = sorteio(2, H - h - 2); if (livre(x, y, w, h, margem)) { fazer(x, y); return true; } }
      return false;
    };
    bloco(0, 0, W, 1, T.PAREDE); bloco(0, H - 1, W, 1, T.PAREDE); bloco(0, 0, 1, H, T.PAREDE); bloco(W - 1, 0, 1, H, T.PAREDE);

    let predio = 0;
    const casa = (x, y, w, h, portas) => {   // paredes, portas (lista de [i, j, comprimento, horizontal]) e telhado só no piso de dentro
      predio++;
      bloco(x, y, w, 1, T.PAREDE); bloco(x, y + h - 1, w, 1, T.PAREDE); bloco(x, y, 1, h, T.PAREDE); bloco(x + w - 1, y, 1, h, T.PAREDE);
      for (let j = y + 1; j < y + h - 1; j++) for (let i = x + 1; i < x + w - 1; i++) teto[j * W + i] = predio;
      for (const [i, j, n, horiz] of portas) bloco(i, j, horiz ? n : 1, horiz ? 1 : n, T.CHAO);
    };
    const x0 = Math.floor(W / 2) - 4, y0 = Math.floor(H / 2) - 3;
    casa(x0, y0, 8, 6, [[x0, y0 + 2, 2, false], [x0 + 7, y0 + 2, 2, false], [x0 + 3, y0 + 5, 2, true]]);
    bloco(x0 + 2, y0 + 2, 1, 1, T.CAIXA); bloco(x0 + 5, y0 + 3, 1, 1, T.CAIXA);
    const centro = { x: x0 + 3.5, y: y0 + 2.5 };

    const cabanas = tam === 'grande' ? Math.round(3 * mult) : dens === 'pouco' ? 0 : dens === 'normal' ? 1 : 2;
    for (let k = 0; k < cabanas; k++) {
      colocar(6, 5, 3, (x, y) => {
        if (Math.hypot(x + 3 - centro.x, y + 2.5 - centro.y) < 9) return;
        const lado = sorteio(0, 3);
        casa(x, y, 6, 5, [lado === 0 ? [x, y + 2, 2, false] : lado === 1 ? [x + 5, y + 2, 2, false] : lado === 2 ? [x + 2, y, 2, true] : [x + 2, y + 4, 2, true]]);
        if (rand() < 0.7) bloco(x + 3, y + 2, 1, 1, T.CAIXA);
      });
    }
    // paredes de árvores (uma árvore por casa, escalonadas; às vezes com uma passagem) e bosquinhos de 3
    for (let k = 0; k < Math.round(2.4 * area * mult + 0.4); k++) {
      const horiz = rand() < 0.5, comp = sorteio(5, 9), grossa = rand() < 0.3, vao = rand() < 0.5 ? sorteio(2, comp - 3) : -1;
      colocar(horiz ? comp : grossa ? 2 : 1, horiz ? (grossa ? 2 : 1) : comp, 1, (x, y) => {
        for (let n = 0; n < comp; n++) {
          if (n === vao) continue;
          const lado = grossa ? (n % 2) : 0;   // parede grossa: segunda fileira deslocada
          if (horiz) { bloco(x + n, y + lado, 1, 1, T.ARVORE); if (grossa) bloco(x + n, y + 1 - lado, 1, 1, n % 3 === 0 ? T.CHAO : T.ARVORE); }
          else { bloco(x + lado, y + n, 1, 1, T.ARVORE); if (grossa) bloco(x + 1 - lado, y + n, 1, 1, n % 3 === 0 ? T.CHAO : T.ARVORE); }
        }
      });
    }
    for (let k = 0; k < Math.round(2 * area * mult); k++) colocar(3, 2, 2, (x, y) => {
      for (const [di, dj] of rand() < 0.5 ? [[0, 0], [2, 0], [1, 1]] : [[0, 1], [2, 1], [1, 0]]) bloco(x + di, y + dj, 1, 1, T.ARVORE);
    });
    for (let k = 0; k < Math.round(2 * area * mult + 0.4); k++) {   // nichos: fileira da frente com vãos + fileira de trás fechada
      const horiz = rand() < 0.5, comp = 5, mat = rand() < 0.65 ? T.CAIXA : T.BARRIL;   // cada nicho é todo de caixas ou todo de barris
      colocar(horiz ? comp : 2, horiz ? 2 : comp, 1, (x, y) => {
        for (let n = 0; n < comp; n++) {
          const frente = n % 2 === 0;   // caixa, vão, caixa, vão, caixa
          if (horiz) { bloco(x + n, y + 1, 1, 1, mat); if (frente) bloco(x + n, y, 1, 1, mat); }
          else { bloco(x + 1, y + n, 1, 1, mat); if (frente) bloco(x, y + n, 1, 1, mat); }
        }
      });
    }
    for (let k = 0; k < Math.round(8 * area * mult); k++) { const w = sorteio(2, 3), h = sorteio(1, 2); colocar(w, h, 1, (x, y) => bloco(x, y, w, h, T.ARBUSTO), 30); }
    for (let k = 0; k < Math.round(10 * area * mult); k++) colocar(1, 1, 1, (x, y) => { const s = rand(); bloco(x, y, 1, 1, s < 0.45 ? T.CAIXA : s < 0.75 ? T.BARRIL : T.PEDRA); }, 30);

    // garante que dá para chegar em todo lugar livre: o que ficou isolado vira caixa
    const alcancado = new Uint8Array(W * H), fila = [[Math.floor(centro.x), Math.floor(centro.y)]];
    alcancado[fila[0][1] * W + fila[0][0]] = 1;
    for (let q = 0; q < fila.length; q++) {
      const [i, j] = fila[q];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= W || b >= H || alcancado[b * W + a] || SOLIDO.has(g[b][a])) continue;
        alcancado[b * W + a] = 1; fila.push([a, b]);
      }
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!SOLIDO.has(g[j][i]) && !alcancado[j * W + i]) { g[j][i] = T.CAIXA; teto[j * W + i] = 0; }
    return { w: W, h: H, g, teto, centro, cfg: { tam, dens, seed } };
  }

  const tetoEm = (m, x, y) => { const i = Math.floor(x), j = Math.floor(y); return i < 0 || j < 0 || i >= m.w || j >= m.h ? 0 : m.teto[j * m.w + i]; };

  const tipo = (m, x, y) => { const i = Math.floor(x), j = Math.floor(y); return i < 0 || j < 0 || i >= m.w || j >= m.h ? T.PAREDE : m.g[j][i]; };
  const solido = (m, x, y) => SOLIDO.has(tipo(m, x, y));
  const emArbusto = (m, e) => tipo(m, e.x, e.y) === T.ARBUSTO;
  const difAngulo = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

  const emArbustoXY = (m, x, y) => tipo(m, x, y) === T.ARBUSTO;
  // Há parede/árvore/caixa/arbusto entre os dois pontos? (anda em passos curtos)
  // Arbusto também tapa a visão, exceto: quem olha está dentro dele, ou o alvo está a até 1,6 casa (esconderijo no arbusto).
  function linhaLivre(m, x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), passos = Math.ceil(d / 0.12);
    let dentro = emArbustoXY(m, x0, y0);
    const meuTeto = tetoEm(m, x0, y0);
    for (let k = 1; k < passos; k++) {
      const f = k / passos, px = x0 + (x1 - x0) * f, py = y0 + (y1 - y0) * f;
      if (solido(m, px, py)) return false;
      const t = tetoEm(m, px, py);
      if (t && t !== meuTeto) return false;   // telhado: só se vê o que tem dentro estando dentro
      if (emArbustoXY(m, px, py)) { if (!dentro && Math.hypot(x1 - px, y1 - py) > 1.6) return false; } else dentro = false;
    }
    return true;
  }

  // "obs" vê "alvo"? Alcance, ângulo de visão, nada no caminho e quem está no arbusto só aparece de perto
  function veAlvo(m, obs, alvo, v = VISAO) {
    const d = Math.hypot(alvo.x - obs.x, alvo.y - obs.y);
    if (d > v.alcance) return false;
    if (emArbusto(m, alvo) && d > v.arbusto) return false;
    const tAlvo = tetoEm(m, alvo.x, alvo.y);
    if (tAlvo && tAlvo !== tetoEm(m, obs.x, obs.y)) return false;
    if (d > v.perto && Math.abs(difAngulo(Math.atan2(alvo.y - obs.y, alvo.x - obs.x), obs.ang)) > v.fov / 2) return false;
    return linhaLivre(m, obs.x, obs.y, alvo.x, alvo.y);
  }

  // Contorno da área que a pessoa enxerga (para desenhar a luz). fov >= 2π = círculo inteiro.
  function poligonoVisao(m, obs, fov, alcance, raios = 64) {
    const pts = [], cheio = fov >= Math.PI * 2 - 0.001;
    for (let k = 0; k <= raios; k++) {
      const a = obs.ang - fov / 2 + (fov * k) / raios, cx = Math.cos(a), sy = Math.sin(a);
      let r = 0, dentro = emArbustoXY(m, obs.x, obs.y);
      const meuTeto = tetoEm(m, obs.x, obs.y);
      while (r < alcance) {
        const px = obs.x + cx * (r + 0.1), py = obs.y + sy * (r + 0.1);
        if (solido(m, px, py)) break;
        { const t = tetoEm(m, px, py); if (t && t !== meuTeto) break; }
        if (emArbustoXY(m, px, py)) { if (!dentro) break; } else dentro = false;
        r += 0.1;
      }
      if (r < alcance) r += 0.55;   // acende também a face do obstáculo que bloqueou o raio
      pts.push({ x: obs.x + cx * r, y: obs.y + sy * r });
    }
    return cheio ? pts : [{ x: obs.x, y: obs.y }, ...pts];
  }

  // Anda dx, dy sem entrar em obstáculo (cada eixo separado, então "desliza" nas paredes)
  function mover(m, e, dx, dy, raio = 0.3) {
    const livre = (x, y) => !solido(m, x - raio, y - raio) && !solido(m, x + raio, y - raio) && !solido(m, x - raio, y + raio) && !solido(m, x + raio, y + raio);
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1));
    for (let k = 0; k < n; k++) {
      if (livre(e.x + dx / n, e.y)) e.x += dx / n;
      if (livre(e.x, e.y + dy / n)) e.y += dy / n;
    }
  }

  // Caminho em casas (busca em largura): devolve os centros das casas até o destino
  function caminho(m, de, para) {
    const i0 = Math.floor(de.x), j0 = Math.floor(de.y), i1 = Math.floor(para.x), j1 = Math.floor(para.y);
    if (solido(m, i1 + 0.5, j1 + 0.5)) return [];
    const veio = new Map([[j0 * m.w + i0, -1]]), fila = [[i0, j0]];
    for (let q = 0; q < fila.length; q++) {
      const [i, j] = fila[q];
      if (i === i1 && j === j1) break;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, k = b * m.w + a;
        if (a < 0 || b < 0 || a >= m.w || b >= m.h || veio.has(k) || solido(m, a + 0.5, b + 0.5)) continue;
        veio.set(k, j * m.w + i); fila.push([a, b]);
      }
    }
    const fim = j1 * m.w + i1;
    if (!veio.has(fim)) return [];
    const rota = [];
    for (let k = fim; k !== -1 && k !== j0 * m.w + i0; k = veio.get(k)) rota.unshift({ x: (k % m.w) + 0.5, y: Math.floor(k / m.w) + 0.5 });
    return rota;
  }

  // Casas boas para se esconder (arbustos e cantos junto de obstáculos) e casas livres em geral
  function casas(m) {
    const arbustos = [], cantos = [], livres = [];
    for (let j = 1; j < m.h - 1; j++) for (let i = 1; i < m.w - 1; i++) {
      const t = m.g[j][i];
      if (SOLIDO.has(t)) continue;
      livres.push({ x: i + 0.5, y: j + 0.5 });
      if (t === T.ARBUSTO) arbustos.push({ x: i + 0.5, y: j + 0.5 });
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLIDO.has(m.g[j + b][i + a]))) cantos.push({ x: i + 0.5, y: j + 0.5 });
    }
    return { arbustos, cantos, livres };
  }

  return { T, SOLIDO, LARGURA, ALTURA, TAMANHOS, DENSIDADES, VISAO, criarMapa, tetoEm, tipo, solido, emArbusto, difAngulo, linhaLivre, veAlvo, poligonoVisao, mover, caminho, casas };
})();
