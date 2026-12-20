'use strict';

/* ========== 1. CATÁLOGO: para criar novas peças ou cores, mexa só aqui ========== */
const CORES = {
  pele:   [['#ffdfc4','Clara'],['#f1c27d','Pêssego'],['#d99a62','Morena'],['#a86b3f','Canela'],['#6f4329','Escura']],
  olhos:  [['#3b2418','Castanhos'],['#2f6fb5','Azuis'],['#2e8b57','Verdes'],['#222222','Pretos']],
  cabelo: [['#2b2025','Preto'],['#7a4a2a','Castanho'],['#e8b84a','Loiro'],['#c0502e','Ruivo'],['#e86aa6','Rosa'],['#6a5acd','Roxo']],
  tecido: [['#e8578b','Rosa'],['#7b5bd6','Roxo'],['#3d8bd4','Azul'],['#35a67a','Verde'],['#f0a030','Laranja'],['#d94545','Vermelho'],['#f2c72e','Amarelo'],['#8fb339','Oliva'],['#8a4632','Marrom'],['#f3e6c8','Creme'],['#2f2630','Preto'],['#ffffff','Branco'],['#c9a7f0','Lilás']],
};

// Ferramentas de desenho. "m" = desenha também o lado espelhado.
const ret = (g, cor, x, y, w, h, m) => { g.fillStyle = cor; g.fillRect(x, y, w, h); if (m) g.fillRect(64 - x - w, y, w, h); };
const oval = (g, cor, cx, cy, rx, ry, ateY = Infinity, m) => {
  g.fillStyle = cor;
  const { width, height } = g.canvas;
  for (let y = 0; y <= Math.min(ateY, height - 1); y++) for (let x = 0; x < width; x++) {
    if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 > 1) continue;
    g.fillRect(x, y, 1, 1);
    if (m) g.fillRect(63 - x, y, 1, 1);
  }
};
const franja = (g, c) => { oval(g, c, 32, 20, 14.5, 13, 18); ret(g, c, 18, 18, 4, 8, true); ret(g, '#ffffff55', 26, 10, 7, 2); };

// Saia em trapézio: vai de y0 a y1, abrindo da meia-largura w0 até w1
const saia = (g, cor, y0, y1, w0, w1) => {
  for (let y = y0; y <= y1; y++) { const m = Math.round(w0 + (w1 - w0) * (y - y0) / (y1 - y0)); ret(g, cor, 32 - m, y, m * 2, 1); }
};
const mangas = (g, cor, comp) => ret(g, cor, 21, 36, 4, comp, true);
const poa = (g, pontos) => pontos.forEach(([x, y]) => ret(g, '#fff', x, y, 1, 1, true));

// Óculos: "canto" 1 arredonda a armação
const aro = (g, c, canto) => {
  ret(g, c, 23 + canto, 20, 8 - canto * 2, 1, true); ret(g, c, 23 + canto, 28, 8 - canto * 2, 1, true);
  ret(g, c, 23, 20 + canto, 1, 9 - canto * 2, true); ret(g, c, 30, 20 + canto, 1, 9 - canto * 2, true);
  ret(g, c, 31, 23, 2, 1); ret(g, c, 20, 23, 3, 1, true);
};
const lente = g => { ret(g, '#1d2233ee', 24, 21, 6, 7, true); ret(g, '#ffffff99', 25, 22, 2, 1); ret(g, '#ffffff99', 35, 22, 2, 1); };

// "cor" (opcional) = cor sugerida ao escolher a peça. Cada peça tem "camadas". Para usar um PNG 64x64, acrescente: png: { frente: 'img/arquivo.png' }
const PECAS = {
  cabelo: {
    curto:  { nome: 'Curto', camadas: { frente: franja } },
    longo:  { nome: 'Longo', camadas: {
      tras:   (g, c) => { oval(g, c, 32, 22, 17, 17); ret(g, c, 15, 22, 34, 22); },
      frente: (g, c) => { franja(g, c); ret(g, c, 18, 25, 3, 10, true); } } },
    chiquinhas: { nome: 'Chiquinhas', camadas: {
      tras:   (g, c) => oval(g, c, 14, 28, 7, 10, 63, true),
      frente: (g, c) => { franja(g, c); ret(g, '#ff5c8a', 17, 20, 3, 3, true); } } },
    coque:  { nome: 'Coque', camadas: { tras: (g, c) => oval(g, c, 32, 8, 8, 7), frente: franja } },
    cacheado: { nome: 'Cacheado', camadas: {
      tras:   (g, c) => [[18,16],[16,24],[17,32],[22,11]].forEach(([x, y]) => oval(g, c, x, y, 6, 6, 63, true)),
      frente: (g, c) => { [[21,15],[27,12]].forEach(([x, y]) => oval(g, c, x, y, 5, 5, 63, true)); oval(g, c, 32, 11, 5, 5); } } },
    penteado: { nome: 'De época', camadas: {
      tras:   (g, c) => oval(g, c, 32, 8, 9, 7),
      frente: (g, c) => { franja(g, c); [[19,25],[19,30]].forEach(([x, y]) => oval(g, c, x, y, 3, 3, 63, true)); ret(g, '#f6d365', 27, 8, 10, 2); } } },
    chanel: { nome: 'Chanel', camadas: {
      tras:   (g, c) => { oval(g, c, 32, 22, 17, 15, 26); ret(g, c, 15, 22, 34, 11); },
      frente: (g, c) => { franja(g, c); ret(g, c, 17, 22, 5, 11, true); } } },
    volumoso: { nome: 'Anos 80', camadas: {
      tras:   (g, c) => { oval(g, c, 32, 21, 20, 17); [[17,33],[19,39]].forEach(([x, y]) => oval(g, c, x, y, 7, 6, 63, true)); },
      frente: (g, c) => { franja(g, c); oval(g, c, 27, 11, 7, 5); } } },
  },
  roupa: {
    camiseta: { nome: 'Camiseta', camadas: { frente: (g, c) => {
      ret(g, c, 25, 36, 14, 10); ret(g, c, 21, 36, 4, 5, true);
      ret(g, '#4a5a8a', 25, 46, 14, 3); ret(g, '#4a5a8a', 26, 49, 5, 3, true);
      ret(g, '#fff', 31, 39, 2, 4); ret(g, '#fff', 30, 40, 4, 2); } } },
    vestido: { nome: 'Vestido', camadas: { frente: (g, c) => {
      ret(g, c, 25, 36, 14, 8); oval(g, c, 23, 38, 3, 3, 63, true);
      for (let y = 44; y < 53; y++) { const m = 7 + Math.round((y - 44) * .8); ret(g, c, 32 - m, y, m * 2, 1); }
      ret(g, '#ffffffaa', 25, 43, 14, 2); ret(g, '#ffffffaa', 20, 51, 24, 1); } } },
    jardineira: { nome: 'Jardineira', camadas: { frente: (g, c) => {
      ret(g, '#f4f1ea', 25, 36, 14, 8); ret(g, '#f4f1ea', 21, 36, 4, 5, true);
      ret(g, c, 26, 36, 3, 6, true); ret(g, c, 25, 41, 14, 8); ret(g, c, 26, 49, 5, 7, true);
      ret(g, '#ffd94a', 27, 42, 2, 2, true); } } },
    imperio: { nome: 'Império 1810', cor: 9, camadas: { frente: (g, c) => {
      mangas(g, '#fff', 3); oval(g, c, 23, 38, 3.5, 3, 63, true); ret(g, c, 25, 36, 14, 6);
      saia(g, c, 42, 60, 7, 11); ret(g, '#d9506e', 25, 41, 14, 2); ret(g, '#d9506e', 34, 43, 1, 5);
      ret(g, '#ffffffcc', 22, 57, 20, 1); } } },
    babados: { nome: 'Babados 1840', cor: 8, camadas: { frente: (g, c) => {
      mangas(g, c, 11); ret(g, c, 25, 36, 14, 8); saia(g, c, 44, 60, 9, 20);
      [[49,13],[54,16],[60,20]].forEach(([y, m]) => ret(g, '#00000040', 32 - m, y, m * 2, 1));
      saia(g, '#3b2a33', 36, 40, 9, 6); ret(g, '#fff', 30, 36, 4, 3); ret(g, '#fff', 30, 39, 1, 4, true); } } },
    baile: { nome: 'Baile 1880', cor: 7, camadas: { frente: (g, c) => {
      mangas(g, '#fff', 11); oval(g, c, 22, 38, 4.5, 4, 63, true); ret(g, '#fff', 22, 37, 2, 2, true);
      ret(g, '#f7f1e3', 25, 36, 14, 8); ret(g, '#8a5a2b', 28, 36, 1, 8, true);
      saia(g, c, 44, 60, 7, 18); ret(g, '#8a5a2b', 25, 43, 14, 2);
      [18,25,31].forEach(x => ret(g, '#fff3b0', x, 56, 2, 3, true)); } } },
    melindrosa: { nome: 'Melindrosa 1920', cor: 1, camadas: { frente: (g, c) => {
      ret(g, c, 25, 36, 14, 11); saia(g, c, 47, 53, 7, 9);
      [47,50,53].forEach(y => ret(g, '#ffd94a', 24, y, 16, 1));
      [[28,37],[28,39],[29,41],[30,43],[31,44]].forEach(([x, y]) => ret(g, '#fff', x, y, 1, 1, true)); } } },
    poa: { nome: 'Poá 1950', cor: 5, camadas: { frente: (g, c) => {
      mangas(g, '#2f2630', 6); ret(g, c, 25, 36, 14, 8); saia(g, c, 44, 54, 8, 16);
      poa(g, [[29,39],[27,47],[31,49],[22,50],[26,52],[19,53],[30,53]]);
      ret(g, '#2f2630', 25, 36, 3, 8, true); ret(g, '#fff', 29, 36, 3, 2, true); ret(g, '#2f2630', 25, 43, 14, 2); } } },
    sino: { nome: 'Boca de sino 1970', cor: 6, camadas: { frente: (g, c) => {
      mangas(g, c, 11); ret(g, c, 25, 36, 14, 9); ret(g, c, 29, 34, 6, 2);
      ret(g, '#7a2636', 25, 45, 14, 4);
      for (let y = 49; y <= 58; y++) { const a = Math.max(0, Math.round((y - 52) / 2)); ret(g, '#7a2636', 26 - a, y, 5 + a, 1, true); }
      ret(g, '#fff', 25, 45, 14, 1); ret(g, '#ffd94a', 30, 45, 4, 2); } } },
    agasalho: { nome: 'Agasalho 1980', cor: 0, camadas: { frente: (g, c) => {
      saia(g, '#2c3566', 46, 49, 7, 8); ret(g, '#2c3566', 25, 49, 7, 7, true); ret(g, '#2c3566', 26, 56, 5, 1, true);
      poa(g, [[27,49],[29,52],[26,54]]);
      mangas(g, c, 11); ret(g, c, 23, 36, 18, 11); ret(g, '#fff', 30, 36, 4, 3);
      ret(g, '#00000033', 23, 41, 18, 2); ret(g, '#fff', 31, 39, 2, 8); } } },
  },
  calcado: {
    tenis:     { nome: 'Tênis', camadas: { frente: (g, c) => { ret(g, c, 25, 55, 6, 4, true); ret(g, '#fff', 25, 59, 6, 1, true); } } },
    sapatilha: { nome: 'Sapatilha', camadas: { frente: (g, c) => { ret(g, c, 25, 57, 6, 3, true); ret(g, c, 26, 55, 5, 1, true); } } },
    bota:      { nome: 'Bota', camadas: { frente: (g, c) => { ret(g, c, 25, 51, 6, 9, true); ret(g, '#ffffff88', 25, 52, 6, 1, true); } } },
  },
  formato: {
    medio:  { nome: 'Médio', olho: (g, c) => { ret(g, c, 26, 22, 3, 5, true); ret(g, '#fff', 26, 22, 1, 2); ret(g, '#fff', 35, 22, 1, 2); } },
    grande: { nome: 'Grande', olho: (g, c) => { ret(g, c, 25, 21, 4, 6, true); ret(g, '#fff', 25, 21, 2, 2); ret(g, '#fff', 35, 21, 2, 2); ret(g, '#fff', 28, 25, 1, 1); ret(g, '#fff', 38, 25, 1, 1); } },
    puxado: { nome: 'Puxado', olho: (g, c) => { ret(g, c, 25, 24, 5, 2, true); ret(g, c, 24, 23, 2, 1, true); ret(g, '#fff', 26, 24, 1, 1); ret(g, '#fff', 35, 24, 1, 1); } },
  },
  oculos: {
    nenhum:   { nome: 'Sem óculos' },
    redondo:  { nome: 'Redondo', cor: 10, armacao: (g, c) => { aro(g, c, 1); } },
    quadrado: { nome: 'Quadrado', cor: 2, armacao: (g, c) => { aro(g, c, 0); } },
    sol:      { nome: 'Escuro redondo', cor: 10, armacao: (g, c) => { lente(g); aro(g, c, 1); } },
    solq:     { nome: 'Escuro quadrado', cor: 5, armacao: (g, c) => { lente(g); aro(g, c, 0); } },
    gatinho:  { nome: 'Gatinho', cor: 0, armacao: (g, c) => { lente(g); aro(g, c, 1); ret(g, c, 21, 19, 3, 2, true); } },
  },
  acessorio: {
    nenhum: { nome: 'Nenhum', camadas: {} },
    chapeu: { nome: 'Chapelão 1820', cor: 2, camadas: { frente: (g, c) => {
      oval(g, c, 32, 9, 11, 8, 11); oval(g, c, 32, 12.5, 21, 3.5); ret(g, '#26305c', 22, 10, 20, 2);
      oval(g, '#fff', 42, 6, 4, 5); } } },
    florido: { nome: 'Florido 1909', cor: 9, camadas: { frente: (g, c) => {
      oval(g, c, 32, 11, 9, 6, 12); oval(g, c, 32, 13, 18, 3); ret(g, '#7a4a2a', 24, 11, 16, 2);
      [[38,9],[42,11],[40,7]].forEach(([x, y]) => oval(g, '#d94545', x, y, 2.5, 2.5)); } } },
    boina: { nome: 'Boina 1930', cor: 5, camadas: { frente: (g, c) => { oval(g, c, 29, 10, 12, 5); ret(g, c, 27, 3, 3, 3); } } },
    pena: { nome: 'Pena 1920', cor: 9, camadas: { frente: (g, c) => {
      oval(g, c, 43, 8, 3, 8); ret(g, '#2f2630', 19, 15, 26, 3); oval(g, '#ffd94a', 43, 16, 2.5, 2.5); } } },
    laco: { nome: 'Laço', cor: 0, camadas: { frente: (g, c) => {
      oval(g, c, 37, 10, 4, 3.5); oval(g, c, 46, 10, 4, 3.5); ret(g, c, 40, 8, 3, 5); } } },
  },
};

// Abas da tela: quais modelos e quais paletas cada uma mostra
const ABAS = [
  { id: 'pele',      nome: 'Pele',   pecas: [], cores: [['pele','pele','Tom de pele']] },
  { id: 'olhos',     nome: 'Olhos',  pecas: [['formato','Formato'], ['oculos','Óculos']], cores: [['olhos','olhos','Cor dos olhos'], ['corOculos','tecido','Cor da armação']] },
  { id: 'cabelo',    nome: 'Cabelo', pecas: [['cabelo','Modelo']], cores: [['corCabelo','cabelo','Cor do cabelo']] },
  { id: 'roupa',     nome: 'Roupa',  pecas: [['roupa','Modelo']], cores: [['corRoupa','tecido','Cor da roupa']] },
  { id: 'calcado',   nome: 'Sapato', pecas: [['calcado','Modelo']], cores: [['corCalcado','tecido','Cor do sapato']] },
  { id: 'acessorio', nome: 'Extras', pecas: [['acessorio','Modelo']], cores: [['corAcessorio','tecido','Cor do acessório']] },
];
// Onde cada peça guarda a sua cor
const COR_DA = { cabelo: ['corCabelo','cabelo'], roupa: ['corRoupa','tecido'], calcado: ['corCalcado','tecido'],
  acessorio: ['corAcessorio','tecido'], oculos: ['corOculos','tecido'], formato: ['olhos','olhos'] };
const SORTEAVEIS = ['cabelo','roupa','calcado','acessorio']; // pele e olhos são a identidade
const PADRAO = { pele: 1, olhos: 0, cabelo: 'longo', corCabelo: 1, roupa: 'vestido', corRoupa: 0, calcado: 'tenis', corCalcado: 2, acessorio: 'nenhum', corAcessorio: 0, formato: 'medio', oculos: 'nenhum', corOculos: 10 };
const CHAVE = 'meuAvatar.v1';
const MAX_LOOKS = 8;

/* ========== 2. DESENHO ========== */
const imagens = new Map();
const novaTela = () => Object.assign(document.createElement('canvas'), { width: 64, height: 64 });

// Contorno automático: dá cara de "arte" em vez de blocos soltos
function contornar(g) {
  const { width: w, height: h } = g.canvas;
  const img = g.getImageData(0, 0, w, h);
  const alfa = img.data.slice();
  const cheio = (x, y) => x >= 0 && x < w && y >= 0 && y < h && alfa[(y * w + x) * 4 + 3] > 200;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!cheio(x, y) && (cheio(x-1, y) || cheio(x+1, y) || cheio(x, y-1) || cheio(x, y+1))) {
      img.data.set([58, 38, 54, 255], (y * w + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
}

function camada(destino, desenhar) {
  const tela = novaTela();
  const g = tela.getContext('2d', { willReadFrequently: true });
  desenhar(g);
  contornar(g);
  destino.drawImage(tela, 0, 0);
}

// PNG em tons de cinza claro é pintado com a cor escolhida
function pintarPng(destino, img, cor) {
  const tela = novaTela();
  const g = tela.getContext('2d');
  g.drawImage(img, 0, 0, 64, 64);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = cor; g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(img, 0, 0, 64, 64);
  destino.drawImage(tela, 0, 0);
}

function peca(g, tipo, look, parte) {
  const item = PECAS[tipo][look[tipo]];
  const [chave, paleta] = COR_DA[tipo];
  const cor = CORES[paleta][look[chave]][0];
  const img = imagens.get(item.png?.[parte]);
  if (img) return pintarPng(g, img, cor);
  const desenhar = item.camadas?.[parte];
  if (desenhar) camada(g, c => desenhar(c, cor));
}

function desenharAvatar(canvas, look) {
  const g = canvas.getContext('2d');
  const pele = CORES.pele[look.pele][0];
  const olho = CORES.olhos[look.olhos][0];
  g.clearRect(0, 0, 64, 64);
  peca(g, 'cabelo', look, 'tras');
  camada(g, c => { ret(c, pele, 25, 35, 14, 14); ret(c, pele, 21, 37, 4, 13, true); ret(c, pele, 26, 47, 5, 12, true); });
  peca(g, 'calcado', look, 'frente');
  peca(g, 'roupa', look, 'frente');
  camada(g, c => ret(c, pele, 21, 47, 4, 3, true));
  camada(g, c => oval(c, pele, 32, 23, 13.5, 13));
  PECAS.formato[look.formato].olho(g, olho);
  ret(g, '#ff6f8f66', 22, 27, 4, 2, true);
  ret(g, '#7a2f3f', 30, 30, 1, 1, true); ret(g, '#7a2f3f', 31, 31, 2, 1);
  PECAS.oculos[look.oculos].armacao?.(g, CORES.tecido[look.corOculos][0]);
  peca(g, 'cabelo', look, 'frente');
  peca(g, 'acessorio', look, 'frente');
}

// Veste a peça já na cor sugerida (a criança pode trocar depois)
function vestir(look, tipo, id) {
  const { cor } = PECAS[tipo][id];
  const [chave] = COR_DA[tipo];
  return { ...look, [tipo]: id, ...(cor !== undefined && { [chave]: cor }) };
}

/* ========== 3. ESTADO E ARMAZENAMENTO ========== */
// Dados salvos podem estar velhos ou corrompidos: valida campo por campo
function validar(bruto) {
  const look = { ...PADRAO };
  for (const aba of ABAS) {
    for (const [tipo] of aba.pecas) if (Object.hasOwn(PECAS[tipo], bruto?.[tipo])) look[tipo] = bruto[tipo];
    for (const [chave, paleta] of aba.cores) if (CORES[paleta][bruto?.[chave]]) look[chave] = bruto[chave];
  }
  return look;
}

function carregar() {
  const dados = Dados.ler(CHAVE);
  const looks = Array.isArray(dados?.looks) ? dados.looks : [];
  return { atual: validar(dados?.atual), looks: looks.slice(0, MAX_LOOKS).map(validar) };
}

const estado = carregar();
let abaAtiva = 'cabelo';

function salvar() {
  if (Dados.gravar(CHAVE, estado)) return true;
  avisar('Este navegador não deixou salvar.');
  return false;
}

/* ========== 4. INTERFACE ========== */
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => { const n = Object.assign(document.createElement(tag), props); n.append(...filhos); return n; };

let relogio;
function avisar(texto, desfazer) {
  const caixa = $('aviso');
  caixa.replaceChildren(el('span', { textContent: texto }));
  if (desfazer) caixa.append(el('button', { type: 'button', textContent: 'Desfazer', onclick: () => { desfazer(); caixa.replaceChildren(); } }));
  clearTimeout(relogio);
  relogio = setTimeout(() => caixa.replaceChildren(), desfazer ? 6000 : 2500);
}

function radio(nome, valor, marcado, conteudo, classe = '') {
  const input = el('input', { type: 'radio', name: nome, value: valor, checked: marcado });
  return el('label', { className: `opcao ${classe}` }, input, conteudo);
}

function montarControles() {
  const aba = ABAS.find(a => a.id === abaAtiva);
  const modelos = aba.pecas.map(([tipo, titulo]) => grupo(titulo, 'grade', Object.entries(PECAS[tipo]).map(([id, item]) => {
    const mini = novaTela(); mini.dataset.peca = id; mini.dataset.tipo = tipo; mini.setAttribute('aria-hidden', 'true');
    return radio(tipo, id, estado.atual[tipo] === id, el('span', {}, mini, item.nome));
  })));
  const cores = aba.cores.map(([chave, paleta, titulo]) => grupoCores(titulo, chave, CORES[paleta], estado.atual[chave]));
  $('controles').replaceChildren(...modelos, ...cores);
}

const grupo = (titulo, classe, itens) => el('fieldset', {}, el('legend', { textContent: titulo }), el('div', { className: classe }, ...itens));

function grupoCores(titulo, nome, paleta, marcada) {
  return grupo(titulo, 'cores', paleta.map(([hex, rotulo], i) => {
    const bola = el('span'); bola.style.setProperty('--c', hex);
    const item = radio(nome, i, marcada === i, bola, 'cor');
    item.title = rotulo; item.firstChild.ariaLabel = rotulo;
    return item;
  }));
}

function atualizarDesenhos() {
  desenharAvatar($('avatar'), estado.atual);
  document.querySelectorAll('[data-peca]').forEach(mini => {
    const { tipo, peca: id } = mini.dataset;
    const look = id === estado.atual[tipo] ? estado.atual : vestir(estado.atual, tipo, id);
    if (tipo !== 'formato' && tipo !== 'oculos') return desenharAvatar(mini, look);
    // olhos e óculos: miniatura com zoom no rosto
    const tela = novaTela(); desenharAvatar(tela, look);
    const g = mini.getContext('2d'); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 64, 64); g.drawImage(tela, 16, 8, 32, 32, 0, 0, 64, 64);
  });
}

function listarLooks() {
  const itens = estado.looks.map((look, i) => {
    const mini = novaTela(); desenharAvatar(mini, look);
    const usar = el('button', { type: 'button', ariaLabel: `Usar look ${i + 1}` }, mini);
    usar.dataset.usar = i;
    const apagar = el('button', { type: 'button', textContent: 'Apagar', ariaLabel: `Apagar look ${i + 1}` });
    apagar.dataset.apagar = i;
    return el('li', {}, usar, apagar);
  });
  $('lista').replaceChildren(...itens);
  $('vazio').classList.toggle('hidden', itens.length > 0);
}

function aplicar(look) {
  estado.atual = { ...look };
  salvar(); montarControles(); atualizarDesenhos();
}

/* ========== 5. EVENTOS (delegação: um ouvinte para vários botões) ========== */
$('abas').addEventListener('change', e => { abaAtiva = e.target.value; montarControles(); atualizarDesenhos(); });

$('controles').addEventListener('change', e => {
  const { name, value } = e.target;
  if (name in PECAS) {
    estado.atual = vestir(estado.atual, name, value);
    // atualiza a bolinha marcada sem recriar a tela (mantém o foco do teclado)
    const [chave] = COR_DA[name];
    const bolinha = document.querySelector(`#controles input[name="${chave}"][value="${estado.atual[chave]}"]`);
    if (bolinha) bolinha.checked = true;
  } else estado.atual[name] = Number(value);
  salvar(); atualizarDesenhos();
});

$('surpresa').addEventListener('click', () => {
  const sorteio = lista => Math.floor(Math.random() * lista.length);
  const novo = { ...estado.atual };
  for (const tipo of SORTEAVEIS) {
    const ids = Object.keys(PECAS[tipo]);
    novo[tipo] = ids[sorteio(ids)];
    const [chave, paleta] = COR_DA[tipo];
    novo[chave] = sorteio(CORES[paleta]);
  }
  const anterior = { ...estado.atual };
  aplicar(novo);
  avisar('Surpresa! ✨', () => aplicar(anterior));
});

$('guardar').addEventListener('click', () => {
  const igual = estado.looks.some(l => JSON.stringify(l) === JSON.stringify(estado.atual));
  if (igual) return avisar('Esse look já está guardado.');
  if (estado.looks.length >= MAX_LOOKS) return avisar(`Cabem ${MAX_LOOKS} looks. Apague um antes.`);
  estado.looks.push({ ...estado.atual });
  listarLooks();
  if (salvar()) avisar('Look guardado! 💜');
});

$('lista').addEventListener('click', e => {
  const botao = e.target.closest('button');
  if (!botao) return;
  const { usar, apagar } = botao.dataset;
  if (usar !== undefined) { aplicar(estado.looks[usar]); return avisar('Look vestido!'); }
  const [removido] = estado.looks.splice(Number(apagar), 1);
  salvar(); listarLooks();
  avisar('Look apagado.', () => { estado.looks.splice(Number(apagar), 0, removido); salvar(); listarLooks(); });
});

/* ========== 6. INÍCIO ========== */
async function carregarPngs() {
  const caminhos = Object.values(PECAS).flatMap(grupo => Object.values(grupo).flatMap(i => Object.values(i.png ?? {})));
  const resultados = await Promise.allSettled(caminhos.map(async caminho => {
    const img = new Image(); img.src = caminho;
    await img.decode();
    imagens.set(caminho, img);
  }));
  if (resultados.some(r => r.status === 'rejected')) avisar('Um desenho não carregou; usei o provisório.');
}

async function iniciar() {
  try {
    $('abas').replaceChildren(...ABAS.map(a => radio('aba', a.id, a.id === abaAtiva, el('span', { textContent: a.nome }))));
    await carregarPngs();
    montarControles(); atualizarDesenhos(); listarLooks();
    $('carregando').classList.add('hidden');
  } catch (erro) {
    console.error(erro);
    $('carregando').textContent = 'Algo deu errado. Recarregue a página.';
  }
}
iniciar();
