'use strict';
/* Regras e física do duelo de arremesso: funções puras, sem tela.
   O MESMO arquivo roda no aparelho (jogo local) e na sala (src/worker.js, jogo online). */

/* ---------- Mude aqui os números do jogo ---------- */
const ARR = {
  alto: 270, chao: 230,          // tamanho do mundo (a largura muda a cada round)
  gravidade: 300,
  vento: 7, ventoMax: 10,        // aceleração por ponto de vento
  passo: 1 / 60,
  margem: 80, distMin: 560, distMax: 860,
  porMetro: 20,
  roundsParaVencer: 2,
};
// impulso: quanto vai longe · vento: quanto o vento empurra · cabeca/corpo: % de sujeira · respingo/raio: acerto por perto · usos: por round
// Estratégia: ovo e laranja sujam pouco e quase não sofrem vento; torta é intermediária; bolo suja muito, mas o vento o leva embora.
const ARR_ITENS = {
  ovo:     { nome: 'Ovo',     icone: '🥚', impulso: 5.5,  vento: .3,  cabeca: 25, corpo: 18, respingo: 8,  raio: 40, usos: Infinity, cor: '#ffc21a' },
  laranja: { nome: 'Laranja', icone: '🍊', impulso: 5.4,  vento: .25, cabeca: 28, corpo: 20, respingo: 8,  raio: 40, usos: Infinity, cor: '#ff8a1f' },
  torta:   { nome: 'Torta',   icone: '🥧', impulso: 5.15, vento: .6,  cabeca: 55, corpo: 40, respingo: 22, raio: 70, usos: 3,        cor: '#c4557a' },
  bolo:    { nome: 'Bolo',    icone: '🎂', impulso: 5.25, vento: 1,   cabeca: 90, corpo: 65, respingo: 25, raio: 55, usos: 2,        cor: '#8d4a2f' },
};
const arrSorteio = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
// 1 = pertos, 0 = longe: quanto mais perto, mais alta a barreira (evita o tiro reto e fácil)
const arrPerto = ([a, b]) => (ARR.distMax - (b - a)) / (ARR.distMax - ARR.distMin);
const arrLimite = (v, min, max) => Math.min(max, Math.max(min, v));

// Cada cenário só descreve o mundo: altura dos pés (ys), blocos sólidos e, se houver, um morro
const ARR_CENARIOS = {
  quintal: { nome: 'Quintal', ceu: '#bfe3fa', montar: xs => {
    const [a, b] = xs, alt = Math.round(55 + 50 * arrPerto(xs)) + arrSorteio(0, 10);
    return { ys: [ARR.chao, ARR.chao], blocos: [{ tipo: 'cerca', x: (a + b) / 2 - 7, y: ARR.chao - alt, l: 14, a: alt }] };
  } },
  parque: { nome: 'Parque', ceu: '#cdeccb', montar: xs => ({
    ys: [ARR.chao, ARR.chao], blocos: [],
    morro: { x: (xs[0] + xs[1]) / 2, meia: arrSorteio(90, 140), alt: Math.round(60 + 45 * arrPerto(xs)) + arrSorteio(0, 10) },
  }) },
  telhados: { nome: 'Telhados', ceu: '#ffd9b8', montar: xs => {
    const ys = xs.map(() => ARR.chao - arrSorteio(35, 80));
    const alt = Math.round(75 + 45 * arrPerto(xs)) + arrSorteio(0, 10), meio = (xs[0] + xs[1]) / 2;   // prédio alto entre os dois
    return { ys, blocos: [...xs.map((x, i) => ({ tipo: 'predio', x: x - 48, y: ys[i], l: 96, a: ARR.chao - ys[i] })),
      { tipo: 'predio', x: meio - 22, y: ARR.chao - alt, l: 44, a: alt }] };
  } },
};

function arrNovoMundo(cenario) {
  const dist = arrSorteio(ARR.distMin, ARR.distMax);
  const xs = [ARR.margem, ARR.margem + dist];
  return { cenario, largura: dist + ARR.margem * 2, xs, ...ARR_CENARIOS[cenario].montar(xs) };
}

// Altura do chão em x (o morro é uma curva suave)
function arrSolo(mundo, x) {
  const m = mundo.morro;
  if (!m || Math.abs(x - m.x) >= m.meia) return ARR.chao;
  return ARR.chao - m.alt * (1 - ((x - m.x) / m.meia) ** 2);
}

// tiro = { quem, item, angulo, forca, vento }
function arrLancamento(mundo, { quem, item, angulo, forca }) {
  const lado = quem === 0 ? 1 : -1, rad = angulo * Math.PI / 180, v = forca * ARR_ITENS[item].impulso;
  return { x: mundo.xs[quem] + lado * 18, y: mundo.ys[quem] - 46, vx: Math.cos(rad) * v * lado, vy: -Math.sin(rad) * v };
}

// Avança um passo. Devolve { ovo, bateu }, onde bateu = null | 'cabeca' | 'corpo' | 'obstaculo' | 'chao' | 'fora'
function arrPasso(mundo, tiro, ovo) {
  const empurrao = tiro.vento * ARR.vento * ARR_ITENS[tiro.item].vento;
  const n = { x: ovo.x + ovo.vx * ARR.passo, y: ovo.y + ovo.vy * ARR.passo, vx: ovo.vx + empurrao * ARR.passo, vy: ovo.vy + ARR.gravidade * ARR.passo };
  const alvo = 1 - tiro.quem, ax = mundo.xs[alvo], ay = mundo.ys[alvo];
  let bateu = null;
  if (Math.abs(n.x - ax) <= 16 && n.y >= ay - 58 && n.y <= ay) bateu = n.y < ay - 30 ? 'cabeca' : 'corpo';
  else if (mundo.blocos.some(b => n.x >= b.x && n.x <= b.x + b.l && n.y >= b.y)) bateu = 'obstaculo';
  else if (n.y >= arrSolo(mundo, n.x)) bateu = 'chao';
  else if (n.x < -100 || n.x > mundo.largura + 100) bateu = 'fora';
  return { ovo: n, bateu };
}

// Voo inteiro de uma vez (usado pelo robô)
function arrSimular(mundo, tiro) {
  let ovo = arrLancamento(mundo, tiro), bateu = null;
  for (let i = 0; i < 1200 && !bateu; i++) ({ ovo, bateu } = arrPasso(mundo, tiro, ovo));
  return { ovo, bateu };
}

function arrDano(mundo, tiro, ovo, bateu) {
  const item = ARR_ITENS[tiro.item], alvo = 1 - tiro.quem;
  if (bateu === 'cabeca' || bateu === 'corpo') return item[bateu];
  const perto = Math.abs(ovo.x - mundo.xs[alvo]) <= item.raio && Math.abs(ovo.y - mundo.ys[alvo]) <= 20;
  return bateu !== 'fora' && perto ? item.respingo : 0;
}

globalThis.RegrasArremesso = { ARR, ARR_ITENS, ARR_CENARIOS, arrSorteio, arrNovoMundo, arrLancamento, arrPasso, arrSimular, arrDano };
