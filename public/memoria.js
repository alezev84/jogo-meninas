'use strict';
/* Jogo da memória: modo local (1 a 4 jogadores) + modo online via SalaDO (até 4 jogadores). */

const CHAVE_MEMORIA = 'memoria.v1';
const CORES_MEM = ['🟣', '🟠', '🟢', '🔵'];

const novaMemoria = (cartas, jogadores = 2) => ({
  cartas: [...cartas],
  viradas: [],
  achadas: [],
  jogadores,
  vez: 0,
  pares: Array.from({ length: jogadores }, () => 0),
  tentativas: 0,
});

function virarCartaEstado(e, i) {
  if (!e || e.viradas.length === 2 || e.viradas.includes(i) || e.achadas.includes(i)) return e;
  const viradas = [...e.viradas, i];
  if (viradas.length < 2) return { ...e, viradas };
  const tentativas = (e.tentativas || 0) + 1;
  if (e.cartas[viradas[0]] !== e.cartas[viradas[1]]) return { ...e, viradas, tentativas };
  const pares = (e.pares || []).map((p, j) => (j === e.vez ? p + 1 : p));
  return { ...e, viradas: [], achadas: [...e.achadas, ...viradas], pares, tentativas };
}

const desvirarEstado = e => ({
  ...e,
  viradas: [],
  vez: ((e.vez || 0) + 1) % Math.max(1, e.jogadores || 2),
});

/* ---------- Figuras: reaproveitam a arte do avatar e do quarto ---------- */
const comRoupa = id => c => desenharAvatar(c, vestir(PADRAO, 'roupa', id));
const cabeca = (tipo, id) => c => {
  const tela = novaTela();
  desenharAvatar(tela, vestir({ ...PADRAO, cabelo: 'chanel' }, tipo, id));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(tela, 8, 0, 48, 48, 0, 0, 64, 64);
};
const movel = (tipo, modelo, cor) => c => {
  const s = sprite({ tipo, modelo, cor }), k = Math.min(64 / s.width, 64 / s.height);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(s, (64 - s.width * k) / 2, (64 - s.height * k) / 2, s.width * k, s.height * k);
};

const TEMAS = {
  moda: {
    nome: 'Moda',
    figuras: () => [
      ...[['camiseta','Camiseta'],['vestido','Vestido'],['jardineira','Jardineira'],['imperio','1810'],['babados','1840'],['baile','1880'],['melindrosa','1920'],['poa','1950'],['sino','1970'],['agasalho','1980']]
        .map(([id, nome]) => [nome, comRoupa(id)]),
      ['Chapelão', cabeca('acessorio','chapeu')],
      ['Chapéu florido', cabeca('acessorio','florido')],
      ['Boina', cabeca('acessorio','boina')],
      ['Pena', cabeca('acessorio','pena')],
      ['Laço', cabeca('acessorio','laco')],
      ['Óculos gatinho', cabeca('oculos','gatinho')],
    ],
  },
  quarto: {
    nome: 'Quarto',
    figuras: () => [
      ['Cama', movel('cama','simples',0)],
      ['Cama de dossel', movel('cama','dossel',1)],
      ['Guarda-roupa', movel('armario','portas',3)],
      ['Armário com espelho', movel('armario','espelho',4)],
      ['Abajur', movel('mesa','abajur',6)],
      ['Gaveteiro', movel('mesa','gaveta',5)],
      ['Poltrona', movel('poltrona','poltrona',2)],
      ['Puff', movel('poltrona','puff',7)],
      ['Folhagem', movel('planta','folhas',4)],
      ['Flor', movel('planta','flor',0)],
      ['Computador', movel('computador','mesa',1)],
      ['Notebook', movel('computador','notebook',5)],
      ['Tapete redondo', movel('tapete','redondo',3)],
      ['Tapete listrado', movel('tapete','listrado',1)],
      ['Gatinho', c => camada(c.getContext('2d', { willReadFrequently: true }), g => {
        for (let y = 8; y < 24; y++) ret(g, '#f0a030', 14, y, (y - 6) * .8, 1, true);
        oval(g, '#f0a030', 32, 34, 22, 19);
        ret(g, '#2f2630', 21, 28, 5, 7, true);
        ret(g, '#e8578b', 29, 39, 6, 3);
        ret(g, '#fff', 12, 40, 10, 1, true);
      })],
      ['Sol', c => camada(c.getContext('2d', { willReadFrequently: true }), g => {
        ret(g, '#f0a030', 29, 4, 6, 56);
        ret(g, '#f0a030', 4, 29, 56, 6);
        oval(g, '#f2c72e', 32, 32, 19, 19);
        ret(g, '#2f2630', 24, 27, 4, 5, true);
        ret(g, '#d94545', 27, 40, 10, 3);
      })],
    ],
  },
};

function mapaTodasFiguras() {
  const mapa = new Map();
  for (const temaObj of Object.values(TEMAS)) {
    for (const [nome, fn] of temaObj.figuras()) {
      if (!mapa.has(nome)) mapa.set(nome, fn);
    }
  }
  return mapa;
}

/* ---------- Tela e Multiplayer ---------- */
const ajustesMemoria = { cartas: '16', tema: 'moda', memModo: 'local', memJogadores: '2' };
let memoria = null;
let figurasEmUso = new Map();
let esperaMemoria = null;
let onlineMem = {
  ativo: false,
  codigo: '',
  jogador: null, // 1..4 ou 0 (espectador)
  anfitriao: 1,
  conectados: [], // [{ jogador, nome }]
  status: '',
};

const ehOnlineMem = () => ajustesMemoria.memModo === 'online';
const souAnfitriaoMem = () => ehOnlineMem() && onlineMem.jogador === onlineMem.anfitriao;

function limparOnlineMem(manterMensagem = false) {
  clearTimeout(esperaMemoria);
  RedeJogos.desconectar();
  onlineMem = {
    ativo: false,
    codigo: '',
    jogador: null,
    anfitriao: 1,
    conectados: [],
    status: manterMensagem ? 'Crie uma sala ou digite o código de 4 letras.' : '',
  };
}

function garantirCaixaOnlineMem() {
  let caixa = $('mem-online-box');
  if (caixa) return caixa;

  caixa = el('div', { id: 'mem-online-box', className: 'pilha hidden' },
    el('p', { id: 'mem-online-status', role: 'status', textContent: 'Crie uma sala ou digite o código de 4 letras.' }),
    el('div', { className: 'direcoes dois' },
      el('button', { type: 'button', id: 'mem-criar-sala', textContent: '✨ Criar sala' }),
      el('button', { type: 'button', id: 'mem-sair-sala', className: 'hidden', textContent: '🚪 Sair da sala' }),
    ),
    el('div', { id: 'mem-entrar-linha', className: 'direcoes dois' },
      el('input', {
        id: 'mem-codigo-input',
        type: 'text',
        maxLength: 4,
        placeholder: 'CÓDIGO',
        ariaLabel: 'Código da sala de memória',
        style: 'text-transform:uppercase;text-align:center;font:600 1rem Fredoka,system-ui,sans-serif;min-height:var(--toque);border:2px solid var(--borda);border-radius:var(--raio);background:var(--cartao);color:var(--texto)',
      }),
      el('button', { type: 'button', id: 'mem-entrar-sala', textContent: '🔗 Entrar' }),
    ),
  );
  $('mem-ajustes').after(caixa);
  return caixa;
}

function atualizarCaixaOnlineMem() {
  const caixa = garantirCaixaOnlineMem();
  const mostrar = ehOnlineMem();
  caixa.classList.toggle('hidden', !mostrar);
  $('mem-jogadores-grupo')?.classList.toggle('hidden', mostrar);
  if (!mostrar) return;

  const total = onlineMem.conectados.length;
  const papelTexto = onlineMem.jogador === 0
    ? '👀 Espectador'
    : `Jogador ${onlineMem.jogador}${souAnfitriaoMem() ? ' (Anfitrião)' : ''}`;

  $('mem-online-status').textContent = onlineMem.ativo
    ? `Sala ${onlineMem.codigo} · Você: ${papelTexto} · Na sala: ${total}/4`
    : (onlineMem.status || 'Crie uma sala ou digite o código de 4 letras.');

  $('mem-criar-sala').classList.toggle('hidden', onlineMem.ativo);
  $('mem-entrar-linha').classList.toggle('hidden', onlineMem.ativo);
  $('mem-sair-sala').classList.toggle('hidden', !onlineMem.ativo);
}

function montarAjustesMemoria() {
  const escolha = (titulo, nome, itens, idGrupo) => {
    const campo = grupo(
      titulo,
      'grade',
      itens.map(([v, r]) => radio(nome, v, ajustesMemoria[nome] === v, el('span', { textContent: r }))),
    );
    if (idGrupo) campo.id = idGrupo;
    return campo;
  };

  $('mem-ajustes').replaceChildren(
    escolha('Cartas', 'cartas', [['8','8'],['16','16'],['32','32']]),
    escolha('Tema', 'tema', [...Object.entries(TEMAS).map(([id, t]) => [id, t.nome]), ['misto','Misturado']]),
    escolha('Modo', 'memModo', [['local','Local'],['online','Online (até 4)']]),
    escolha('Jogadores (Local)', 'memJogadores', [['1','1'],['2','2'],['3','3'],['4','4']], 'mem-jogadores-grupo'),
    el('button', { type: 'button', id: 'mem-comecar', textContent: '▶️ Começar' }),
  );
  garantirCaixaOnlineMem();
  atualizarCaixaOnlineMem();
}

function montarMesaCartas(cartas) {
  const todas = mapaTodasFiguras();
  const baseFiguras = figurasEmUso.size ? figurasEmUso : todas;

  $('mem-mesa').replaceChildren(...cartas.map((nome, i) => {
    const tela = novaTela();
    const desenhar = baseFiguras.get(nome) || todas.get(nome);
    if (desenhar) desenhar(tela);
    const carta = el('button', { type: 'button', className: 'carta' }, tela);
    carta.dataset.i = i;
    return carta;
  }));
  $('mem-mesa').classList.toggle('muitas', cartas.length === 32);
  $('mem-mesa').dataset.baralho = cartas.join('|');
}

function sortearCartasMemoria(tema, qtdCartas) {
  const todas = tema === 'misto' ? Object.values(TEMAS).flatMap(t => t.figuras()) : TEMAS[tema].figuras();
  const escolhidas = embaralhar(todas).slice(0, Number(qtdCartas) / 2);
  figurasEmUso = new Map(escolhidas);
  const nomes = escolhidas.map(([nome]) => nome);
  return embaralhar([...nomes, ...nomes]);
}

function publicarEstadoOnlineMem(estadoNovo, acao = 'atualizar') {
  memoria = estadoNovo;
  RedeJogos.enviar({
    tipo: 'atualizar_estado_jogo',
    acao,
    estado: {
      jogo: 'memoria',
      iniciada: true,
      cartas: estadoNovo.cartas,
      viradas: estadoNovo.viradas,
      achadas: estadoNovo.achadas,
      jogadores: estadoNovo.jogadores,
      vez: estadoNovo.vez,
      pares: estadoNovo.pares,
      tentativas: estadoNovo.tentativas,
      ordemJogadores: estadoNovo.ordemJogadores || [],
    },
  });
  desenharMemoria();
}

function iniciarPartidaOnlineComoAnfitriao() {
  const { tema, cartas } = ajustesMemoria;
  const baralho = sortearCartasMemoria(tema, cartas);
  const ordem = onlineMem.conectados.map(c => c.jogador);
  const qtd = Math.max(1, ordem.length);
  const estadoBase = {
    ...novaMemoria(baralho, qtd),
    iniciada: true,
    ordemJogadores: ordem,
  };
  publicarEstadoOnlineMem(estadoBase, 'iniciar');
}

function comecarMemoria() {
  clearTimeout(esperaMemoria);
  if (ehOnlineMem()) {
    if (!onlineMem.ativo) {
      avisar('Crie uma sala ou entre em uma sala primeiro.');
      return;
    }
    if (!souAnfitriaoMem()) {
      avisar('Só quem criou/lidera a sala pode iniciar a rodada.');
      return;
    }
    if (onlineMem.conectados.length < 2) {
      avisar('Espere pelo menos mais 1 pessoa entrar na sala.');
      return;
    }
    $('mem-ajustes').classList.add('hidden');
    $('mem-partida').classList.remove('hidden');
    iniciarPartidaOnlineComoAnfitriao();
    return;
  }

  try {
    const { tema, cartas, memJogadores } = ajustesMemoria;
    const baralho = sortearCartasMemoria(tema, cartas);
    memoria = novaMemoria(baralho, Number(memJogadores));
    montarMesaCartas(memoria.cartas);
    $('mem-ajustes').classList.add('hidden');
    $('mem-partida').classList.remove('hidden');
    desenharMemoria();
  } catch (erro) {
    console.error(erro);
    avisar('Não consegui montar as cartas. Tente de novo.');
  }
}

function jogadorDaVezOnline() {
  if (!memoria) return null;
  const ordem = memoria.ordemJogadores?.length
    ? memoria.ordemJogadores
    : onlineMem.conectados.map(c => c.jogador);
  if (!ordem.length) return null;
  return ordem[(memoria.vez || 0) % ordem.length];
}

function rotuloJogadorOnline(numJogador) {
  const cor = CORES_MEM[(numJogador - 1) % CORES_MEM.length] || '⚪';
  const info = onlineMem.conectados.find(c => c.jogador === numJogador);
  const base = info?.nome || `Jogador ${numJogador}`;
  return numJogador === onlineMem.jogador ? `${cor} Você (${base})` : `${cor} ${base}`;
}

function desenharMemoria() {
  const e = memoria;
  if (!e || !Array.isArray(e.cartas) || !e.cartas.length) return;

  // Compara o baralho (não só a quantidade): rodada nova precisa de figuras novas.
  if (!$('mem-mesa').children.length || $('mem-mesa').dataset.baralho !== e.cartas.join('|')) {
    montarMesaCartas(e.cartas);
  }

  const bloqueadoPorTempo = (e.viradas?.length || 0) === 2;
  const bloqueadoTurnoOnline = ehOnlineMem() && (!onlineMem.ativo || jogadorDaVezOnline() !== onlineMem.jogador);

  [...$('mem-mesa').children].forEach((carta, i) => {
    const aberta = e.viradas.includes(i) || e.achadas.includes(i);
    carta.classList.toggle('aberta', aberta);
    carta.classList.toggle('achada', e.achadas.includes(i));
    carta.disabled = bloqueadoPorTempo || bloqueadoTurnoOnline || e.achadas.includes(i);
    carta.ariaLabel = `Carta ${i + 1}: ${aberta ? e.cartas[i] : 'virada para baixo'}`;
  });

  if (ehOnlineMem()) {
    const ordem = e.ordemJogadores?.length ? e.ordemJogadores : onlineMem.conectados.map(c => c.jogador);
    $('mem-placar').textContent = ordem
      .map((num, idx) => `${CORES_MEM[(num - 1) % CORES_MEM.length] || '⚪'} J${num}: ${e.pares?.[idx] ?? 0}`)
      .join(' · ');

    if (e.achadas.length === e.cartas.length) {
      $('mem-vez').textContent = fimMemoriaOnline(e, ordem);
    } else if (ordem.length < 2) {
      $('mem-vez').textContent = 'Esperando mais jogadores na sala…';
    } else {
      const atual = jogadorDaVezOnline();
      $('mem-vez').textContent = `Vez de ${rotuloJogadorOnline(atual)}`;
    }
    return;
  }

  const recorde = Dados.ler(CHAVE_MEMORIA)?.[e.cartas.length];
  if (e.jogadores === 1) {
    $('mem-placar').textContent = `Tentativas: ${e.tentativas}${recorde ? ` · Recorde: ${recorde}` : ''}`;
  } else {
    $('mem-placar').textContent = Array.from({ length: e.jogadores }, (_, idx) => `${CORES_MEM[idx]} J${idx + 1}: ${e.pares[idx] ?? 0}`).join(' · ');
  }

  $('mem-vez').textContent = e.achadas.length === e.cartas.length
    ? fimMemoriaLocal(e)
    : e.jogadores > 1
      ? `Vez do ${CORES_MEM[e.vez]} Jogador ${e.vez + 1}`
      : 'Encontre os pares!';
}

function fimMemoriaLocal(e) {
  if (e.jogadores > 1) {
    const maior = Math.max(...e.pares);
    const vencedores = e.pares
      .map((pts, idx) => ({ pts, idx }))
      .filter(x => x.pts === maior);
    if (vencedores.length > 1) return 'Empate! 🤝';
    const v = vencedores[0].idx;
    return `${CORES_MEM[v]} Jogador ${v + 1} venceu! 🏆`;
  }
  const recordes = Dados.ler(CHAVE_MEMORIA) ?? {};
  const total = e.cartas.length;
  if (!recordes[total] || e.tentativas < recordes[total]) {
    Dados.gravar(CHAVE_MEMORIA, { ...recordes, [total]: e.tentativas });
  }
  return `Parabéns! Você terminou em ${e.tentativas} tentativas 🎉`;
}

function fimMemoriaOnline(e, ordem) {
  const pares = e.pares || [];
  const maior = Math.max(0, ...pares);
  const empatados = ordem.filter((_, idx) => (pares[idx] ?? 0) === maior);
  if (empatados.length > 1) return 'Empate na partida! 🤝';
  const vencedor = empatados[0];
  return `${rotuloJogadorOnline(vencedor)} venceu! 🏆`;
}

function agendarDesvirarSePreciso() {
  clearTimeout(esperaMemoria);
  if (!memoria || memoria.viradas?.length !== 2) return;

  // Online: quem jogou desvira; o anfitrião só age se essa pessoa não responder.
  const reserva = ehOnlineMem() && jogadorDaVezOnline() !== onlineMem.jogador;
  esperaMemoria = setTimeout(() => {
    if (!memoria || memoria.viradas?.length !== 2) return;
    if (!ehOnlineMem()) {
      memoria = desvirarEstado(memoria);
      desenharMemoria();
      return;
    }
    const quemJoga = jogadorDaVezOnline();
    if (quemJoga === onlineMem.jogador || souAnfitriaoMem()) {
      const proximo = desvirarEstado({
        ...memoria,
        jogadores: Math.max(1, (memoria.ordemJogadores?.length || onlineMem.conectados.length || 2)),
      });
      publicarEstadoOnlineMem({ ...proximo, iniciada: true }, 'desvirar');
    }
  }, reserva ? 3500 : 1200);
}

async function entrarSalaMemoria(codigo) {
  const limpo = String(codigo || '').trim().toUpperCase();
  if (!limpo) { avisar('Digite o código da sala.'); return; }
  onlineMem.status = `Conectando na sala ${limpo}…`;
  atualizarCaixaOnlineMem();

  try {
    await RedeJogos.conectar(limpo, {
      onMensagem(msg) {
        if (msg.tipo === 'boas_vindas' || msg.tipo === 'estado') {
          if (msg.tipo === 'boas_vindas') onlineMem.jogador = msg.jogador;
          onlineMem.ativo = true;
          onlineMem.codigo = limpo;
          onlineMem.anfitriao = msg.anfitriao ?? 1;
          onlineMem.conectados = Array.isArray(msg.jogadoresConectados) ? msg.jogadoresConectados : [];

          const st = msg.estado;
          if (st && Array.isArray(st.cartas) && st.cartas.length) {
            memoria = {
              cartas: st.cartas,
              viradas: st.viradas || [],
              achadas: st.achadas || [],
              jogadores: st.jogadores || Math.max(1, onlineMem.conectados.length),
              vez: st.vez || 0,
              pares: st.pares || [],
              tentativas: st.tentativas || 0,
              ordemJogadores: st.ordemJogadores || onlineMem.conectados.map(c => c.jogador),
              iniciada: Boolean(st.iniciada),
            };
            $('mem-ajustes').classList.add('hidden');
            $('mem-partida').classList.remove('hidden');
            desenharMemoria();
            agendarDesvirarSePreciso();
          }
          atualizarCaixaOnlineMem();
        } else if (msg.tipo === 'erro') {
          avisar(msg.mensagem || 'Ação não permitida.');
        }
      },
      onFechar() {
        if (ehOnlineMem() && onlineMem.ativo) {
          onlineMem.ativo = false;
          onlineMem.status = `Desconectado da sala ${limpo}.`;
          atualizarCaixaOnlineMem();
          if (memoria) desenharMemoria();
        }
      },
      onErro() {
        avisar('Não deu para conectar na sala.');
      },
    }, { jogo: 'memoria', maxJogadores: 4 });
    avisar(`Na sala ${limpo}!`);
  } catch (err) {
    console.error(err);
    onlineMem.ativo = false;
    onlineMem.status = err.aviso ?? 'Não foi possível entrar na sala.';
    atualizarCaixaOnlineMem();
    avisar(err.aviso ?? 'Não foi possível entrar na sala.');
  }
}

$('mem-ajustes').addEventListener('change', e => {
  if (!e.target.name) return;
  ajustesMemoria[e.target.name] = e.target.value;
  if (e.target.name === 'memModo') {
    if (!ehOnlineMem()) limparOnlineMem(false);
    else if (!onlineMem.ativo) onlineMem.status = 'Crie uma sala ou digite o código de 4 letras.';
    atualizarCaixaOnlineMem();
  }
});

$('mem-ajustes').addEventListener('click', e => {
  if (e.target.id === 'mem-comecar') comecarMemoria();
});

document.addEventListener('click', async e => {
  if (e.target.id === 'mem-criar-sala') {
    try {
      onlineMem.status = 'Criando sala…';
      atualizarCaixaOnlineMem();
      const { codigo } = await RedeJogos.criarSala({ jogo: 'memoria', maxJogadores: 4 });
      await entrarSalaMemoria(codigo);
    } catch (err) {
      console.error(err);
      onlineMem.status = 'Não deu para criar a sala.';
      atualizarCaixaOnlineMem();
      avisar('Não deu para criar a sala.');
    }
  } else if (e.target.id === 'mem-entrar-sala') {
    await entrarSalaMemoria($('mem-codigo-input')?.value);
  } else if (e.target.id === 'mem-sair-sala') {
    limparOnlineMem(true);
    memoria = null;
    JOGOS.memoria.iniciar();
    avisar('Você saiu da sala.');
  }
});

$('mem-mesa').addEventListener('click', e => {
  const carta = e.target.closest('.carta');
  if (!carta || !memoria) return;
  const idx = Number(carta.dataset.i);

  if (ehOnlineMem()) {
    if (!onlineMem.ativo || jogadorDaVezOnline() !== onlineMem.jogador) return;
    const ordem = memoria.ordemJogadores?.length ? memoria.ordemJogadores : onlineMem.conectados.map(c => c.jogador);
    const proximoEstado = virarCartaEstado({
      ...memoria,
      jogadores: Math.max(1, ordem.length),
    }, idx);
    if (proximoEstado === memoria) return;
    publicarEstadoOnlineMem({ ...proximoEstado, iniciada: true, ordemJogadores: ordem }, 'virar');
    agendarDesvirarSePreciso();
    return;
  }

  const antes = memoria;
  memoria = virarCartaEstado(memoria, idx);
  if (memoria === antes) return;
  desenharMemoria();
  agendarDesvirarSePreciso();
});

$('mem-outra').addEventListener('click', () => {
  if (ehOnlineMem()) {
    if (!onlineMem.ativo) { JOGOS.memoria.iniciar(); return; }
    if (!souAnfitriaoMem()) { avisar('Só quem lidera a sala pode iniciar outra partida.'); return; }
    iniciarPartidaOnlineComoAnfitriao();
    return;
  }
  clearTimeout(esperaMemoria);
  comecarMemoria();
});

JOGOS.memoria = {
  nome: 'Memória',
  icone: '🧠',
  ajuda: [
    'Toque em duas cartas para virar.',
    'Se forem iguais, o par fica aberto e você joga de novo.',
    'Se forem diferentes, elas desviram e passa a vez para o próximo jogador.',
    'No modo Online (até 4), crie uma sala, passe o código de 4 letras e quem lidera inicia a partida.',
  ],
  iniciar() {
    this.parar();
    montarAjustesMemoria();
    $('mem-ajustes').classList.remove('hidden');
    $('mem-partida').classList.add('hidden');
  },
  parar() {
    clearTimeout(esperaMemoria);
    if (onlineMem.ativo) limparOnlineMem(true);
  },
};
