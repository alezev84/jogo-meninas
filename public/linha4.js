'use strict';
/* 4 em linha. Tabuleiro = vetor de 42 casas (0 vazia, 1 ou 2). Regras em funções puras + modo online via Durable Object. */

const COLS4 = 7, LINS4 = 6;

function casaLivre(tab, col) {
  for (let l = LINS4 - 1; l >= 0; l--) if (!tab[l * COLS4 + col]) return l * COLS4 + col;
  return -1;
}
function soltar(tab, col, quem) {
  const i = casaLivre(tab, col);
  return i < 0 ? null : tab.map((v, j) => j === i ? quem : v);
}
function quatro(tab) {
  for (let l = 0; l < LINS4; l++) for (let c = 0; c < COLS4; c++) {
    const quem = tab[l * COLS4 + c];
    if (!quem) continue;
    for (const [dl, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      const casas = [0,1,2,3].map(k => [l + dl * k, c + dc * k]);
      if (casas.every(([y, x]) => y < LINS4 && x >= 0 && x < COLS4 && tab[y * COLS4 + x] === quem)) return casas.map(([y, x]) => y * COLS4 + x);
    }
  }
  return null;
}

function jogadaDoComputador(tab, nivel) {
  const livres = [...Array(COLS4).keys()].filter(c => casaLivre(tab, c) >= 0);
  const ganha = (t, quem) => livres.find(c => { const n = soltar(t, c, quem); return n && quatro(n); });
  const vitoria = ganha(tab, 2);
  if (vitoria !== undefined) return vitoria;
  if (nivel === 'esperto') {
    const bloqueio = ganha(tab, 1);
    if (bloqueio !== undefined) return bloqueio;
    const seguras = livres.filter(c => ganha(soltar(tab, c, 2), 1) === undefined);
    const peso = c => Math.abs(3 - c) + Math.random() * 1.5;
    return (seguras.length ? seguras : livres).map(c => [peso(c), c]).sort((a, b) => a[0] - b[0])[0][1];
  }
  return livres[Math.floor(Math.random() * livres.length)];
}

const ajustes4 = { ligaModo: 'facil' };
let liga = null, espera4 = null;
let online4 = { ativo: false, codigo: '', jogador: null, conectados: [], status: '' };

const ehOnline = () => ajustes4.ligaModo === 'online';
const nome4 = quem => {
  if (ehOnline()) {
    if (online4.jogador === quem) return `Você (${quem === 1 ? '🟣' : '🟠'})`;
    return quem === 1 ? '🟣 Jogador 1' : '🟠 Jogador 2';
  }
  return quem === 1 ? '🟣 Jogador 1' : ajustes4.ligaModo === 'dois' ? '🟠 Jogador 2' : '🟠 Computador';
};

function limparOnline4(manterModo = false) {
  RedeJogos.desconectar();
  online4 = {
    ativo: false,
    codigo: '',
    jogador: null,
    conectados: [],
    status: manterModo ? 'Crie uma sala ou digite o código de 4 letras.' : '',
  };
}

function garantirCaixaOnline4() {
  let caixa = $('liga-online-box');
  if (caixa) return caixa;
  caixa = el('div', { id: 'liga-online-box', className: 'pilha' },
    el('p', { id: 'liga-online-status', role: 'status', textContent: 'Crie uma sala ou digite o código de 4 letras.' }),
    el('div', { className: 'direcoes dois' },
      el('button', { type: 'button', id: 'liga-criar-sala', textContent: '✨ Criar sala' }),
      el('button', { type: 'button', id: 'liga-sair-sala', className: 'hidden', textContent: '🚪 Sair da sala' }),
    ),
    el('div', { id: 'liga-entrar-linha', className: 'direcoes dois' },
      el('input', {
        id: 'liga-codigo-input',
        type: 'text',
        maxLength: 4,
        placeholder: 'CÓDIGO',
        ariaLabel: 'Código da sala, 4 letras ou números',
        autocomplete: 'off',
        style: 'text-transform:uppercase;text-align:center;font:600 1rem Fredoka,system-ui,sans-serif;min-height:var(--toque);border:2px solid var(--borda);border-radius:var(--raio);background:var(--cartao);color:var(--texto)',
      }),
      el('button', { type: 'button', id: 'liga-entrar-sala', textContent: '🔗 Entrar' }),
    ),
  );
  $('liga-ajustes').after(caixa);
  return caixa;
}

function atualizarCaixaOnline4() {
  const caixa = garantirCaixaOnline4();
  caixa.classList.toggle('hidden', !ehOnline());
  if (!ehOnline()) return;

  $('liga-online-status').textContent = online4.ativo
    ? `Sala ${online4.codigo} · Você é ${online4.jogador === 0 ? '👀 Espectador' : `Jogador ${online4.jogador}`} · Conectados: ${online4.conectados.length}/2`
    : (online4.status || 'Crie uma sala ou digite o código de 4 letras.');

  $('liga-criar-sala').classList.toggle('hidden', online4.ativo);
  $('liga-entrar-linha').classList.toggle('hidden', online4.ativo);
  $('liga-sair-sala').classList.toggle('hidden', !online4.ativo);
}

async function entrarSala4(codigo) {
  const limpo = String(codigo || '').trim().toUpperCase();
  if (!limpo) { avisar('Digite o código da sala.'); return; }
  online4.status = `Conectando na sala ${limpo}…`;
  atualizarCaixaOnline4();

  try {
    await RedeJogos.conectar(limpo, {
      onMensagem(msg) {
        if (msg.tipo === 'boas_vindas' || msg.tipo === 'estado') {
          const e = msg.estado;
          liga = {
            tab: Array.isArray(e?.tab) ? e.tab : Array(COLS4 * LINS4).fill(0),
            vez: e?.vez ?? 1,
            fim: Boolean(e?.fim),
            vencedoras: Array.isArray(e?.vencedoras) ? e.vencedoras : [],
          };
          if (msg.tipo === 'boas_vindas') online4.jogador = msg.jogador;
          online4.ativo = true;
          online4.codigo = limpo;
          online4.conectados = msg.jogadoresConectados || [];
          desenhar4();
          atualizarCaixaOnline4();
        } else if (msg.tipo === 'erro') {
          avisar(msg.mensagem || 'Ação não permitida.');
        }
      },
      onFechar() {
        if (ehOnline() && online4.ativo) {
          online4.ativo = false;
          online4.status = `Desconectado da sala ${limpo}.`;
          desenhar4();
          atualizarCaixaOnline4();
        }
      },
      onErro() {
        avisar('Não deu para conectar na sala.');
      },
    });
    avisar(`Na sala ${limpo}!`);
  } catch (err) {
    console.error(err);
    online4.ativo = false;
    online4.status = err.aviso ?? 'Não foi possível entrar na sala.';
    atualizarCaixaOnline4();
    avisar(err.aviso ?? 'Não foi possível entrar na sala.');
  }
}

function novaLiga() {
  clearTimeout(espera4);
  if (ehOnline()) {
    if (online4.ativo) {
      RedeJogos.enviar({ tipo: 'reiniciar' });
    } else {
      liga = { tab: Array(COLS4 * LINS4).fill(0), vez: 1, fim: false, vencedoras: [] };
      desenhar4();
    }
    atualizarCaixaOnline4();
    return;
  }
  limparOnline4(false);
  liga = { tab: Array(COLS4 * LINS4).fill(0), vez: 1, fim: false, vencedoras: [] };
  atualizarCaixaOnline4();
  desenhar4();
}

function desenhar4() {
  const vencedoras = liga.vencedoras?.length ? liga.vencedoras : (quatro(liga.tab) ?? []);
  const bloqueadoPorSala = ehOnline() && (!online4.ativo || online4.conectados.length < 2 || liga.vez !== online4.jogador || online4.jogador === 0);

  [...$('liga-mesa').children].forEach((coluna, c) => {
    const nomes = [];
    [...coluna.children].forEach((furo, l) => {
      const i = l * COLS4 + c, v = liga.tab[i];
      furo.dataset.v = v;
      furo.classList.toggle('venceu', vencedoras.includes(i));
      if (v) nomes.push(v === 1 ? 'roxa' : 'laranja');
    });
    coluna.ariaLabel = `Coluna ${c + 1}: ${nomes.length ? nomes.reverse().join(', ') : 'vazia'}`;
    coluna.disabled = liga.fim || casaLivre(liga.tab, c) < 0 || bloqueadoPorSala || (!ehOnline() && ajustes4.ligaModo !== 'dois' && liga.vez === 2);
  });

  if (ehOnline()) {
    if (!online4.ativo) {
      $('liga-vez').textContent = 'Modo online: crie uma sala ou entre com o código.';
      return;
    }
    if (online4.conectados.length < 2) {
      $('liga-vez').textContent = `Esperando a outra pessoa entrar na sala ${online4.codigo}…`;
      return;
    }
  }

  $('liga-vez').textContent = vencedoras.length ? `${nome4(liga.tab[vencedoras[0]])} venceu! 🏆`
    : liga.fim ? 'Empate! 🤝' : `Vez: ${nome4(liga.vez)}`;
}

function jogar4(col) {
  if (liga.fim) return;
  if (ehOnline()) {
    if (!online4.ativo || online4.conectados.length < 2) return;
    if (online4.jogador === 0 || liga.vez !== online4.jogador) return;
    RedeJogos.enviar({ tipo: 'jogar', col });
    return;
  }
  const tab = soltar(liga.tab, col, liga.vez);
  if (!tab) return;
  liga = { tab, vez: 3 - liga.vez, fim: Boolean(quatro(tab)) || tab.every(Boolean), vencedoras: quatro(tab) ?? [] };
  desenhar4();
  if (!liga.fim && liga.vez === 2 && ajustes4.ligaModo !== 'dois') {
    espera4 = setTimeout(() => jogar4(jogadaDoComputador(liga.tab, ajustes4.ligaModo)), 600);
  }
}

$('liga-mesa').replaceChildren(...Array.from({ length: COLS4 }, (_, c) => {
  const coluna = el('button', { type: 'button', className: 'coluna' }, ...Array.from({ length: LINS4 }, () => el('span', { className: 'furo' })));
  coluna.dataset.col = c;
  return coluna;
}));
$('liga-mesa').addEventListener('click', e => { const c = e.target.closest('button')?.dataset.col; if (c !== undefined) jogar4(Number(c)); });
$('liga-ajustes').addEventListener('change', e => {
  ajustes4.ligaModo = e.target.value;
  if (!ehOnline()) limparOnline4(false);
  else if (!online4.ativo) online4.status = 'Crie uma sala ou digite o código de 4 letras.';
  novaLiga();
});
$('liga-outra').addEventListener('click', novaLiga);

document.addEventListener('click', async e => {
  if (e.target.id === 'liga-criar-sala') {
    try {
      online4.status = 'Criando sala…';
      atualizarCaixaOnline4();
      const { codigo } = await RedeJogos.criarSala({ jogo: 'linha4', maxJogadores: 2 });
      await entrarSala4(codigo);
    } catch (err) {
      console.error(err);
      online4.status = 'Não deu para criar a sala.';
      atualizarCaixaOnline4();
      avisar('Não deu para criar a sala.');
    }
  } else if (e.target.id === 'liga-entrar-sala') {
    await entrarSala4($('liga-codigo-input')?.value);
  } else if (e.target.id === 'liga-sair-sala') {
    limparOnline4(true);
    liga = { tab: Array(COLS4 * LINS4).fill(0), vez: 1, fim: false, vencedoras: [] };
    atualizarCaixaOnline4();
    desenhar4();
    avisar('Você saiu da sala.');
  }
});

JOGOS.linha4 = {
  nome: '4 em linha', icone: '🔴',
  ajuda: ['Toque numa coluna para soltar a sua ficha. Ela cai até o fundo.', 'Cada um joga uma vez.', 'Vence quem alinhar 4 fichas: deitadas, em pé ou na diagonal.', 'No modo Online (sala), crie uma sala e passe o código de 4 letras para a outra pessoa.'],
  iniciar() {
    $('liga-ajustes').replaceChildren(
      escolha(ajustes4, 'Jogar contra', 'ligaModo', [['facil','Fácil'],['esperto','Esperto'],['dois','Amiga'],['online','Online (sala)']])
    );
    garantirCaixaOnline4();
    novaLiga();
  },
  parar() {
    clearTimeout(espera4);
    if (online4.ativo) limparOnline4(true);
  },
};
