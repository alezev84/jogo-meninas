'use strict';
/* Arena (cavaleiro contra monstros): regras puras, sem tela. Usa a grade de RegrasEsconde (mapa, colisão, caminho).
   O tempo é o do próprio jogo (s.t), então pausar congela tudo. No online, a sala roda estas mesmas contas. */
globalThis.RegrasArena = (() => {
  const E = globalThis.RegrasEsconde;

  const HEROI = { hp: 120, mp: 60, esp: 100, vel: 4.1, dano: 20, def: 4, alcance: 1.55, arco: Math.PI * 0.85,
    recargaAtaque: 0.36, custoCura: 20, cura: 32, recargaCura: 2, escudo: 2.5, mpPorSegundo: 3.5 };

  // Para criar um monstro novo: uma entrada aqui e um desenho em arena.js
  const MONSTROS = {
    gosma:   { nome: 'Gosma',   hp: 45,  dano: 7,  vel: 2.3, faro: 5.5, alcance: 1.05, recarga: 1.15, aviso: 0.3,  sp: 10, tam: 0.85 },
    morcego: { nome: 'Morcego', hp: 95,  dano: 13, vel: 2.7, faro: 7.5, alcance: 1.15, recarga: 1.0,  aviso: 0.4,  sp: 25, tam: 1.0 },
    ogro:    { nome: 'Ogro',    hp: 185, dano: 24, vel: 2.0, faro: 8.5, alcance: 1.35, recarga: 1.35, aviso: 0.65, sp: 55, tam: 1.35 },
  };
  const PROGRESSO = { sp: 0, skillEspada: 1, skillDefesa: 1, golpes: 0, pancadas: 0 };

  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const angulo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const progressoDe = s => Object.fromEntries(Object.keys(PROGRESSO).map(k => [k, s.heroi[k]]));

  function criarFase(fase = 1, progresso = PROGRESSO) {
    const mapa = E.criarMapa({ tam: 'medio', dens: 'pouco', seed: 700 + fase * 37 });
    const heroi = { ...PROGRESSO, ...progresso, x: mapa.centro.x, y: mapa.centro.y, ang: Math.PI / 2,
      hp: HEROI.hp, mp: HEROI.mp, esp: 0, ataque: 0, cura: 0, escudoAte: 0, golpeAte: 0, golpeEspecial: false };

    const lista = [
      ...Array(2 + Math.min(2, fase)).fill('gosma'),
      ...Array(1 + Math.floor(fase / 2)).fill('morcego'),
      ...Array(1 + Math.floor((fase - 1) / 4)).fill('ogro'),
    ];
    const forca = 1 + (fase - 1) * 0.18;
    const livres = E.casas(mapa).livres, ocupados = [];
    const monstros = lista.map((tipo, id) => {
      const longe = livres.filter(p => dist(p, heroi) > 6 && ocupados.every(o => dist(o, p) > 1.8));
      const p = longe[Math.floor(Math.random() * longe.length)] ?? livres[id % livres.length];
      ocupados.push(p);
      const m = MONSTROS[tipo], hp = Math.round(m.hp * forca);
      return { id, tipo, x: p.x, y: p.y, hp, hpMax: hp, dano: Math.round(m.dano * forca), espera: 0, preparo: 0, feridoAte: 0, rota: [], recalc: 0 };
    });
    return { fase, mapa, heroi, monstros, t: 0, fim: null };
  }

  // Corpo passa em linha reta? (três raios: centro e os dois ombros)
  function caminhoReto(m, a, b) {
    const n = angulo(a, b) + Math.PI / 2, ox = Math.cos(n) * 0.3, oy = Math.sin(n) * 0.3;
    return [-1, 0, 1].every(k => E.linhaLivre(m, a.x + ox * k, a.y + oy * k, b.x + ox * k, b.y + oy * k));
  }

  function andar(s, monstro, destino, passo) {
    const d = dist(monstro, destino);
    if (d < 0.01) return;
    const p = Math.min(passo, d);
    E.mover(s.mapa, monstro, ((destino.x - monstro.x) / d) * p, ((destino.y - monstro.y) / d) * p);
  }

  function levarGolpe(s, bruto) {
    const h = s.heroi;
    const def = HEROI.def + (h.skillDefesa - 1) * 1.5;
    const dano = Math.max(2, Math.round((bruto - def) * (s.t < h.escudoAte ? 0.5 : 1)));
    h.hp = Math.max(0, h.hp - dano);
    h.esp = Math.min(HEROI.esp, h.esp + 12);
    if (++h.pancadas % 6 === 0) h.skillDefesa++;
    return dano;
  }

  /* Avança o jogo em dt segundos. entrada = { x, y } (direção). Devolve os acontecimentos para a tela mostrar. */
  function atualizar(s, dt, entrada = { x: 0, y: 0 }) {
    const eventos = [];
    if (s.fim) return eventos;
    const h = s.heroi;
    s.t += dt;
    h.ataque = Math.max(0, h.ataque - dt);
    h.cura = Math.max(0, h.cura - dt);
    h.mp = Math.min(HEROI.mp, h.mp + HEROI.mpPorSegundo * dt);

    const len = Math.hypot(entrada.x, entrada.y);
    if (len > 0.01) {
      const v = HEROI.vel * dt / Math.max(1, len);   // analógico pela metade anda devagar; diagonal não corre mais
      E.mover(s.mapa, h, entrada.x * v, entrada.y * v);
      h.ang = Math.atan2(entrada.y, entrada.x);
    }

    for (const m of s.monstros) {
      const tipo = MONSTROS[m.tipo], d = dist(m, h);
      m.espera = Math.max(0, m.espera - dt);
      m.recalc = Math.max(0, m.recalc - dt);

      if (m.preparo > 0) {   // parado, avisando o golpe: dá tempo de fugir
        m.preparo -= dt;
        if (m.preparo <= 0 && d <= tipo.alcance + 0.35 && E.linhaLivre(s.mapa, m.x, m.y, h.x, h.y)) {
          eventos.push({ tipo: 'apanhou', x: h.x, y: h.y, valor: levarGolpe(s, m.dano) });
          if (h.hp <= 0) { s.fim = 'derrota'; break; }
        }
        continue;
      }
      if (d > tipo.faro) continue;
      const livre = caminhoReto(s.mapa, m, h);
      if (livre && d <= tipo.alcance) {
        if (m.espera <= 0) { m.preparo = tipo.aviso; m.espera = tipo.recarga; }
      } else if (livre) {
        andar(s, m, h, tipo.vel * dt);
      } else {
        if (m.recalc <= 0 || !m.rota.length) { m.rota = E.caminho(s.mapa, m, h); m.recalc = 0.5; }
        if (m.rota[0] && dist(m, m.rota[0]) < 0.15) m.rota.shift();
        if (m.rota[0]) andar(s, m, m.rota[0], tipo.vel * dt);
      }
    }

    // monstros não se empilham
    s.monstros.forEach((a, i) => s.monstros.slice(i + 1).forEach(b => {
      const d = dist(a, b);
      if (d > 0.01 && d < 0.6) {
        const f = (0.6 - d) / 2 / d, dx = (b.x - a.x) * f, dy = (b.y - a.y) * f;
        E.mover(s.mapa, a, -dx, -dy); E.mover(s.mapa, b, dx, dy);
      }
    }));
    return eventos;
  }

  const aoAlcance = (s, alcance) => s.monstros
    .filter(m => dist(s.heroi, m) <= alcance && E.linhaLivre(s.mapa, s.heroi.x, s.heroi.y, m.x, m.y))
    .sort((a, b) => dist(s.heroi, a) - dist(s.heroi, b));

  /* Golpe de espada. Vira sozinho para o monstro mais perto (ajuda no toque). Especial acerta em volta. */
  function atacar(s, especial = false) {
    const h = s.heroi;
    if (s.fim) return [];
    if (especial ? h.esp < HEROI.esp : h.ataque > 0) return [];
    const perto = aoAlcance(s, HEROI.alcance * (especial ? 1.45 : 1));
    if (especial && !perto.length) return [{ tipo: 'longe' }];   // não desperdiça a barra
    if (perto.length) h.ang = angulo(h, perto[0]);
    const alvos = especial ? perto : perto.filter(m => Math.abs(E.difAngulo(angulo(h, m), h.ang)) <= HEROI.arco / 2);

    h.ataque = HEROI.recargaAtaque;
    h.golpeAte = s.t + 0.16;
    h.golpeEspecial = especial;
    if (especial) h.esp = 0;
    const dano = Math.round(HEROI.dano * (1 + (h.skillEspada - 1) * 0.1) * (especial ? 2.4 : 1));
    const eventos = alvos.map(m => {
      m.hp = Math.max(0, m.hp - dano);
      m.feridoAte = s.t + 0.18;
      if (m.hp === 0) h.sp += MONSTROS[m.tipo].sp;
      return { tipo: 'acertou', x: m.x, y: m.y, valor: dano, especial };
    });
    if (alvos.length) {
      if (!especial) h.esp = Math.min(HEROI.esp, h.esp + 18);
      if (++h.golpes % 8 === 0) h.skillEspada++;
    }
    s.monstros = s.monstros.filter(m => m.hp > 0);
    if (!s.monstros.length) s.fim = 'vitoria';
    return eventos;
  }

  function curar(s) {
    const h = s.heroi;
    if (s.fim || h.cura > 0) return [];
    if (h.mp < HEROI.custoCura) return [{ tipo: 'semMana' }];
    const antes = h.hp;
    h.mp -= HEROI.custoCura;
    h.hp = Math.min(HEROI.hp, h.hp + HEROI.cura);
    h.escudoAte = s.t + HEROI.escudo;
    h.cura = HEROI.recargaCura;
    return [{ tipo: 'curou', x: h.x, y: h.y, valor: Math.round(h.hp - antes) }];
  }

  return { HEROI, MONSTROS, PROGRESSO, criarFase, atualizar, atacar, curar, progressoDe };
})();
