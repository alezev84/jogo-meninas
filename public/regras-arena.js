'use strict';
/* Arena (cavaleiro contra monstros): regras puras, sem tela. Usa a grade de RegrasEsconde (mapa, colisão, caminho).
   Cada fase tem andares ligados por escadas e um chefe;
   a cada 3 fases, o chefe só aparece depois da quest (castiçais no altar, contada por pergaminhos). O tempo é o do jogo (s.t), então pausar congela tudo.
   AJUSTE DE DIFICULDADE: os números ficam em HEROI, MONSTROS, custo() e FORCA_POR_FASE. */
globalThis.RegrasArena = (() => {
  const E = globalThis.RegrasEsconde, T = E.T;

  const HEROI = { hp: 120, mp: 60, esp: 100, vel: 4.1, dano: 28, def: 4, alcance: 1.55, areaEspecial: 2.4, visao: 7, perdeAlvo: 10,
    critico: 0.05, forcaCritico: 1.8, cargaEspecial: 22, recargaAtaque: 1, duracaoGolpe: 0.22, duracaoEspecial: 0.45,
    custoCura: 20, cura: 32, recargaCura: 2, escudo: 2.5, mpPorSegundo: 3.5 };
  const FORCA_POR_FASE = 0.12, FATIA_PARA_CHEFE = 0.7;

  // Monstro novo: uma entrada aqui e, se quiser outro visual, um desenho em arena.js
  const MONSTROS = {
    gosma:   { nome: 'Gosma',   desenho: 'gosma',   hp: 50,  dano: 7,  vel: 2.0, faro: 5.5, alcance: 1.05, recarga: 1.8, aviso: 0.5, sp: 10, tam: 0.85 },
    morcego: { nome: 'Morcego', desenho: 'morcego', hp: 100, dano: 12, vel: 2.4, faro: 7,   alcance: 1.15, recarga: 1.7, aviso: 0.6, sp: 20, tam: 1.0 },
    ogro:    { nome: 'Ogro',    desenho: 'ogro',    hp: 190, dano: 22, vel: 1.7, faro: 7.5, alcance: 1.35, recarga: 2.2, aviso: 0.9, sp: 45, tam: 1.35 },
    reiGosma:  { nome: 'Rei Gosma', desenho: 'gosma',   chefe: true, hp: 420, dano: 20, vel: 1.6, faro: 9, alcance: 1.8, recarga: 2.4, aviso: 1.0, sp: 100, tam: 1.9 },
    morcegao:  { nome: 'Morcegão',  desenho: 'morcego', chefe: true, hp: 380, dano: 18, vel: 2.5, faro: 9, alcance: 1.7, recarga: 1.9, aviso: 0.8, sp: 120, tam: 1.8 },
    chefeOgro: { nome: 'Chefe Ogro', desenho: 'ogro',   chefe: true, hp: 560, dano: 32, vel: 1.5, faro: 9, alcance: 2.0, recarga: 2.8, aviso: 1.2, sp: 150, tam: 2.0 },
    // guardiões da quest: "premio" é o castiçal (1 ou 2) ou a chave do baú
    ogroVermelho:   { nome: 'Ogro Vermelho',  desenho: 'ogro',    guardiao: true, premio: 1,       hp: 260, dano: 22, vel: 1.6, faro: 7, alcance: 1.6, recarga: 2.4, aviso: 0.9, sp: 80, tam: 1.6 },
    morcegoGigante: { nome: 'Morcego Gigante', desenho: 'morcego', guardiao: true, premio: 2,       hp: 230, dano: 18, vel: 2.4, faro: 7, alcance: 1.5, recarga: 1.9, aviso: 0.7, sp: 80, tam: 1.7 },
    gosmaGigante:   { nome: 'Gosma Gigante',  desenho: 'gosma',   guardiao: true, premio: 'chave', hp: 250, dano: 18, vel: 1.6, faro: 6, alcance: 1.5, recarga: 2.2, aviso: 0.8, sp: 80, tam: 1.7 },
  };
  const CHEFES = ['reiGosma', 'morcegao', 'chefeOgro'];
  const ehQuest = fase => fase % 3 === 0;

  // Melhorias compradas com SP: cada nível custa mais, rende pouco e tem teto pela fase alcançada
  const ATRIBUTOS = {
    vida:    { nome: 'Vida', icone: '❤️', efeito: '+12 de vida' },
    mana:    { nome: 'Mana', icone: '💧', efeito: '+8 de mana' },
    forca:   { nome: 'Força', icone: '💪', efeito: '+2 de dano' },
    defesa:  { nome: 'Defesa', icone: '🛡️', efeito: '-1 no dano recebido' },
    critico: { nome: 'Crítico', icone: '🎯', efeito: '+4% de chance de golpe crítico' },
    carga:   { nome: 'Especial', icone: '💥', efeito: 'carrega mais rápido' },
  };
  const NIVEL_MAX = 10;

  /* ---------- equipamentos ----------
     Um item é o texto "tipo:material" (ex.: "machado:3"). Item novo: uma entrada em ITENS e um ícone em icones-arena.js */
  const MATERIAIS = [
    { nome: 'ferro', cor: '#c3ccd9' }, { nome: 'aço', cor: '#6fb4ff' }, { nome: 'ouro', cor: '#f2c72e' },
    { nome: 'rubi', cor: '#ff5d6c' }, { nome: 'dragão', cor: '#b77bff' },
  ];
  // Arma leve bate rápido e fraco; pesada, devagar e forte. "forca" compensa o material, para nenhuma ficar para trás
  const arma = (nome, tempo, forca) => ({ nome, lugar: 'arma', bonus: n => ({ dano: Math.round((HEROI.dano + 4 * (n - 1)) * tempo * forca) - HEROI.dano, lento: tempo - 1 }) });
  const ITENS = {
    adaga:      arma('Adaga', 0.75, 1),
    espada:     arma('Espada', 1, 1),
    longa:      arma('Espada longa', 1.15, 1.02),
    machadinha: arma('Machado', 1.2, 1.04),
    machado:    arma('Machado duplo', 1.4, 1.06),
    escudo:   { nome: 'Escudo', lugar: 'escudo', bonus: n => ({ def: n }) },
    armadura: { nome: 'Armadura', lugar: 'armadura', bonus: n => ({ hp: 12 * n, def: Math.floor(n / 2) }) },
  };
  const LUGARES = ['arma', 'escudo', 'armadura'];
  const ESPADA_INICIAL = 'espada:1';
  const CHANCE_DROP = { gosma: 0.08, morcego: 0.15, ogro: 0.35 };
  function lerItem(id) {
    const [tipo, n] = String(id).split(':'), material = MATERIAIS[n - 1];
    if (!Object.hasOwn(ITENS, tipo) || !material) return null;
    const item = ITENS[tipo], b = { dano: 0, def: 0, hp: 0, lento: 0, ...item.bonus(Number(n)) };
    const efeito = item.lugar === 'arma'
      ? `${HEROI.dano + b.dano} de dano · 1 golpe a cada ${String(Math.round((HEROI.recargaAtaque + b.lento) * 100) / 100).replace('.', ',')} s`
      : [b.def && `+${b.def} de defesa`, b.hp && `+${b.hp} de vida`].filter(Boolean).join(', ');
    return { id, tipo, n: Number(n), lugar: item.lugar, nome: `${item.nome} de ${material.nome}`, cor: material.cor, efeito, ...b };
  }
  const bonus = (p, campo) => LUGARES.reduce((soma, l) => soma + (lerItem(p[l])?.[campo] ?? 0), 0);
  const recarga = p => HEROI.recargaAtaque + bonus(p, 'lento');
  // Devolve o progresso com o item equipado (escudo e armadura podem ser retirados)
  function equipar(p, id) {
    const item = lerItem(id);
    if (!item || !p.itens.includes(id)) return null;
    return { ...p, [item.lugar]: p[item.lugar] === id && item.lugar !== 'arma' ? '' : id };
  }
  // Entra na mochila; repetido vira SP; lugar vazio já equipa
  function ganharItem(s, id, eventos) {
    const h = s.heroi, item = lerItem(id);
    if (h.itens.includes(id)) {
      h.sp += 15 * item.n;
      eventos.push({ tipo: 'quest', texto: `${item.nome} repetido: virou ${15 * item.n} SP.` });
      return;
    }
    h.itens = [...h.itens, id];
    const vazio = !h[item.lugar];
    if (vazio) { h[item.lugar] = id; h.hp += item.hp; }
    eventos.push({ tipo: 'quest', texto: `Você ganhou: ${item.nome}${vazio ? ' (já equipado)' : '. Veja na mochila'}!` });
  }
  // Material melhora a cada 2 fases; chefe dá um acima
  function sortearItem(fase, chefe, rand = Math.random) {
    const max = Math.min(MATERIAIS.length, 1 + Math.floor((fase - 1) / 2));
    const n = chefe ? Math.min(MATERIAIS.length, max + 1) : rand() < 0.4 ? max : Math.max(1, max - 1);
    const lugar = LUGARES[Math.floor(rand() * LUGARES.length)];   // primeiro o lugar, para armas não dominarem os drops
    const tipos = Object.keys(ITENS).filter(k => ITENS[k].lugar === lugar);
    return `${tipos[Math.floor(rand() * tipos.length)]}:${n}`;
  }
  const PROGRESSO = { sp: 0, golpes: 0, pancadas: 0, ...Object.fromEntries(Object.keys(ATRIBUTOS).map(k => [k, 0])),
    itens: [ESPADA_INICIAL], arma: ESPADA_INICIAL, escudo: '', armadura: '' };   // itens: nunca alterar a lista no lugar

  // Skill por uso: cada nível pede mais prática que o anterior (nível 2 = 30 usos, 3 = 90, 4 = 180, 5 = 300…)
  const nivelSkill = usos => 1 + Math.floor((Math.sqrt(1 + (8 * usos) / 30) - 1) / 2);
  const custo = nivel => 80 + 40 * nivel;
  const teto = fase => Math.min(NIVEL_MAX, fase);   // fase = a próxima a jogar
  const maximos = p => ({ hp: HEROI.hp + 12 * p.vida + bonus(p, 'hp'), mp: HEROI.mp + 8 * p.mana, esp: HEROI.esp });
  // Devolve o progresso novo, ou null se não puder comprar
  function melhorar(p, atributo, fase) {
    if (!Object.hasOwn(ATRIBUTOS, atributo) || p[atributo] >= teto(fase) || p.sp < custo(p[atributo])) return null;
    return { ...p, sp: p.sp - custo(p[atributo]), [atributo]: p[atributo] + 1 };
  }
  // Progresso salvo pode estar velho ou mexido
  function validar(bruto) {
    const numeros = Object.entries(PROGRESSO).filter(([, v]) => typeof v === 'number').map(([k, padrao]) =>
      [k, Number.isFinite(bruto?.[k]) ? Math.max(padrao, Math.min(Object.hasOwn(ATRIBUTOS, k) ? NIVEL_MAX : 1e6, Math.floor(bruto[k]))) : padrao]);
    const itens = [...new Set([ESPADA_INICIAL, ...(Array.isArray(bruto?.itens) ? bruto.itens.filter(lerItem) : [])])];
    const usado = lugar => (itens.includes(bruto?.[lugar]) && lerItem(bruto[lugar]).lugar === lugar ? bruto[lugar] : PROGRESSO[lugar]);
    return { ...Object.fromEntries(numeros), itens, ...Object.fromEntries(LUGARES.map(l => [l, usado(l)])) };
  }

  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const angulo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const progressoDe = s => Object.fromEntries(Object.keys(PROGRESSO).map(k => [k, s.heroi[k]]));
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* ---------- mapas dos andares (mesmo formato de RegrasEsconde.criarMapa) ---------- */
  const VIZINHOS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const aberto = (g, i, j) => g[j][i] === T.CHAO && VIZINHOS.every(([a, b]) => g[j + b]?.[i + a] === T.CHAO);
  const fechar = (w, h, g) => ({ w, h, g, teto: new Uint8Array(w * h), centro: { x: Math.floor(w / 2) + 0.5, y: Math.floor(h / 2) + 0.5 } });

  function caverna(rand) {
    const W = 36, H = 24, borda = (i, j) => i < 1 || j < 1 || i >= W - 1 || j >= H - 1;
    for (let tentativa = 0; ; tentativa++) {
      let g = Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => (borda(i, j) || rand() < 0.42 ? T.PAREDE : T.CHAO)));
      for (let passo = 0; passo < 4; passo++) {
        g = g.map((linha, j) => linha.map((_, i) => (borda(i, j) || VIZINHOS.filter(([a, b]) => g[j + b][i + a] === T.PAREDE).length >= 5 ? T.PAREDE : T.CHAO)));
      }
      const ci = W >> 1, cj = H >> 1;
      for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) g[j][i] = T.CHAO;
      const visto = new Set([cj * W + ci]), fila = [[ci, cj]];   // só fica o que se alcança do meio
      for (const [i, j] of fila) for (const [a, b] of VIZINHOS.slice(0, 4)) {
        const x = i + a, y = j + b;
        if (g[y][x] === T.CHAO && !visto.has(y * W + x)) { visto.add(y * W + x); fila.push([x, y]); }
      }
      if (visto.size < 320 && tentativa < 20) continue;
      g = g.map((linha, j) => linha.map((t, i) => (visto.has(j * W + i) ? t : T.PAREDE)));
      for (let k = 0; k < 60; k++) {
        const i = 1 + Math.floor(rand() * (W - 2)), j = 1 + Math.floor(rand() * (H - 2));
        if (aberto(g, i, j)) g[j][i] = T.PEDRA;   // só em lugar folgado: não fecha passagem
      }
      return fechar(W, H, g);
    }
  }

  function torre(rand) {   // seis salas ligadas por portas
    const W = 22, H = 16;
    const g = Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => (i % 7 === 0 || i === W - 1 || j === 0 || j === 8 || j === H - 1 ? T.PAREDE : T.CHAO)));
    for (const i of [7, 14]) for (const j of [3, 4, 11, 12]) g[j][i] = T.CHAO;
    for (const i of [3, 4, 10, 11, 17, 18]) g[8][i] = T.CHAO;
    for (let k = 0; k < 40; k++) {
      const i = 1 + Math.floor(rand() * (W - 2)), j = 1 + Math.floor(rand() * (H - 2));
      if (aberto(g, i, j)) g[j][i] = rand() < 0.5 ? T.CAIXA : T.BARRIL;
    }
    return fechar(W, H, g);
  }

  // Casas folgadas (sem telhado, arbusto ou parede encostada): servem para escada e chefe
  const folgadas = m => E.casas(m).livres.filter(p => aberto(m.g, Math.floor(p.x), Math.floor(p.y)) && !E.tetoEm(m, p.x, p.y));
  const maisPerto = (lista, p) => lista.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));

  function criarFase(fase = 1, progresso = PROGRESSO, semente = Math.floor(Math.random() * 1e9)) {
    const rand = rng(semente);
    const sortear = lista => lista[Math.floor(rand() * lista.length)];
    const chao = E.criarMapa({ tam: 'grande', dens: 'normal', seed: semente });
    const andares = [
      { nome: ['Floresta', 'Bosque de outono', 'Campo ao anoitecer'][(fase - 1) % 3], tema: ['floresta', 'outono', 'noite'][(fase - 1) % 3], mapa: chao, escadas: [] },
      { nome: 'Caverna', tema: 'caverna', mapa: caverna(rand), escadas: [] },
      ...(fase >= 3 ? [{ nome: 'Torre', tema: 'torre', mapa: torre(rand), escadas: [] }] : []),
    ];

    // escadas: o térreo liga com cada um dos outros andares
    const livresChao = folgadas(chao), usadas = [chao.centro];
    for (let k = 1; k < andares.length; k++) {
      const longe = livresChao.filter(p => usadas.every(u => dist(u, p) > 12));
      const aqui = sortear(longe.length ? longe : livresChao);
      usadas.push(aqui);
      const m = andares[k].mapa, la = maisPerto(folgadas(m), k === 1 ? m.centro : { x: 3.5, y: 3.5 });
      andares[0].escadas.push({ x: aqui.x, y: aqui.y, para: k, desce: k === 1 });
      andares[k].escadas.push({ x: la.x, y: la.y, para: 0, desce: k !== 1 });
    }

    const forca = 1 + (fase - 1) * FORCA_POR_FASE;
    let id = 0;
    const criar = (tipo, p) => {
      const t = MONSTROS[tipo], hp = Math.round(t.hp * forca);
      return { id: id++, tipo, x: p.x, y: p.y, hp, hpMax: hp, dano: Math.round(t.dano * forca), espera: 0, preparo: 0, feridoAte: 0, rota: [], recalc: 0 };
    };
    const composicao = [
      { gosma: 3 + Math.min(3, fase), morcego: Math.min(4, 1 + Math.floor(fase / 2)), ogro: fase >= 2 ? 1 : 0 },
      { gosma: 1, morcego: Math.min(4, 2 + Math.floor(fase / 3)), ogro: 1 },
      { morcego: 2, ogro: Math.min(2, 1 + Math.floor(fase / 6)) },
    ];
    andares.forEach((andar, k) => {
      const chegada = k === 0 ? chao.centro : andar.escadas[0];
      const livres = E.casas(andar.mapa).livres.filter(p => dist(p, chegada) > 7), ocupados = [];
      andar.monstros = Object.entries(composicao[k]).flatMap(([tipo, n]) => Array.from({ length: n }, () => {
        const folga = livres.filter(p => ocupados.every(o => dist(o, p) > 2.5));
        const p = sortear(folga.length ? folga : livres);
        ocupados.push(p);
        return criar(tipo, p);
      }));
    });

    const heroi = { ...PROGRESSO, ...progresso, x: chao.centro.x, y: chao.centro.y, ang: Math.PI / 2,
      hp: 0, mp: 0, esp: 0, ataque: 0, cura: 0, escudoAte: 0, golpeAte: 0, golpeEspecial: false, alvo: null, naEscada: false };
    const max = maximos(heroi);
    heroi.hp = max.hp;
    heroi.mp = max.mp;
    const total = andares.reduce((n, a) => n + a.monstros.length, 0);
    const quest = ehQuest(fase) ? criarQuest(andares, sortear, criar) : null;

    return { fase, andares, andar: 0, heroi, t: 0, fim: null, abates: 0, drops: [], meta: Math.ceil(total * FATIA_PARA_CHEFE), chefe: null, criar, quest,
      get mapa() { return this.andares[this.andar].mapa; },
      get monstros() { return this.andares[this.andar].monstros; },
      set monstros(lista) { this.andares[this.andar].monstros = lista; } };
  }

  /* ---------- quest: devolver 3 castiçais ao altar mágico. Pergaminhos contam o próximo passo.
     1º com o Ogro Vermelho (floresta), 2º com o Morcego Gigante (caverna), 3º num baú na torre,
     cuja chave a Gosma Gigante engoliu. Com o altar completo, o chefe sai do portal. ---------- */
  function criarQuest(andares, sortear, criar) {
    const chao = andares[0].mapa, c = chao.centro;
    const longeDasEscadas = k => folgadas(andares[k].mapa).filter(p => andares[k].escadas.every(o => dist(o, p) > 3));
    // lugar distante de "de": sorteia entre os 10 mais longe
    const distante = (k, de, evitar = []) => sortear(longeDasEscadas(k).filter(p => evitar.every(o => dist(o, p) > 4))
      .sort((a, b) => dist(b, de) - dist(a, de)).slice(0, 10));

    // altar: três casas lado a lado, a uma boa caminhada do começo
    const livres = longeDasEscadas(0), tem = new Set(livres.map(p => `${p.x},${p.y}`));
    const trios = livres.filter(p => tem.has(`${p.x - 1},${p.y}`) && tem.has(`${p.x + 1},${p.y}`));
    const medios = trios.filter(p => dist(p, c) > 10 && dist(p, c) < 18);
    const altar = sortear(medios.length ? medios : trios);

    andares[0].monstros.push(criar('ogroVermelho', distante(0, c, [altar])));
    andares[1].monstros.push(criar('morcegoGigante', distante(1, andares[1].escadas[0])));
    const gosma = distante(2, andares[2].escadas[0]);
    andares[2].monstros.push(criar('gosmaGigante', gosma));
    const bau = distante(2, andares[2].escadas[0], [gosma]);

    return { lido: false, chave: false, mochila: 0, pegos: [], portal: false, sobre: null,
      itens: [
        { coisa: 'pergaminho', id: 'inicio', andar: 0, x: c.x, y: c.y - 1 },
        { coisa: 'pergaminho', id: 'altar', andar: 0, x: altar.x, y: altar.y + 1 },
        { coisa: 'bau', n: 3, andar: 2, x: bau.x, y: bau.y, pego: false },
      ],
      altares: [-1, 0, 1].map(dx => ({ coisa: 'altar', andar: 0, x: altar.x + dx, y: altar.y, cheio: false })) };
  }

  const proximoCastical = q => [1, 2, 3].find(n => !q.pegos.includes(n));
  const guardiaoDe = (s, premio) => {
    for (let andar = 0; andar < s.andares.length; andar++) {
      const m = s.andares[andar].monstros.find(x => MONSTROS[x.tipo].premio === premio);
      if (m) return { andar, x: m.x, y: m.y };
    }
    return null;
  };

  // O que fazer agora, em palavras (pergaminhos e botão "Ver objetivo")
  function dica(s) {
    if (s.chefe) return `${MONSTROS[s.chefe.monstro.tipo].nome} apareceu em: ${s.andares[s.chefe.andar].nome}. Vença o chefe para passar de fase!`;
    const q = s.quest;
    if (!q) return `Derrote ${s.meta} monstros para o chefe aparecer e depois vença o chefe. Procure as escadas: há monstros em ${s.andares.map(a => a.nome).join(', ')}. Já foram ${s.abates}.`;
    if (!q.lido) return 'Os três castiçais do altar mágico foram roubados e o portal se fechou. Encontre o altar na floresta: lá está a primeira pista.';
    const n = proximoCastical(q);
    if (n === 1) return guardiaoDe(s, 1) ? 'O Ogro Vermelho guarda o primeiro castiçal de ouro. Ele vive nas beiradas da floresta.' : 'O primeiro castiçal caiu na floresta. Volte para pegá-lo.';
    if (n === 2) return guardiaoDe(s, 2) ? 'Um Morcego Gigante guarda o segundo castiçal no fundo da caverna.' : 'O segundo castiçal caiu na caverna. Volte para pegá-lo.';
    if (n === 3) return q.chave ? 'A chave é sua! Abra o baú no alto da torre.' : 'O terceiro castiçal está num baú trancado na torre. Uma Gosma Gigante engoliu a chave.';
    return 'Você tem tudo. Coloque os castiçais no altar mágico.';
  }
  const pergaminho = (titulo, texto) => ({ tipo: 'pergaminho', titulo, texto });

  function usarQuest(s, eventos) {
    const q = s.quest, h = s.heroi;
    if (!q || q.portal) return;
    const aqui = o => o.andar === s.andar && dist(o, h) < 0.7;
    if (q.sobre && (q.sobre.andar !== s.andar || dist(q.sobre, h) > 1.2)) q.sobre = null;   // só relê depois de sair de perto

    for (const item of q.itens.filter(i => !i.pego && aqui(i))) {
      if (item.coisa === 'pergaminho' || (item.coisa === 'bau' && !q.chave)) {
        if (q.sobre === item) continue;
        q.sobre = item;
        if (item.id === 'altar') q.lido = true;
        eventos.push(pergaminho(item.coisa === 'bau' ? 'Baú trancado' : item.id === 'altar' ? 'O altar mágico' : 'Um velho pergaminho',
          item.coisa === 'bau' ? 'Falta a chave. Dizem que a Gosma Gigante da torre a engoliu.' : dica(s)));
        continue;
      }
      item.pego = true;
      q.lido = true;
      q.pegos.push(item.n);
      q.mochila++;
      eventos.push(pergaminho('Castiçal de ouro!', `Ele deve voltar ao altar mágico. ${proximoCastical(q) ? dica(s) : 'Era o último!'}`));
    }
    for (const altar of q.altares) {
      if (altar.cheio || !q.mochila || !aqui(altar)) continue;
      altar.cheio = true;
      q.mochila--;
      eventos.push({ tipo: 'quest', texto: `Castiçal no altar: ${q.altares.filter(a => a.cheio).length} de 3.` });
    }
    if (q.altares.every(a => a.cheio)) {
      q.portal = true;
      eventos.push(chamarChefe(s));
      eventos.push(pergaminho('O portal se abriu!', dica(s)));
    }
  }

  // Guardião caiu: deixa o castiçal no chão (fora das escadas) ou entrega a chave
  function premiar(s, monstro, eventos) {
    const { premio, nome } = MONSTROS[monstro.tipo], q = s.quest;
    if (premio === 'chave') {
      q.chave = true;
      eventos.push(pergaminho('A chave do baú!', dica(s)));
      return;
    }
    const andar = s.andares[s.andar];
    const naEscada = andar.escadas.some(e => dist(e, monstro) < 1.2);
    const p = naEscada ? maisPerto(folgadas(andar.mapa).filter(f => andar.escadas.every(e => dist(e, f) >= 1.2)), monstro) : monstro;
    q.itens.push({ coisa: 'castical', n: premio, andar: s.andar, x: p.x, y: p.y, pego: false });
    eventos.push({ tipo: 'quest', texto: `${nome} deixou cair algo brilhante!` });
  }

  function chamarChefe(s) {
    const andar = s.quest ? 0 : s.andares.length > 2 && s.fase % 2 === 0 ? 2 : 1;
    const a = s.andares[andar], chegada = a.escadas[0];
    const livres = folgadas(a.mapa).filter(p => andar !== s.andar || dist(p, s.heroi) > 6);
    const p = s.quest
      ? maisPerto(livres, s.heroi)   // o portal se abre perto dos altares
      : livres.reduce((x, y) => (dist(y, chegada) > dist(x, chegada) ? y : x));
    const tipo = CHEFES[(s.quest ? s.fase / 3 + 1 : s.fase - 1) % CHEFES.length];
    s.chefe = { monstro: s.criar(tipo, p), andar };
    a.monstros.push(s.chefe.monstro);
    return { tipo: 'chefe', nome: MONSTROS[s.chefe.monstro.tipo].nome, andar: a.nome };
  }

  // Para onde ir agora (a tela mostra uma seta)
  function objetivo(s) {
    const h = s.heroi;
    const escadaPara = andar => s.andares[s.andar].escadas.find(e => e.para === (s.andar === 0 ? andar : 0));
    if (s.chefe) return s.chefe.andar === s.andar ? s.chefe.monstro : escadaPara(s.chefe.andar);
    if (s.quest) {   // próximo passo da quest
      const q = s.quest, n = proximoCastical(q);
      const altar = q.mochila && (s.andar === 0 || !n) ? q.altares.find(a => !a.cheio) : null;
      const alvo = !q.lido ? q.itens.find(i => i.id === 'altar')
        : altar ?? q.itens.find(i => !i.pego && i.n === n && (i.coisa === 'castical' || q.chave)) ?? guardiaoDe(s, n === 3 ? 'chave' : n);
      if (!alvo) return null;
      return alvo.andar === s.andar ? alvo : escadaPara(alvo.andar);
    }
    if (s.monstros.length) return maisPerto(s.monstros, h);
    const outro = s.andares.findIndex(a => a.monstros.length);
    return outro < 0 ? null : escadaPara(outro);
  }

  // Corpo passa em linha reta? (três raios: centro e os dois ombros)
  function caminhoReto(m, a, b) {
    const n = angulo(a, b) + Math.PI / 2, ox = Math.cos(n) * 0.3, oy = Math.sin(n) * 0.3;
    return [-1, 0, 1].every(k => E.linhaLivre(m, a.x + ox * k, a.y + oy * k, b.x + ox * k, b.y + oy * k));
  }

  function andarAte(s, monstro, destino, passo) {
    const d = dist(monstro, destino);
    if (d < 0.01) return;
    const p = Math.min(passo, d);
    E.mover(s.mapa, monstro, ((destino.x - monstro.x) / d) * p, ((destino.y - monstro.y) / d) * p);
  }

  function levarGolpe(s, bruto, eventos) {
    const h = s.heroi, antes = nivelSkill(h.pancadas);
    const def = HEROI.def + h.defesa + bonus(h, 'def') + (antes - 1) * 0.75;
    const dano = Math.max(3, Math.round((bruto - def) * (s.t < h.escudoAte ? 0.5 : 1)));
    h.hp = Math.max(0, h.hp - dano);
    h.esp = Math.min(HEROI.esp, h.esp + 12);
    if (nivelSkill(++h.pancadas) > antes) eventos.push({ tipo: 'skill', nome: 'Defesa', nivel: antes + 1 });
    eventos.push({ tipo: 'apanhou', x: h.x, y: h.y, valor: dano });
  }

  function usarEscada(s, eventos) {
    const h = s.heroi, escadas = s.andares[s.andar].escadas;
    if (h.naEscada) { h.naEscada = escadas.some(e => dist(e, h) < 0.9); return; }   // precisa sair de cima antes de voltar
    const e = escadas.find(x => dist(x, h) < 0.5);
    if (!e) return;
    s.monstros.forEach(m => { m.preparo = 0; });
    const de = s.andar;
    s.andar = e.para;
    const chegada = s.andares[s.andar].escadas.find(x => x.para === de);
    Object.assign(h, { x: chegada.x, y: chegada.y, alvo: null, naEscada: true });
    eventos.push({ tipo: 'andar', nome: s.andares[s.andar].nome });
  }

  /* Avança o jogo em dt segundos. entrada = { x, y } (direção). Devolve os acontecimentos para a tela mostrar. */
  function atualizar(s, dt, entrada = { x: 0, y: 0 }) {
    const eventos = [];
    if (s.fim) return eventos;
    const h = s.heroi;
    s.t += dt;
    h.ataque = Math.max(0, h.ataque - dt);
    h.cura = Math.max(0, h.cura - dt);
    h.mp = Math.min(maximos(h).mp, h.mp + HEROI.mpPorSegundo * dt);

    const len = Math.hypot(entrada.x, entrada.y);
    if (len > 0.01) {
      const v = HEROI.vel * dt / Math.max(1, len);   // analógico pela metade anda devagar; diagonal não corre mais
      E.mover(s.mapa, h, entrada.x * v, entrada.y * v);
      h.ang = Math.atan2(entrada.y, entrada.x);
    }
    usarEscada(s, eventos);
    usarQuest(s, eventos);
    s.drops = s.drops.filter(d => {   // passar por cima recolhe
      if (d.andar !== s.andar || dist(d, h) > 0.7) return true;
      ganharItem(s, d.id, eventos);
      return false;
    });

    for (const m of s.monstros) {
      const tipo = MONSTROS[m.tipo], d = dist(m, h);
      m.espera = Math.max(0, m.espera - dt);
      m.recalc = Math.max(0, m.recalc - dt);

      if (m.preparo > 0) {   // parado, avisando o golpe: dá tempo de fugir
        m.preparo -= dt;
        if (m.preparo <= 0 && d <= tipo.alcance + 0.35 && E.linhaLivre(s.mapa, m.x, m.y, h.x, h.y)) {
          levarGolpe(s, m.dano, eventos);
          if (h.hp <= 0) { s.fim = 'derrota'; break; }
        }
        continue;
      }
      if (d > tipo.faro) continue;
      const livre = caminhoReto(s.mapa, m, h);
      if (livre && d <= tipo.alcance) {
        if (m.espera <= 0) { m.preparo = tipo.aviso; m.espera = tipo.recarga; }
      } else if (livre) {
        andarAte(s, m, h, tipo.vel * dt);
      } else {
        if (m.recalc <= 0 || !m.rota.length) { m.rota = E.caminho(s.mapa, m, h); m.recalc = 0.5; }
        if (m.rota[0] && dist(m, m.rota[0]) < 0.15) m.rota.shift();
        if (m.rota[0]) andarAte(s, m, m.rota[0], tipo.vel * dt);
      }
    }

    atacarAlvo(s, eventos);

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

  /* ---------- alvo (como no Tibia): escolhe uma vez e o golpe se repete até o monstro cair ---------- */
  // Toque no monstro: marca; tocar de novo no mesmo solta
  function selecionar(s, id) {
    if (s.fim || !s.monstros.some(m => m.id === id)) return;
    s.heroi.alvo = s.heroi.alvo === id ? null : id;
  }
  // Botão: o primeiro aperto pega o mais perto à vista; os seguintes passam para o próximo
  function proximoAlvo(s) {
    if (s.fim) return [];
    const vistos = aoAlcance(s, HEROI.visao);
    if (!vistos.length) return s.heroi.alvo === null ? [{ tipo: 'semAlvo' }] : [];
    const i = vistos.findIndex(m => m.id === s.heroi.alvo);
    s.heroi.alvo = vistos[(i + 1) % vistos.length].id;
    return [];
  }

  // Bicho grande pode ser atingido de um pouco mais longe
  const alcanceContra = m => HEROI.alcance + Math.max(0, MONSTROS[m.tipo].tam - 1) * 0.6;

  function ferir(s, monstros, mult, especial) {
    const h = s.heroi, antes = nivelSkill(h.golpes);
    const base = (HEROI.dano + 2 * h.forca + bonus(h, 'dano')) * (1 + (antes - 1) * 0.05) * mult;
    const eventos = monstros.map(m => {
      const critico = Math.random() < HEROI.critico + 0.04 * h.critico;
      const valor = Math.round(base * (critico ? HEROI.forcaCritico : 1));
      m.hp = Math.max(0, m.hp - valor);
      m.feridoAte = s.t + 0.18;
      return { tipo: 'acertou', x: m.x, y: m.y, valor, critico, especial };
    });
    h.ataque = recarga(h);
    h.golpeAte = s.t + (especial ? HEROI.duracaoEspecial : HEROI.duracaoGolpe);
    h.golpeEspecial = especial;
    if (nivelSkill(++h.golpes) > antes) eventos.push({ tipo: 'skill', nome: 'Espada', nivel: antes + 1 });

    const mortos = monstros.filter(m => m.hp === 0);
    s.monstros = s.monstros.filter(m => m.hp > 0);
    for (const m of mortos) {
      h.sp += MONSTROS[m.tipo].sp;
      if (MONSTROS[m.tipo].guardiao) premiar(s, m, eventos);
      if (MONSTROS[m.tipo].chefe) { s.fim = 'vitoria'; ganharItem(s, sortearItem(s.fase, true), eventos); }   // o do chefe vai direto para a mochila
      else s.abates++;
      if (Math.random() < (CHANCE_DROP[m.tipo] ?? 0)) s.drops.push({ id: sortearItem(s.fase), andar: s.andar, x: m.x, y: m.y });
    }
    if (!s.monstros.some(m => m.id === h.alvo)) h.alvo = null;
    if (!s.fim && !s.chefe && !s.quest && s.abates >= s.meta) eventos.push(chamarChefe(s));
    return eventos;
  }

  function atacarAlvo(s, eventos) {
    const h = s.heroi, alvo = s.monstros.find(m => m.id === h.alvo);
    if (s.fim || !alvo) return;
    const d = dist(h, alvo);
    if (d > HEROI.perdeAlvo) { h.alvo = null; return; }
    if (d > alcanceContra(alvo) || !E.linhaLivre(s.mapa, h.x, h.y, alvo.x, alvo.y)) return;   // continua marcado
    h.ang = angulo(h, alvo);
    if (h.ataque > 0) return;
    h.esp = Math.min(HEROI.esp, h.esp + HEROI.cargaEspecial + 3 * h.carga);
    eventos.push(...ferir(s, [alvo], 1, false));
  }

  /* Especial: acerta todos que estão em volta */
  function especial(s) {
    const h = s.heroi;
    if (s.fim || h.esp < HEROI.esp) return [];
    const perto = aoAlcance(s, HEROI.areaEspecial);
    if (!perto.length) return [{ tipo: 'longe' }];   // não desperdiça a barra
    h.esp = 0;
    return ferir(s, perto, 2.4, true);
  }

  function curar(s) {
    const h = s.heroi;
    if (s.fim || h.cura > 0) return [];
    if (h.mp < HEROI.custoCura) return [{ tipo: 'semMana' }];
    const antes = h.hp;
    h.mp -= HEROI.custoCura;
    h.hp = Math.min(maximos(h).hp, h.hp + HEROI.cura);
    h.escudoAte = s.t + HEROI.escudo;
    h.cura = HEROI.recargaCura;
    return [{ tipo: 'curou', x: h.x, y: h.y, valor: Math.round(h.hp - antes) }];
  }

  return { ITENS, lerItem, equipar, recarga, ehQuest, HEROI, MONSTROS, ATRIBUTOS, PROGRESSO, nivelSkill, custo, teto, maximos, melhorar, validar, criarFase, atualizar, selecionar, proximoAlvo, especial, curar, objetivo, dica, progressoDe };
})();
