'use strict';
/* Modal de fim de jogo (com confete) e avisos importantes.
   - Modal.mostrar({ icone, titulo, texto, festa, botao, aoFechar }): usável por qualquer jogo.
   - Fim de partida automático: observa o texto de resultado de todos os jogos (🏆 🤝 🎉) e abre o modal uma vez por resultado,
     então os jogos não precisam ser alterados um a um. Sem animação se a pessoa pediu "reduzir movimento". */

const Modal = (() => {
  const CORES = ['#6d3fd1', '#f2a900', '#e5484d', '#30a46c', '#0091ff', '#e93d82'];
  const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let aberto = null;

  function confete() {
    const caixa = el('div', { className: 'confetes', ariaHidden: 'true' });
    for (let i = 0; i < 36; i++) {
      const peca = el('span', { className: 'confete' });
      peca.style.cssText = `--x:${Math.random() * 100}%;--cor:${CORES[i % CORES.length]};--giro:${Math.round(360 + Math.random() * 720)}deg;--dur:${(2.2 + Math.random() * 1.8).toFixed(2)}s;--atraso:${(Math.random() * 0.8).toFixed(2)}s`;
      caixa.append(peca);
    }
    return caixa;
  }

  function fechar() { aberto?.close(); }

  function mostrar({ icone = '🎉', titulo, texto = '', extra = [], festa = false, botao = 'Continuar', aoFechar } = {}) {
    fechar();
    const anterior = document.activeElement;
    const ok = el('button', { type: 'button', textContent: botao, onclick: fechar });
    const caixa = el('dialog', { className: 'ajuda fim-modal' },
      ...(festa && !reduzMovimento() ? [confete()] : []),
      el('p', { className: 'modal-icone', ariaHidden: 'true', textContent: icone }),
      el('h2', { id: 'modal-titulo', textContent: titulo }),
      ...(texto ? [el('p', { className: 'modal-texto', textContent: texto })] : []),
      ...extra.map(t => el('p', { className: 'modal-moedas', textContent: t })),
      ok);
    caixa.setAttribute('aria-labelledby', 'modal-titulo');
    caixa.addEventListener('click', e => { if (e.target === caixa) fechar(); });   // toque fora fecha
    caixa.addEventListener('close', () => {
      caixa.remove();
      if (aberto === caixa) aberto = null;
      if (anterior?.isConnected) anterior.focus({ preventScroll: true });
      aoFechar?.();
    });
    document.body.append(caixa);
    aberto = caixa;
    caixa.showModal();
    ok.focus({ preventScroll: true });
  }

  /* ---------- Fim de partida automático ---------- */
  const GATILHO = /🏆|🤝|🎉/u;
  const SELETOR = '[role="status"], h3, [id$="-vez"], [id$="-status"], [id$="-resultado"], [id$="-fim"], #fim';
  const jaMostrado = new WeakMap();   // elemento -> texto que já virou modal

  const limpar = t => t.replace(/[🏆🤝🎉]/gu, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const visivel = e => e.getClientRects().length > 0;

  function classificar(texto) {
    const festivo = /Você|recorde|Jogador \d|Jogadora|🎉/u.test(texto);
    if (/recorde/i.test(texto)) return { icone: '🏆', titulo: 'Novo recorde!', festa: true };
    if (/Empate/.test(texto)) return { icone: '🤝', titulo: 'Empate!', festa: false };
    if (/venceu|bateu/.test(texto)) return festivo ? { icone: '🏆', titulo: 'Vitória!', festa: true } : { icone: '🏁', titulo: 'Fim de jogo', festa: false };
    return { icone: '🎉', titulo: 'Muito bem!', festa: true };
  }

  function examinar(elemento) {
    const texto = elemento.innerText?.trim() ?? '';
    const fimDeJogo = GATILHO.test(texto) || (elemento.id === 'quiz-resultado' && texto);   // o resultado do quiz solo não tem emoji
    if (!fimDeJogo || !visivel(elemento)) return jaMostrado.delete(elemento);
    if (jaMostrado.get(elemento) === texto) return;
    jaMostrado.set(elemento, texto);
    setTimeout(() => {   // dá um instante para ver o tabuleiro final antes do modal
      if (!elemento.isConnected || !visivel(elemento) || elemento.innerText.trim() !== texto) return;
      const cl = classificar(texto), premio = typeof Moedas !== 'undefined' ? Moedas.premiar(cl, texto) : null;   // moedas.js
      mostrar({ ...cl, texto: limpar(texto), extra: premio ? [`+${premio.ganho} 🪙 moedas`, ...premio.linhas] : [] });
    }, 700);
  }

  let pendentes = new Set(), agendado = false;
  function aoMudar(mudancas) {
    for (const m of mudancas) pendentes.add(m.target.nodeType === 3 ? m.target.parentElement : m.target);
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => {
      const lote = pendentes; pendentes = new Set(); agendado = false;
      for (const alvo of lote) {
        if (!alvo?.isConnected || alvo.closest?.('dialog')) continue;   // não reage ao próprio modal nem à ajuda
        const dono = alvo.closest(SELETOR);
        if (dono) examinar(dono);
        alvo.querySelectorAll?.(SELETOR).forEach(examinar);
      }
    });
  }
  const raiz = document.getElementById('tela-jogos');
  if (raiz) new MutationObserver(aoMudar).observe(raiz, { childList: true, characterData: true, subtree: true });

  return { mostrar, fechar };
})();
