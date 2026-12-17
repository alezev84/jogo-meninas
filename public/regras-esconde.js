'use strict';
/* Esconde-esconde (vista de cima): regras puras, sem tela. Mapa em grade; cada casa mede 1 x 1.
   Será usado pelo aparelho e, no online, também pela sala (mesmas contas de visão para os dois). */
globalThis.RegrasEsconde = (() => {
  const T = { CHAO: 0, PAREDE: 1, ARVORE: 2, CAIXA: 3, ARBUSTO: 4 };
  const SOLIDO = new Set([T.PAREDE, T.ARVORE, T.CAIXA]);   // não dá para andar nem enxergar através
  const LARGURA = 30, ALTURA = 20;
  const VISAO = { alcance: 7, fov: Math.PI * 0.56, perto: 0.9, arbusto: 1.5 };   // procurador: ~100° de visão

  function criarMapa() {
    const g = Array.from({ length: ALTURA }, () => Array(LARGURA).fill(T.CHAO));
    const bloco = (x, y, w, h, tipo) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = tipo; };
    bloco(0, 0, LARGURA, 1, T.PAREDE); bloco(0, ALTURA - 1, LARGURA, 1, T.PAREDE);
    bloco(0, 0, 1, ALTURA, T.PAREDE); bloco(LARGURA - 1, 0, 1, ALTURA, T.PAREDE);
    // casa no meio: paredes com 3 portas
    bloco(11, 7, 8, 1, T.PAREDE); bloco(11, 12, 8, 1, T.PAREDE); bloco(11, 7, 1, 6, T.PAREDE); bloco(18, 7, 1, 6, T.PAREDE);
    bloco(11, 9, 1, 2, T.CHAO); bloco(18, 9, 1, 2, T.CHAO); bloco(14, 12, 2, 1, T.CHAO);
    bloco(13, 9, 1, 1, T.CAIXA); bloco(16, 10, 1, 1, T.CAIXA);
    for (const [x, y] of [[3, 3], [25, 3], [3, 14], [25, 14]]) bloco(x, y, 2, 2, T.ARVORE);
    for (const [x, y, w, h] of [[6, 2, 2, 2], [22, 6, 2, 2], [6, 9, 2, 2], [24, 10, 2, 2], [9, 16, 3, 2], [19, 16, 3, 2], [14, 2, 3, 1], [27, 16, 1, 2]]) bloco(x, y, w, h, T.ARBUSTO);
    for (const [x, y] of [[8, 5], [9, 5], [21, 13], [20, 13], [2, 8], [26, 7], [13, 15], [16, 15], [15, 4], [4, 18]]) bloco(x, y, 1, 1, T.CAIXA);
    return { w: LARGURA, h: ALTURA, g };
  }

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
    for (let k = 1; k < passos; k++) {
      const f = k / passos, px = x0 + (x1 - x0) * f, py = y0 + (y1 - y0) * f;
      if (solido(m, px, py)) return false;
      if (emArbustoXY(m, px, py)) { if (!dentro && Math.hypot(x1 - px, y1 - py) > 1.6) return false; } else dentro = false;
    }
    return true;
  }

  // "obs" vê "alvo"? Alcance, ângulo de visão, nada no caminho e quem está no arbusto só aparece de perto
  function veAlvo(m, obs, alvo, v = VISAO) {
    const d = Math.hypot(alvo.x - obs.x, alvo.y - obs.y);
    if (d > v.alcance) return false;
    if (emArbusto(m, alvo) && d > v.arbusto) return false;
    if (d > v.perto && Math.abs(difAngulo(Math.atan2(alvo.y - obs.y, alvo.x - obs.x), obs.ang)) > v.fov / 2) return false;
    return linhaLivre(m, obs.x, obs.y, alvo.x, alvo.y);
  }

  // Contorno da área que a pessoa enxerga (para desenhar a luz). fov >= 2π = círculo inteiro.
  function poligonoVisao(m, obs, fov, alcance, raios = 64) {
    const pts = [], cheio = fov >= Math.PI * 2 - 0.001;
    for (let k = 0; k <= raios; k++) {
      const a = obs.ang - fov / 2 + (fov * k) / raios, cx = Math.cos(a), sy = Math.sin(a);
      let r = 0, dentro = emArbustoXY(m, obs.x, obs.y);
      while (r < alcance) {
        const px = obs.x + cx * (r + 0.1), py = obs.y + sy * (r + 0.1);
        if (solido(m, px, py)) break;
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

  return { T, SOLIDO, LARGURA, ALTURA, VISAO, criarMapa, tipo, solido, emArbusto, difAngulo, linhaLivre, veAlvo, poligonoVisao, mover, caminho, casas };
})();
