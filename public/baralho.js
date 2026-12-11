'use strict';
/* Baralho comum, usado pelos jogos de cartas (mau-mau e, depois, pif).
   Uma carta é um objeto simples { v: '7', n: 'copas' }: fácil de salvar e, no futuro, de enviar online. */

// Desenho da carta. "tag" = 'button' quando dá para tocar; "selo" = lembrete do poder da carta
function cartaEl(carta, { tag = 'span', selo = '' } = {}) {
  const no = el(tag, { className: `naipe-carta${NAIPES[carta.n].vermelho ? ' vermelha' : ''}` },
    el('b', { textContent: carta.v }),
    el('span', { textContent: NAIPES[carta.n].simbolo }),
    el('small', { textContent: selo }));
  if (tag === 'button') no.type = 'button';
  else no.setAttribute('role', 'img');
  no.setAttribute('aria-label', nomeCarta(carta) + (selo ? `, ${selo}` : ''));
  return no;
}

/* ---------- Peças de tela comuns aos jogos de cartas ---------- */
function desenharRivais(lista, maos, eu, ativo, nome) {
  lista.replaceChildren(...maos.map((m, i) => ({ m, i })).filter(x => x.i !== eu).map(({ m, i }) =>
    el('li', { className: ativo === i ? 'ativo' : '' },
      el('strong', { textContent: nome(i) }),
      el('span', { textContent: `🂠 ${m.length} carta${m.length === 1 ? '' : 's'}` }))));
}

function lerPlacar(chave) {
  const p = Dados.ler(chave);
  const num = v => Number.isInteger(v) && v >= 0 ? v : 0;   // dado salvo é sempre validado
  return { vitorias: num(p?.vitorias), derrotas: num(p?.derrotas) };
}
function contarResultado(chave, venceu) {
  const p = lerPlacar(chave);
  Dados.gravar(chave, venceu ? { ...p, vitorias: p.vitorias + 1 } : { ...p, derrotas: p.derrotas + 1 });
}
