'use strict';
/* Menu do computador. Cada jogo se registra em JOGOS: { nome, icone, ajuda[], iniciar(), parar() } */
const JOGOS = {};
let jogoAberto = null;

const embaralhar = lista => {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Grupo de opções que guarda o valor escolhido no objeto "ajustes"
function escolha(ajustes, titulo, nome, itens) {
  const bloco = grupo(titulo, 'grade', itens.map(([v, r]) => radio(nome, v, ajustes[nome] === v, el('span', { textContent: r }))));
  bloco.addEventListener('change', e => { ajustes[nome] = e.target.value; });
  return bloco;
}

function abrirJogo(id) {
  JOGOS[jogoAberto]?.parar?.();
  jogoAberto = id;
  $('menu-jogos').classList.toggle('hidden', Boolean(id));
  $('barra-jogo').classList.toggle('hidden', !id);
  for (const chave in JOGOS) $(`jogo-${chave}`).classList.toggle('hidden', chave !== id);
  if (id) { $('nome-jogo').textContent = JOGOS[id].nome; JOGOS[id].iniciar?.(); }
}

function montarMenu() {
  $('menu-jogos').replaceChildren(...Object.entries(JOGOS).map(([id, jogo]) => {
    const botao = el('button', { type: 'button', textContent: `${jogo.icone} ${jogo.nome}` });
    botao.dataset.jogo = id;
    return botao;
  }));
}
$('menu-jogos').addEventListener('click', e => { const id = e.target.closest('button')?.dataset.jogo; if (id) abrirJogo(id); });
$('sair-jogo').addEventListener('click', () => abrirJogo(null));
$('como-jogar').addEventListener('click', () => {
  const jogo = JOGOS[jogoAberto];
  $('ajuda-titulo').textContent = `Como jogar: ${jogo.nome}`;
  $('ajuda-texto').replaceChildren(...jogo.ajuda.map(t => el('li', { textContent: t })));
  $('ajuda').showModal();
});
