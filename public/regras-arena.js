'use strict';
/* Arena (cavaleiro contra monstros): regras puras, sem tela. Usa a grade de RegrasEsconde (mapa, colisão, caminho).
   Cada fase tem andares ligados por escadas e um chefe;
   a cada 3 fases, o chefe só aparece depois da quest (castiçais no altar, contada por pergaminhos). O tempo é o do jogo (s.t), então pausar congela tudo.
   Há dois jeitos de jogar: a aventura em fases e a Caverna dos portais (circuito até o chefe, em 3 dificuldades).
   Matar dá XP e nível. AJUSTE DE DIFICULDADE: HEROI, MONSTROS, custo(), DIFICULDADES e FORCA_POR_*. */
globalThis.RegrasArena = (() => {
  const E = globalThis.RegrasEsconde, T = E.T;

  const HEROI = { hp: 120, mp: 60, esp: 100, vel: 4.1, dano: 28, def: 4, alcance: 1.55, areaEspecial: 2.4, visao: 7, perdeAlvo: 10,
    critico: 0.05, forcaCritico: 1.8, cargaEspecial: 22, recargaAtaque: 1, duracaoGolpe: 0.22, duracaoEspecial: 0.45,
    recargaEspecial: 1.5,   // segundos entre um especial e o próximo
    custoCura: 20, cura: 32, recargaCura: 2, escudo: 2.5, mpPorSegundo: 3.5 };
  const FORCA_POR_FASE = 0.12, FORCA_POR_NIVEL = 0.09, FATIA_PARA_CHEFE = 0.7;

  // Especiais guardados: um a mais a cada nível desta lista (a barra cresce junto)
  const NIVEIS_DE_CARGA = [10, 20, 30];

  /* ---------- nível ---------- */
  const cargasDoNivel = n => 1 + NIVEIS_DE_CARGA.filter(min => n >= min).length;
  const xpDoNivel = n => 50 * n * (n - 1);   // XP total para chegar ao nível n: 0, 100, 300, 600, 1000…
  const nivelDe = xp => Math.floor((1 + Math.sqrt(1 + (8 * xp) / 100)) / 2);

  /* A força dos bichos acompanha só o nível: arma e armadura boas fazem diferença de verdade */
  const DIFICULDADES = {
    facil:   { nome: 'Fácil', forca: 0.75, xp: 0.8, cor: '#4ccf5f', raros: 'chefeFacil' },
    medio:   { nome: 'Médio', forca: 1.15, xp: 1, cor: '#f2c72e', raros: 'chefeMedio' },
    dificil: { nome: 'Difícil', forca: 1.6, xp: 1.6, cor: '#ff5d62', raros: 'chefeDificil' },
  };

  // Monstro novo: uma entrada aqui e, se quiser outro visual, um desenho em arena.js
  const MONSTROS = {
    gosma:   { nome: 'Gosma',   desenho: 'gosma', quadro: 108,   hp: 50,  dano: 7,  vel: 2.0, faro: 5.5, alcance: 1.05, recarga: 1.8, aviso: 0.5, sp: 10, ouro: 3, tam: 0.85 },
    morcego: { nome: 'Morcego', desenho: 'morcego', quadro: 120, hp: 100, dano: 12, vel: 2.4, faro: 7,   alcance: 1.15, recarga: 1.7, aviso: 0.6, sp: 20, ouro: 5, tam: 1.0 },
    ogro:    { nome: 'Ogro',    desenho: 'ogro', quadro: 109,    hp: 190, dano: 22, vel: 1.7, faro: 7.5, alcance: 1.35, recarga: 2.2, aviso: 0.9, sp: 45, ouro: 12, tam: 1.35 },
    rato:     { nome: 'Rato',      desenho: 'rato',     quadro: 123, hp: 70,  dano: 9,  vel: 2.7, faro: 6,   alcance: 1.05, recarga: 1.5, aviso: 0.45, sp: 14, ouro: 4,  tam: 0.85 },
    aranha:   { nome: 'Aranha',    desenho: 'aranha',   quadro: 122, hp: 140, dano: 17, vel: 2.5, faro: 7,   alcance: 1.15, recarga: 1.7, aviso: 0.55, sp: 32, ouro: 8,  tam: 1.1 },
    fantasma: { nome: 'Fantasma',  desenho: 'fantasma', quadro: 121, hp: 170, dano: 24, vel: 2.2, faro: 7.5, alcance: 1.25, recarga: 1.9, aviso: 0.7,  sp: 55, ouro: 14, tam: 1.15 },
    cultista: { nome: 'Cultista',  desenho: 'cultista', quadro: 111, hp: 240, dano: 30, vel: 1.9, faro: 8,   alcance: 1.35, recarga: 2.1, aviso: 0.85, sp: 80, ouro: 20, tam: 1.3 },
    reiGosma:  { nome: 'Rei Gosma', desenho: 'gosma', quadro: 108,   chefe: true, hp: 420, dano: 20, vel: 1.6, faro: 9, alcance: 1.8, recarga: 2.4, aviso: 1.0, sp: 100, ouro: 40, tam: 1.9 },
    morcegao:  { nome: 'Morcegão',  desenho: 'morcego', quadro: 120, chefe: true, hp: 380, dano: 18, vel: 2.5, faro: 9, alcance: 1.7, recarga: 1.9, aviso: 0.8, sp: 120, ouro: 50, tam: 1.8 },
    chefeOgro: { nome: 'Chefe Ogro', desenho: 'ogro', quadro: 109,   chefe: true, hp: 560, dano: 32, vel: 1.5, faro: 9, alcance: 2.0, recarga: 2.8, aviso: 1.2, sp: 150, ouro: 70, tam: 2.0 },
    // guardiões da quest: "premio" é o castiçal (1 ou 2) ou a chave do baú
    ogroVermelho:   { nome: 'Ogro Vermelho',  desenho: 'ogro', quadro: 110,    guardiao: true, premio: 1,       hp: 260, dano: 22, vel: 1.6, faro: 7, alcance: 1.6, recarga: 2.4, aviso: 0.9, sp: 80, ouro: 25, tam: 1.6 },
    morcegoGigante: { nome: 'Morcego Gigante', desenho: 'morcego', quadro: 120, guardiao: true, premio: 2,       hp: 230, dano: 18, vel: 2.4, faro: 7, alcance: 1.5, recarga: 1.9, aviso: 0.7, sp: 80, ouro: 25, tam: 1.7 },
    gosmaGigante:   { nome: 'Gosma Gigante',  desenho: 'gosma', quadro: 108,   guardiao: true, premio: 'chave', hp: 250, dano: 18, vel: 1.6, faro: 6, alcance: 1.5, recarga: 2.2, aviso: 0.8, sp: 80, ouro: 25, tam: 1.7 },
  };
  const CHEFES = ['reiGosma', 'morcegao', 'chefeOgro'];
  const ehQuest = fase => fase % 3 === 0;

  // Melhorias compradas com SP: cada nível custa mais, rende pouco e tem teto pela fase alcançada
  const ATRIBUTOS = {
    vida:    { nome: 'Vida', icone: '❤️', efeito: '+12 de vida' },
    mana:    { nome: 'Mana', icone: '💧', efeito: '+8 de mana' },
    forca:   { nome: 'Força', icone: '💪', efeito: '+2 de dano' },
    defesa:  { nome: 'Defesa', icone: '🛡️', efeito: '-1 no dano recebido' },
    critico: { nome: 'Crítico', icone: '🎯', efeito: '+4% de chance de golpe crítico', max: 12 },
    carga:   { nome: 'Especial', icone: '💥', efeito: 'carrega mais rápido', max: 15 },
    esquiva: { nome: 'Esquiva', icone: '💨', efeito: '+0,5% de chance de o bicho errar' },
  };
  const NIVEL_MAX = 200, CARO_A_PARTIR_DE = 10, ACRESCIMO = 80;   // cada ponto acima do 10º encarece mais

  /* ---------- equipamentos ----------
     Um item é o texto "tipo:material" (ex.: "machado:3"). Item novo: uma entrada em ITENS e um ícone em icones-arena.js */
  const MATERIAIS = [
    { nome: 'bronze', cor: '#cd8a4b', nivel: 1 }, { nome: 'ferro', cor: '#c3ccd9', nivel: 3 }, { nome: 'aço', cor: '#6fb4ff', nivel: 5 },
    { nome: 'ouro', cor: '#f2c72e', nivel: 8 }, { nome: 'rubi', cor: '#ff5d6c', nivel: 11 }, { nome: 'dragão', cor: '#b77bff', nivel: 15 },
  ];
  // Arma leve bate rápido e fraco; pesada, devagar e forte. Na mesma família, a maior rende mais ("forca") e pede mais nível
  const arma = (nome, tempo, forca, nivelExtra) => ({ nome, lugar: 'arma', nivelExtra,
    bonus: n => ({ dano: Math.round((HEROI.dano + 4 * (n - 1)) * tempo * forca) - HEROI.dano, lento: tempo - 1 }) });
  const ITENS = {
    adaga:      arma('Adaga', 0.75, 0.92, 0),
    espada:     arma('Espada', 1, 1, 0),
    longa:      arma('Espada longa', 1.2, 1.1, 2),
    machadinha: arma('Machado', 1.25, 1.06, 1),
    machado:    arma('Machado duplo', 1.45, 1.18, 3),
    escudo:   { nome: 'Escudo', lugar: 'escudo', bonus: n => ({ def: n }) },
    armadura: { nome: 'Armadura', lugar: 'armadura', bonus: n => ({ hp: 12 * n, def: Math.floor(n / 2) }) },
  };
  const LUGARES = ['arma', 'escudo', 'armadura'];
  const ESPADA_INICIAL = 'espada:1';
  const CHANCE_DROP = { gosma: 0.08, morcego: 0.1, ogro: 0.35, rato: 0.1, aranha: 0.2, fantasma: 0.25, cultista: 0.35 };
  function lerItem(id) {
    const [tipo, n] = String(id).split(':'), material = MATERIAIS[n - 1];
    if (!Object.hasOwn(ITENS, tipo) || !material) return null;
    const item = ITENS[tipo], b = { dano: 0, def: 0, hp: 0, lento: 0, ...item.bonus(Number(n)) };
    const efeito = item.lugar === 'arma'
      ? `${HEROI.dano + b.dano} de dano · 1 golpe a cada ${String(Math.round((HEROI.recargaAtaque + b.lento) * 100) / 100).replace('.', ',')} s`
      : [b.def && `+${b.def} de defesa`, b.hp && `+${b.hp} de vida`].filter(Boolean).join(', ');
    const nivel = material.nivel + (item.nivelExtra ?? 0);
    return { id, tipo, n: Number(n), nivel, lugar: item.lugar, nome: `${item.nome} de ${material.nome}`, cor: material.cor, efeito, ...b };
  }
  const bonus = (p, campo) => LUGARES.reduce((soma, l) => soma + (lerItem(p[l])?.[campo] ?? 0), 0);
  const recarga = p => HEROI.recargaAtaque + bonus(p, 'lento');
  // Devolve o progresso com o item equipado (escudo e armadura podem ser retirados)
  function equipar(p, id) {
    const item = lerItem(id);
    if (!item || !p.itens.includes(id)) return null;
    if (p[item.lugar] !== id && item.nivel > nivelDe(p.xp)) return null;
    return { ...p, [item.lugar]: p[item.lugar] === id && item.lugar !== 'arma' ? '' : id };
  }
  // O bicho erra o golpe: cresce sozinho com o nível e um pouco com SP. O teto de 10% evita cavaleiro intocável
  const chanceEsquiva = p => Math.min(0.1, 0.01 + 0.003 * (nivelDe(p.xp) - 1) + 0.005 * p.esquiva);
  // Entra na mochila (repetidos ficam guardados, para vender depois); lugar vazio já equipa
  function ganharItem(s, id, eventos) {
    const h = s.heroi, item = lerItem(id);
    const repetido = h.itens.includes(id);
    h.itens = [...h.itens, id];
    const vazio = !h[item.lugar] && item.nivel <= nivelDe(h.xp);
    if (vazio) { h[item.lugar] = id; h.hp += item.hp; }
    eventos.push({ tipo: 'quest', texto: `Você ganhou: ${item.nome}${vazio ? ' (já equipado)' : repetido ? ' (mais um na mochila)' : '. Veja na mochila'}!` });
  }
  /* Raridade. Bronze, ferro e aço (1 a 3) caem de qualquer um e acompanham o nível. Ouro (4), rubi (5) e dragão (6)
     só saem das fontes abaixo: chance por item recebido, e só a partir do nível do material. Ajuste de raridade é aqui. */
  const MAIOR_COMUM = 3, BICHOS_FRACOS = ['gosma', 'rato'];   // os fracos só vão até o ferro
  const RAROS = {
    ogro:          { 4: 0.08 },
    chefeFacil:    { 4: 0.12, 5: 0.01 },
    chefeMedio:    { 4: 0.2, 5: 0.03 },
    chefeDificil:  { 4: 0.3, 5: 0.07, 6: 0.02 },
    chefeAventura: { 4: 0.2, 5: 0.03 },
    chefeMina:     { 4: 0.15, 5: 0.02 },
  };
  // fonte: 'comum', 'missao', 'ogro' ou um chefe (ver RAROS)
  function sortearItem(nivel, fonte = 'comum', rand = Math.random) {
    const sorte = rand();
    let n = 0, soma = 0;
    for (const [material, chance] of Object.entries(RAROS[fonte] ?? {}).reverse()) {   // do mais raro para o menos
      if (nivel < MATERIAIS[material - 1].nivel) continue;
      soma += chance;
      if (sorte < soma) { n = Number(material); break; }
    }
    if (!n) {
      const max = Math.min(BICHOS_FRACOS.includes(fonte) ? 2 : MAIOR_COMUM, MATERIAIS.filter(m => m.nivel <= nivel).length);
      n = rand() < (fonte.startsWith('chefe') || fonte === 'missao' ? 0.6 : 0.2) ? max : max - 1;
    }
    const lugar = LUGARES[Math.floor(rand() * LUGARES.length)];   // primeiro o lugar, para armas não dominarem os drops
    const tipos = Object.keys(ITENS).filter(k => ITENS[k].lugar === lugar);
    return `${tipos[Math.floor(rand() * tipos.length)]}:${Math.max(1, n)}`;
  }
  const PROGRESSO = { sp: 0, xp: 0, golpes: 0, pancadas: 0, ...Object.fromEntries(Object.keys(ATRIBUTOS).map(k => [k, 0])),
    ouro: 0, pocaoVida: 0, pocaoMana: 0, missoes: 0, missaoAtiva: 0, missaoFeitos: 0, itens: [ESPADA_INICIAL], arma: ESPADA_INICIAL, escudo: '', armadura: '' };   // itens: nunca alterar a lista no lugar

  /* ---------- loja da vila: vende poções e compra itens ---------- */
  const POCOES = {
    vida: { nome: 'Poção de vida', icone: '🧪', campo: 'pocaoVida', preco: 30, valor: 60, efeito: 'recupera 60 de vida' },
    mana: { nome: 'Poção de mana', icone: '🔷', campo: 'pocaoMana', preco: 20, valor: 40, efeito: 'recupera 40 de mana' },
  };
  const MAX_POCOES = 20, VALOR_DO_MATERIAL = [10, 25, 50, 100, 200, 400];
  const precoDeVenda = id => { const i = lerItem(id); return Math.round(VALOR_DO_MATERIAL[i.n - 1] * (1 + 0.1 * (ITENS[i.tipo].nivelExtra ?? 0))); };
  // Quantas cópias podem ser vendidas: a que está em uso e a espada inicial sempre ficam
  const sobrando = (p, id) => p.itens.filter(i => i === id).length - (p[lerItem(id).lugar] === id || id === ESPADA_INICIAL ? 1 : 0);
  // Devolvem o progresso novo, ou null se não der
  function comprar(p, tipo) {
    const po = Object.hasOwn(POCOES, tipo) ? POCOES[tipo] : null;
    if (!po || p.ouro < po.preco || p[po.campo] >= MAX_POCOES) return null;
    return { ...p, ouro: p.ouro - po.preco, [po.campo]: p[po.campo] + 1 };
  }
  function vender(p, id) {
    const k = p.itens.indexOf(id);
    if (k < 0 || sobrando(p, id) < 1) return null;
    return { ...p, ouro: p.ouro + precoDeVenda(id), itens: p.itens.toSpliced(k, 1) };
  }

  /* ---------- missões da vila: uma de cada vez, na ordem; ao fim da lista ela recomeça pedindo e pagando mais ----------
     Missão nova: uma linha aqui. "premioItem" dá também um equipamento. */
  const MISSOES = [
    { alvo: 'gosma', n: 10, ouro: 40, xp: 60, pedido: 'As gosmas estão chegando perto demais da cerca.', nome: 'Gosmas' },
    { alvo: 'morcego', n: 6, ouro: 60, xp: 100, pedido: 'Ninguém dorme com tanto morcego no leste.', nome: 'Morcegos' },
    { alvo: 'reiGosma', n: 1, ouro: 80, xp: 150, pedido: 'O Rei Gosma manda nas outras. Ele mora no fim da Caverna fácil, pelo portal ao norte.', nome: 'Rei Gosma', premioItem: true },
  ];
  // p.missoes = quantas já foram entregues
  function missaoAtual(p) {
    const base = MISSOES[p.missoes % MISSOES.length], volta = Math.floor(p.missoes / MISSOES.length), mais = 1 + 0.5 * Math.min(volta, 6);
    const chefe = MONSTROS[base.alvo].chefe;
    return { ...base, n: chefe ? 1 : Math.round(base.n * mais), ouro: Math.round(base.ouro * mais), xp: Math.round(base.xp * mais) };
  }
  const missaoCumprida = p => Boolean(p.missaoAtiva) && p.missaoFeitos >= missaoAtual(p).n;
  function aceitarMissao(s) {
    Object.assign(s.heroi, { missaoAtiva: 1, missaoFeitos: 0 });
  }
  // Entrega a missão cumprida: devolve os acontecimentos (vazio se ainda não der)
  function receberMissao(s) {
    const h = s.heroi;
    if (!missaoCumprida(h)) return [];
    const m = missaoAtual(h), eventos = [], antes = nivelDe(h.xp);
    h.ouro += m.ouro;
    h.xp += m.xp;
    Object.assign(h, { missoes: h.missoes + 1, missaoAtiva: 0, missaoFeitos: 0 });
    if (m.premioItem) ganharItem(s, sortearItem(nivelDe(h.xp), 'missao'), eventos);
    subiu(s, antes, eventos);
    return eventos;
  }
  function subiu(s, antes, eventos) {   // subiu de nível: enche a vida e a mana
    const h = s.heroi;
    if (nivelDe(h.xp) <= antes) return;
    const max = maximos(h);
    h.hp = max.hp;
    h.mp = max.mp;
    eventos.push({ tipo: 'nivel', nivel: nivelDe(h.xp) });
  }

  // Skill por uso: cada nível pede mais prática que o anterior (nível 2 = 30 usos, 3 = 90, 4 = 180, 5 = 300…)
  const nivelSkill = usos => 1 + Math.floor((Math.sqrt(1 + (8 * usos) / 30) - 1) / 2);
  const custo = nivel => 80 + 40 * nivel + ACRESCIMO * Math.max(0, nivel - CARO_A_PARTIR_DE + 1);
  const teto = (nivel, atributo) => Math.min(nivel, ATRIBUTOS[atributo]?.max ?? NIVEL_MAX);
  const noTeto = (p, atributo) => p[atributo] >= teto(nivelDe(p.xp), atributo) || (atributo === 'esquiva' && chanceEsquiva(p) >= chanceEsquiva({ ...p, esquiva: NIVEL_MAX }));
  const maximos = p => {
    const n = nivelDe(p.xp) - 1;
    return { hp: HEROI.hp + 10 * n + 12 * p.vida + bonus(p, 'hp'), mp: HEROI.mp + 3 * n + 8 * p.mana, esp: HEROI.esp * cargasDoNivel(nivelDe(p.xp)) };
  };
  // Devolve o progresso novo, ou null se não puder comprar
  function melhorar(p, atributo) {
    if (!Object.hasOwn(ATRIBUTOS, atributo) || noTeto(p, atributo) || p.sp < custo(p[atributo])) return null;
    return { ...p, sp: p.sp - custo(p[atributo]), [atributo]: p[atributo] + 1 };
  }
  // Progresso salvo pode estar velho ou mexido
  function validar(bruto) {
    const numeros = Object.entries(PROGRESSO).filter(([, v]) => typeof v === 'number').map(([k, padrao]) =>
      [k, Number.isFinite(bruto?.[k]) ? Math.max(padrao, Math.min(Object.hasOwn(ATRIBUTOS, k) ? ATRIBUTOS[k].max ?? NIVEL_MAX : k.startsWith('pocao') ? MAX_POCOES : 1e6, Math.floor(bruto[k]))) : padrao]);
    const antigo = bruto != null && !('xp' in bruto);   // salvo antes do nível e do bronze
    const novoId = id => (antigo && typeof id === 'string' ? id.replace(/:(\d)$/, (_, n) => `:${Number(n) + 1}`) : id);
    const itens = (Array.isArray(bruto?.itens) ? bruto.itens.map(novoId).filter(lerItem) : []).slice(0, 300);
    if (!itens.includes(ESPADA_INICIAL)) itens.unshift(ESPADA_INICIAL);
    const usado = lugar => {
      const id = novoId(bruto?.[lugar]);
      return itens.includes(id) && lerItem(id).lugar === lugar ? id : PROGRESSO[lugar];
    };
    if (antigo && Number.isFinite(bruto.fase)) numeros.push(['xp', xpDoNivel(Math.max(1, Math.min(8, Math.floor(bruto.fase))))]);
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

  function caverna(rand, W = 36, H = 24) {
    const borda = (i, j) => i < 1 || j < 1 || i >= W - 1 || j >= H - 1;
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

    const criar = fabrica(Math.max(1 + (fase - 1) * FORCA_POR_FASE, forcaDoNivel(progresso.xp ?? 0)));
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

    const total = andares.reduce((n, a) => n + a.monstros.length, 0);
    const quest = ehQuest(fase) ? criarQuest(andares, sortear, criar) : null;
    return estado({ modo: 'fase', fase, andares, heroi: criarHeroi(progresso, chao.centro), meta: Math.ceil(total * FATIA_PARA_CHEFE), criar, quest });
  }

  const forcaDoNivel = xp => 1 + (nivelDe(xp) - 1) * FORCA_POR_NIVEL;
  function fabrica(forca) {   // forca: número, ou função quando muda durante o passeio (vila)
    let id = 0;
    return (tipo, p) => {
      const f = typeof forca === 'function' ? forca() : forca;
      const t = MONSTROS[tipo], hp = Math.round(t.hp * f);
      return { id: id++, tipo, x: p.x, y: p.y, hp, hpMax: hp, dano: Math.round(t.dano * f), espera: 0, preparo: 0, feridoAte: 0, rota: [], recalc: 0 };
    };
  }
  function criarHeroi(progresso, p) {
    const heroi = { ...PROGRESSO, ...progresso, x: p.x, y: p.y, ang: Math.PI / 2,
      hp: 0, mp: 0, esp: 0, ataque: 0, cura: 0, pocao: 0, pausaEspecial: 0, escudoAte: 0, golpeAte: 0, golpeEspecial: false, alvo: null, naEscada: false };
    const max = maximos(heroi);
    heroi.hp = max.hp;
    heroi.mp = max.mp;
    return heroi;
  }
  const estado = base => ({ andar: 0, t: 0, fim: null, abates: 0, drops: [], chefe: null, quest: null, meta: 0, portais: [], npcs: [], casas: [], caminhos: [], renascer: [], npcPerto: null, seguro: false, ...base,
    get mapa() { return this.andares[this.andar].mapa; },
    get monstros() { return this.andares[this.andar].monstros; },
    set monstros(lista) { this.andares[this.andar].monstros = lista; } });

  /* ---------- Caverna dos portais: um salão com 3 portais; cada um leva a um circuito de salas até o chefe ---------- */
  const escavar = (g, x0, y0, x1, y1) => { for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) g[j][i] = T.CHAO; };
  const rocha = (W, H) => Array.from({ length: H }, () => Array(W).fill(T.PAREDE));

  function criarSalao(progresso = PROGRESSO) {
    const W = 13, H = 11, g = rocha(W, H);
    escavar(g, 1, 1, W - 2, H - 2);
    const mapa = fechar(W, H, g);
    const portais = Object.entries(DIFICULDADES).map(([onde, d], k) => ({ onde, nome: d.nome, cor: d.cor, x: 2.5 + k * 4, y: 3.5 }));
    portais.push({ onde: 'vila', nome: 'Vila', cor: '#9fd0ff', x: 1.8, y: 8.5 });
    return estado({ modo: 'salao', andares: [{ nome: 'Salão dos portais', tema: 'caverna', mapa, escadas: [], monstros: [] }],
      portais, heroi: criarHeroi(progresso, { x: 6.5, y: 8.5 }) });
  }

  /* ---------- Vila do Carvalho: o mapa principal. É sempre o mesmo desenho ----------
     Oeste (x < DIVISA): vila segura, sem luta. Leste: campo de caça, onde os bichos renascem. */
  const DIVISA = 30, PRAZO_ITEM = 600, RENASCE_EM = 20, FORCA_DO_CAMPO = 0.85;
  const NPCS = {
    admin: { nome: 'Dona Amora', cargo: 'Administradora', fala: 'Bem-vindo à Vila do Carvalho! Sobre o que quer saber?', opcoes: [
      { rotulo: '📜 Tem trabalho para mim?', acao: 'missao' },
      { rotulo: '⚔️ Onde caçar?', resposta: 'Aqui perto do portão fica a Mina, com seis andares cada vez mais difíceis. Ou siga a estrada para o leste e passe pela cerca de árvores. Logo depois vivem as gosmas; mais ao fundo, os morcegos. Eles voltam depois de um tempo e deixam ouro. Para quem já passou do nível 20, há as Profundezas, ao sul.' },
      { rotulo: '🌀 Onde há desafios?', resposta: 'Ao norte fica o portal da Caverna, com três dificuldades e um chefe em cada uma. No fim da estrada, a oeste, o portal da Aventura.' },
      { rotulo: '🏋️ Onde treinar?', resposta: 'O Mestre Bento fica no sudoeste, junto aos barris de treino.' },
      { rotulo: '🏠 Posso ter uma casa?', resposta: 'Há duas casas abertas, uma a noroeste e outra ao sul. Entre e conheça! O aluguel ainda vai abrir.' },
      { rotulo: '🪙 Onde fica a loja?', resposta: 'Tião, o mercador, fica na estrada principal, a oeste daqui. Ele vende poções e compra os seus itens.' },
      { rotulo: '✏️ Mudar o nome da vila', acao: 'renomear' },
    ] },
    mercador: { nome: 'Tião', cargo: 'Mercador', fala: 'Poções fresquinhas! E pago bem por equipamento sobrando.', opcoes: [
      { rotulo: '🧪 Comprar poções', acao: 'comprar' },
      { rotulo: '💰 Vender itens', acao: 'vender' },
    ] },
    mestre: { nome: 'Mestre Bento', cargo: 'Treinador', fala: 'Quer ficar mais forte?', opcoes: [
      { rotulo: '🏋️ Treinar agora', acao: 'treinar' },
      { rotulo: '❓ Como funciona?', resposta: 'Cada bicho vencido dá SP. Aqui você troca SP por vida, força, defesa, esquiva e mais. O seu nível define o máximo.' },
    ] },
  };
  const CACA = [['gosma', 10, DIVISA + 3, 43], ['morcego', 8, 44, 54]];   // bicho, quantos, de x até x
  const ENTRADA_DA_VILA = { inicio: { x: 15.5, y: 19.5 }, caverna: { x: 15.5, y: 7.5 }, mina: { x: 27.5, y: 14.5 }, profundezas: { x: 16, y: 24.5 } };

  function criarVila(progresso = PROGRESSO, chegada = 'inicio') {
    const W = 56, H = 34, rand = rng(2026);
    const g = Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => (i === 0 || j === 0 || i === W - 1 || j === H - 1 ? T.ARVORE : T.CHAO)));
    for (let j = 1; j < H - 1; j++) if (j < 15 || j > 18) g[j][DIVISA] = T.ARVORE;   // cerca com um portão
    const mapa = fechar(W, H, g);
    const casa = (n, x, y, w, h, porta = h - 1) => {   // porta de 2 casas (embaixo, ou em cima com porta = 0); o telhado some quando se entra
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        const parede = i === x || i === x + w - 1 || j === y || j === y + h - 1;
        if (parede) g[j][i] = T.PAREDE; else mapa.teto[j * W + i] = n;
      }
      g[y + porta][x + 3] = g[y + porta][x + 4] = T.CHAO;
      const fundo = porta ? y + 1 : y + h - 2;
      g[fundo][x + 1] = g[fundo][x + 2] = T.CAIXA;   // móveis provisórios
      g[fundo][x + w - 2] = T.BARRIL;
    };
    casa(1, 4, 4, 8, 6);
    casa(2, 20, 24, 8, 6, 0);
    for (const [i, j] of [[4, 24], [4, 27], [11, 24]]) g[j][i] = T.BARRIL;   // campo de treino
    g[13][10] = g[13][12] = T.CAIXA;   // banca do mercador
    for (const [i, j] of [[20, 7], [22, 5], [25, 9], [3, 14], [26, 21], [13, 30], [2, 31], [27, 3]]) g[j][i] = T.ARVORE;
    for (const [i, j] of [[12, 16], [19, 16], [12, 21], [19, 21], [7, 11], [23, 13]]) g[j][i] = T.ARBUSTO;
    for (let k = 0; k < 90; k++) {   // mato e pedras no campo de caça
      const i = DIVISA + 3 + Math.floor(rand() * (W - DIVISA - 5)), j = 2 + Math.floor(rand() * (H - 4));
      if (aberto(g, i, j) && !(j >= 14 && j <= 19)) g[j][i] = rand() < 0.6 ? T.ARVORE : rand() < 0.5 ? T.PEDRA : T.ARBUSTO;
    }
    const heroi = criarHeroi(progresso, ENTRADA_DA_VILA[chegada] ?? ENTRADA_DA_VILA.inicio);
    const criar = fabrica(() => forcaDoNivel(heroi.xp) * FORCA_DO_CAMPO);
    const livres = E.casas(mapa).livres, ocupados = [];
    const monstros = CACA.flatMap(([tipo, n, de, ate]) => Array.from({ length: n }, () => {
      const zona = livres.filter(p => p.x > de && p.x < ate), folga = zona.filter(p => ocupados.every(o => dist(o, p) > 3));
      const lista = folga.length ? folga : zona, p = lista[Math.floor(rand() * lista.length)];
      ocupados.push(p);
      return { ...criar(tipo, p), casa: { x: p.x, y: p.y } };
    }));
    return estado({ modo: 'vila', criar, heroi, seguro: true,
      andares: [{ nome: 'Vila do Carvalho', tema: 'floresta', mapa, escadas: [], monstros }],
      caminhos: [[3, 16, 38, 2], [15, 5, 2, 20], [7, 10, 2, 6], [23, 18, 2, 7], [8, 18, 2, 7]],   // x, y, largura, altura (só desenho)
      portais: [{ onde: 'salao', nome: 'Caverna dos portais', cor: '#b77bff', x: 16, y: 4.5 }, { onde: 'fase', nome: 'Aventura', cor: '#ffb03a', x: 2.8, y: 17 }, { onde: 'mina', nome: 'Mina', cor: '#c9a86a', x: 27.5, y: 11.5 },
        { onde: 'profundezas', nome: 'Profundezas', cor: '#ff5d62', x: 16, y: 27.5 }],
      npcs: [{ id: 'admin', x: 19.5, y: 14.5 }, { id: 'mestre', x: 7.5, y: 26.5 }, { id: 'mercador', x: 11.5, y: 14.5 }] });
  }

  /* ---------- Mina: caçada em andares, cada um mais difícil. A força é fixa por andar (não sobe com o seu nível),
     então ficar mais forte abre os andares de baixo. Ajuste de quantidade, força e XP é nesta tabela. ---------- */
  const MINA = [   // nivel = sugerido; forca multiplica vida e dano; premio multiplica XP e ouro
    { nivel: 1,  forca: 0.8, premio: 1,   bichos: { gosma: 10 } },
    { nivel: 3,  forca: 1.2, premio: 1.3, bichos: { morcego: 12, gosma: 4, rato: 4 } },
    { nivel: 5,  forca: 1.6, premio: 1.7, bichos: { morcego: 25, aranha: 10 } },
    { nivel: 8,  forca: 2.1, premio: 2.2, bichos: { ogro: 10, morcego: 15, aranha: 10 } },
    { nivel: 11, forca: 2.6, premio: 3,   bichos: { ogro: 17, fantasma: 8, morcego: 10 } },
    { nivel: 14, forca: 3,   premio: 4,   bichos: { reiGosma: 2, morcegao: 2, chefeOgro: 1, ogro: 9, cultista: 6 } },
  ];
  // Profundezas: caças para quem já passou da Mina. "xp" separado do "premio" (ouro) para o nível não disparar
  const PROFUNDEZAS = [
    { nivel: 20, forca: 4,   premio: 5, xp: 2.5, bichos: { aranha: 10, fantasma: 10, ogro: 8 } },
    { nivel: 35, forca: 6,   premio: 7, xp: 3,   bichos: { fantasma: 12, cultista: 10, ogro: 8 } },
    { nivel: 50, forca: 8.5, premio: 9, xp: 3.5, bichos: { cultista: 14, fantasma: 8, chefeOgro: 2, morcegao: 1, reiGosma: 1 } },
  ];
  // Caçada nova: uma tabela acima e uma linha aqui (mais o portal na vila)
  const CACADAS = {
    mina:       { nome: 'Mina', titulo: 'A velha mina', andares: MINA },
    profundezas: { nome: 'Profundezas', titulo: 'As Profundezas', andares: PROFUNDEZAS },
  };
  /* XP rende menos em nível alto (acima do 25) e em andar fraco demais para você (5 níveis de folga) */
  const XP_CHEIO_ATE = 25, FOLGA = 5, PERDA_POR_NIVEL = 0.08, XP_MINIMO = 0.25;
  const fatorXp = (nivel, sugerido = nivel) => Math.min(1, (XP_CHEIO_ATE / nivel) ** 2) * Math.max(XP_MINIMO, 1 - PERDA_POR_NIVEL * Math.max(0, nivel - sugerido - FOLGA));
  const RENASCE_NA_MINA = 45, CHEFE_RENASCE = 300;

  function criarMina(progresso = PROGRESSO, semente = Math.floor(Math.random() * 1e9), cacada = 'mina') {
    const { nome, andares: tabela } = CACADAS[cacada];
    const rand = rng(semente), sortear = lista => lista[Math.floor(rand() * lista.length)];
    const andares = tabela.map((a, k) => ({ nome: `${nome} -${k + 1}`, tema: 'caverna', mapa: caverna(rand, 44, 30), escadas: [], monstros: [], nivel: a.nivel }));
    // cada andar: chega-se por um canto e desce-se pelo ponto mais longe dali
    const chegadas = andares.map((andar, k) => {
      const livres = folgadas(andar.mapa), chegada = maisPerto(livres, k % 2 ? { x: andar.mapa.w - 3, y: 3 } : { x: 3, y: 3 });
      if (k > 0) andar.escadas.push({ x: chegada.x, y: chegada.y, para: k - 1, desce: false });
      if (k < andares.length - 1) {
        const longe = [...livres].sort((a, b) => dist(b, chegada) - dist(a, chegada)).slice(0, 12), p = sortear(longe);
        andar.escadas.push({ x: p.x, y: p.y, para: k + 1, desce: true });
      }
      return chegada;
    });
    const criarCom = tabela.map(a => fabrica(a.forca));
    let proximoId = 0;   // ids únicos na mina toda
    const criar = (tipo, p, andar) => ({ ...criarCom[andar](tipo, p), id: proximoId++, casa: { x: p.x, y: p.y } });
    andares.forEach((andar, k) => {
      const livres = E.casas(andar.mapa).livres.filter(p => dist(p, chegadas[k]) > 8 && andar.escadas.every(e => dist(e, p) > 2));
      const ocupados = [];
      // os chefes vêm primeiro na escolha do lugar, bem espalhados
      Object.entries(tabela[k].bichos).forEach(([tipo, n]) => {
        for (let q = 0; q < n; q++) {
          const afastar = MONSTROS[tipo].chefe ? 8 : 2;
          const folga = livres.filter(p => ocupados.every(o => dist(o, p) > afastar));
          const p = sortear(folga.length ? folga : livres);
          ocupados.push(p);
          andar.monstros.push(criar(tipo, p, k));
        }
      });
    });
    const inicio = chegadas[0];
    return estado({ modo: 'mina', cacada, andares, criar, heroi: criarHeroi(progresso, { x: inicio.x, y: inicio.y }),
      portais: [{ onde: 'vila', chegada: cacada, nome: 'Sair', cor: '#9fd0ff', andar: 0, x: inicio.x, y: inicio.y }], naSaida: true });
  }

  function renascer(s) {
    s.renascer = s.renascer.filter(r => {
      const andar = r.andar ?? 0;
      if (s.t < r.quando || (andar === s.andar && dist(r.casa, s.heroi) < 7)) return true;   // nunca nasce em cima de você
      s.andares[andar].monstros.push(s.modo === 'mina' ? s.criar(r.tipo, r.casa, andar) : { ...s.criar(r.tipo, r.casa), casa: r.casa });
      return false;
    });
  }

  // Coisas que só a vila tem: descanso e conversa
  function viverNaVila(s, dt, eventos) {
    const h = s.heroi, max = maximos(h);
    s.seguro = h.x < DIVISA + 1;
    if (s.seguro) {
      h.alvo = null;
      h.hp = Math.min(max.hp, h.hp + max.hp * 0.08 * dt);
      h.mp = Math.min(max.mp, h.mp + max.mp * 0.08 * dt);
    }
    const perto = s.npcs.find(n => dist(n, h) < 1.3);
    if (perto && s.npcPerto !== perto.id) eventos.push({ tipo: 'npc', id: perto.id });
    if (perto || s.npcs.every(n => dist(n, h) > 2)) s.npcPerto = perto?.id ?? null;   // precisa se afastar para chamar de novo
  }

  // Salas em zigue-zague (4 colunas x 2 linhas): começa embaixo à esquerda e o chefe fica embaixo à direita
  const SALAS = [[0, 1], [0, 0], [1, 0], [1, 1], [2, 1], [2, 0], [3, 0], [3, 1]];
  const HORDAS = {
    facil:   [['gosma', 'gosma'], ['gosma', 'gosma'], ['morcego', 'gosma'], ['gosma', 'gosma', 'morcego'], ['morcego', 'gosma'], ['morcego', 'morcego']],
    medio:   [['gosma', 'morcego'], ['morcego', 'morcego'], ['morcego', 'gosma', 'gosma'], ['ogro'], ['morcego', 'morcego'], ['ogro', 'morcego']],
    dificil: [['morcego', 'morcego'], ['ogro', 'gosma'], ['morcego', 'morcego', 'gosma'], ['ogro', 'morcego'], ['ogro', 'morcego'], ['ogro', 'ogro']],
  };
  const CHEFE_DE = { facil: 'reiGosma', medio: 'morcegao', dificil: 'chefeOgro' };

  function criarCircuito(dif, progresso = PROGRESSO, semente = Math.floor(Math.random() * 1e9)) {
    const rand = rng(semente), entre = (a, b) => a + Math.floor(rand() * (b - a + 1));
    const LARG = 12, ALT = 11, W = LARG * 4 + 1, H = ALT * 2 + 1, g = rocha(W, H);
    const salas = SALAS.map(([c, l], k) => {
      const ultima = k === SALAS.length - 1, w = ultima ? 10 : entre(7, 9), h = ultima ? 9 : entre(6, 8);
      const x = 1 + c * LARG + entre(0, LARG - 1 - w), y = 1 + l * ALT + entre(0, ALT - 1 - h);
      escavar(g, x, y, x + w - 1, y + h - 1);
      return { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
    });
    salas.slice(1).forEach((b, k) => {   // corredor de 2 casas de largura, em L
      const a = salas[k];
      escavar(g, Math.min(a.cx, b.cx), a.cy, Math.max(a.cx, b.cx) + 1, a.cy + 1);
      escavar(g, b.cx, Math.min(a.cy, b.cy), b.cx + 1, Math.max(a.cy, b.cy) + 1);
    });
    for (let k = 0; k < 70; k++) {
      const i = entre(1, W - 2), j = entre(1, H - 2);
      // nunca no meio das salas: é onde nascem o cavaleiro e o chefe
      if (aberto(g, i, j) && salas.every(s => Math.abs(s.cx - i) > 1 || Math.abs(s.cy - j) > 1)) g[j][i] = T.PEDRA;
    }
    const mapa = fechar(W, H, g), meio = s => ({ x: s.cx + 0.5, y: s.cy + 0.5 });
    mapa.centro = meio(salas[0]);
    const criar = fabrica(forcaDoNivel(progresso.xp ?? 0) * DIFICULDADES[dif].forca);
    const livres = E.casas(mapa).livres, ocupados = [];
    const monstros = HORDAS[dif].flatMap((grupo, k) => {
      const s = salas[k + 1];
      const naSala = livres.filter(p => p.x > s.x && p.x < s.x + s.w && p.y > s.y && p.y < s.y + s.h && dist(p, mapa.centro) > 9);
      return grupo.map(tipo => {
        const folga = naSala.filter(p => ocupados.every(o => dist(o, p) > 2));
        const lista = folga.length ? folga : naSala.length ? naSala : [meio(s)];
        const p = lista[entre(0, lista.length - 1)];
        ocupados.push(p);
        return criar(tipo, p);
      });
    });
    const chefe = criar(CHEFE_DE[dif], meio(salas.at(-1)));
    monstros.push(chefe);
    return estado({ modo: 'circuito', dif, andares: [{ nome: `Caverna (${DIFICULDADES[dif].nome})`, tema: 'caverna', mapa, escadas: [], monstros }],
      heroi: criarHeroi(progresso, mapa.centro), chefe: { monstro: chefe, andar: 0 }, criar });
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
    if (s.modo === 'vila') return 'Converse com quem mora aqui chegando perto. A Dona Amora tem missões. A leste, depois do portão, há bichos para caçar; ao norte fica o portal da Caverna.';
    if (s.modo === 'mina') return `${s.andares[s.andar].nome}: nível sugerido ${s.andares[s.andar].nivel}. Quanto mais fundo, bichos mais fortes, com mais XP e ouro. Ache a escada para descer; para sair, volte à entrada do primeiro andar.`;
    if (s.modo === 'salao') return 'Escolha um portal andando até ele: verde é fácil, amarelo é médio, vermelho é difícil. Quanto mais difícil, mais XP e melhores os prêmios.';
    if (s.modo === 'circuito') return `Atravesse as salas até o fundo da caverna e derrote o ${MONSTROS[s.chefe.monstro.tipo].nome}. O que você ganhar no caminho já fica salvo.`;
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
    if (s.modo === 'vila') return null;
    if (s.modo === 'mina') return s.monstros.length ? maisPerto(s.monstros, h) : s.andares[s.andar].escadas.find(e => e.desce) ?? null;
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
    if (Math.random() < chanceEsquiva(s.heroi)) { eventos.push({ tipo: 'errou', x: s.heroi.x, y: s.heroi.y }); return; }
    const h = s.heroi, antes = nivelSkill(h.pancadas);
    const def = HEROI.def + h.defesa + bonus(h, 'def') + 0.3 * (nivelDe(h.xp) - 1) + (antes - 1) * 0.75;
    const dano = Math.max(3, Math.round((bruto - def) * (s.t < h.escudoAte ? 0.5 : 1)));
    h.hp = Math.max(0, h.hp - dano);
    h.esp = Math.min(maximos(h).esp, h.esp + 12);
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
    eventos.push({ tipo: 'andar', nome: s.andares[s.andar].nome, nivel: s.andares[s.andar].nivel });
  }

  /* Avança o jogo em dt segundos. entrada = { x, y } (direção). Devolve os acontecimentos para a tela mostrar. */
  function atualizar(s, dt, entrada = { x: 0, y: 0 }) {
    const eventos = [];
    if (s.fim) return eventos;
    const h = s.heroi;
    s.t += dt;
    h.ataque = Math.max(0, h.ataque - dt);
    h.cura = Math.max(0, h.cura - dt);
    h.pausaEspecial = Math.max(0, h.pausaEspecial - dt);
    h.pocao = Math.max(0, h.pocao - dt);
    h.mp = Math.min(maximos(h).mp, h.mp + HEROI.mpPorSegundo * dt);

    const len = Math.hypot(entrada.x, entrada.y);
    if (len > 0.01) {
      const v = HEROI.vel * dt / Math.max(1, len);   // analógico pela metade anda devagar; diagonal não corre mais
      E.mover(s.mapa, h, entrada.x * v, entrada.y * v);
      h.ang = Math.atan2(entrada.y, entrada.x);
    }
    usarEscada(s, eventos);
    usarQuest(s, eventos);
    const portal = s.portais.find(p => (p.andar ?? s.andar) === s.andar && dist(p, h) < 0.6);
    if (s.naSaida) s.naSaida = Boolean(portal) || (s.andar === 0 && s.portais.some(p => dist(p, h) < 1.1));
    else if (portal) { s.fim = 'portal'; eventos.push({ tipo: 'portal', onde: portal.onde, chegada: portal.chegada }); return eventos; }
    if (s.modo === 'vila') viverNaVila(s, dt, eventos);
    renascer(s);
    s.drops = s.drops.filter(d => !(d.ate < s.t));   // item no chão some depois de um tempo
    s.drops = s.drops.filter(d => {   // passar por cima recolhe
      if (d.andar !== s.andar || dist(d, h) > 0.7) return true;
      ganharItem(s, d.id, eventos);
      return false;
    });

    for (const m of s.monstros) {
      const tipo = MONSTROS[m.tipo], d = dist(m, h);
      m.espera = Math.max(0, m.espera - dt);
      m.recalc = Math.max(0, m.recalc - dt);
      // bicho da vila: se você se protegeu ou ele foi longe demais, volta para o seu canto e se recupera
      if (m.casa && (s.seguro || dist(m, m.casa) > 12)) m.voltando = true;
      if (m.voltando) {
        m.preparo = 0;
        if (dist(m, m.casa) < 0.6) { m.voltando = false; m.hp = m.hpMax; continue; }
        if (m.recalc <= 0 || !m.rota.length) { m.rota = E.caminho(s.mapa, m, m.casa); m.recalc = 0.5; }
        if (m.rota[0] && dist(m, m.rota[0]) < 0.15) m.rota.shift();
        andarAte(s, m, m.rota[0] ?? m.casa, tipo.vel * dt);
        continue;
      }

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

  const aoAlcance = (s, alcance) => (s.seguro ? [] : s.monstros)   // na vila não se luta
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
    const base = (HEROI.dano + 1.5 * (nivelDe(h.xp) - 1) + 2 * h.forca + bonus(h, 'dano')) * (1 + (antes - 1) * 0.05) * mult;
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
    const antesNivel = nivelDe(h.xp), dif = DIFICULDADES[s.dif], mina = s.modo === 'mina' ? CACADAS[s.cacada].andares[s.andar] : null;
    for (const m of mortos) {
      h.sp += MONSTROS[m.tipo].sp;
      h.xp += Math.max(1, Math.round(MONSTROS[m.tipo].sp * (mina?.xp ?? mina?.premio ?? dif?.xp ?? 1) * fatorXp(nivelDe(h.xp), mina?.nivel)));
      const ouro = Math.max(1, Math.round(MONSTROS[m.tipo].ouro * (mina?.premio ?? dif?.xp ?? 1) * (0.7 + Math.random() * 0.6)));
      h.ouro += ouro;
      if (h.missaoAtiva && m.tipo === missaoAtual(h).alvo && !missaoCumprida(h)) {
        h.missaoFeitos++;
        if (missaoCumprida(h)) eventos.push({ tipo: 'quest', texto: '📜 Missão cumprida! Volte à Dona Amora para receber o prêmio.' });
      }
      eventos.push({ tipo: 'ouro', x: m.x, y: m.y, valor: ouro });
      if (MONSTROS[m.tipo].guardiao) premiar(s, m, eventos);
      if (MONSTROS[m.tipo].chefe) {   // o prêmio do chefe vai direto para a mochila; na mina a caçada continua
        if (!mina) s.fim = 'vitoria';
        ganharItem(s, sortearItem(nivelDe(h.xp), mina ? 'chefeMina' : dif?.raros ?? 'chefeAventura'), eventos);
      } else s.abates++;
      if (Math.random() < (CHANCE_DROP[m.tipo] ?? 0)) s.drops.push({ id: sortearItem(nivelDe(h.xp), m.tipo), andar: s.andar, x: m.x, y: m.y, ate: s.t + PRAZO_ITEM });
      if (m.casa) s.renascer.push({ tipo: m.tipo, casa: m.casa, andar: s.andar, quando: s.t + (!mina ? RENASCE_EM : MONSTROS[m.tipo].chefe ? CHEFE_RENASCE : RENASCE_NA_MINA) });
    }
    subiu(s, antesNivel, eventos);
    if (!s.monstros.some(m => m.id === h.alvo)) h.alvo = null;
    if (s.modo === 'fase' && !s.fim && !s.chefe && !s.quest && s.abates >= s.meta) eventos.push(chamarChefe(s));
    return eventos;
  }

  function atacarAlvo(s, eventos) {
    const h = s.heroi, alvo = s.monstros.find(m => m.id === h.alvo);
    if (s.fim || s.seguro || !alvo) return;
    const d = dist(h, alvo);
    if (d > HEROI.perdeAlvo) { h.alvo = null; return; }
    if (d > alcanceContra(alvo) || !E.linhaLivre(s.mapa, h.x, h.y, alvo.x, alvo.y)) return;   // continua marcado
    h.ang = angulo(h, alvo);
    if (h.ataque > 0) return;
    h.esp = Math.min(maximos(h).esp, h.esp + HEROI.cargaEspecial + 3 * h.carga);
    eventos.push(...ferir(s, [alvo], 1, false));
  }

  /* Especial: acerta todos que estão em volta */
  function especial(s) {
    const h = s.heroi;
    if (s.fim || h.esp < HEROI.esp || h.pausaEspecial > 0) return [];
    const perto = aoAlcance(s, HEROI.areaEspecial);
    if (!perto.length) return [{ tipo: 'longe' }];   // não desperdiça a barra
    h.esp -= HEROI.esp;
    h.pausaEspecial = HEROI.recargaEspecial;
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

  function beber(s, tipo) {
    const h = s.heroi, po = POCOES[tipo], atributo = tipo === 'vida' ? 'hp' : 'mp';
    if (s.fim || h.pocao > 0 || h[po.campo] < 1) return [];
    const max = maximos(h)[atributo], antes = h[atributo];
    if (antes >= max) return [{ tipo: 'cheio', nome: tipo === 'vida' ? 'vida' : 'mana' }];   // não desperdiça
    h[po.campo]--;
    h[atributo] = Math.min(max, antes + po.valor);
    h.pocao = 1;
    return [{ tipo: 'curou', x: h.x, y: h.y, valor: Math.round(h[atributo] - antes) }];
  }

  return { noTeto, CACADAS, fatorXp, MINA, criarMina, sortearItem, MISSOES, missaoAtual, missaoCumprida, aceitarMissao, receberMissao, POCOES, MAX_POCOES, comprar, vender, sobrando, precoDeVenda, beber, NPCS, criarVila, chanceEsquiva, DIFICULDADES, nivelDe, xpDoNivel, criarSalao, criarCircuito, ITENS, lerItem, equipar, recarga, ehQuest, HEROI, MONSTROS, ATRIBUTOS, PROGRESSO, nivelSkill, custo, teto, maximos, melhorar, validar, criarFase, atualizar, selecionar, proximoAlvo, especial, curar, objetivo, dica, progressoDe };
})();
