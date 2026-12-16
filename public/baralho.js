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
const MAX_COSTAS = 10;   // costas de carta desenhadas por adversário (acima disso aparece "+N")

// Adversários: nome, leque de costas de carta e contagem (texto continua lá para leitor de tela)
function desenharRivais(lista, maos, eu, ativo, nome) {
  const rivais = maos.map((m, i) => ({ m, i })).filter(x => x.i !== eu);
  const ids = rivais.map(x => x.i).join();
  if (lista.dataset.ids !== ids) { lista.replaceChildren(); lista.dataset.ids = ids; }
  for (const { m, i } of rivais) {
    let li = lista.querySelector(`[data-i="${i}"]`);
    const novo = !li;
    if (novo) {
      li = el('li', {}, el('strong'), el('span', { className: 'leque', ariaHidden: 'true' }), el('span'));
      li.dataset.i = i;
      lista.append(li);
    }
    li.className = ativo === i ? 'ativo' : '';
    li.querySelector('strong').textContent = nome(i);
    li.lastElementChild.textContent = `${m.length} carta${m.length === 1 ? '' : 's'}`;
    ajustarLeque(li.querySelector('.leque'), m.length, !novo);
  }
}

// Só some ou aparece carta (sem voar): poucas de cada vez entram/saem com fade; mudanças grandes (distribuição) são diretas
function ajustarLeque(leque, total, animar) {
  const alvo = Math.min(total, MAX_COSTAS);
  const atuais = [...leque.querySelectorAll('.costas:not(.sai)')];
  const suave = animar && Math.abs(alvo - atuais.length) <= 3;
  for (let k = atuais.length; k < alvo; k++) leque.append(el('span', { className: `costas${suave ? ' entra' : ''}` }));
  for (let k = atuais.length - 1; k >= alvo; k--) {
    if (suave) { atuais[k].classList.add('sai'); setTimeout(() => atuais[k].remove(), 220); } else atuais[k].remove();
  }
  if (total > MAX_COSTAS) leque.dataset.mais = `+${total - MAX_COSTAS}`; else delete leque.dataset.mais;
}

// Chame depois de redesenhar uma mão/pilha: as cartas que acabaram de chegar aparecem com fade (as que saíram simplesmente somem)
function entradaSuave(caixa) {
  const antes = caixa._cartas, agora = new Map(), novas = [];
  const sobra = new Map(antes ?? []);
  for (const no of caixa.querySelectorAll('.naipe-carta')) {
    const chave = no.getAttribute('aria-label');
    agora.set(chave, (agora.get(chave) ?? 0) + 1);
    if (sobra.get(chave) > 0) sobra.set(chave, sobra.get(chave) - 1); else novas.push(no);
  }
  caixa._cartas = agora;
  if (antes && novas.length && novas.length <= 3) novas.forEach(no => no.classList.add('entra'));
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
