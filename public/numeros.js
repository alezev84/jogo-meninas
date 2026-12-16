'use strict';
/* Números em ordem (quebra-cabeça de deslizar). Nível = tamanho da grade; para criar outro, é só acrescentar uma linha em NT_NIVEIS. */

const NT_CHAVE = 'numeros.v1';
const NT_NIVEIS = { 3: { nome: 'Fácil: 3×3 (8 números)', mexidas: 90 }, 4: { nome: 'Difícil: 4×4 (15 números)', mexidas: 220 } };
const ntAjustes = { ntNivel: '3' };
let nt = null; // partida atual

/* ---------- Regras (funções puras) ---------- */
const ntResolvido = casas => casas.every((v, i) => v === (i + 1) % casas.length);   // 1, 2, 3 ... e o vazio (0) por último

// Gerador com semente: a mesma semente dá o mesmo tabuleiro (útil para corrida online depois)
function ntSemente(semente) {
  let a = semente >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Desliza as peças entre o vazio e a peça tocada, se estiverem na mesma linha ou coluna. Devolve null se não der.
function ntMover(casas, n, i) {
  const v = casas.indexOf(0), r = Math.floor(i / n), c = i % n, rv = Math.floor(v / n), cv = v % n;
  if (i === v || (r !== rv && c !== cv)) return null;
  const passo = r === rv ? (c < cv ? -1 : 1) : (r < rv ? -n : n), novas = [...casas];
  for (let p = v; p !== i; p += passo) novas[p] = casas[p + passo];
  novas[i] = 0;
  return novas;
}

// Parte do tabuleiro resolvido e faz jogadas ao acaso: sempre tem solução
function ntEmbaralhar(n, rng = Math.random) {
  const mexidas = NT_NIVEIS[n].mexidas;
  let casas = Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n)), anterior = -1;
  do {
    for (let k = 0; k < mexidas; k++) {
      const v = casas.indexOf(0), vizinhas = [v - n, v + n, v % n ? v - 1 : -1, (v + 1) % n ? v + 1 : -1]
        .filter(i => i >= 0 && i < n * n && i !== anterior);
      const i = vizinhas[Math.floor(rng() * vizinhas.length)];
      anterior = v; casas = ntMover(casas, n, i);
    }
  } while (ntResolvido(casas));
  return casas;
}

/* ---------- Recordes (por perfil) ---------- */
const ntRecordes = () => Dados.ler(NT_CHAVE) ?? {};
const ntTempo = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ---------- Tela ---------- */
function ntNova() {
  clearInterval(nt?.relogio);
  const n = Number(ntAjustes.ntNivel);
  nt = { n, casas: ntEmbaralhar(n), movs: 0, inicio: 0, fim: 0, relogio: null };
  ntMontar();
  ntAtualizar();
}

function ntMontar() {
  const mesa = $('nt-mesa');
  mesa.style.setProperty('--n', nt.n);
  // as peças são criadas uma vez por partida e só mudam de lugar: o foco do teclado não se perde
  mesa.replaceChildren(...Array.from({ length: nt.n * nt.n - 1 }, (_, k) => {
    const b = el('button', { type: 'button', className: 'nt-peca', textContent: k + 1 });
    b.dataset.n = k + 1;
    return b;
  }));
}

function ntAtualizar() {
  const { n, casas } = nt;
  for (const b of $('nt-mesa').children) {
    const num = Number(b.dataset.n), pos = casas.indexOf(num);
    b.style.setProperty('--r', Math.floor(pos / n));
    b.style.setProperty('--c', pos % n);
    b.dataset.certa = String(pos === num - 1);   // verde quando está no lugar certo
    b.ariaLabel = `Número ${num}, linha ${Math.floor(pos / n) + 1}, coluna ${pos % n + 1}`;
    b.dataset.pos = pos;
  }
  $('nt-movs').textContent = nt.movs;
  const rec = ntRecordes()[n];
  $('nt-recorde').textContent = rec ? `${rec.movs} mov. · ${ntTempo(rec.tempo)}` : '—';
  ntRelogio();
}

function ntRelogio() {
  const ms = nt.inicio ? (nt.fim || Date.now()) - nt.inicio : 0;
  $('nt-tempo').textContent = ntTempo(ms);
}

function ntJogar(i) {
  if (!nt || nt.fim) return;
  const novas = ntMover(nt.casas, nt.n, i);
  if (!novas) return;
  if (!nt.inicio) { nt.inicio = Date.now(); nt.relogio = setInterval(ntRelogio, 500); }
  nt.casas = novas; nt.movs++;
  ntAtualizar();
  if (ntResolvido(novas)) ntVenceu();
}

function ntVenceu() {
  clearInterval(nt.relogio);
  nt.fim = Date.now();
  const tempo = nt.fim - nt.inicio, recs = ntRecordes(), anterior = recs[nt.n];
  const melhor = !anterior || nt.movs < anterior.movs || (nt.movs === anterior.movs && tempo < anterior.tempo);
  if (melhor) {
    recs[nt.n] = { movs: nt.movs, tempo };
    if (!Dados.gravar(NT_CHAVE, recs)) avisar('Este navegador não deixou salvar o recorde.');
  }
  ntAtualizar();
  $('nt-status').textContent = `🎉 Resolvido em ${nt.movs} movimentos e ${ntTempo(tempo)}!${melhor ? ' Novo recorde! 🏆' : ''}`;
}

$('nt-mesa').addEventListener('click', e => {
  const b = e.target.closest('.nt-peca');
  if (b) ntJogar(Number(b.dataset.pos));
});

// Setas: a peça ao lado do vazio anda na direção da seta (como empurrar a peça)
const NT_SETAS = { arrowleft: 1, arrowright: -1, arrowup: 'cima', arrowdown: 'baixo' };
document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (jogoAberto !== 'numeros' || !(k in NT_SETAS) || e.ctrlKey || e.metaKey || !nt) return;
  const v = nt.casas.indexOf(0), n = nt.n, c = v % n;
  const alvo = { arrowleft: c < n - 1 ? v + 1 : -1, arrowright: c > 0 ? v - 1 : -1, arrowup: v + n, arrowdown: v - n }[k];
  if (alvo >= 0 && alvo < n * n) { e.preventDefault(); ntJogar(alvo); }
});

$('nt-outra').addEventListener('click', () => { $('nt-status').textContent = ''; ntNova(); });

function ntAjustesTela() {
  const caixa = $('nt-ajustes');
  caixa.replaceChildren(escolha(ntAjustes, 'Nível', 'ntNivel', Object.entries(NT_NIVEIS).map(([id, x]) => [id, x.nome])));
  caixa.onchange = () => { $('nt-status').textContent = ''; ntNova(); };
}

JOGOS.numeros = {
  nome: 'Números em ordem', icone: '🧩',
  ajuda: [
    'Deixe os números em ordem: 1, 2, 3… com o espaço vazio por último.',
    'Toque numa peça na mesma linha ou coluna do espaço vazio para deslizar. Também vale usar as setas do teclado.',
    'Peça verde: já está no lugar certo.',
    'Fácil tem 8 números; Difícil tem 15. Seu melhor resultado fica guardado.',
  ],
  iniciar() { ntAjustesTela(); ntNova(); },
  parar() { clearInterval(nt?.relogio); },
};
