'use strict';
/* Duelo de arremesso: 4 itens, vento e 3 cenários; contra robô ou amiga.
   FÍSICA em funções puras com passo fixo: o mesmo ângulo e força dão sempre o mesmo voo (base para o online). */

/* ---------- 1. Regras (mude aqui os números do jogo) ---------- */
const ARR = {
  alto: 270, chao: 230,          // tamanho do mundo (a largura muda a cada round)
  gravidade: 300,
  vento: 4, ventoMax: 10,        // aceleração por ponto de vento
  passo: 1 / 60,
  margem: 80, distMin: 460, distMax: 700,
  porMetro: 20,
  roundsParaVencer: 2,
};
// impulso: quanto vai longe · vento: quanto o vento empurra · raio/respingo: acerto por perto · usos: por round
const ARR_ITENS = {
  ovo:     { nome: 'Ovo',     icone: '🥚', impulso: 5.5,  vento: 1,   cabeca: 45, corpo: 30, respingo: 12, raio: 40, usos: Infinity, cor: '#ffc21a' },
  laranja: { nome: 'Laranja', icone: '🍊', impulso: 5.4,  vento: .5,  cabeca: 40, corpo: 32, respingo: 12, raio: 40, usos: Infinity, cor: '#ff8a1f' },
  torta:   { nome: 'Torta',   icone: '🥧', impulso: 5.15, vento: .4,  cabeca: 52, corpo: 40, respingo: 22, raio: 70, usos: 3,        cor: '#c4557a' },
  bolo:    { nome: 'Bolo',    icone: '🎂', impulso: 5,    vento: .25, cabeca: 65, corpo: 48, respingo: 20, raio: 55, usos: 2,        cor: '#8d4a2f' },
};
const arrSorteio = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const arrLimite = (v, min, max) => Math.min(max, Math.max(min, v));

// Cada cenário só descreve o mundo: altura dos pés (ys), blocos sólidos e, se houver, um morro
const ARR_CENARIOS = {
  quintal: { nome: 'Quintal', ceu: '#bfe3fa', montar: ([a, b]) => {
    const alt = arrSorteio(40, 85);
    return { ys: [ARR.chao, ARR.chao], blocos: [{ tipo: 'cerca', x: (a + b) / 2 - 7, y: ARR.chao - alt, l: 14, a: alt }] };
  } },
  parque: { nome: 'Parque', ceu: '#cdeccb', montar: ([a, b]) => ({
    ys: [ARR.chao, ARR.chao], blocos: [],
    morro: { x: (a + b) / 2, meia: arrSorteio(90, 140), alt: arrSorteio(55, 95) },
  }) },
  telhados: { nome: 'Telhados', ceu: '#ffd9b8', montar: xs => {
    const ys = xs.map(() => ARR.chao - arrSorteio(35, 80));
    return { ys, blocos: xs.map((x, i) => ({ tipo: 'predio', x: x - 48, y: ys[i], l: 96, a: ARR.chao - ys[i] })) };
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

/* ---------- 2. Robô: acha a melhor força e depois "treme a mão"; melhora a cada arremesso ---------- */
function arrMiraDoRobo(mundo, quem, nivel, tentativas, item, vento) {
  const alvo = mundo.xs[1 - quem];
  let melhor = { angulo: 45, forca: 70, erro: Infinity };
  for (const angulo of [arrSorteio(42, 52), 60, 70]) {      // ângulos altos só se o baixo não passar
    for (let forca = 30; forca <= 100; forca++) {
      const { ovo, bateu } = arrSimular(mundo, { quem, item, angulo, forca, vento });
      const erro = bateu === 'cabeca' || bateu === 'corpo' ? 0 : Math.abs(ovo.x - alvo) + (bateu === 'obstaculo' ? 20 : 0);
      if (erro < melhor.erro) melhor = { angulo, forca, erro };
    }
    if (melhor.erro < 20) break;
  }
  const tremor = Math.max(1, (nivel === 'esperto' ? 5 : 10) - tentativas);
  return { angulo: melhor.angulo, forca: arrLimite(melhor.forca + arrSorteio(-tremor, tremor), 10, 100) };
}

/* ---------- 3. Tela ---------- */
const CHAVE_ARR = 'arremesso.v1';
const ajustesArr = { arrModo: 'facil', arrCenario: 'surpresa' };
let arr = null;          // partida atual
let arrQuadro = 0, arrEspera = null, arrArrasto = null;
const arrSemMovimento = matchMedia('(prefers-reduced-motion: reduce)');

const arrRobo = () => ajustesArr.arrModo !== 'amiga';
const arrNome = i => arrRobo() ? (i ? 'Robô' : 'Você') : `Jogadora ${i + 1}`;
const arrHumano = () => !arrRobo() || arr.vez === 0;
const arrMetros = () => Math.round((arr.mundo.xs[1] - arr.mundo.xs[0]) / ARR.porMetro);

// Desenha o avatar uma vez; a 2ª jogadora usa o avatar de outro perfil, se existir
function arrBonecos() {
  const { lista, ativo } = Dados.perfis();
  const outro = lista.find(p => p.id !== ativo);
  return [ativo, outro?.id].map(id => {
    const tela = el('canvas', { width: 64, height: 64 });
    try { desenharAvatar(tela, validar(id === undefined ? null : Dados.ler(CHAVE, id)?.atual)); }
    catch (erro) { console.error(erro); }
    return tela;
  });
}

function arrNovaPartida() {
  arrParar();
  const nomes = Object.keys(ARR_CENARIOS);
  arr = { rounds: [0, 0], vez: 0, bonecos: arrBonecos(), primeiro: arrSorteio(0, nomes.length - 1) };
  arrNovoRound(0);
}

function arrNovoRound(comeca) {
  const nomes = Object.keys(ARR_CENARIOS), round = arr.rounds[0] + arr.rounds[1];
  const cenario = ajustesArr.arrCenario === 'surpresa' ? nomes[(arr.primeiro + round) % nomes.length] : ajustesArr.arrCenario;
  const estoque = () => Object.fromEntries(Object.entries(ARR_ITENS).map(([id, i]) => [id, i.usos]));
  Object.assign(arr, { mundo: arrNovoMundo(cenario), sujeira: [0, 0], pintas: [[], []], tiros: [0, 0], vez: comeca, manchas: [], ovo: null,
    estoque: [estoque(), estoque()], item: ['ovo', 'ovo'] });
  arr.cam = { x: 0, y: 0 };
  arrNovoTurno(`Round ${round + 1}: ${ARR_CENARIOS[cenario].nome}, ${arrMetros()} m. `);
}

function arrNovoTurno(prefixo = '') {
  const vento = arrSorteio(-ARR.ventoMax, ARR.ventoMax);
  Object.assign(arr, { fase: 'mirando', ovo: null, espiando: false, vento });
  if (!arr.estoque[arr.vez][arr.item[arr.vez]]) arr.item[arr.vez] = 'ovo';
  $('arr-vez').textContent = `${prefixo}Vez: ${arrNome(arr.vez)}. ${arrTextoVento()}`;
  arrDesenharPlacar();
  arrAnimar();
  if (arrHumano()) return;
  arrEspera = setTimeout(() => {
    // o robô fácil quase sempre usa ovo ou laranja; o esperto escolhe qualquer um que ainda tenha
    const opcoes = Object.keys(ARR_ITENS).filter(id => arr.estoque[arr.vez][id] > 0);
    const lista = ajustesArr.arrModo === 'esperto' ? opcoes : ['ovo', 'ovo', 'laranja', 'laranja', ...opcoes];
    arr.item[arr.vez] = lista[arrSorteio(0, lista.length - 1)];
    arrDesenharItens();
    const mira = arrMiraDoRobo(arr.mundo, arr.vez, ajustesArr.arrModo, arr.tiros[arr.vez], arr.item[arr.vez], arr.vento);
    $('arr-angulo').value = mira.angulo;
    $('arr-forca').value = mira.forca;
    arrLancar();
  }, 1200);
}

function arrLancar() {
  if (!arr || arr.fase !== 'mirando') return;
  clearTimeout(arrEspera);
  arr.tiro = arrTiroAtual();
  arr.estoque[arr.vez][arr.tiro.item]--;
  arr.ovo = arrLancamento(arr.mundo, arr.tiro);
  Object.assign(arr, { fase: 'voando', espiando: false, antes: performance.now(), sobra: 0 });
  arr.tiros[arr.vez]++;
  $('arr-vez').textContent = `${arrNome(arr.vez)}: ${ARR_ITENS[arr.tiro.item].icone} no ar…`;
  arrDesenharPlacar();
  arrAnimar();
}

function arrImpacto(bateu) {
  const quem = arr.vez, alvo = 1 - quem, dano = arrDano(arr.mundo, arr.tiro, arr.ovo, bateu), { cor } = ARR_ITENS[arr.tiro.item];
  if (bateu !== 'fora') arr.manchas.push({ x: arr.ovo.x, y: arr.ovo.y, cor });
  if (dano) while (arr.pintas[alvo].length < Math.ceil(Math.min(100, arr.sujeira[alvo] + dano) / 17)) arr.pintas[alvo].push(cor);
  arr.sujeira[alvo] = Math.min(100, arr.sujeira[alvo] + dano);
  arr.fase = 'pausa';
  const antes = (arr.ovo.x - arr.mundo.xs[alvo]) * (quem ? -1 : 1) < 0 ? 'Caiu antes.' : 'Passou do alvo.';
  const frase = bateu === 'cabeca' ? 'Na cabeça! 🎯' : bateu === 'corpo' ? 'Acertou! 🎯' : dano ? 'Respingou! 💦'
    : bateu === 'fora' ? 'Foi longe demais!' : bateu === 'obstaculo' && arr.mundo.cenario === 'quintal' ? 'Bateu na cerca!' : antes;

  if (arr.sujeira[alvo] < 100) {
    $('arr-vez').textContent = frase;
    arrEspera = setTimeout(() => { arr.vez = alvo; arrNovoTurno(); }, 1600);
  } else {
    arr.rounds[quem]++;
    const venceu = arr.rounds[quem] >= ARR.roundsParaVencer;
    $('arr-vez').textContent = venceu ? `${arrNome(quem) === 'Você' ? 'Você venceu' : `${arrNome(quem)} venceu`} a partida! 🏆` : `${frase} Round para: ${arrNome(quem)}.`;
    if (venceu) {
      arr.fase = 'fim';
      if (arrRobo()) contarResultado(CHAVE_ARR, quem === 0);
    } else arrEspera = setTimeout(() => arrNovoRound(alvo), 2500);
  }
  arrDesenharPlacar();
}

function arrDesenharPlacar() {
  $('arr-placar').replaceChildren(...[0, 1].map(i => el('li', {},
    el('span', { textContent: `${i ? '🟠' : '🟣'} ${arrNome(i)} ${'⭐'.repeat(arr.rounds[i])}` }),
    el('progress', { max: 100, value: arr.sujeira[i], ariaLabel: `Sujeira de ${arrNome(i)}` }),
    el('span', { textContent: `${arr.sujeira[i]}% sujo` }))));
  const podeMirar = arr.fase === 'mirando' && arrHumano();
  for (const id of ['arr-angulo', 'arr-forca', 'arr-lancar', 'arr-espiar']) $(id).disabled = !podeMirar;
  $('arr-dica').hidden = !podeMirar;   // a dica só aparece na sua vez
  arrDesenharItens();
  $('arr-espiar').setAttribute('aria-pressed', String(arr.espiando));
  arrMostrarMira();
}
const arrTiroAtual = () => ({ quem: arr.vez, item: arr.item[arr.vez], vento: arr.vento,
  angulo: Number($('arr-angulo').value), forca: Number($('arr-forca').value) });
const arrTextoVento = () => arr.vento ? `Vento ${arr.vento > 0 ? 'para a direita →' : '← para a esquerda'} ${Math.abs(arr.vento)}.` : 'Sem vento.';

function arrDesenharItens() {
  const podeMirar = arr.fase === 'mirando' && arrHumano(), v = arr.vez;
  // os botões são criados uma vez só, para o foco do teclado não se perder
  if (!$('arr-itens').children.length) $('arr-itens').replaceChildren(...Object.entries(ARR_ITENS).map(([id, i]) => {
    const b = el('button', { type: 'button' }, el('span', { textContent: i.icone }), el('small', {}));
    b.dataset.item = id;
    return b;
  }));
  [...$('arr-itens').children].forEach(b => {
    const id = b.dataset.item, resta = arr.estoque[v][id], nome = ARR_ITENS[id].nome;
    b.lastChild.textContent = resta === Infinity ? nome : `${nome} ×${resta}`;
    b.disabled = !podeMirar || !resta;
    b.setAttribute('aria-pressed', String(arr.item[v] === id));
  });
}
function arrMostrarMira() {
  $('arr-angulo-valor').textContent = `${$('arr-angulo').value}°`;
  $('arr-forca-valor').textContent = $('arr-forca').value;
}

/* ---------- 4. Desenho e câmera ---------- */
function arrAnimar() { if (!arrQuadro) arrQuadro = requestAnimationFrame(arrFrame); }

function arrFrame(agora) {
  arrQuadro = 0;
  if (!arr) return;
  if (arr.fase === 'voando') {
    arr.sobra += Math.min(.1, Math.max(0, (agora - arr.antes) / 1000));
    arr.antes = agora;
    while (arr.sobra >= ARR.passo && arr.fase === 'voando') {
      const { ovo, bateu } = arrPasso(arr.mundo, arr.tiro, arr.ovo);
      arr.ovo = ovo;
      arr.sobra -= ARR.passo;
      if (bateu) arrImpacto(bateu);
    }
  }
  const movendo = arrDesenhar();
  if (arr.fase === 'voando' || movendo) arrAnimar();
}

// Devolve true enquanto a câmera ainda está andando
function arrDesenhar() {
  const tela = $('arr-tela'), g = tela.getContext('2d');
  const larg = tela.clientWidth, alt = tela.clientHeight, dpr = window.devicePixelRatio || 1;
  if (!g || !larg) return false;
  if (tela.width !== Math.round(larg * dpr) || tela.height !== Math.round(alt * dpr)) { tela.width = Math.round(larg * dpr); tela.height = Math.round(alt * dpr); }
  const escala = alt / ARR.alto, visivel = larg / escala, { mundo } = arr;

  // câmera: quem joga (ou o alvo, ao espiar); no voo, segue o ovo
  const foco = arr.ovo ? arr.ovo.x : mundo.xs[arr.espiando ? 1 - arr.vez : arr.vez];
  const alvoX = mundo.largura <= visivel ? (mundo.largura - visivel) / 2 : arrLimite(foco - visivel / 2, 0, mundo.largura - visivel);
  const alvoY = arr.ovo && arr.fase === 'voando' ? Math.min(0, arr.ovo.y - 40) : 0;
  const k = arrSemMovimento.matches ? 1 : arr.fase === 'voando' ? .25 : .1;
  arr.cam.x += (alvoX - arr.cam.x) * k;
  arr.cam.y += (alvoY - arr.cam.y) * k;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = ARR_CENARIOS[mundo.cenario].ceu;
  g.fillRect(0, 0, larg, alt);
  g.setTransform(dpr * escala, 0, 0, dpr * escala, -arr.cam.x * dpr * escala, -arr.cam.y * dpr * escala);
  g.imageSmoothingEnabled = false;

  arrDesenharCenario(g, mundo);

  mundo.xs.forEach((x, i) => {
    const y = mundo.ys[i];
    g.drawImage(arr.bonecos[i], x - 32, y - 62, 64, 64);
    // manchas grudadas: quanto mais sujo, mais manchas, na cor do que acertou
    [[-6, -40], [7, -24], [-3, -14], [4, -48], [-9, -26], [9, -36]].slice(0, arr.pintas[i].length)
      .forEach(([dx, dy], k) => { g.fillStyle = arr.pintas[i][k]; g.beginPath(); g.ellipse(x + dx, y + dy, 5, 4, 0, 0, 7); g.fill(); });
  });
  for (const m of arr.manchas) {
    g.fillStyle = m.cor; g.beginPath(); g.ellipse(m.x, m.y, 12, 4, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(m.x + 9, m.y - 4, 3, 3, 0, 0, 7); g.fill();
  }

  // começo da trajetória: ajuda a mirar sem entregar onde vai cair
  if (arr.fase === 'mirando' && arrHumano()) {
    const tiro = arrTiroAtual();
    let ovo = arrLancamento(mundo, tiro);
    g.fillStyle = '#2d2340';
    for (let i = 1; i <= 24; i++) { ({ ovo } = arrPasso(mundo, tiro, ovo)); if (i % 4 === 0) { g.beginPath(); g.arc(ovo.x, ovo.y, 2, 0, 7); g.fill(); } }
  }
  const mao = arr.fase === 'mirando' ? arrLancamento(mundo, arrTiroAtual()) : null;
  // elástico do estilingue enquanto arrasta
  if (mao && arrArrasto?.valeu) {
    g.strokeStyle = '#7d3b2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(mao.x, mao.y);
    g.lineTo(mao.x + arrArrasto.dx / escala, mao.y + arrArrasto.dy / escala); g.stroke();
  }
  const ovo = arr.fase === 'voando' ? arr.ovo : mao;
  if (ovo) arrDesenharItem(g, arr.item[arr.vez], ovo.x, ovo.y);

  // seta e distância quando o adversário está fora da tela
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const x = (mundo.xs[1 - arr.vez] - arr.cam.x) * escala;
  if (x < 0 || x > larg) {
    const direita = x > larg, texto = direita ? `${arrMetros()} m →` : `← ${arrMetros()} m`;
    g.font = '600 16px Fredoka, system-ui, sans-serif';
    const l = g.measureText(texto).width + 16, px = direita ? larg - l - 8 : 8;
    g.fillStyle = '#ffffffdd'; g.fillRect(px, 8, l, 28);
    g.fillStyle = '#2d2340'; g.fillText(texto, px + 8, 28);
  }
  // vento no alto da tela
  g.font = '600 15px Fredoka, system-ui, sans-serif';
  const vento = arr.vento ? `💨 ${arr.vento > 0 ? '→' : '←'} ${Math.abs(arr.vento)}` : '💨 0';
  const lv = g.measureText(vento).width + 16;
  g.fillStyle = '#ffffffdd'; g.fillRect((larg - lv) / 2, 42, lv, 26);
  g.fillStyle = '#2d2340'; g.fillText(vento, (larg - lv) / 2 + 8, 60);
  return Math.abs(alvoX - arr.cam.x) > .5 || Math.abs(alvoY - arr.cam.y) > .5;
}

function arrDesenharCenario(g, mundo) {
  const base = ARR.chao, fundo = ARR.alto;
  g.fillStyle = '#ffffff';
  for (let x = 40; x < mundo.largura; x += 230) { g.beginPath(); g.ellipse(x, 45 + x % 60, 38, 12, 0, 0, 7); g.ellipse(x + 22, 38 + x % 60, 24, 13, 0, 0, 7); g.fill(); }
  const rua = mundo.cenario === 'telhados';
  g.fillStyle = rua ? '#6d6a75' : '#69b34c'; g.fillRect(-300, base, mundo.largura + 600, 10);
  g.fillStyle = rua ? '#55525c' : '#9b6b43'; g.fillRect(-300, base + 10, mundo.largura + 600, fundo);

  const m = mundo.morro;
  if (m) {
    g.fillStyle = '#69b34c'; g.beginPath(); g.moveTo(m.x - m.meia, base + 1);
    for (let x = m.x - m.meia; x <= m.x + m.meia; x += 6) g.lineTo(x, arrSolo(mundo, x));
    g.lineTo(m.x + m.meia, base + 1); g.fill();
    g.fillStyle = '#7d5530'; g.fillRect(m.x - 4, base - m.alt - 18, 8, 20);   // árvore no topo é só enfeite
    g.fillStyle = '#3f8f45'; g.beginPath(); g.ellipse(m.x, base - m.alt - 28, 18, 15, 0, 0, 7); g.fill();
  }
  for (const b of mundo.blocos) {
    if (b.tipo === 'cerca') {
      g.fillStyle = '#b5814f'; g.fillRect(b.x, b.y, b.l, b.a);
      g.fillStyle = '#7d5530'; g.fillRect(b.x - 3, b.y + 8, b.l + 6, 5); g.fillRect(b.x - 3, base - 16, b.l + 6, 5);
    } else {
      g.fillStyle = '#c9765a'; g.fillRect(b.x, b.y, b.l, b.a);
      g.fillStyle = '#7d3b2a'; g.fillRect(b.x - 3, b.y, b.l + 6, 5);
      g.fillStyle = '#ffe9a8';
      for (let y = b.y + 12; y < base - 12; y += 22) for (let x = b.x + 12; x < b.x + b.l - 12; x += 28) g.fillRect(x, y, 12, 12);
    }
  }
}

function arrDesenharItem(g, item, x, y) {
  g.save(); g.translate(x, y);
  g.strokeStyle = '#2d2340'; g.lineWidth = 1.5;
  const forma = (cor, desenhar) => { g.fillStyle = cor; g.beginPath(); desenhar(); g.closePath(); g.fill(); g.stroke(); };
  if (item === 'ovo') forma('#fff8ee', () => g.ellipse(0, 0, 6, 8, 0, 0, 7));
  else if (item === 'laranja') { forma('#ff8a1f', () => g.arc(0, 0, 8, 0, 7)); forma('#3f8f45', () => g.ellipse(3, -9, 4, 2, -.5, 0, 7)); }
  else if (item === 'torta') { forma('#d9a05b', () => { g.moveTo(-11, 0); g.lineTo(11, 0); g.lineTo(8, 7); g.lineTo(-8, 7); }); forma('#fff8ee', () => g.ellipse(0, -1, 10, 5, 0, Math.PI, 0)); }
  else { forma('#f4a6c0', () => g.rect(-9, -4, 18, 12)); forma('#8d4a2f', () => g.rect(-9, -7, 18, 4)); forma('#ffc21a', () => g.ellipse(0, -13, 2, 3, 0, 0, 7)); }
  g.restore();
}

/* ---------- 5. Eventos ---------- */
// Estilingue: arraste para trás (em qualquer lugar da tela do jogo) e solte
$('arr-tela').addEventListener('pointerdown', e => {
  if (!arr || arr.fase !== 'mirando' || !arrHumano() || e.button > 0) return;
  e.preventDefault();   // no computador, evita que o navegador selecione o texto em vez de arrastar
  arrArrasto = { x: e.clientX, y: e.clientY, valeu: false };
  e.currentTarget.setPointerCapture(e.pointerId);
});
$('arr-tela').addEventListener('pointermove', e => {
  if (!arrArrasto || arr?.fase !== 'mirando') return;
  const dx = (arrArrasto.x - e.clientX) * (arr.vez ? -1 : 1), dy = e.clientY - arrArrasto.y;
  const puxada = Math.hypot(dx, dy);
  arrArrasto.valeu = puxada > 20 && dx > 0;
  if (puxada > 20 && dx <= 0) $('arr-dica').textContent = 'Puxe para o lado contrário do alvo, como um estilingue.';
  if (!arrArrasto.valeu) return arrAnimar();
  $('arr-dica').textContent = 'Agora solte!';
  Object.assign(arrArrasto, { dx: e.clientX - arrArrasto.x, dy });
  $('arr-angulo').value = arrLimite(Math.round(Math.atan2(dy, dx) * 180 / Math.PI), 5, 85);
  $('arr-forca').value = arrLimite(Math.round(puxada / 1.6), 10, 100);
  arrMostrarMira();
  arrAnimar();
});
const arrSoltar = () => { arrArrasto = null; $('arr-dica').textContent = 'Puxe para trás e solte.'; };
$('arr-tela').addEventListener('pointerup', () => { const valeu = arrArrasto?.valeu; arrSoltar(); if (valeu) arrLancar(); });
$('arr-tela').addEventListener('pointercancel', arrSoltar);
$('arr-itens').addEventListener('click', e => {
  const id = e.target.closest('button')?.dataset.item;
  if (!id || !arr || arr.fase !== 'mirando' || !arrHumano()) return;
  arr.item[arr.vez] = id;
  arrDesenharItens();
  arrAnimar();
});
for (const id of ['arr-angulo', 'arr-forca']) $(id).addEventListener('input', () => { arrMostrarMira(); arrAnimar(); });
$('arr-lancar').addEventListener('click', arrLancar);
$('arr-espiar').addEventListener('click', () => { arr.espiando = !arr.espiando; $('arr-espiar').setAttribute('aria-pressed', String(arr.espiando)); arrAnimar(); });
$('arr-outra').addEventListener('click', arrNovaPartida);
$('arr-ajustes').addEventListener('change', () => { arrResumo(); arrNovaPartida(); });
function arrResumo() {
  const modo = { facil: 'Robô fácil', esperto: 'Robô esperto', amiga: 'Amiga' }[ajustesArr.arrModo];
  $('arr-resumo').textContent = `⚙️ ${modo} · ${ARR_CENARIOS[ajustesArr.arrCenario]?.nome ?? 'Cenário surpresa'}`;
}
window.addEventListener('resize', () => { if (jogoAberto === 'arremesso') arrAnimar(); });

function arrParar() {
  clearTimeout(arrEspera);
  cancelAnimationFrame(arrQuadro);
  arrQuadro = 0;
  arrArrasto = null;
  arr = null;
}

JOGOS.arremesso = {
  nome: 'Arremesso', icone: '🥚',
  ajuda: [
    'Arraste para trás (dedo ou mouse), como um estilingue, e solte. Ou escolha ângulo e força e toque em “Lançar”.',
    'Acerte o outro lado. Na cabeça suja mais!',
    '🥚 Ovo: o vento leva muito. 🍊 Laranja: o vento leva menos. 🥧 Torta (3): respinga longe. 🎂 Bolo (2): suja mais.',
    'Olhe o vento 💨 antes de jogar: ele muda a cada vez.',
    'Quem ficar 100% sujo perde o round. Vence quem ganhar 2 rounds.',
    '“Ver adversário” leva a câmera até o outro lado.',
  ],
  iniciar() {
    arrResumo();
    $('arr-ajustes').replaceChildren(
      escolha(ajustesArr, 'Jogar contra', 'arrModo', [['facil', 'Robô fácil'], ['esperto', 'Robô esperto'], ['amiga', 'Amiga']]),
      escolha(ajustesArr, 'Cenário', 'arrCenario', [['surpresa', 'Surpresa'], ...Object.entries(ARR_CENARIOS).map(([id, c]) => [id, c.nome])]),
    );
    arrNovaPartida();
  },
  parar: arrParar,
};
