'use strict';
/* Quarto. Usa as ferramentas de avatar.js (ret, oval, camada, el, radio, avisar...) */

const BLOCO = 32, COLUNAS = 10, LINHAS = 5, PAREDE = 96, CHAVE_QUARTO = 'meuQuarto.v1', MAX_MOVEIS = 12;

const TINTAS = [['#f7c6d9','Rosa'],['#d9c8f5','Lilás'],['#bfe0f5','Azul'],['#c8ead0','Verde'],['#ffe9a8','Amarelo'],['#ffd3b0','Pêssego'],['#fff8ee','Branco'],['#5b5f97','Anil']];
const PISOS_CORES = [['#c98f5a','Mel'],['#9a6642','Nogueira'],['#e5c39a','Clara'],['#c9b6e4','Lilás'],['#9fc5d9','Azul'],['#e8a0b4','Rosa']];

/* ---------- Parede e piso: "n" = quantas cores o estilo usa ---------- */
const PAREDES = {
  lisa:      { nome: 'Lisa', n: 1, desenhar: (g, [a]) => ret(g, a, 0, 0, 320, PAREDE) },
  meia:      { nome: 'Meia parede', n: 2, desenhar: (g, [a, b]) => { ret(g, a, 0, 0, 320, 56); ret(g, b, 0, 56, 320, 40); ret(g, '#ffffffaa', 0, 54, 320, 4); } },
  listras:   { nome: 'Listras', n: 2, desenhar: (g, [a, b]) => { ret(g, a, 0, 0, 320, PAREDE); for (let x = 8; x < 320; x += 32) ret(g, b, x, 0, 16, PAREDE); } },
  bolinhas:  { nome: 'Bolinhas', n: 2, desenhar: (g, [a, b]) => { ret(g, a, 0, 0, 320, PAREDE); for (let y = 12, l = 0; y < 90; y += 20, l++) for (let x = 10 + (l % 2) * 14; x < 320; x += 28) { ret(g, b, x - 1, y - 3, 4, 8); ret(g, b, x - 3, y - 1, 8, 4); } } },
  faixas:    { nome: 'Três faixas', n: 3, desenhar: (g, [a, b, c]) => [a, b, c].forEach((cor, i) => ret(g, cor, 0, i * 32, 320, 32)) },
  montanhas: { nome: 'Montanhas', n: 3, desenhar: (g, [a, b, c]) => { ret(g, a, 0, 0, 320, PAREDE);
    [[b, 20, 40], [b, 220, 30], [c, 110, 54], [c, 300, 60]].forEach(([cor, cx, topo]) => { for (let y = topo; y < PAREDE; y++) ret(g, cor, cx - (y - topo) * 1.5, y, (y - topo) * 3, 1); }); } },
};
const PISOS = {
  madeira: { nome: 'Madeira', desenhar: (g, c) => { ret(g, c, 0, PAREDE, 320, 160); for (let y = PAREDE, l = 0; y < 256; y += 16, l++) { ret(g, '#00000030', 0, y, 320, 1); for (let x = (l * 37) % 80; x < 320; x += 80) ret(g, '#00000030', x, y, 1, 16); } } },
  xadrez:  { nome: 'Xadrez', desenhar: (g, c) => { ret(g, c, 0, PAREDE, 320, 160); for (let l = 0; l < LINHAS; l++) for (let x = l % 2; x < COLUNAS; x += 2) ret(g, '#ffffff66', x * BLOCO, PAREDE + l * BLOCO, BLOCO, BLOCO); } },
  carpete: { nome: 'Carpete', desenhar: (g, c) => { ret(g, c, 0, PAREDE, 320, 160); for (let i = 0; i < 500; i++) ret(g, i % 2 ? '#ffffff40' : '#00000022', (i * 73) % 320, PAREDE + (i * 41) % 160, 2, 2); } },
  ladrilho:{ nome: 'Ladrilho', desenhar: (g, c) => { ret(g, c, 0, PAREDE, 320, 160); for (let y = PAREDE; y < 256; y += 32) for (let x = 0; x < 320; x += 32) { ret(g, '#ffffff77', x, y, 32, 2); ret(g, '#ffffff77', x, y, 2, 32); ret(g, '#ffffff55', x + 14, y + 14, 6, 6); } } },
};

/* ---------- Móveis: w/h = blocos que ocupam no chão; alto = altura do desenho ---------- */
const MADEIRA = '#a8704a', CLARO = '#fff4e6';
const MOVEIS = {
  cama: { nome: 'Cama', w: 2, h: 2, alto: 72, modelos: {
    simples: ['Simples', (g, c) => { ret(g, MADEIRA, 2, 2, 60, 22); ret(g, CLARO, 5, 14, 54, 52); ret(g, '#fff', 14, 18, 36, 14); ret(g, c, 5, 36, 54, 30); ret(g, '#ffffff88', 5, 36, 54, 5); ret(g, MADEIRA, 2, 62, 60, 8); }],
    dossel:  ['Dossel', (g, c) => { ret(g, CLARO, 5, 24, 54, 42); ret(g, '#fff', 14, 27, 36, 12); ret(g, c, 5, 43, 54, 23); ret(g, MADEIRA, 2, 62, 60, 8); [2, 57].forEach(x => ret(g, MADEIRA, x, 4, 5, 62)); ret(g, c, 2, 2, 60, 10); for (let x = 3; x < 56; x += 12) oval(g, c, x + 6, 12, 6, 4); }] } },
  armario: { nome: 'Guarda-roupa', w: 2, h: 1, alto: 80, modelos: {
    portas:  ['Portas', (g, c) => { ret(g, c, 4, 4, 56, 70); ret(g, '#00000030', 4, 4, 56, 7); ret(g, '#00000055', 31, 12, 2, 60); [26, 35].forEach(x => ret(g, '#ffd94a', x, 40, 3, 8)); [8, 50].forEach(x => ret(g, MADEIRA, x, 74, 6, 5)); }],
    espelho: ['Com espelho', (g, c) => { ret(g, c, 4, 4, 56, 72); ret(g, '#cfeef7', 9, 10, 22, 56); ret(g, '#fff', 12, 14, 3, 20); ret(g, '#00000055', 34, 8, 2, 64); ret(g, '#ffd94a', 39, 38, 3, 10); ret(g, '#00000040', 38, 56, 18, 2); }] } },
  mesa: { nome: 'Mesinha', w: 1, h: 1, alto: 56, modelos: {
    abajur:  ['Com abajur', (g, c) => { ret(g, MADEIRA, 3, 30, 26, 6); [5, 23].forEach(x => ret(g, MADEIRA, x, 36, 4, 18)); ret(g, '#6b5a70', 15, 18, 2, 12); for (let y = 6; y < 19; y++) ret(g, c, 11 - (y - 6) / 3, y, 10 + (y - 6) / 1.5, 1); }],
    gaveta:  ['Com gavetas', (g, c) => { ret(g, c, 3, 28, 26, 24); ret(g, '#00000040', 4, 39, 24, 2); [33, 45].forEach(y => ret(g, '#fff', 13, y, 6, 2)); ret(g, MADEIRA, 2, 24, 28, 5); ret(g, '#fff', 9, 16, 6, 8); }] } },
  poltrona: { nome: 'Poltrona', w: 2, h: 1, alto: 48, modelos: {
    poltrona: ['Poltrona', (g, c) => { ret(g, c, 12, 4, 40, 28); ret(g, c, 4, 20, 12, 22); ret(g, c, 48, 20, 12, 22); ret(g, c, 16, 28, 32, 14); ret(g, '#ffffff55', 16, 28, 32, 5); [8, 50].forEach(x => ret(g, MADEIRA, x, 42, 6, 5)); }],
    puff:     ['Puff', (g, c) => { oval(g, c, 32, 32, 22, 14, 46); oval(g, '#ffffff55', 26, 26, 9, 4, 40); }] } },
  planta: { nome: 'Planta', w: 1, h: 1, alto: 48, modelos: {
    folhas: ['Folhagem', (g, c) => { [[16,14,8],[9,22,7],[23,22,7],[16,25,8]].forEach(([x, y, r]) => oval(g, '#3f9d5a', x, y, r, r, 46)); ret(g, c, 9, 32, 14, 14); ret(g, c, 7, 30, 18, 4); }],
    flor:   ['Flor', (g, c) => { ret(g, '#3f9d5a', 15, 18, 2, 14); [[16,8],[10,14],[22,14],[16,20]].forEach(([x, y]) => oval(g, c, x, y, 5, 5, 46)); oval(g, '#ffd94a', 16, 14, 4, 4, 46); ret(g, MADEIRA, 9, 32, 14, 14); }] } },
  computador: { nome: 'Computador', w: 2, h: 1, alto: 64, modelos: {
    mesa:     ['De mesa', (g, c) => { ret(g, '#4a4458', 14, 4, 36, 28); ret(g, '#9fe3ff', 17, 7, 30, 21); ret(g, '#fff', 20, 10, 8, 3); ret(g, '#4a4458', 29, 32, 6, 6); ret(g, MADEIRA, 3, 38, 58, 7); [6, 53].forEach(x => ret(g, MADEIRA, x, 45, 5, 17)); ret(g, c, 20, 34, 24, 5); }],
    notebook: ['Notebook', (g, c) => { ret(g, c, 18, 14, 28, 22); ret(g, '#9fe3ff', 21, 17, 22, 16); ret(g, '#d8d5e0', 15, 35, 34, 4); ret(g, MADEIRA, 3, 38, 58, 7); [6, 53].forEach(x => ret(g, MADEIRA, x, 45, 5, 17)); }] } },
  tapete: { nome: 'Tapete', w: 3, h: 2, alto: 64, chao: true, modelos: {
    redondo:  ['Redondo', (g, c) => { oval(g, c, 48, 32, 45, 29, 62); oval(g, '#ffffff66', 48, 32, 30, 19, 62); oval(g, c, 48, 32, 16, 10, 62); }],
    listrado: ['Listrado', (g, c) => { ret(g, c, 4, 6, 88, 52); [14, 28, 42].forEach(y => ret(g, '#ffffff77', 4, y, 88, 6)); }] } },
};

// Cada combinação é desenhada uma vez e reaproveitada (cache)
const spritesProntos = new Map();
function sprite({ tipo, modelo, cor }) {
  const chave = `${tipo}|${modelo}|${cor}`;
  if (!spritesProntos.has(chave)) {
    const { w, alto } = MOVEIS[tipo];
    const tela = el('canvas', { width: w * BLOCO, height: alto });
    const g = tela.getContext('2d', { willReadFrequently: true });
    MOVEIS[tipo].modelos[modelo][1](g, CORES.tecido[cor][0]);
    contornar(g);
    spritesProntos.set(chave, tela);
  }
  return spritesProntos.get(chave);
}

/* ---------- Estado ---------- */
const QUARTO_PADRAO = {
  parede: { estilo: 'meia', cores: [1, 0, 6] },
  piso: { tipo: 'madeira', cor: 0 },
  moveis: [
    { tipo: 'cama', modelo: 'simples', cor: 0, x: 0, y: 0 },
    { tipo: 'armario', modelo: 'portas', cor: 1, x: 7, y: 0 },
    { tipo: 'mesa', modelo: 'abajur', cor: 6, x: 2, y: 0 },
    { tipo: 'poltrona', modelo: 'poltrona', cor: 2, x: 7, y: 3 },
  ],
  eu: { x: 4, y: 3 },
};
const limitar = (v, max) => Number.isInteger(v) ? Math.min(Math.max(v, 0), max) : 0;
const cabeNaGrade = m => ({ ...m, x: limitar(m.x, COLUNAS - MOVEIS[m.tipo].w), y: limitar(m.y, LINHAS - MOVEIS[m.tipo].h) });

function carregarQuarto() {
  const base = structuredClone(QUARTO_PADRAO);
  try {
    const d = Dados.ler(CHAVE_QUARTO);
    if (!d) return base;
    return {
      parede: PAREDES[d.parede?.estilo] && d.parede.cores?.every(i => TINTAS[i]) ? d.parede : base.parede,
      piso: PISOS[d.piso?.tipo] && PISOS_CORES[d.piso.cor] ? d.piso : base.piso,
      moveis: (d.moveis ?? []).filter(m => MOVEIS[m.tipo]?.modelos[m.modelo] && CORES.tecido[m.cor]).slice(0, MAX_MOVEIS).map(cabeNaGrade),
      eu: { x: limitar(d.eu?.x, COLUNAS - 1), y: limitar(d.eu?.y, LINHAS - 1) },
      ganhouPc: d.ganhouPc === true,
    };
  } catch (erro) { console.warn('Quarto salvo ilegível', erro); return base; }
}
const quarto = carregarQuarto();
function salvarQuarto() {
  if (!Dados.gravar(CHAVE_QUARTO, quarto)) avisar('Este navegador não deixou salvar.');
}

let modo = 'brincar', abaQuarto = 'moveis', escolhido = null, caminho = [], passo = null, pulo = 0;
const tela = $('quarto');
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Regras da grade ---------- */
const cobre = (m, x, y) => x >= m.x && x < m.x + MOVEIS[m.tipo].w && y >= m.y && y < m.y + MOVEIS[m.tipo].h;
const bloqueado = (x, y) => x < 0 || y < 0 || x >= COLUNAS || y >= LINHAS || quarto.moveis.some(m => !MOVEIS[m.tipo].chao && cobre(m, x, y));

// Pode colocar? Tapete vai em qualquer lugar; o resto não pode sobrepor móvel nem o personagem
function cabe(movel, x, y) {
  const { w, h, chao } = MOVEIS[movel.tipo];
  if (x < 0 || y < 0 || x + w > COLUNAS || y + h > LINHAS) return false;
  if (chao) return true;
  const aqui = { ...movel, x, y };
  if (cobre(aqui, quarto.eu.x, quarto.eu.y)) return false;
  return !quarto.moveis.some(o => o !== movel && !MOVEIS[o.tipo].chao &&
    x < o.x + MOVEIS[o.tipo].w && x + w > o.x && y < o.y + MOVEIS[o.tipo].h && y + h > o.y);
}

// Busca em largura (BFS): menor caminho contornando os móveis
function rota(destino) {
  const nome = p => `${p.x},${p.y}`;
  const veio = new Map([[nome(quarto.eu), null]]);
  const fila = [{ ...quarto.eu }];
  while (fila.length) {
    const p = fila.shift();
    if (p.x === destino.x && p.y === destino.y) {
      const trilha = [];
      for (let n = p; veio.get(nome(n)); n = veio.get(nome(n))) trilha.unshift(n);
      return trilha;
    }
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const q = { x: p.x + dx, y: p.y + dy };
      if (!bloqueado(q.x, q.y) && !veio.has(nome(q))) { veio.set(nome(q), p); fila.push(q); }
    }
  }
  return [];
}

/* ---------- Desenho ---------- */
const topoDe = m => PAREDE + (m.y + MOVEIS[m.tipo].h) * BLOCO - MOVEIS[m.tipo].alto;

function desenharQuarto() {
  const g = tela.getContext('2d');
  g.imageSmoothingEnabled = false;
  PAREDES[quarto.parede.estilo].desenhar(g, quarto.parede.cores.map(i => TINTAS[i][0]));
  PISOS[quarto.piso.tipo].desenhar(g, PISOS_CORES[quarto.piso.cor][0]);
  ret(g, '#00000040', 0, PAREDE - 3, 320, 3);

  const boneco = novaTela(); desenharAvatar(boneco, estado.atual);
  const { x, y } = quarto.eu;
  const coisas = quarto.moveis.map(m => ({
    ordem: MOVEIS[m.tipo].chao ? -1 : m.y + MOVEIS[m.tipo].h,
    pintar: () => g.drawImage(sprite(m), m.x * BLOCO, topoDe(m)),
  }));
  coisas.push({ ordem: y + 1.1, pintar: () => g.drawImage(boneco, x * BLOCO - 16, PAREDE + (y + 1) * BLOCO - 63 - pulo) });
  coisas.sort((a, b) => a.ordem - b.ordem).forEach(c => c.pintar());

  if (modo === 'decorar' && escolhido) {
    const { w, h } = MOVEIS[escolhido.tipo];
    g.strokeStyle = '#6d3fd1'; g.lineWidth = 3; g.setLineDash([6, 3]);
    g.strokeRect(escolhido.x * BLOCO + 1, PAREDE + escolhido.y * BLOCO + 1, w * BLOCO - 2, h * BLOCO - 2);
    g.setLineDash([]);
  }
  // botões que aparecem quando o personagem encosta no móvel
  const perto = tipo => quarto.moveis.some(m => m.tipo === tipo && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => cobre(m, x + dx, y + dy)));
  for (const [botao, tipo] of [['trocar', 'armario'], ['jogar', 'computador']]) $(botao).classList.toggle('hidden', modo !== 'brincar' || !perto(tipo));
}

/* ---------- Andar e mover ---------- */
function andarPara(x, y) {
  if (bloqueado(x, y)) return false;
  quarto.eu = { x, y };
  pulo = semMovimento.matches ? 0 : 4;
  desenharQuarto();
  setTimeout(() => { pulo = 0; desenharQuarto(); }, 90);
  salvarQuarto();
  return true;
}
function seguirCaminho() {
  clearInterval(passo);
  passo = setInterval(() => {
    const p = caminho.shift();
    if (!p || !andarPara(p.x, p.y)) clearInterval(passo);
  }, 180);
}
function moverMovel(x, y) {
  if (!escolhido || (x === escolhido.x && y === escolhido.y) || !cabe(escolhido, x, y)) return;
  Object.assign(escolhido, { x, y });
  salvarQuarto(); desenharQuarto();
}

/* ---------- Painel de decoração ---------- */
const ABAS_QUARTO = [['moveis', 'Móveis'], ['parede', 'Parede'], ['piso', 'Piso']];

function miniatura(desenhar, largura = 64, altura = 64) {
  const c = el('canvas', { width: largura, height: altura });
  c.setAttribute('aria-hidden', 'true');
  desenhar(c.getContext('2d', { willReadFrequently: true }));
  return c;
}
const opcoes = (nome, lista, marcada, desenho) => lista.map(([id, rotulo]) =>
  radio(nome, id, id === marcada, el('span', {}, desenho(id), rotulo)));

function montarPainel() {
  const blocos = [];
  if (abaQuarto === 'moveis') {
    blocos.push(grupo('Colocar no quarto', 'grade', Object.entries(MOVEIS).map(([tipo, m]) => {
      const modelo = Object.keys(m.modelos)[0];
      const botao = el('button', { type: 'button' }, miniatura(g => {
        const s = sprite({ tipo, modelo, cor: 1 }); const k = Math.min(64 / s.width, 64 / s.height);
        g.drawImage(s, (64 - s.width * k) / 2, (64 - s.height * k) / 2, s.width * k, s.height * k);
      }), el('br'), m.nome);
      botao.dataset.novo = tipo;
      return botao;
    })));
    if (!quarto.moveis.length) blocos.push(el('p', { className: 'vazio', textContent: 'O quarto está vazio. Toque num móvel acima para colocar.' }));
    else blocos.push(grupo('Já no quarto (toque para escolher)', 'grade', quarto.moveis.map((m, i) =>
      radio('escolhido', i, m === escolhido, el('span', { textContent: MOVEIS[m.tipo].nome })))));
    if (escolhido) {
      const modelos = Object.entries(MOVEIS[escolhido.tipo].modelos).map(([id, [rotulo]]) => [id, rotulo]);
      blocos.push(grupo('Modelo', 'grade', modelos.map(([id, rotulo]) => radio('modelo', id, id === escolhido.modelo, el('span', { textContent: rotulo })))));
      blocos.push(grupoCores('Cor do móvel', 'corMovel', CORES.tecido, escolhido.cor));
      const tirar = el('button', { type: 'button', className: 'largo', textContent: '📦 Tirar do quarto' });
      tirar.dataset.tirar = '';
      blocos.push(tirar);
    }
  } else if (abaQuarto === 'parede') {
    const { estilo, cores } = quarto.parede;
    blocos.push(grupo('Estilo', 'grade', opcoes('estilo', Object.entries(PAREDES).map(([id, p]) => [id, p.nome]), estilo,
      id => miniatura(g => PAREDES[id].desenhar(g, cores.map(i => TINTAS[i][0])), 96, 96))));
    for (let i = 0; i < PAREDES[estilo].n; i++) blocos.push(grupoCores(`Cor ${i + 1}`, `parede${i}`, TINTAS, cores[i]));
  } else {
    blocos.push(grupo('Tipo de piso', 'grade', opcoes('piso', Object.entries(PISOS).map(([id, p]) => [id, p.nome]), quarto.piso.tipo,
      id => miniatura(g => { g.translate(0, -PAREDE); PISOS[id].desenhar(g, PISOS_CORES[quarto.piso.cor][0]); }))));
    blocos.push(grupoCores('Cor do piso', 'corPiso', PISOS_CORES, quarto.piso.cor));
  }
  $('controles-quarto').replaceChildren(...blocos);
}

// Recria o painel sem perder o foco do teclado
function atualizarPainel() {
  const { name, value } = document.activeElement ?? {};
  montarPainel();
  if (name) document.querySelector(`#controles-quarto input[name="${name}"][value="${value}"]`)?.focus({ preventScroll: true });
}

function colocar(tipo) {
  if (quarto.moveis.length >= MAX_MOVEIS) return avisar('O quarto está cheio. Tire algo antes.');
  const movel = { tipo, modelo: Object.keys(MOVEIS[tipo].modelos)[0], cor: 1, x: 0, y: 0 };
  for (let y = 0; y < LINHAS; y++) for (let x = 0; x < COLUNAS; x++) {
    if (!cabe(movel, x, y)) continue;
    Object.assign(movel, { x, y });
    quarto.moveis.push(movel); escolhido = movel;
    salvarQuarto(); montarPainel(); desenharQuarto();
    return avisar(`${MOVEIS[tipo].nome} no quarto! Arraste para o lugar.`);
  }
  avisar('Não sobrou espaço para esse móvel.');
}

/* ---------- Eventos ---------- */
function mudarModo(novo) {
  modo = novo; clearInterval(passo); escolhido = null;
  tela.classList.toggle('decorando', modo === 'decorar');
  $('painel-quarto').classList.toggle('hidden', modo !== 'decorar');
  $('dica').textContent = modo === 'brincar' ? 'Toque no chão ou use as setas / WASD.' : 'Arraste um móvel, ou escolha e use as setas.';
  if (modo === 'decorar') montarPainel();
  desenharQuarto();
}
document.querySelectorAll('input[name="modo"]').forEach(i => i.addEventListener('change', () => mudarModo(i.value)));

$('abas-quarto').addEventListener('change', e => { abaQuarto = e.target.value; escolhido = null; montarPainel(); desenharQuarto(); });

$('controles-quarto').addEventListener('click', e => {
  const botao = e.target.closest('button');
  if (!botao) return;
  if (botao.dataset.novo) return colocar(botao.dataset.novo);
  if ('tirar' in botao.dataset && escolhido) {
    const removido = escolhido;
    quarto.moveis.splice(quarto.moveis.indexOf(removido), 1);
    escolhido = null; salvarQuarto(); montarPainel(); desenharQuarto();
    avisar('Móvel guardado.', () => {
      if (!cabe(removido, removido.x, removido.y)) return avisar('O lugar dele foi ocupado. Coloque de novo.');
      quarto.moveis.push(removido); salvarQuarto(); montarPainel(); desenharQuarto();
    });
  }
});

$('controles-quarto').addEventListener('change', e => {
  const { name, value } = e.target;
  if (name === 'escolhido') escolhido = quarto.moveis[value];
  else if (name === 'modelo') escolhido.modelo = value;
  else if (name === 'corMovel') escolhido.cor = Number(value);
  else if (name === 'estilo') quarto.parede.estilo = value;
  else if (name === 'piso') quarto.piso.tipo = value;
  else if (name === 'corPiso') quarto.piso.cor = Number(value);
  else if (name.startsWith('parede')) quarto.parede.cores[Number(name.slice(6))] = Number(value);
  salvarQuarto(); atualizarPainel(); desenharQuarto();
});

const ponto = e => {
  const r = tela.getBoundingClientRect();
  return { px: (e.clientX - r.left) * tela.width / r.width, py: (e.clientY - r.top) * tela.height / r.height };
};
const celula = ({ px, py }) => ({ x: Math.floor(px / BLOCO), y: Math.floor((py - PAREDE) / BLOCO) });
let arrasto = null;

tela.addEventListener('pointerdown', e => {
  const p = ponto(e);
  if (modo === 'brincar') {
    const { x, y } = celula(p);
    if (bloqueado(x, y)) return;
    caminho = rota({ x, y });
    return seguirCaminho();
  }
  // o móvel desenhado por cima é o primeiro a ser pego; tapete por último
  const ordem = m => MOVEIS[m.tipo].chao ? -1 : m.y + MOVEIS[m.tipo].h;
  const achado = [...quarto.moveis].sort((a, b) => ordem(b) - ordem(a)).find(m =>
    p.px >= m.x * BLOCO && p.px < (m.x + MOVEIS[m.tipo].w) * BLOCO && p.py >= topoDe(m) && p.py < topoDe(m) + MOVEIS[m.tipo].alto);
  escolhido = achado ?? null;
  if (achado) {
    const c = celula(p);
    arrasto = { dx: c.x - achado.x, dy: c.y - achado.y };
    tela.setPointerCapture(e.pointerId);
  }
  if (abaQuarto === 'moveis') montarPainel();
  desenharQuarto();
});
tela.addEventListener('pointermove', e => {
  if (!arrasto) return;
  const c = celula(ponto(e));
  moverMovel(c.x - arrasto.dx, c.y - arrasto.dy);
});
['pointerup', 'pointercancel'].forEach(tipo => tela.addEventListener(tipo, () => { arrasto = null; }));

const TECLAS = { arrowup: [0,-1], w: [0,-1], arrowdown: [0,1], s: [0,1], arrowleft: [-1,0], a: [-1,0], arrowright: [1,0], d: [1,0] };
document.addEventListener('keydown', e => {
  const direcao = TECLAS[e.key.toLowerCase()];
  // não roubar as setas dos botões de opção
  if (!direcao || e.ctrlKey || e.metaKey || e.target.matches('input') || $('tela-quarto').classList.contains('hidden')) return;
  e.preventDefault();
  const [dx, dy] = direcao;
  if (modo === 'decorar') return escolhido && moverMovel(escolhido.x + dx, escolhido.y + dy);
  clearInterval(passo);
  andarPara(quarto.eu.x + dx, quarto.eu.y + dy);
});

$('trocar').addEventListener('click', () => { location.hash = 'avatar'; });
$('jogar').addEventListener('click', () => { location.hash = 'jogos'; });

// Presente: coloca o computador uma única vez, inclusive em quartos já salvos
function entregarComputador() {
  if (quarto.ganhouPc) return;
  const pc = { tipo: 'computador', modelo: 'mesa', cor: 1, x: 0, y: 0 };
  for (const y of [0, 1, 2, 3, 4]) for (let x = 0; x < COLUNAS; x++) {
    if (quarto.ganhouPc || !cabe(pc, x, y)) continue;
    quarto.moveis.push({ ...pc, x, y }); quarto.ganhouPc = true; salvarQuarto();
  }
}

/* ---------- Navegação entre telas (#avatar / #quarto) ---------- */
const TELAS = { avatar: 'Meu Avatar', quarto: 'Meu Quarto', jogos: 'Meu Computador' };
function mostrarTela() {
  const nome = Object.hasOwn(TELAS, location.hash.slice(1)) ? location.hash.slice(1) : 'avatar';
  clearInterval(passo);
  for (const id in TELAS) $(`tela-${id}`).classList.toggle('hidden', id !== nome);
  $('titulo').textContent = TELAS[nome];
  document.querySelectorAll('.nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === `#${nome}`));
  if (nome === 'quarto') desenharQuarto();
  abrirJogo(null); // sair da tela interrompe o jogo em andamento
}
addEventListener('hashchange', mostrarTela);

try {
  $('abas-quarto').classList.add('tres');
  $('abas-quarto').replaceChildren(...ABAS_QUARTO.map(([id, nome]) => radio('abaQuarto', id, id === abaQuarto, el('span', { textContent: nome }))));
  montarMenu();
  entregarComputador();
  mudarModo('brincar');
  mostrarTela();
} catch (erro) {
  console.error(erro);
  avisar('O quarto não abriu. Recarregue a página.');
}
