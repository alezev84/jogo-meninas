'use strict';
/* Personagens do esconde-esconde: o seu avatar (pele, cabelo, olhos…) com uma roupa e uma cor "do jogo".
   4 roupas × 8 cores; na sala online cada pessoa fica com uma cor só (assim todo mundo se distingue).
   Para trocar as roupas ou cores, mexa só em PERSO_ROUPAS e PERSO_CORES (a sala só guarda os números).
   Os desenhos usam desenharAvatar (avatar.js) e ficam guardados em memória: cada look é desenhado uma vez. */

const PERSO_ROUPAS = [
  { nome: 'Vestido', roupa: 'vestido' },
  { nome: 'Vestido de poá', roupa: 'poa' },
  { nome: 'Macacão', roupa: 'jardineira' },
  { nome: 'Macacão esportivo', roupa: 'agasalho' },
];
// [nome, posição em CORES.tecido (avatar.js), cor do aro no chão]
const PERSO_CORES = [['Vermelho', 5, '#d94545'], ['Rosa', 0, '#e8578b'], ['Roxo', 1, '#7b5bd6'], ['Lilás', 12, '#c9a7f0'],
  ['Azul', 2, '#3d8bd4'], ['Verde', 3, '#35a67a'], ['Amarelo', 6, '#f2c72e'], ['Laranja', 4, '#f0a030']];
const PERSO_CHAVES = ['pele', 'olhos', 'formato', 'oculos', 'corOculos', 'cabelo', 'corCabelo', 'calcado', 'corCalcado', 'acessorio', 'corAcessorio'];

const PERSO = (() => {
  const cache = new Map();
  const meuLook = () => carregar().atual;   // avatar salvo neste aparelho (já validado)
  const identidade = look => Object.fromEntries(PERSO_CHAVES.map(k => [k, look[k]]));   // o que vai para a sala (sem a roupa)
  const vestir = (base, r, c) => validar({ ...base, roupa: PERSO_ROUPAS[r]?.roupa ?? 'vestido', corRoupa: PERSO_CORES[c]?.[1] ?? 0 });
  const hex = c => PERSO_CORES[c]?.[2] ?? '#888888';

  function sprite(look) {   // desenha uma vez por look
    const chave = JSON.stringify(look);
    let tela = cache.get(chave);
    if (!tela) { tela = novaTela(); desenharAvatar(tela, look); cache.set(chave, tela); }
    return tela;
  }
  // personagem a partir do que a sala guarda: { look (identidade), r (roupa), c (cor) }
  const doRegistro = reg => (reg ? sprite(vestir(validar(reg.look ?? {}), reg.r, reg.c)) : null);

  // Robôs: aparência sorteada de forma fixa pela "semente", na cor c
  function aleatorio(semente, c, r = semente % PERSO_ROUPAS.length) {
    const pick = (n, k) => (Math.imul(semente + 1, 2654435761 + k * 40503) >>> 7) % n;
    const base = { ...validar({}), pele: pick(CORES.pele.length, 1), olhos: pick(CORES.olhos.length, 2), cabelo: Object.keys(PECAS.cabelo)[pick(Object.keys(PECAS.cabelo).length, 3)], corCabelo: pick(CORES.cabelo.length, 4), calcado: Object.keys(PECAS.calcado)[pick(3, 5)] };
    return sprite(vestir(base, r, c));
  }

  const anterior = new WeakMap();
  /* Desenha o personagem. (x, y) é o centro do corpo, como no desenho antigo; os pés ficam em y + 0.18·tam.
     aro: cor da pessoa no chão. ang: direção (vista de cima) ou null. */
  function desenhar(c, img, { x, y, tam = 1, alfa = 1, aro = '#888', procurador = false, ang = null, g = null, cinza = false }) {
    const pes = y + 0.18 * tam, S = 1.05 * tam;
    let balanco = 0;
    if (g) {   // balanço leve quando anda
      const a = anterior.get(g), anda = a && Math.hypot(g.x - a.x, g.y - a.y) > 0.004;
      anterior.set(g, { x: g.x, y: g.y });
      if (anda) balanco = Math.abs(Math.sin(performance.now() / 85)) * 0.07 * tam;
    }
    c.save(); c.globalAlpha = alfa;
    c.fillStyle = '#0003'; c.beginPath(); c.ellipse(x, pes, 0.36 * tam, 0.15 * tam, 0, 0, 7); c.fill();
    c.strokeStyle = aro; c.lineWidth = 0.08 * tam; c.beginPath(); c.ellipse(x, pes, 0.36 * tam, 0.15 * tam, 0, 0, 7); c.stroke();
    if (ang !== null) {   // setinha do aro mostra para onde olha
      const px = x + Math.cos(ang) * 0.36 * tam, py = pes + Math.sin(ang) * 0.15 * tam;
      c.fillStyle = aro; c.beginPath(); c.arc(px, py, 0.07 * tam, 0, 7); c.fill();
    }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    if (cinza && 'filter' in c) c.filter = 'grayscale(1)';
    c.drawImage(img, x - S / 2, pes - S * (59 / 64) - balanco, S, S);
    if ('filter' in c) c.filter = 'none';
    if (procurador) { c.font = `${0.5 * tam}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🔎', x + 0.32 * tam, pes - S * 0.98 - balanco); }
    c.restore();
  }

  /* ---------- Escolha na sala (online) ----------
     Mostra roupas e cores, o botão Pronto e quem já está pronto. A sala é quem decide as cores (uma por pessoa). */
  function painel({ looks = {}, eu, conectados = [], escolher, pronto, aviso = '' }) {
    const usadas = new Map(conectados.filter(p => looks[p.jogador] && p.jogador !== eu).map(p => [looks[p.jogador].c, p.nome]));
    const meu = looks[eu];
    const base = meuLook();
    const rAtual = meu?.r ?? 0, cAtual = meu?.c ?? [...PERSO_CORES.keys()].find(k => !usadas.has(k)) ?? 0;
    const mini = (img, lado = 56) => { const t = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }); t.className = 'perso-mini'; t.style.width = t.style.height = `${lado}px`; t.getContext('2d').drawImage(img, 0, 0); t.setAttribute('aria-hidden', 'true'); return t; };
    const roupas = PERSO_ROUPAS.map((o, r) => {
      const b = el('button', { type: 'button', className: 'perso-op', ariaPressed: String(r === rAtual), disabled: Boolean(meu?.ok), onclick: () => escolher(r, cAtual) }, mini(sprite(vestir(base, r, cAtual))), el('span', { textContent: o.nome }));
      return b;
    });
    const cores = PERSO_CORES.map(([nome, , cor], k) => {
      const ocupada = usadas.has(k);
      return el('button', { type: 'button', className: `perso-cor${ocupada ? ' perso-ocupada' : ''}`, style: `background:${cor}`, ariaLabel: ocupada ? `${nome}, em uso por ${usadas.get(k)}` : nome, ariaPressed: String(k === cAtual), disabled: ocupada || Boolean(meu?.ok), title: ocupada ? `${nome}: ${usadas.get(k)}` : nome, onclick: () => escolher(rAtual, k) });
    });
    const lista = conectados.map(p => {
      const l = looks[p.jogador];
      return el('li', {}, l ? mini(doRegistro(l), 40) : el('span', { className: 'perso-vazio', textContent: '…' }), el('span', { textContent: `${p.jogador === eu ? 'Você' : p.nome} ${l?.ok ? '✅ pronto' : '⏳ escolhendo'}` }));
    });
    return el('div', { className: 'perso-painel' },
      el('h3', { textContent: 'Seu personagem' }),
      el('div', { className: 'perso-linha', role: 'group', ariaLabel: 'Roupa' }, ...roupas),
      el('div', { className: 'perso-linha', role: 'group', ariaLabel: 'Cor (só uma pessoa por cor)' }, ...cores),
      el('button', { type: 'button', className: 'perso-pronto', ariaPressed: String(Boolean(meu?.ok)), textContent: meu?.ok ? '✅ Pronto! (tocar para mudar)' : '👍 Estou pronto', onclick: () => pronto(!meu?.ok) }),
      ...(aviso ? [el('p', { role: 'status', textContent: aviso })] : []),
      el('ul', { className: 'perso-lista' }, ...lista),
    );
  }
  const todosProntos = ({ looks = {}, conectados = [] }) => conectados.length > 0 && conectados.every(p => looks[p.jogador]?.ok);
  const quemFalta = ({ looks = {}, conectados = [] }) => conectados.filter(p => !looks[p.jogador]?.ok).map(p => p.nome);
  // Mensagem de escolha para a sala: roupa r, cor c (a sala confirma ou recusa se a cor já estiver em uso)
  const mensagem = (r, c) => ({ tipo: 'perso', look: identidade(meuLook()), r, c });
  const corLivre = (looks, eu, conectados) => { const u = new Set(conectados.filter(p => p.jogador !== eu && looks[p.jogador]).map(p => looks[p.jogador].c)); return [...PERSO_CORES.keys()].find(k => !u.has(k)) ?? 0; };

  return { sprite, doRegistro, aleatorio, desenhar, painel, todosProntos, quemFalta, mensagem, corLivre, meuLook, hex, vestir };
})();
