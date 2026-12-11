'use strict';
/* Duelo de arremesso (passo 1: quintal, cerca e ovo; contra robô ou amiga).
   FÍSICA em funções puras com passo fixo: o mesmo ângulo e força dão sempre o mesmo voo (base para o online). */

/* ---------- 1. Regras (mude aqui os números do jogo) ---------- */
const ARR = {
  alto: 270, chao: 230,          // tamanho do mundo (a largura muda a cada round)
  gravidade: 300, impulso: 5.4,  // velocidade inicial = força x impulso
  passo: 1 / 60,
  margem: 80, distMin: 480, distMax: 760,
  porMetro: 20,
  sujeira: { cabeca: 50, corpo: 34, respingo: 15 },
  roundsParaVencer: 2,
};
const arrSorteio = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const arrLimite = (v, min, max) => Math.min(max, Math.max(min, v));

function arrNovoMundo() {
  const dist = arrSorteio(ARR.distMin, ARR.distMax);
  const alturaCerca = arrSorteio(40, 85);
  return {
    largura: dist + ARR.margem * 2,
    xs: [ARR.margem, ARR.margem + dist],
    cerca: { x: ARR.margem + dist / 2 - 7, y: ARR.chao - alturaCerca, l: 14, a: alturaCerca },
  };
}

function arrLancamento(mundo, quem, angulo, forca) {
  const lado = quem === 0 ? 1 : -1, rad = angulo * Math.PI / 180, v = forca * ARR.impulso;
  return { x: mundo.xs[quem] + lado * 18, y: ARR.chao - 46, vx: Math.cos(rad) * v * lado, vy: -Math.sin(rad) * v };
}

// Avança um passo. Devolve { ovo, bateu }, onde bateu = null | 'cabeca' | 'corpo' | 'cerca' | 'chao' | 'fora'
function arrPasso(mundo, quem, ovo) {
  const n = { x: ovo.x + ovo.vx * ARR.passo, y: ovo.y + ovo.vy * ARR.passo, vx: ovo.vx, vy: ovo.vy + ARR.gravidade * ARR.passo };
  const alvo = mundo.xs[1 - quem], c = mundo.cerca;
  let bateu = null;
  if (Math.abs(n.x - alvo) <= 16 && n.y >= ARR.chao - 58 && n.y <= ARR.chao) bateu = n.y < ARR.chao - 30 ? 'cabeca' : 'corpo';
  else if (n.x >= c.x && n.x <= c.x + c.l && n.y >= c.y) bateu = 'cerca';
  else if (n.y >= ARR.chao) bateu = 'chao';
  else if (n.x < -100 || n.x > mundo.largura + 100) bateu = 'fora';
  return { ovo: n, bateu };
}

// Voo inteiro de uma vez (usado pelo robô)
function arrSimular(mundo, quem, angulo, forca) {
  let ovo = arrLancamento(mundo, quem, angulo, forca), bateu = null;
  for (let i = 0; i < 1200 && !bateu; i++) ({ ovo, bateu } = arrPasso(mundo, quem, ovo));
  return { ovo, bateu };
}

function arrDano(mundo, quem, ovo, bateu) {
  if (bateu === 'cabeca' || bateu === 'corpo') return ARR.sujeira[bateu];
  return bateu === 'chao' && Math.abs(ovo.x - mundo.xs[1 - quem]) <= 40 ? ARR.sujeira.respingo : 0;
}

/* ---------- 2. Robô: acha a melhor força e depois "treme a mão"; melhora a cada arremesso ---------- */
function arrMiraDoRobo(mundo, quem, nivel, tentativas) {
  const alvo = mundo.xs[1 - quem];
  const angulo = arrSorteio(42, 55);
  let melhor = { forca: 70, erro: Infinity };
  for (let forca = 30; forca <= 100; forca++) {
    const { ovo, bateu } = arrSimular(mundo, quem, angulo, forca);
    const erro = bateu === 'cabeca' || bateu === 'corpo' ? 0 : Math.abs(ovo.x - alvo);
    if (erro < melhor.erro) melhor = { forca, erro };
  }
  const tremor = Math.max(1, (nivel === 'esperto' ? 5 : 10) - tentativas);
  return { angulo, forca: arrLimite(melhor.forca + arrSorteio(-tremor, tremor), 10, 100) };
}

/* ---------- 3. Tela ---------- */
const CHAVE_ARR = 'arremesso.v1';
const ajustesArr = { arrModo: 'facil' };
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
  arr = { rounds: [0, 0], vez: 0, bonecos: arrBonecos() };
  arrNovoRound(0);
}

function arrNovoRound(comeca) {
  Object.assign(arr, { mundo: arrNovoMundo(), sujeira: [0, 0], tiros: [0, 0], vez: comeca, manchas: [], ovo: null });
  arr.cam = { x: 0, y: 0 };
  arrNovoTurno(`Round ${arr.rounds[0] + arr.rounds[1] + 1}. Distância: ${arrMetros()} m. `);
}

function arrNovoTurno(prefixo = '') {
  Object.assign(arr, { fase: 'mirando', ovo: null, espiando: false });
  $('arr-vez').textContent = `${prefixo}Vez: ${arrNome(arr.vez)}`;
  arrDesenharPlacar();
  arrAnimar();
  if (arrHumano()) return;
  arrEspera = setTimeout(() => {
    const mira = arrMiraDoRobo(arr.mundo, arr.vez, ajustesArr.arrModo, arr.tiros[arr.vez]);
    $('arr-angulo').value = mira.angulo;
    $('arr-forca').value = mira.forca;
    arrLancar();
  }, 1200);
}

function arrLancar() {
  if (!arr || arr.fase !== 'mirando') return;
  clearTimeout(arrEspera);
  arr.ovo = arrLancamento(arr.mundo, arr.vez, Number($('arr-angulo').value), Number($('arr-forca').value));
  Object.assign(arr, { fase: 'voando', espiando: false, antes: performance.now(), sobra: 0 });
  arr.tiros[arr.vez]++;
  $('arr-vez').textContent = `${arrNome(arr.vez)}: lá vai o ovo…`;
  arrDesenharPlacar();
  arrAnimar();
}

function arrImpacto(bateu) {
  const quem = arr.vez, alvo = 1 - quem, dano = arrDano(arr.mundo, quem, arr.ovo, bateu);
  if (bateu !== 'fora') arr.manchas.push({ x: arr.ovo.x, y: Math.min(arr.ovo.y, ARR.chao) });
  arr.sujeira[alvo] = Math.min(100, arr.sujeira[alvo] + dano);
  arr.fase = 'pausa';
  const frase = { cabeca: 'Na cabeça! 🍳', corpo: 'Acertou! 🍳', cerca: 'Bateu na cerca!', fora: 'Foi longe demais!',
    chao: dano ? 'Respingou! 💦' : (arr.ovo.x - arr.mundo.xs[alvo]) * (quem ? -1 : 1) < 0 ? 'Caiu antes.' : 'Passou do alvo.' }[bateu];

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
  $('arr-espiar').setAttribute('aria-pressed', String(arr.espiando));
  arrMostrarMira();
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
      const { ovo, bateu } = arrPasso(arr.mundo, arr.vez, arr.ovo);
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
  g.fillStyle = '#bfe3fa';
  g.fillRect(0, 0, larg, alt);
  g.setTransform(dpr * escala, 0, 0, dpr * escala, -arr.cam.x * dpr * escala, -arr.cam.y * dpr * escala);
  g.imageSmoothingEnabled = false;

  g.fillStyle = '#ffffff';
  for (let x = 40; x < mundo.largura; x += 230) { g.beginPath(); g.ellipse(x, 45 + x % 60, 38, 12, 0, 0, 7); g.ellipse(x + 22, 38 + x % 60, 24, 13, 0, 0, 7); g.fill(); }
  g.fillStyle = '#69b34c'; g.fillRect(-300, ARR.chao, mundo.largura + 600, 10);
  g.fillStyle = '#9b6b43'; g.fillRect(-300, ARR.chao + 10, mundo.largura + 600, ARR.alto);

  const c = mundo.cerca;
  g.fillStyle = '#b5814f'; g.fillRect(c.x, c.y, c.l, c.a);
  g.fillStyle = '#7d5530'; g.fillRect(c.x - 3, c.y + 8, c.l + 6, 5); g.fillRect(c.x - 3, ARR.chao - 16, c.l + 6, 5);

  mundo.xs.forEach((x, i) => {
    g.drawImage(arr.bonecos[i], x - 32, ARR.chao - 62, 64, 64);
    g.fillStyle = '#ffd23f';                                   // gema grudada: quanto mais sujo, mais manchas
    [[-6, -40], [7, -24], [-3, -14], [4, -48], [-9, -26], [9, -36]].slice(0, Math.ceil(arr.sujeira[i] / 17))
      .forEach(([dx, dy]) => { g.beginPath(); g.ellipse(x + dx, ARR.chao + dy, 5, 4, 0, 0, 7); g.fill(); });
  });
  for (const m of arr.manchas) {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(m.x, m.y, 12, 4, 0, 0, 7); g.fill();
    g.fillStyle = '#ffb300'; g.beginPath(); g.ellipse(m.x, m.y, 4, 3, 0, 0, 7); g.fill();
  }

  // começo da trajetória: ajuda a mirar sem entregar onde vai cair
  if (arr.fase === 'mirando' && arrHumano()) {
    let ovo = arrLancamento(mundo, arr.vez, Number($('arr-angulo').value), Number($('arr-forca').value));
    g.fillStyle = '#2d2340';
    for (let i = 1; i <= 24; i++) { ({ ovo } = arrPasso(mundo, arr.vez, ovo)); if (i % 4 === 0) { g.beginPath(); g.arc(ovo.x, ovo.y, 2, 0, 7); g.fill(); } }
  }
  const ovo = arr.fase === 'voando' ? arr.ovo : arr.fase === 'mirando' ? arrLancamento(mundo, arr.vez, 45, 50) : null;
  if (ovo) { g.fillStyle = '#fff8ee'; g.strokeStyle = '#2d2340'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(ovo.x, ovo.y, 6, 8, 0, 0, 7); g.fill(); g.stroke(); }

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
  return Math.abs(alvoX - arr.cam.x) > .5 || Math.abs(alvoY - arr.cam.y) > .5;
}

/* ---------- 5. Eventos ---------- */
// Estilingue: arraste para trás (em qualquer lugar da tela do jogo) e solte
$('arr-tela').addEventListener('pointerdown', e => {
  if (!arr || arr.fase !== 'mirando' || !arrHumano()) return;
  arrArrasto = { x: e.clientX, y: e.clientY, valeu: false };
  e.currentTarget.setPointerCapture(e.pointerId);
});
$('arr-tela').addEventListener('pointermove', e => {
  if (!arrArrasto || arr?.fase !== 'mirando') return;
  const dx = (arrArrasto.x - e.clientX) * (arr.vez ? -1 : 1), dy = e.clientY - arrArrasto.y;
  const puxada = Math.hypot(dx, dy);
  arrArrasto.valeu = puxada > 20 && dx > 0;
  if (!arrArrasto.valeu) return;
  $('arr-angulo').value = arrLimite(Math.round(Math.atan2(dy, dx) * 180 / Math.PI), 5, 85);
  $('arr-forca').value = arrLimite(Math.round(puxada / 1.6), 10, 100);
  arrMostrarMira();
  arrAnimar();
});
$('arr-tela').addEventListener('pointerup', () => { const valeu = arrArrasto?.valeu; arrArrasto = null; if (valeu) arrLancar(); });
$('arr-tela').addEventListener('pointercancel', () => { arrArrasto = null; });
for (const id of ['arr-angulo', 'arr-forca']) $(id).addEventListener('input', () => { arrMostrarMira(); arrAnimar(); });
$('arr-lancar').addEventListener('click', arrLancar);
$('arr-espiar').addEventListener('click', () => { arr.espiando = !arr.espiando; $('arr-espiar').setAttribute('aria-pressed', String(arr.espiando)); arrAnimar(); });
$('arr-outra').addEventListener('click', arrNovaPartida);
$('arr-ajustes').addEventListener('change', arrNovaPartida);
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
    'Arraste o dedo para trás, como um estilingue, e solte. Ou escolha ângulo e força e toque em “Lançar”.',
    'Passe por cima da cerca e acerte o outro lado. Na cabeça suja mais!',
    'Quem ficar 100% sujo perde o round. Vence quem ganhar 2 rounds.',
    '“Ver adversário” leva a câmera até o outro lado.',
  ],
  iniciar() {
    $('arr-ajustes').replaceChildren(escolha(ajustesArr, 'Jogar contra', 'arrModo', [['facil', 'Robô fácil'], ['esperto', 'Robô esperto'], ['amiga', 'Amiga']]));
    arrNovaPartida();
  },
  parar: arrParar,
};
