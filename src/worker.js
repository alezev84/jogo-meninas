'use strict';
import '../public/regras-cartas.js'; // as mesmas regras usadas no aparelho
import '../public/regras-arremesso.js';
import '../public/regras-adedonha.js';
import '../public/regras-naval.js';
import '../public/regras-pistas.js';
import '../public/regras-esconde.js';
import '../public/banco-pistas.js';
import { PALAVRAS, PROIBIDAS } from './banco-adedonha.js';

const R = globalThis.RegrasCartas;
const A = globalThis.RegrasArremesso;
const D = globalThis.RegrasAdedonha;
const N = globalThis.RegrasNaval;
const P = globalThis.RegrasPistas;
const E = globalThis.RegrasEsconde;
const MAPAS_ESD = new Map();   // mapas já montados (o mesmo trio tam/dens/seed gera sempre o mesmo mapa)
function mapaEsd(cfg) {
  const chave = `${cfg?.tam}|${cfg?.dens}|${cfg?.seed}`;
  let m = MAPAS_ESD.get(chave);
  if (!m) {
    if (MAPAS_ESD.size > 6) MAPAS_ESD.clear();
    const mapa = E.criarMapa(cfg);
    m = { mapa, pontos: E.casas(mapa) };
    MAPAS_ESD.set(chave, m);
  }
  return m;
}
const ESD_BOT0 = 101;   // robôs da sala usam números de jogador a partir de 101
const ESD_VEL_BOT = { escondido: 3.0, procurador: 2.9 };
const ESD_CONTAGEM_MS = 8000;
const ESD_JOGO_MS = 90000;
const ESD_VISAO_ESCONDIDO = { ...E.VISAO, alcance: 5.5, fov: Math.PI * 2, perto: 99 };   // quem se esconde enxerga em volta
// Personagens (esconde-esconde): 4 roupas × 8 cores (índices; os desenhos ficam no aparelho). Uma cor por pessoa na sala.
const PERSO_ROUPAS = 4, PERSO_CORES = 8;
const PERSO_CHAVES = ['pele', 'olhos', 'formato', 'oculos', 'corOculos', 'cabelo', 'corCabelo', 'calcado', 'corCalcado', 'acessorio', 'corAcessorio'];
function limparLook(bruto) {   // só guarda campos conhecidos, com valores simples (o aparelho valida de novo ao desenhar)
  const out = {};
  if (bruto && typeof bruto === 'object') for (const k of PERSO_CHAVES) {
    const v = bruto[k];
    if (Number.isInteger(v) && v >= 0 && v <= 30) out[k] = v;
    else if (typeof v === 'string' && /^[a-z0-9]{1,20}$/i.test(v)) out[k] = v;
  }
  return out;
}
const CAS_ORDEM = ['banheiro', 'quarto', 'sala', 'cozinha', 'quintal'];   // igual a public/esconde-casa.js
const CAS_CONTAGEM_MS = 30000, CAS_JOGO_MS = 150000, CAS_PIQUE = { c: 'sala', x: 8.6 };
const ESD_TEMPO_DE_VER = 0.3;   // segundos à vista até ser achado (modo "só de ver")
const BANCO_AD = D.adMontarBanco(PALAVRAS, PROIBIDAS);
const JOGOS_CARTAS = ['maumau', 'pif'];

const COLS = 7;
const LINS = 6;
const CODIGOS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_JOGADORES_PADRAO = 4;
const MAX_JOGADORES_TETO = 6;
const JOGOS_CORRIDA = ['quiz', 'tabuada', 'cronometro'];
// Quem cai tem este tempo para voltar ao mesmo lugar. Depois disso a partida é cancelada (sem derrota).
const VOLTA_MS = 60000;
// Jogos que travam se um participante some. Nos outros, a partida segue sem a pessoa.
const CANCELA_SE_SAIR = ['linha4', 'memoria', 'xadrez', 'maumau', 'pif', 'naval', 'pistas', 'arremesso'];
// Códigos de fechamento combinados com public/rede.js
const FECHOU_SAIR = 4000, FECHOU_TROCA = 4001, FECHOU_CANCELADA = 4002;
const CONTAGEM_MS = 3000;
const MAX_PERGUNTAS = 15;
const TEMPOS_XADREZ = [0, 3, 5, 10]; // minutos; 0 = sem relógio
const CASA_XADREZ = /^[a-h][1-8]$/;

function gerarCodigo(tamanho = 4) {
  let saida = '';
  for (let i = 0; i < tamanho; i++) {
    saida += CODIGOS[Math.floor(Math.random() * CODIGOS.length)];
  }
  return saida;
}

function normalizarMaxJogadores(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n)) return MAX_JOGADORES_PADRAO;
  return Math.max(2, Math.min(MAX_JOGADORES_TETO, n));
}

function soltarFicha(tab, col, quem) {
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return null;
  for (let l = LINS - 1; l >= 0; l--) {
    const idx = l * COLS + col;
    if (!tab[idx]) {
      return tab.map((v, j) => (j === idx ? quem : v));
    }
  }
  return null;
}

function acharQuatro(tab) {
  for (let l = 0; l < LINS; l++) {
    for (let c = 0; c < COLS; c++) {
      const quem = tab[l * COLS + c];
      if (!quem) continue;
      for (const [dl, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const casas = [0, 1, 2, 3].map(k => [l + dl * k, c + dc * k]);
        if (casas.every(([y, x]) => y >= 0 && y < LINS && x >= 0 && x < COLS && tab[y * COLS + x] === quem)) {
          return casas.map(([y, x]) => y * COLS + x);
        }
      }
    }
  }
  return null;
}

function criarEstadoLiga4() {
  return {
    tab: Array(COLS * LINS).fill(0),
    vez: 1,
    fim: false,
    vencedor: null,
    vencedoras: [],
  };
}

export class SalaDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.configurado = false;
    this.jogo = 'linha4';
    this.maxJogadores = MAX_JOGADORES_PADRAO;
    this.estado = criarEstadoLiga4();
    this.ia = {};   // esconde-esconde: cérebro dos robôs
    this.pos = {};   // esconde-esconde: posições ao vivo (não salvas; os aparelhos mandam de novo)
    this.ultSnap = 0;
    this.olhando = null;   // casa: o que o procurador acabou de examinar
    this.donos = {};     // lugar -> identificação do aparelho que o ocupa
    this.ausentes = {};  // lugar -> quando a conexão caiu
    this.looks = {};   // esconde-esconde: personagem de cada pessoa { look, r (roupa), c (cor), ok (pronto) }
    this.acordou = true;   // casa: a sala acabou de (re)acordar; as posições guardadas podem estar velhas

    // A sala hiberna quando fica parada e perde a memória: ao acordar, relê o que foi salvo.
    ctx.blockConcurrencyWhile(async () => {
      const salvo = await ctx.storage.get('sala');
      if (salvo) Object.assign(this, salvo);
    });
  }

  salvar() {
    if (!this.configurado) return Promise.resolve(); // sala encerrada não é recriada
    const { configurado, jogo, maxJogadores, estado, segredo, respostas, frotas, itens, vistas, pos, looks, donos, ausentes } = this;
    return this.ctx.storage.put('sala', { configurado, jogo, maxJogadores, estado, segredo, respostas, frotas, itens, vistas, pos, looks, donos, ausentes });
  }

  aplicarConfigSePreciso(params) {
    if (this.configurado) return;
    if (params?.jogo) this.jogo = String(params.jogo);
    if (params?.maxJogadores !== undefined) {
      this.maxJogadores = normalizarMaxJogadores(params.maxJogadores);
    }
    if (this.jogo === 'linha4') {
      this.estado = criarEstadoLiga4();
    } else {
      this.estado = {
        jogo: this.jogo,
        fase: 'lobby',
        dados: {},
      };
    }
    this.configurado = true;
    this.salvar();
  }

  socketsAtivos() {
    // Ignora conexões que estão fechando, para não contar quem já saiu.
    return this.ctx.getWebSockets().filter(ws => ws.readyState === 1);
  }

  metaDoSocket(ws) {
    return ws.deserializeAttachment() || { jogador: 0, nome: '' };
  }

  jogadorDoSocket(ws) {
    const j = this.metaDoSocket(ws).jogador;
    return Number.isInteger(j) ? j : 0;
  }

  enviar(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignora socket já fechado
    }
  }

  broadcast(payload) {
    const raw = JSON.stringify(payload);
    for (const ws of this.socketsAtivos()) {
      try {
        // nas cartas, cada aparelho recebe só a própria mão
        const j = this.jogadorDoSocket(ws);
        if (this.jogo === 'naval') ws.send(JSON.stringify({ ...payload, frota: this.frotaDoAssento(j) }));   // cada aparelho vê só a própria frota
        else ws.send(this.segredo ? JSON.stringify({ ...payload, visao: this.visaoCartas(j) }) : raw);
      } catch {
        // ignora socket já fechado
      }
    }
  }

  jogadoresConectados() {
    const lista = [];
    for (const ws of this.socketsAtivos()) {
      const meta = this.metaDoSocket(ws);
      if (meta.jogador >= 1 && meta.jogador <= this.maxJogadores) {
        lista.push({
          jogador: meta.jogador,
          nome: meta.nome || `Jogador ${meta.jogador}`,
        });
      }
    }
    return lista.sort((a, b) => a.jogador - b.jogador);
  }

  assentosOcupados() {
    return new Set(this.jogadoresConectados().map(j => j.jogador));
  }

  // Tempo que resta para cada ausente voltar (só quem ainda está dentro do prazo).
  restaAusentes() {
    const agora = Date.now();
    return Object.fromEntries(Object.entries(this.ausentes)
      .map(([j, desde]) => [j, VOLTA_MS - (agora - desde)])
      .filter(([, resta]) => resta > 0));
  }

  // Há uma partida em andamento que depende deste lugar?
  travaSemEle(j) {
    const e = this.estado;
    if (!CANCELA_SE_SAIR.includes(this.jogo)) return false;
    switch (this.jogo) {
      case 'linha4': return !e.fim && e.tab.some(Boolean) && j <= 2;
      case 'memoria': return Boolean(e.cartas?.length) && e.achadas.length < e.cartas.length && Boolean(e.ordemJogadores?.includes(j));
      case 'xadrez': return e.fase === 'jogando' && (e.brancas === j || e.pretas === j);
      case 'maumau':
      case 'pif': return e.fase === 'jogando' && this.segredo?.jogo.fase !== 'fim' && Boolean(this.segredo?.assentos.includes(j));
      case 'naval': return (e.fase === 'arrumando' || e.fase === 'jogando') && e.lados.includes(j);
      case 'pistas': return e.fase === 'jogando' && e.lados.includes(j);
      case 'arremesso': return Boolean((e.chave && !e.chave.fim) || (e.fase === 'jogando' && e.duelo.includes(j)));
      default: return false;
    }
  }

  async cancelarSala(motivo) {
    this.broadcast({ tipo: 'sala_cancelada', motivo });
    this.configurado = false;
    Object.assign(this, { donos: {}, ausentes: {}, segredo: undefined, respostas: undefined, frotas: undefined, itens: undefined, vistas: undefined, looks: {} });
    for (const ws of this.socketsAtivos()) ws.close(FECHOU_CANCELADA, 'cancelada');
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  anfitriaoAtual() {
    const conectados = this.jogadoresConectados();
    return conectados.length ? conectados[0].jogador : 1;
  }

  payloadSala(extra = {}) {
    return {
      tipo: 'estado',
      jogo: this.jogo,
      maxJogadores: this.maxJogadores,
      anfitriao: this.anfitriaoAtual(),
      estado: this.estado,
      relogio: this.relogio(),
      jogadoresConectados: this.jogadoresConectados(),
      ausentes: this.restaAusentes(),
      ...(this.jogo === 'esconde' || this.jogo === 'casa' ? { ...this.esdExtra(), looks: this.looks } : {}),
      ...(this.jogo === 'adedonha' ? { resta: Math.max(0, (this.estado.prazo ?? 0) - Date.now()) } : {}),
      ...extra,
    };
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/init' && request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch {}
      this.aplicarConfigSePreciso(body);
      return Response.json({
        ok: true,
        jogo: this.jogo,
        maxJogadores: this.maxJogadores,
      });
    }

    if (url.pathname === '/info') {
      if (!this.configurado) return Response.json({ existe: false }, { status: 404 });
      return Response.json({
        existe: true,
        jogo: this.jogo,
        maxJogadores: this.maxJogadores,
        jogadoresConectados: this.jogadoresConectados().length,
      });
    }

    if (url.pathname !== '/ws') {
      return new Response('Rota inválida na sala', { status: 400 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Esperado WebSocket', { status: 426 });
    }

    // Sala só nasce em /api/sala/criar; entrar com código que não existe é recusado.
    if (!this.configurado) return new Response('Sala não encontrada', { status: 404 });

    // O mesmo aparelho volta para o mesmo lugar; lugar de quem caiu fica reservado durante o prazo.
    const id = (url.searchParams.get('id') || '').slice(0, 40);
    const ocupados = this.assentosOcupados();
    const reservados = this.restaAusentes();
    let papel = Number(Object.keys(this.donos).find(j => id && this.donos[j] === id) ?? 0); // 0 = espectador
    if (papel) {
      for (const antigo of this.socketsAtivos()) {   // conexão velha que o celular deixou pendurada
        if (this.jogadorDoSocket(antigo) !== papel) continue;
        antigo.serializeAttachment({ jogador: 0, nome: '', trocado: true });
        antigo.close(FECHOU_TROCA, 'substituido');
      }
    } else {
      for (let vaga = 1; vaga <= this.maxJogadores; vaga++) {
        if (!ocupados.has(vaga) && !reservados[vaga]) { papel = vaga; break; }
      }
    }
    if (papel) {
      this.donos[papel] = id;
      delete this.ausentes[papel];
      this.salvar();
    }

    const nomeBruto = (url.searchParams.get('nome') || '').trim().slice(0, 24);
    const nome = nomeBruto || (papel > 0 ? `Jogador ${papel}` : 'Espectador');

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ jogador: papel, nome });

    this.enviar(server, {
      tipo: 'boas_vindas',
      jogador: papel,
      nome,
      jogo: this.jogo,
      maxJogadores: this.maxJogadores,
      anfitriao: this.anfitriaoAtual(),
      estado: this.estado,
      jogadoresConectados: this.jogadoresConectados(),
      ausentes: this.restaAusentes(),
    });

    this.broadcast(this.payloadSala());
    return new Response(null, { status: 101, webSocket: client });
  }

  tratarMensagemLiga4(ws, quem, msg) {
    const totalJogadores = this.jogadoresConectados().length;

    if (msg?.tipo === 'jogar') {
      if (quem < 1 || quem > 2) {
        this.enviar(ws, { tipo: 'erro', mensagem: 'Apenas os 2 jogadores da partida podem jogar.' });
        return;
      }
      if (totalJogadores < 2) {
        this.enviar(ws, { tipo: 'erro', mensagem: 'Espere a outra pessoa entrar na sala.' });
        return;
      }
      if (this.estado.fim || this.estado.vez !== quem) {
        this.enviar(ws, { tipo: 'erro', mensagem: 'Não é a sua vez.' });
        return;
      }

      const novoTab = soltarFicha(this.estado.tab, Number(msg.col), quem);
      if (!novoTab) return;

      const vencedoras = acharQuatro(novoTab) ?? [];
      const empatou = !vencedoras.length && novoTab.every(Boolean);
      const fim = Boolean(vencedoras.length) || empatou;

      this.estado = {
        tab: novoTab,
        vez: fim ? this.estado.vez : 3 - this.estado.vez,
        fim,
        vencedor: vencedoras.length ? quem : null,
        vencedoras,
      };

      this.salvar();
      this.broadcast(this.payloadSala({ ultimaColuna: Number(msg.col) }));
      return;
    }

    if (msg?.tipo === 'reiniciar') {
      if (quem < 1 || quem > 2) return;
      this.estado = criarEstadoLiga4();
      this.salvar();
      this.broadcast(this.payloadSala({ reiniciou: true }));
    }
  }

  // Corrida de perguntas (quiz e tabuada): a sala guarda o placar e marca o tempo.
  async tratarMensagemCorrida(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    const conectados = this.jogadoresConectados();
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');

    if (msg?.tipo === 'corrida_iniciar') {
      if (quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      if (conectados.length < 2) return erro('Espere a outra pessoa entrar na sala.');
      const perguntas = (Array.isArray(msg.perguntas) ? msg.perguntas : [])
        .slice(0, MAX_PERGUNTAS)
        .map(p => ({
          texto: String(p?.texto ?? '').slice(0, 200),
          certa: String(p?.certa ?? '').slice(0, 80),
          ...(this.jogo === 'cronometro' ? { alvo: Math.min(10000, Math.max(3000, Number(p?.alvo) || 3000)), nivel: p?.nivel === 'dificil' ? 'dificil' : 'facil' } : {}),
          ...(Array.isArray(p?.opcoes) ? { opcoes: p.opcoes.slice(0, 4).map(o => String(o).slice(0, 80)) } : {}),
        }));
      if (!perguntas.length) return erro('Não recebi as perguntas.');

      this.estado = {
        jogo: this.jogo,
        fase: 'jogando',
        rodada: (this.estado.rodada || 0) + 1,
        inicio: Date.now() + CONTAGEM_MS,
        perguntas,
        placar: Object.fromEntries(conectados.map(j => [j.jogador, { nome: j.nome, n: 0, acertos: 0, tempo: 0 }])),
      };
      await this.salvar();
      this.broadcast(this.payloadSala({ faltam: CONTAGEM_MS }));
      return;
    }

    if (msg?.tipo === 'corrida_resposta') {
      const e = this.estado;
      const eu = e.placar?.[quem];
      // n confere a ordem: resposta repetida ou atrasada é ignorada
      if (!eu || msg.rodada !== e.rodada || msg.n !== eu.n || eu.n >= e.perguntas.length) return;
      if (Date.now() < e.inicio - 500) return;
      if (this.jogo === 'cronometro') {
        // o tempo é medido no aparelho; vence o menor erro somado (fica em `tempo`, que desempata a ordem)
        const medido = Number(msg.resposta);
        if (!(medido >= 0 && medido <= 60000)) return;
        eu.tempo += Math.round(Math.abs(medido - e.perguntas[eu.n].alvo));
        eu.n++;
      } else {
        if (String(msg.resposta) === e.perguntas[eu.n].certa) eu.acertos++;
        eu.n++;
        eu.tempo = Math.max(0, Date.now() - e.inicio);
      }
      await this.salvar();
      this.broadcast(this.payloadSala({ faltam: Math.max(0, e.inicio - Date.now()) }));
    }
  }

  // Quanto resta para cada lado agora (xadrez com relógio).
  relogio() {
    const e = this.estado;
    if (this.jogo !== 'xadrez' || !e.tempoMs) return undefined;
    const resta = { ...e.resta };
    if (e.fase === 'jogando') {
      const vez = e.lances.length % 2 ? 'b' : 'w';
      resta[vez] = Math.max(0, resta[vez] - (Date.now() - e.desde));
    }
    return resta;
  }

  async encerrarPorTempo(cor) {
    this.estado.resta[cor] = 0;
    Object.assign(this.estado, { fase: 'fim', vencedor: cor === 'w' ? 'b' : 'w', motivo: 'tempo' });
    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  // O alarme acorda a sala quando o tempo de quem está na vez acaba, mesmo hibernada.
  async alarm() {
    if (this.jogo === 'adedonha') return this.alarmeAdedonha();
    if (this.jogo === 'esconde' || this.jogo === 'casa') return this.alarmeEsconde();
    const e = this.estado;
    if (this.jogo !== 'xadrez' || e.fase !== 'jogando' || !e.tempoMs) return;
    const vez = e.lances.length % 2 ? 'b' : 'w';
    const resta = this.relogio()[vez];
    if (resta > 0) return this.ctx.storage.setAlarm(Date.now() + resta);
    return this.encerrarPorTempo(vez);
  }

  // Xadrez: a sala cuida da vez, da ordem dos lances e do relógio. As regras são conferidas nos aparelhos (chess.js).
  async tratarMensagemXadrez(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');

    if (msg?.tipo === 'xadrez_iniciar') {
      const ids = this.jogadoresConectados().map(j => j.jogador);
      if (quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      if (ids.length < 2) return erro('Espere a outra pessoa entrar na sala.');
      const minutos = TEMPOS_XADREZ.includes(msg.minutos) ? msg.minutos : 0;
      const rodada = (this.estado.rodada || 0) + 1;
      const [a, b] = rodada % 2 ? ids : [ids[1], ids[0]]; // a cada partida troca de cor
      const tempoMs = minutos * 60000;
      this.estado = {
        jogo: 'xadrez', fase: 'jogando', rodada, tempoMs, brancas: a, pretas: b, lances: [],
        resta: { w: tempoMs, b: tempoMs }, desde: Date.now(), vencedor: null, motivo: null,
      };
      if (tempoMs) await this.ctx.storage.setAlarm(Date.now() + tempoMs);
      else await this.ctx.storage.deleteAlarm();
    } else if (msg?.tipo === 'xadrez_jogada') {
      const e = this.estado;
      if (e.fase !== 'jogando' || msg.rodada !== e.rodada || msg.n !== e.lances.length) return;
      const vez = e.lances.length % 2 ? 'b' : 'w';
      if (quem !== (vez === 'w' ? e.brancas : e.pretas)) return erro('Não é a sua vez.');
      if (!CASA_XADREZ.test(msg.de) || !CASA_XADREZ.test(msg.para)) return;
      if (e.tempoMs) {
        const resta = this.relogio()[vez];
        if (resta <= 0) return this.encerrarPorTempo(vez);
        e.resta[vez] = resta;
      }
      e.lances.push({ de: msg.de, para: msg.para });
      e.desde = Date.now();
      if (msg.fim === 'mate' || msg.fim === 'empate') {
        Object.assign(e, { fase: 'fim', vencedor: msg.fim === 'mate' ? vez : 'empate', motivo: msg.fim });
        await this.ctx.storage.deleteAlarm();
      } else if (e.tempoMs) {
        await this.ctx.storage.setAlarm(Date.now() + e.resta[vez === 'w' ? 'b' : 'w']);
      }
    } else return;

    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  /* ---------- Cartas (mau-mau e pif): o baralho e as mãos ficam em "segredo", que nunca é enviado inteiro ---------- */
  visaoCartas(assento) {
    const s = this.segredo, j = s.jogo, eu = s.assentos.indexOf(assento);
    const mao = j.maos[eu] ?? [];
    const comum = { eu, mao, qtd: j.maos.map(m => m.length), nomes: s.nomes, assentos: s.assentos,
      vez: j.vez, vencedor: j.vencedor, monteQtd: j.monte.length, n: s.n, historico: s.historico };
    return this.jogo === 'maumau'
      ? { ...comum, topo: j.mesa.at(-1), mesaQtd: j.mesa.length, naipe: j.naipe, acumulado: j.acumulado, comprouI: mao.indexOf(j.comprou) }
      : { ...comum, topoLixo: j.lixo.at(-1) ?? null, fase: j.fase, doLixoI: mao.indexOf(j.doLixo),
          maoVencedora: j.vencedor === null ? null : j.maos[j.vencedor] };
  }

  // Devolve [novoEstado, frase] ou null se a jogada não for permitida
  jogadaMau(e, msg, nome) {
    const carta = e.maos[e.vez][msg.i];
    let novo = null, jogada = null;
    if (msg.acao === 'jogar' && carta) {
      jogada = { carta, avisou: msg.avisou === true, naipe: Object.hasOwn(R.NAIPES, msg.naipe) ? msg.naipe : undefined };
      novo = R.jogarCarta(e, carta, jogada);
    } else if (msg.acao === 'comprar') novo = R.comprar(e);
    else if (msg.acao === 'passar' && e.comprou) novo = R.passarVez(e);
    return novo && [novo, R.fraseMau(e, novo, jogada, nome)];
  }

  jogadaPif(e, msg, nome) {
    if (msg.acao === 'comprar' && ['monte', 'lixo'].includes(msg.origem)) {
      const topo = e.lixo.at(-1), novo = R.comprarPif(e, msg.origem);
      return novo && [novo, msg.origem === 'lixo' ? `${nome(e.vez)} pegou ${R.nomeCarta(topo)} do lixo.` : `${nome(e.vez)} comprou do monte.`];
    }
    const carta = e.maos[e.vez][msg.i];
    if (msg.acao !== 'descartar' || !carta) return null;
    const novo = R.descartarPif(e, carta);
    return novo && [novo, `${nome(e.vez)} descartou ${R.nomeCarta(carta)}.`];
  }

  async tratarMensagemCartas(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');

    if (msg?.tipo === 'cartas_iniciar') {
      const conectados = this.jogadoresConectados();
      if (quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      if (conectados.length < 2) return erro('Espere a outra pessoa entrar na sala.');
      const rodada = (this.estado.rodada || 0) + 1, total = conectados.length;
      const baralho = this.jogo === 'pif' ? Array.from({ length: R.REGRAS_PIF.baralhos }, R.criarBaralho).flat() : R.criarBaralho();
      const criar = this.jogo === 'pif' ? R.novoEstadoPif : R.novoEstadoMau;
      this.segredo = {
        jogo: { ...criar(total, R.misturarCartas(baralho)), vez: (rodada - 1) % total }, // cada partida começa um diferente
        assentos: conectados.map(j => j.jogador), nomes: conectados.map(j => j.nome), n: 0,
        historico: ['Cartas distribuídas. Boa sorte!'],
      };
      this.estado = { jogo: this.jogo, fase: 'jogando', rodada };
    } else if (msg?.tipo === 'cartas_jogada') {
      const s = this.segredo;
      // rodada e n impedem que um toque repetido vire duas jogadas
      if (!s || msg.rodada !== this.estado.rodada || msg.n !== s.n || s.jogo.vencedor !== null) return;
      if (s.assentos[s.jogo.vez] !== quem) return erro('Não é a sua vez.');
      const nome = i => s.nomes[i];
      const resultado = this.jogo === 'pif' ? this.jogadaPif(s.jogo, msg, nome) : this.jogadaMau(s.jogo, msg, nome);
      if (!resultado) return erro('Essa jogada não vale.');
      const [novo, frase] = resultado;
      Object.assign(s, { jogo: novo, n: s.n + 1, historico: [...s.historico, frase].slice(-3) });
    } else return;

    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  /* ---------- Adedonha: a sala sorteia a letra, guarda as respostas escondidas, abre a votação e conta os pontos ---------- */
  async tratarMensagemAdedonha(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');
    const e = this.estado, participa = e.jogadores?.includes(quem);

    if (msg?.tipo === 'ad_iniciar') {
      if (e.fase === 'escrevendo' || e.fase === 'validando' || e.fase === 'resultado') return;
      if (e.fase !== 'fim' && quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      const conectados = this.jogadoresConectados();
      if (conectados.length < 2) return erro('Espere pelo menos mais 1 pessoa entrar na sala.');
      const pedido = msg.config ?? e.config ?? {};
      const temas = (Array.isArray(pedido.temas) ? pedido.temas : []).filter((t, i, l) => D.AD_TEMAS[t] && l.indexOf(t) === i);
      if (temas.length < D.AD.minTemas) return erro(`Escolha pelo menos ${D.AD.minTemas} temas.`);
      if (!D.adLetrasPossiveis(BANCO_AD, temas).length) return erro('Nenhuma letra serve para todos esses temas. Tire algum tema.');
      const config = { temas, rodadas: D.AD.rodadasPermitidas.includes(pedido.rodadas) ? pedido.rodadas : 5,
        tempo: D.AD.temposPermitidosS.includes(pedido.tempo) ? pedido.tempo : 90 };
      this.estado = { jogo: 'adedonha', fase: 'escrevendo', rodada: (e.rodada || 0), numero: 0, config,
        jogadores: conectados.map(j => j.jogador), nomes: Object.fromEntries(conectados.map(j => [j.jogador, j.nome])),
        pontos: Object.fromEntries(conectados.map(j => [j.jogador, 0])), usadas: [] };
      this.novaRodadaAdedonha();
    } else if (msg?.tipo === 'ad_lobby') {
      if (quem !== this.anfitriaoAtual() || (e.fase !== 'fim' && e.fase !== 'lobby')) return;
      this.estado = { jogo: 'adedonha', fase: 'lobby', rodada: e.rodada || 0, config: e.config };
      this.respostas = {};
    } else if (msg?.tipo === 'ad_campo') {
      if (e.fase !== 'escrevendo' || !participa || msg.rodada !== e.rodada || !e.config.temas.includes(msg.tema)) return;
      const antes = Object.values(this.respostas[quem] ?? {}).filter(t => D.adNorm(t)).length;
      (this.respostas[quem] ??= {})[msg.tema] = String(msg.texto ?? '').slice(0, D.AD.maxTexto);
      const depois = Object.values(this.respostas[quem]).filter(t => D.adNorm(t)).length;
      e.preenchidos[quem] = depois;
      await this.salvar();
      if (antes !== depois) this.broadcast(this.payloadSala());   // só avisa quando muda quantos campos a pessoa já preencheu
      return;
    } else if (msg?.tipo === 'ad_stop') {
      if (e.fase !== 'escrevendo' || !participa || msg.rodada !== e.rodada || e.stopPor) return;
      if (e.preenchidos[quem] < e.config.temas.length) return erro('Preencha todos os temas para apertar STOP.');
      e.stopPor = quem;
      e.prazo = Math.min(e.prazo, Date.now() + D.AD.tempoStopS * 1000);
      await this.ctx.storage.setAlarm(e.prazo);
    } else if (msg?.tipo === 'ad_voto') {
      if (e.fase !== 'validando' || !participa || msg.rodada !== e.rodada) return;
      const alvo = Number(msg.alvo), chave = `${alvo}|${msg.tema}`;
      if (alvo === quem || e.janelas[alvo]?.[msg.tema]?.estado !== 'duvidosa') return;
      const votos = new Set(e.votos[chave] ?? []);
      msg.rejeita ? votos.add(quem) : votos.delete(quem);
      e.votos[chave] = [...votos];
    } else if (msg?.tipo === 'ad_pronto') {
      if (e.fase !== 'validando' || !participa || msg.rodada !== e.rodada) return;
      if (!e.prontos.includes(quem)) e.prontos.push(quem);
      const online = new Set(this.jogadoresConectados().map(j => j.jogador));
      if (e.jogadores.filter(j => online.has(j)).every(j => e.prontos.includes(j))) this.apurarAdedonha();
    } else if (msg?.tipo === 'ad_proxima') {
      if (e.fase !== 'resultado' || !participa || msg.rodada !== e.rodada) return;
      if (e.ultima) e.fase = 'fim';
      else this.novaRodadaAdedonha();
    } else return;

    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  novaRodadaAdedonha() {
    const e = this.estado, letras = D.adLetrasPossiveis(BANCO_AD, e.config.temas, e.usadas);
    const lista = letras.length ? letras : D.adLetrasPossiveis(BANCO_AD, e.config.temas);   // acabaram as letras: recomeça a lista
    if (!letras.length) e.usadas = [];
    const letra = lista[Math.floor(Math.random() * lista.length)];
    e.usadas.push(letra);
    Object.assign(e, { fase: 'escrevendo', rodada: e.rodada + 1, numero: e.numero + 1, letra, stopPor: null,
      preenchidos: Object.fromEntries(e.jogadores.map(j => [j, 0])), janelas: null, votos: {}, prontos: [], resultado: null, ultima: false,
      prazo: Date.now() + e.config.tempo * 1000 });
    this.respostas = {};
    this.ctx.storage.setAlarm(e.prazo);
  }

  // Fim da escrita: classifica cada palavra. Só as "duvidosas" (fora do banco) precisam de voto.
  validarAdedonha() {
    const e = this.estado, janelas = {};
    let duvidosas = 0;
    for (const a of e.jogadores) {
      janelas[a] = {};
      for (const t of e.config.temas) {
        const texto = String(this.respostas[a]?.[t] ?? '').trim();
        const estado = D.adClassificar(texto, t, e.letra, BANCO_AD);
        if (estado === 'duvidosa') duvidosas++;
        janelas[a][t] = { texto: estado === 'proibida' ? null : texto, estado };
      }
    }
    Object.assign(e, { janelas, votos: {}, prontos: [], stopPor: e.stopPor });
    if (!duvidosas) return this.apurarAdedonha();   // nada para votar: vai direto ao resultado
    e.fase = 'validando';
    e.prazo = Date.now() + D.AD.tempoValidacaoS * 1000;
    this.ctx.storage.setAlarm(e.prazo);
  }

  apurarAdedonha() {
    const e = this.estado, { temas } = e.config, online = new Set(this.jogadoresConectados().map(j => j.jogador));
    const entrada = {}, resultado = {};
    for (const a of e.jogadores) {
      entrada[a] = {}; resultado[a] = {};
      for (const t of temas) {
        const j = e.janelas[a][t], votantes = e.jogadores.filter(b => b !== a && online.has(b));
        const rejeitos = (e.votos[`${a}|${t}`] ?? []).filter(b => votantes.includes(b)).length;
        const rejeitada = j.estado === 'duvidosa' && rejeitos * 2 > votantes.length;   // maioria recusa; empate aceita
        entrada[a][t] = { n: D.adNorm(j.texto), valida: j.estado === 'banco' || (j.estado === 'duvidosa' && !rejeitada), proibida: j.estado === 'proibida' };
        resultado[a][t] = { texto: j.texto, estado: rejeitada ? 'rejeitada' : j.estado };
      }
    }
    const pontos = D.adPontuar(temas, e.jogadores, entrada);
    for (const a of e.jogadores) {
      let soma = 0;
      for (const t of temas) { resultado[a][t].pontos = pontos[a][t]; soma += pontos[a][t]; }
      resultado[a].total = soma;
      e.pontos[a] += soma;
    }
    Object.assign(e, { fase: 'resultado', resultado, ultima: e.numero >= e.config.rodadas, prazo: 0 });
  }

  async alarmeAdedonha() {
    const e = this.estado;
    if (e.fase !== 'escrevendo' && e.fase !== 'validando') return;
    if (Date.now() < e.prazo - 50) return this.ctx.storage.setAlarm(e.prazo);
    if (e.fase === 'escrevendo') this.validarAdedonha();
    else this.apurarAdedonha();
    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  /* ---------- Arremesso 1x1: a sala sorteia mundo e vento, calcula cada voo e guarda o placar ---------- */
  novoRoundArremesso(e, comeca) {
    const nomes = Object.keys(A.ARR_CENARIOS);
    const cenario = e.cenarioFixo ?? nomes[(e.primeiro + e.rounds[0] + e.rounds[1]) % nomes.length];
    const estoque = () => Object.fromEntries(Object.entries(A.ARR_ITENS).map(([id, i]) => [id, Number.isFinite(i.usos) ? i.usos : null]));
    Object.assign(e, { round: e.rounds[0] + e.rounds[1], mundo: A.arrNovoMundo(cenario), sujeira: [0, 0], pintas: [[], []],
      estoque: [estoque(), estoque()], vez: comeca });
    this.sortearVentoArremesso(e);
  }

  sortearVentoArremesso(e) {
    e.vento = A.arrSorteio(0, 7) ? (Math.random() < .5 ? -1 : 1) * A.arrSorteio(3, A.ARR.ventoMax) : 0;
  }

  // Chave de 4: guarda quem ganhou e perdeu, monta a disputa do 3º lugar e a final e, no fim, o pódio
  fecharEtapaArremesso(e) {
    const ch = e.chave;
    if (!ch) return;
    const et = ch.etapas[ch.atual];
    et.vencedor = e.duelo[e.vencedor];
    et.perdedor = e.duelo[1 - e.vencedor];
    const [s1, s2, terceiro, final] = ch.etapas;
    if (ch.atual === 1) {
      terceiro.duelo = [s1.perdedor, s2.perdedor];
      final.duelo = [s1.vencedor, s2.vencedor];
    }
    if (ch.atual === 3) Object.assign(ch, { fim: true, podio: [final.vencedor, final.perdedor, terceiro.vencedor, terceiro.perdedor] });
  }

  async tratarMensagemArremesso(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');
    const e = this.estado;

    if (msg?.tipo === 'arr_iniciar') {
      const ids = this.jogadoresConectados().map(j => j.jogador);
      if (e.fase === 'jogando') return;
      const ch = e.chave, proxima = e.fase === 'fim' && ch && !ch.fim;
      const recomeco = e.fase === 'fim';   // depois de uma partida, qualquer jogadora da sala pode seguir
      if (!recomeco && quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      const chave = proxima || msg.modo === 'chave';
      if (ids.length < (chave ? 4 : 2)) return erro(chave ? 'A chave precisa de 4 pessoas na sala.' : 'Espere a outra pessoa entrar na sala.');
      let duelo, chaveNova = null;
      if (proxima) {
        chaveNova = ch; ch.atual++;
        duelo = ch.etapas[ch.atual].duelo;
        if (!duelo.every(a => ids.includes(a))) { ch.atual--; return erro('Falta uma das jogadoras desta partida voltar para a sala.'); }
      } else if (chave) {
        const sorteio = ids.slice(0, 4).sort(() => Math.random() - .5);
        const etapa = (nome, duelo = null) => ({ nome, duelo, vencedor: null, perdedor: null });
        chaveNova = { atual: 0, fim: false, podio: null,
          etapas: [etapa('Semifinal 1', sorteio.slice(0, 2)), etapa('Semifinal 2', sorteio.slice(2)), etapa('Disputa do 3º lugar'), etapa('Final')] };
        duelo = chaveNova.etapas[0].duelo;
      } else {
        const rodadaAnterior = e.rodada || 0;
        duelo = ((rodadaAnterior + 1) % 2 ? ids : [ids[1], ids[0]]).slice(0, 2);   // a cada partida troca de lado
      }
      const novo = { jogo: 'arremesso', fase: 'jogando', rodada: (e.rodada || 0) + 1, duelo, rounds: [0, 0], n: 0, ultimo: null, chave: chaveNova,
        primeiro: A.arrSorteio(0, 2), cenarioFixo: Object.hasOwn(A.ARR_CENARIOS, msg.cenario) ? msg.cenario : null };
      this.novoRoundArremesso(novo, 0);
      this.estado = novo;
    } else if (msg?.tipo === 'arr_tiro') {
      const vez = e.vez;
      // rodada e n impedem que um toque repetido vire dois arremessos
      if (e.fase !== 'jogando' || msg.rodada !== e.rodada || msg.n !== e.n) return;
      if (e.duelo[vez] !== quem) return erro('Não é a sua vez.');
      const item = A.ARR_ITENS[msg.item] ? msg.item : null;
      const angulo = Math.round(Number(msg.angulo)), forca = Math.round(Number(msg.forca));
      if (!item || !(angulo >= 5 && angulo <= 85) || !(forca >= 10 && forca <= 100)) return erro('Arremesso inválido.');
      const resta = e.estoque[vez][item];
      if (resta !== null && resta <= 0) return erro('Esse item acabou.');

      const tiro = { quem: vez, item, angulo, forca, vento: e.vento }, alvo = 1 - vez;
      const { ovo, bateu } = A.arrSimular(e.mundo, tiro);
      const dano = A.arrDano(e.mundo, tiro, ovo, bateu);
      if (resta !== null) e.estoque[vez][item]--;
      const pintas = e.pintas[alvo], total = Math.min(100, e.sujeira[alvo] + dano);
      while (dano && pintas.length < Math.ceil(total / 17)) pintas.push(A.ARR_ITENS[item].cor);
      e.sujeira[alvo] = total;
      e.ultimo = { n: e.n, tiro, bateu, dano };
      e.n++;
      if (total < 100) {
        e.vez = alvo;
        this.sortearVentoArremesso(e);
      } else {
        e.rounds[vez]++;
        e.ultimo.fimRound = true;
        if (e.rounds[vez] >= A.ARR.roundsParaVencer) { Object.assign(e, { fase: 'fim', vencedor: vez }); this.fecharEtapaArremesso(e); }
        else this.novoRoundArremesso(e, alvo);   // quem perdeu começa o próximo round
      }
    } else return;

    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  /* ---------- Batalha naval 1x1: a sala guarda as duas frotas em segredo e só conta o resultado de cada tiro ---------- */
  frotaDoAssento(assento) {
    const e = this.estado, lado = e.lados?.indexOf(assento) ?? -1;
    return lado >= 0 && this.frotas?.[lado] ? this.frotas[lado] : null;
  }

  // Tudo que a sala publica: nada aqui revela navios que ainda não foram descobertos
  atualizarMapasNaval(e) {
    const f = this.frotas;
    e.mapas = [0, 1].map(i => (f?.[0] && f?.[1] ? N.visaoDoAtirador(f[1 - i], e.tiros[i]) : Array(N.CASAS).fill('')));
    e.afundados = [0, 1].map(i => (f?.[i] ? f[i].filter(n => N.afundou(n, e.tiros[1 - i])).map(n => n.nome) : []));
    e.revelada = e.fase === 'fim' ? f : null;
  }

  async tratarMensagemNaval(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');
    const e = this.estado, lado = e.lados?.indexOf(quem) ?? -1;

    if (msg?.tipo === 'nav_iniciar') {
      if (e.fase === 'arrumando' || e.fase === 'jogando') return;
      const recomeco = e.fase === 'fim';   // depois de uma partida, qualquer jogador da sala pode seguir
      if (!recomeco && quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      const ids = this.jogadoresConectados().map(j => j.jogador).slice(0, 2);
      if (ids.length < 2) return erro('Espere a outra pessoa entrar na sala.');
      const rodada = (e.rodada || 0) + 1;
      this.frotas = [null, null];
      this.estado = { jogo: 'naval', fase: 'arrumando', rodada, lados: rodada % 2 ? ids : [ids[1], ids[0]], prontos: [false, false],
        vez: 0, tiros: [[], []], vencedor: null, ultimo: null, n: 0 };
    } else if (msg?.tipo === 'nav_frota') {
      if (e.fase !== 'arrumando' || lado < 0) return;
      if (e.prontos[lado]) return erro('Você já escondeu seus navios.');
      const frota = N.validarFrota(msg.frota);
      if (!frota) return erro('Essa disposição de navios não vale.');
      this.frotas[lado] = frota;
      e.prontos[lado] = true;
      if (e.prontos.every(Boolean)) e.fase = 'jogando';
    } else if (msg?.tipo === 'nav_tiro') {
      if (e.fase !== 'jogando' || lado < 0) return;
      if (msg.rodada !== e.rodada || msg.n !== e.n) return;   // evita que um toque repetido vire dois tiros
      if (e.vez !== lado) return erro('Não é a sua vez.');
      const tiro = N.atirar({ frotas: this.frotas, tiros: e.tiros, vez: e.vez, vencedor: null }, Number(msg.casa));
      if (!tiro) return erro('Essa casa já foi atirada.');
      e.tiros = tiro.estado.tiros;
      e.ultimo = { lado, casa: Number(msg.casa), resultado: tiro.resultado, navio: tiro.resultado === 'afundou' ? tiro.navio.nome : null };
      e.vez = tiro.estado.vez;
      e.n++;
      if (tiro.estado.vencedor !== null) Object.assign(e, { fase: 'fim', vencedor: tiro.estado.vencedor });
    } else return;

    this.atualizarMapasNaval(this.estado);
    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  /* ---------- 3 Pistas 2 jogadores: a sala sorteia as palavras e guarda a resposta; cada dica só sai na hora certa ---------- */
  novaRodadaPistas(e) {
    const item = this.itens[e.n], turnos = P.pisTurnos(2, e.n % 2);
    Object.assign(e, { t: 0, turno: turnos[0], acabou: false, resposta: null, categoria: globalThis.PISTAS_FRASES[item.cat], ultimo: null });
    this.mostrarDicasPistas(e);
  }

  // Só as dicas já liberadas vão para os aparelhos (a resposta só aparece quando a rodada acaba)
  mostrarDicasPistas(e) {
    const item = this.itens[e.n];
    e.dicas = item.dicas.slice(0, e.acabou ? 3 : e.turno.dica + 1);
    // a resposta só é entregue a quem acertou; se ninguém acertou ela não aparece (e pode sair em outra partida)
    e.resposta = e.acabou && e.ultimo?.tipo === 'acertou' ? item.resposta : null;
    e.seq = (e.seq || 0) + 1;
  }

  errouPistas(e, ultimo) {
    const turnos = P.pisTurnos(2, e.n % 2);
    if (e.t + 1 >= turnos.length) { e.acabou = true; e.ultimo = { ...ultimo, fim: true }; }
    else { e.t++; e.turno = turnos[e.t]; e.ultimo = ultimo; }
    this.mostrarDicasPistas(e);
  }

  async tratarMensagemPistas(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    if (quem < 1 || quem > this.maxJogadores) return erro('Espectadores não alteram o jogo.');
    const e = this.estado, lado = e.lados?.indexOf(quem) ?? -1;

    if (msg?.tipo === 'pis_vistas') {   // palavras que o aparelho já viu: só serve para sortear palavras novas
      if (!Array.isArray(msg.lista)) return;
      this.vistas = { ...this.vistas, [quem]: msg.lista.slice(-150).map(r => String(r).slice(0, 40)) };
      return this.salvar();
    }
    if (msg?.tipo === 'pis_iniciar') {
      if (e.fase === 'jogando') return;
      const recomeco = e.fase === 'fim';   // depois de uma partida, qualquer jogador da sala pode seguir
      if (!recomeco && quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      const ids = this.jogadoresConectados().map(j => j.jogador).slice(0, 2);
      if (ids.length < 2) return erro('Espere a outra pessoa entrar na sala.');
      const pedido = recomeco ? e.config : msg;
      const categoria = Object.hasOwn(globalThis.PISTAS_CATEGORIAS, pedido?.categoria) ? pedido.categoria : 'misto';
      const nivel = Number(pedido?.nivel) === 2 ? 2 : 1;
      const rodadas = P.PIS.rodadas.includes(Number(pedido?.rodadas)) ? Number(pedido.rodadas) : P.PIS.rodadas[0];
      const pool = globalThis.PISTAS_BANCO.filter(i => (categoria === 'misto' || i.cat === categoria) && i.nivel <= nivel);
      for (let i = pool.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [pool[i], pool[k]] = [pool[k], pool[i]]; }
      // palavras que ninguém da sala viu vêm primeiro; depois as que só uma pessoa viu
      const quemViu = r => ids.filter(id => this.vistas?.[id]?.includes(r)).length;
      this.itens = pool.sort((a, b) => quemViu(a.resposta) - quemViu(b.resposta)).slice(0, rodadas);
      if (!this.itens.length) return erro('Não achei palavras para essa escolha.');
      const rodada = (e.rodada || 0) + 1;
      this.estado = { jogo: 'pistas', fase: 'jogando', rodada, config: { categoria, nivel, rodadas }, lados: rodada % 2 ? ids : [ids[1], ids[0]],
        n: 0, total: this.itens.length, placar: [0, 0], seq: 0 };
      this.novaRodadaPistas(this.estado);
    } else if (msg?.tipo === 'pis_resposta' || msg?.tipo === 'pis_passar') {
      if (e.fase !== 'jogando' || e.acabou || lado < 0) return;
      if (msg.n !== e.n || msg.seq !== e.seq) return;   // evita que um toque repetido valha duas vezes
      if (e.turno.j !== lado) return erro('Não é a sua vez.');
      if (msg.tipo === 'pis_passar') this.errouPistas(e, { j: lado, tipo: 'passou' });
      else {
        const texto = String(msg.texto ?? '').trim().slice(0, P.PIS.maxTexto);
        if (!texto) return erro('Escreva uma resposta primeiro.');
        const item = this.itens[e.n];
        if (P.pisConfere(texto, item)) {
          const pontos = P.pisPontos(e.turno.dica);
          e.placar[lado] += pontos;
          e.acabou = true;
          e.ultimo = { j: lado, tipo: 'acertou', pontos, fim: true };
          this.mostrarDicasPistas(e);
        } else this.errouPistas(e, { j: lado, tipo: 'errou', texto });
      }
    } else if (msg?.tipo === 'pis_seguir') {
      if (e.fase !== 'jogando' || !e.acabou || lado < 0 || msg.n !== e.n) return;
      if (e.n + 1 >= e.total) Object.assign(e, { fase: 'fim', seq: e.seq + 1 });
      else { e.n++; this.novaRodadaPistas(e); }
    } else return;

    await this.salvar();
    this.broadcast(this.payloadSala());
  }

  /* ---------- Esconde-esconde online ----------
     Cada aparelho anda sozinho (resposta imediata) e manda a posição ~8x por segundo. A sala confere o movimento,
     decide quem viu quem e só devolve a cada jogador o que ele pode enxergar. */
  esdAgora() {   // atualiza a fase pelo relógio; devolve { fase, t } (t = segundos até a próxima fase)
    const e = this.estado, agora = Date.now();
    if (e.fase === 'contagem' || e.fase === 'jogando') {
      if (agora >= e.fimEm) this.esdEncerrar('tempo');
      else e.fase = agora >= e.jogoDesde ? 'jogando' : 'contagem';
    }
    const t = e.fase === 'contagem' ? (e.jogoDesde - agora) / 1000 : e.fase === 'jogando' ? (e.fimEm - agora) / 1000 : 0;
    return { fase: e.fase, t: Math.max(0, Math.round(t * 10) / 10) };
  }

  mapaEsd() { return mapaEsd(this.estado.mapa); }

  esdExtra() { return this.estado.fase === 'contagem' || this.estado.fase === 'jogando' ? this.esdAgora() : { t: 0 }; }

  esdEncerrar(motivo) {
    const e = this.estado;
    if (e.fase === 'fim') return;
    Object.assign(e, { fase: 'fim', motivo, vencedor: motivo === 'todos' ? 'procurador' : motivo === 'tempo' ? 'escondidos' : null });
    this.ctx.storage.deleteAlarm();
    this.salvar();
    this.broadcast(this.payloadSala());
  }

  async alarmeEsconde() {
    const e = this.estado;
    if (e.fase !== 'contagem' && e.fase !== 'jogando') return;
    this.esdAgora();
    if (e.fase !== 'fim') await this.ctx.storage.setAlarm(e.fimEm);
  }

  aoSairEsconde() {
    const e = this.estado;
    if (e.fase !== 'contagem' && e.fase !== 'jogando') return;
    const aqui = [...this.jogadoresConectados().map(j => j.jogador), ...e.jogadores.filter(j => j >= ESD_BOT0)];
    const sobraram = e.jogadores.filter(j => j !== e.procurador && !e.achados.includes(j) && aqui.includes(j));
    if (!aqui.includes(e.procurador) || !sobraram.length) this.esdEncerrar('saiu');
  }

  esdAchar(alvo) {
    const e = this.estado;
    if (e.achados.includes(alvo)) return;
    e.achados.push(alvo);
    if (this.pos[alvo]) this.pos[alvo].vis = 0;
    const faltam = e.jogadores.filter(j => j !== e.procurador && !e.achados.includes(j));
    if (!faltam.length) return this.esdEncerrar('todos');
    this.salvar();
    this.broadcast(this.payloadSala());
  }

  async tratarMensagemEsconde(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    const e = this.estado;

    if (msg?.tipo === 'esd_iniciar') {
      const recomeco = e.fase === 'fim';
      if (e.fase === 'contagem' || e.fase === 'jogando') return;
      if (!recomeco && quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      const ids = this.jogadoresConectados().map(j => j.jogador);
      if (!recomeco && !this.persoProntos(ids)) return erro('Todos precisam escolher o personagem e tocar em Pronto.');
      this.persoCompletar(ids);
      const rodada = (e.rodada || 0) + 1, agora = Date.now();
      const cfg = recomeco ? e.cfg : { captura: msg.captura === 'toque' ? 'toque' : 'ver', tam: E.TAMANHOS[msg.tam] ? msg.tam : 'medio',
        dens: E.DENSIDADES[msg.dens] ? msg.dens : 'normal', nbots: Math.max(0, Math.min(2, Number(msg.nbots) || 0)) };
      const bots = Array.from({ length: cfg.nbots }, (_, k) => ESD_BOT0 + k);
      const todos = [...ids, ...bots];
      if (todos.length < 2) return erro('Espere mais alguém entrar na sala (ou coloque robôs).');
      // quem procura: na 1ª rodada, quem criou a sala; depois, o primeiro que foi achado na rodada anterior (se ninguém foi achado, a vez passa para o próximo)
      let procurador = todos[0];
      if (recomeco) procurador = todos.includes(e.achados?.[0]) ? e.achados[0] : todos[(Math.max(0, todos.indexOf(e.procurador)) + 1) % todos.length];
      const mapaCfg = { tam: cfg.tam, dens: cfg.dens, seed: Math.floor(Math.random() * 1e9) };
      const { mapa, pontos } = mapaEsd(mapaCfg), centro = mapa.centro;
      this.pos = { [procurador]: { ...centro, ang: Math.PI / 2, t: agora, vis: 0 } };
      this.ia = {};
      const usados = [centro], longe = cfg.tam === 'grande' ? 9 : 6;
      for (const j of todos.filter(i => i !== procurador)) {
        let p, tentativas = 0;
        do { p = pontos.livres[Math.floor(Math.random() * pontos.livres.length)]; tentativas++; }
        while (tentativas < 80 && usados.some(u => Math.hypot(u.x - p.x, u.y - p.y) < (u === centro ? longe : 2.5)));
        usados.push(p);
        this.pos[j] = { x: p.x, y: p.y, ang: Math.random() * 6.28, t: agora, vis: 0 };
      }
      this.estado = { jogo: 'esconde', fase: 'contagem', rodada, captura: cfg.captura, cfg, mapa: mapaCfg, procurador, jogadores: todos,
        bots: Object.fromEntries(bots.map((b, k) => [b, `Robô ${k + 1}`])), achados: [],
        inicio: agora, jogoDesde: agora + ESD_CONTAGEM_MS, fimEm: agora + ESD_CONTAGEM_MS + ESD_JOGO_MS, vencedor: null, motivo: null };
      this.ultSnap = 0;
      await this.ctx.storage.setAlarm(this.estado.fimEm);
      await this.salvar();
      this.broadcast(this.payloadSala());
      for (const w of this.socketsAtivos()) {   // cada um recebe só o próprio ponto de partida
        const p = this.pos[this.jogadorDoSocket(w)];
        if (p) this.enviar(w, { tipo: 'esd_inicio', rodada, x: p.x, y: p.y, ang: p.ang });
      }
      return;
    }

    if (e.fase !== 'contagem' && e.fase !== 'jogando') return;
    if (!e.jogadores.includes(quem)) return;

    if (msg?.tipo === 'esd_pos') {
      const { fase } = this.esdAgora();
      if (fase === 'fim' || e.achados.includes(quem) || (quem === e.procurador && fase === 'contagem')) return this.esdTick();
      const x = Number(msg.x), y = Number(msg.y), ang = Number(msg.ang), agora = Date.now(), p = this.pos[quem];
      if (![x, y, ang].every(Number.isFinite)) return;
      if (p && agora - p.t < 50) return;
      let nx = x, ny = y;
      if (p) {   // anda no máximo um pouco mais que a velocidade do jogo; senão a sala segura o jogador no lugar
        const dt = Math.min(1, (agora - p.t) / 1000), max = 6 * dt + 0.5, d = Math.hypot(x - p.x, y - p.y);
        if (d > max) { nx = p.x + ((x - p.x) / d) * max; ny = p.y + ((y - p.y) / d) * max; }
      }
      if (E.solido(this.mapaEsd().mapa, nx, ny)) return;
      this.pos[quem] = { x: nx, y: ny, ang: ((ang % 6.2832) + 6.2832) % 6.2832, t: agora, vis: p?.vis ?? 0 };
      return this.esdTick();
    }

    if (msg?.tipo === 'esd_pegar') {   // modo "tocando nele"
      if (e.captura !== 'toque' || quem !== e.procurador || this.esdAgora().fase !== 'jogando') return;
      const alvo = Number(msg.j), a = this.pos[quem], b = this.pos[alvo];
      if (!a || !b || alvo === quem || !e.jogadores.includes(alvo) || e.achados.includes(alvo)) return;
      if (E.veAlvo(this.mapaEsd().mapa, a, b)) this.esdAchar(alvo);
      return this.esdTick(true);
    }
  }

  // Robôs da sala: andam a cada atualização (não gastam requisições). Escondidos fogem de quem os vê; o procurador patrulha e persegue.
  esdBots(dt, fase) {
    const e = this.estado;
    if (!e.jogadores?.some(j => j >= ESD_BOT0)) return;
    this.ia ??= {};
    const { mapa: M, pontos } = this.mapaEsd(), proc = this.pos[e.procurador];
    const sorteia = l => l[Math.floor(Math.random() * l.length)];
    const andar = (p, ia, vel) => {
      let resta = vel * dt;
      while (resta > 0 && ia.rota.length) {
        const a = ia.rota[0], dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
        if (d < 0.1) { ia.rota.shift(); continue; }
        const passo = Math.min(resta, d), antes = { x: p.x, y: p.y };
        E.mover(M, p, (dx / d) * passo, (dy / d) * passo);
        resta -= passo;
        p.ang += E.difAngulo(Math.atan2(dy, dx), p.ang) * Math.min(1, dt * 9);
        if (Math.hypot(p.x - antes.x, p.y - antes.y) < passo * 0.2) { ia.rota = []; break; }   // travou: escolhe outro caminho
      }
    };
    for (const b of e.jogadores.filter(j => j >= ESD_BOT0 && !e.achados.includes(j))) {
      const p = this.pos[b];
      if (!p) continue;
      const ia = (this.ia[b] ??= { rota: [], espera: 0, frio: 0, recalc: 0 });
      ia.frio = Math.max(0, ia.frio - dt); ia.recalc = Math.max(0, ia.recalc - dt);
      p.t = Date.now();
      if (b === e.procurador) {
        if (fase !== 'jogando') continue;
        const alvos = e.jogadores.filter(j => j !== b && !e.achados.includes(j) && this.pos[j] && E.veAlvo(M, p, this.pos[j]));
        if (alvos.length) {   // viu alguém: vai atrás
          if (ia.recalc <= 0) { ia.rota = E.caminho(M, p, this.pos[alvos[0]]); ia.recalc = 0.4; }
          andar(p, ia, ESD_VEL_BOT.procurador);
        } else if (ia.espera > 0) {   // chegou: olha em volta
          ia.espera -= dt; p.ang += dt * 1.9;
        } else if (ia.rota.length) andar(p, ia, ESD_VEL_BOT.procurador);
        else if (ia.chegou) { ia.chegou = false; ia.espera = 0.8 + Math.random() * 0.8; }
        else {
          ia.rota = E.caminho(M, p, sorteia(Math.random() < 0.65 ? [...pontos.cantos, ...pontos.arbustos] : pontos.livres));
          ia.chegou = true;
        }
      } else {
        const vistoPerto = proc && (p.vis || 0) > 0.05 && Math.hypot(proc.x - p.x, proc.y - p.y) < 6;
        if (fase === 'jogando' && vistoPerto && ia.frio <= 0) {   // foi visto: corre para longe
          const cand = Array.from({ length: 12 }, () => sorteia([...pontos.arbustos, ...pontos.cantos]));
          const d = cand.sort((a, c) => Math.hypot(c.x - proc.x, c.y - proc.y) - Math.hypot(a.x - proc.x, a.y - proc.y))[0];
          ia.rota = E.caminho(M, p, d); ia.frio = 3;
        } else if (!ia.rota.length && !ia.escondeu) {   // esconde: arbusto ou canto longe do centro
          const lista = [...pontos.arbustos, ...pontos.cantos].filter(q => Math.hypot(q.x - M.centro.x, q.y - M.centro.y) > (M.w > 35 ? 9 : 6));
          ia.rota = E.caminho(M, p, sorteia(lista.length ? lista : pontos.livres)); ia.escondeu = true;
        }
        andar(p, ia, ESD_VEL_BOT.escondido);
      }
    }
  }

  // No máximo ~10 vezes por segundo: conta quem foi visto e manda a cada um o que ele enxerga.
  esdTick(forcar = false) {
    const e = this.estado, agora = Date.now();
    if (!forcar && agora - this.ultSnap < 90) return;
    const dt = Math.min(0.3, (agora - (this.ultSnap || agora - 100)) / 1000);
    this.ultSnap = agora;
    const { fase, t } = this.esdAgora();
    if (fase === 'fim') return;
    const proc = this.pos[e.procurador];
    this.esdBots(dt, fase);
    if (fase === 'jogando' && (e.captura === 'ver' || e.procurador >= ESD_BOT0) && proc) {
      for (const j of e.jogadores) {
        const p = this.pos[j];
        if (j === e.procurador || e.achados.includes(j) || !p) continue;
        if (E.veAlvo(this.mapaEsd().mapa, proc, p)) p.vis = (p.vis || 0) + dt; else p.vis = Math.max(0, (p.vis || 0) - dt);
        if (p.vis >= ESD_TEMPO_DE_VER * (e.procurador >= ESD_BOT0 ? 1.5 : 1)) this.esdAchar(j);
        if (this.estado.fase === 'fim') return;
      }
    }
    for (const ws of this.socketsAtivos()) {
      const eu = this.jogadorDoSocket(ws), meu = this.pos[eu], jogando = e.jogadores.includes(eu);
      const lista = [];
      for (const j of e.jogadores) {
        if (j === eu) continue;
        const p = this.pos[j];
        if (!p) continue;
        let ve;
        if (!jogando || e.achados.includes(eu) || e.achados.includes(j)) ve = true;   // espectadores e quem já foi achado veem tudo
        else if (!meu) ve = false;
        else if (eu === e.procurador) ve = fase === 'jogando' && E.veAlvo(this.mapaEsd().mapa, meu, p);
        else ve = E.veAlvo(this.mapaEsd().mapa, meu, p, ESD_VISAO_ESCONDIDO);
        const v = Math.round(Math.min(1, (p.vis || 0) / ESD_TEMPO_DE_VER) * 100) / 100;   // 0 a 1: quanto falta para ser achado
        lista.push(ve ? { j, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, a: Math.round(p.ang * 100) / 100, ...(v > 0 ? { v } : {}) } : { j });
      }
      this.enviar(ws, { tipo: 'esd', fase, t, p: lista, ...(meu?.vis > 0 && eu !== e.procurador ? { meuv: Math.round(Math.min(1, meu.vis / ESD_TEMPO_DE_VER) * 100) / 100 } : {}) });
    }
  }

  // ---------- Personagens do esconde-esconde: escolha na sala, cor única, botão "Pronto" ----------
  persoTratar(ws, quem, msg) {   // devolve true se a mensagem era disso
    if (msg?.tipo !== 'perso' && msg?.tipo !== 'perso_ok') return false;
    const e = this.estado;
    if (quem < 1 || quem > this.maxJogadores || e.fase === 'contagem' || e.fase === 'jogando') return true;
    const aqui = this.jogadoresConectados().map(j => j.jogador);
    if (msg.tipo === 'perso') {
      const r = Number(msg.r), c = Number(msg.c);
      if (!Number.isInteger(r) || r < 0 || r >= PERSO_ROUPAS || !Number.isInteger(c) || c < 0 || c >= PERSO_CORES) return true;
      if (Object.entries(this.looks).some(([j, l]) => Number(j) !== quem && aqui.includes(Number(j)) && l.c === c)) {
        this.enviar(ws, { tipo: 'perso_nao', c });
        return true;
      }
      this.looks[quem] = { look: limparLook(msg.look), r, c, ok: false };
    } else if (this.looks[quem]) this.looks[quem].ok = Boolean(msg.ok);
    this.salvar();
    this.broadcast(this.payloadSala());
    return true;
  }

  persoProntos(ids) { return ids.every(j => this.looks[j]?.ok); }

  persoCompletar(ids) {   // quem chegou depois e não escolheu ganha uma roupa e a primeira cor livre
    for (const j of ids) {
      if (this.looks[j]) continue;
      const usadas = new Set(ids.map(k => this.looks[k]?.c));
      const c = [...Array(PERSO_CORES).keys()].find(k => !usadas.has(k)) ?? 0;
      this.looks[j] = { look: {}, r: 0, c, ok: true };
    }
  }

  /* ---------- Esconde na casa online (vista lateral) ----------
     Cada aparelho anda sozinho e manda cômodo/posição (só quando muda). A sala guarda quem está dentro de cada esconderijo,
     confere os pedidos (olhar, ver, pique) e só mostra a cada um quem está à vista. Fases e relógio reaproveitam esdAgora. */
  casRestam() {   // escondidos ainda no jogo (nem achados, nem no pique)
    const e = this.estado;
    return e.jogadores.filter(j => j !== e.procurador && !e.achados.includes(j) && !e.salvos.includes(j));
  }

  casElegivel(j) { return this.casRestam().includes(j); }

  casFim(motivo = 'todos') { this.esdEncerrar(motivo); }

  casAchar(alvo) {
    const e = this.estado;
    if (!this.casElegivel(alvo)) return;
    e.achados.push(alvo);
    if (this.pos[alvo]) this.pos[alvo].esc = null;
    if (!this.casRestam().length) return this.casFim('todos');
    this.salvar();
    this.broadcast(this.payloadSala());
    this.casTick(true);
  }

  casSalvar(j) {
    const e = this.estado;
    if (!this.casElegivel(j)) return;
    e.salvos.push(j);
    if (!this.casRestam().length) return this.casFim('todos');
    this.salvar();
    this.broadcast(this.payloadSala());
    this.casTick(true);
  }

  aoSairCasa() {
    const e = this.estado;
    if (e.fase !== 'contagem' && e.fase !== 'jogando') return;
    const aqui = this.jogadoresConectados().map(j => j.jogador);
    if (!aqui.includes(e.procurador) || !this.casRestam().some(j => aqui.includes(j))) this.esdEncerrar('saiu');
  }

  async tratarMensagemCasa(ws, quem, msg) {
    const erro = mensagem => this.enviar(ws, { tipo: 'erro', mensagem });
    const e = this.estado;

    if (msg?.tipo === 'cas_iniciar') {
      const recomeco = e.fase === 'fim';
      if (e.fase === 'contagem' || e.fase === 'jogando') return;
      if (!recomeco && quem !== this.anfitriaoAtual()) return erro('Só quem criou a sala pode começar.');
      const ids = this.jogadoresConectados().map(j => j.jogador);
      if (ids.length < 2) return erro('Espere mais alguém entrar na sala.');
      if (!recomeco && !this.persoProntos(ids)) return erro('Todos precisam escolher o personagem e tocar em Pronto.');
      this.persoCompletar(ids);
      const rodada = (e.rodada || 0) + 1, agora = Date.now();
      // quem procura: na 1ª rodada, quem criou a sala; depois, o primeiro que foi achado (se ninguém foi achado, passa para o próximo)
      let procurador = ids[0];
      if (recomeco) procurador = ids.includes(e.achados?.[0]) ? e.achados[0] : ids[(Math.max(0, ids.indexOf(e.procurador)) + 1) % ids.length];
      this.pos = Object.fromEntries(ids.map((j, k) => [j, { c: 'sala', x: 4 + 2.5 * k, y: 8, f: 1, esc: null, t: agora }]));
      this.estado = { jogo: 'casa', fase: 'contagem', rodada, procurador, jogadores: ids, achados: [], salvos: [],
        inicio: agora, jogoDesde: agora + CAS_CONTAGEM_MS, fimEm: agora + CAS_CONTAGEM_MS + CAS_JOGO_MS, vencedor: null, motivo: null };
      this.ultSnap = 0; this.olhando = null;
      await this.ctx.storage.setAlarm(this.estado.fimEm);
      await this.salvar();
      this.broadcast(this.payloadSala());
      return this.casTick(true);
    }

    if (e.fase !== 'contagem' && e.fase !== 'jogando') return;
    if (!e.jogadores.includes(quem)) return;
    const { fase } = this.esdAgora();
    if (fase === 'fim') return;
    const p = this.pos[quem];
        if (!p) return;

    if (msg?.tipo === 'cas_pos') {
      const x = Number(msg.x), y = Number(msg.y);
      if (!CAS_ORDEM.includes(msg.c) || !Number.isFinite(x) || !Number.isFinite(y)) return;
      if (p.esc || e.achados.includes(quem) || e.salvos.includes(quem) || (quem === e.procurador && fase === 'contagem')) return;
      Object.assign(p, { c: msg.c, x: Math.max(0, Math.min(16, x)), y: Math.max(0, Math.min(9, y)), f: msg.f < 0 ? -1 : 1, t: Date.now() });
      return this.casTick();
    }

    if (msg?.tipo === 'cas_esc') {   // entrar (id) ou sair (null) de um esconderijo
      if (quem === e.procurador || !this.casElegivel(quem)) return;
      if (msg.id === null) { p.esc = null; this.salvar(); return this.casTick(true); }
      const id = String(msg.id).slice(0, 24);
      if (this.casRestam().some(j => j !== quem && this.pos[j]?.esc === id && this.pos[j]?.c === p.c)) { p.esc = null; return this.enviar(ws, { tipo: 'cas_esc_nao' }); }
      p.esc = id;
      this.salvar();
      return this.casTick(true);
    }

    if (quem !== e.procurador || fase !== 'jogando') {
      if (msg?.tipo === 'cas_pique' && this.casElegivel(quem) && !p.esc && p.c === CAS_PIQUE.c && Math.abs(p.x - CAS_PIQUE.x) < 1.8) this.casSalvar(quem);
      return;
    }
    const proc = p;

    if (msg?.tipo === 'cas_olhar') {   // o procurador examina um esconderijo
      if (!CAS_ORDEM.includes(msg.c)) return;
      const id = String(msg.id).slice(0, 24);
      const j = this.casRestam().find(k => this.pos[k]?.esc === id && this.pos[k]?.c === msg.c) ?? 0;
      this.olhando = j ? { j, ate: Date.now() + 8000 } : null;
      return this.enviar(ws, { tipo: 'cas_olhar_res', c: msg.c, id, j });
    }

    if (msg?.tipo === 'cas_achei') {   // confirma quem estava no esconderijo (não depende de memória: a sala pode ter hibernado desde o "olhar")
      const j = Number(msg.j), a = this.pos[j];
      if (a && this.casElegivel(j) && a.esc && a.c === proc.c) return this.casAchar(j);
      return this.enviar(ws, { tipo: 'erro', mensagem: 'Essa pessoa já saiu de lá.' });
    }

    if (msg?.tipo === 'cas_ver') {   // viu alguém à vista no mesmo cômodo
      const j = Number(msg.j), a = this.pos[j];
      if (a && this.casElegivel(j) && !a.esc && a.c === proc.c) this.casAchar(j);
    }
  }

  // No máximo ~11 vezes por segundo: manda a cada um só quem ele pode ver (escondidos em esconderijo somem para quem ainda procura/esconde).
  casTick(forcar = false) {
    const e = this.estado, agora = Date.now();
    if (!forcar && agora - this.ultSnap < 90) return;
    this.ultSnap = agora;
    const { fase, t } = this.esdAgora();
    if (fase === 'fim') return;
    for (const ws of this.socketsAtivos()) {
      const eu = this.jogadorDoSocket(ws), jogando = e.jogadores.includes(eu);
      const espectador = !jogando || e.achados.includes(eu) || e.salvos.includes(eu);
      const lista = [];
      if (!(eu === e.procurador && fase === 'contagem')) {   // quem procura fica de olhos fechados na contagem
        for (const j of e.jogadores) {
          const p = this.pos[j];
          if (j === eu || !p || e.salvos.includes(j)) continue;
          if (p.esc && !espectador) continue;
          lista.push({ j, c: p.c, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, f: p.f, ...(p.esc && espectador ? { h: p.esc } : {}) });
        }
      }
      this.enviar(ws, { tipo: 'cas', fase, t, p: lista });
    }
  }

  webSocketMessage(ws, message) {
    let msg;
    try {
      msg = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message));
    } catch {
      this.enviar(ws, { tipo: 'erro', mensagem: 'Mensagem inválida.' });
      return;
    }

    const quem = this.jogadorDoSocket(ws);

    if (!this.configurado) return;

    // Quem ficou na sala avisa que o prazo de volta acabou; a sala confere o relógio.
    if (msg?.tipo === 'sala_expirou') {
      const venceu = Object.entries(this.ausentes).some(([j, desde]) => Date.now() - desde >= VOLTA_MS - 1000 && this.travaSemEle(Number(j)));
      return venceu ? this.cancelarSala('A outra pessoa não voltou. Partida cancelada, sem derrota.') : undefined;
    }

    if (JOGOS_CARTAS.includes(this.jogo)) return this.tratarMensagemCartas(ws, quem, msg);

    if (this.jogo === 'xadrez') return this.tratarMensagemXadrez(ws, quem, msg);

    if (this.jogo === 'arremesso') return this.tratarMensagemArremesso(ws, quem, msg);

    if (this.jogo === 'adedonha') return this.tratarMensagemAdedonha(ws, quem, msg);

    if (this.jogo === 'naval') return this.tratarMensagemNaval(ws, quem, msg);

    if (this.jogo === 'pistas') return this.tratarMensagemPistas(ws, quem, msg);

    if ((this.jogo === 'esconde' || this.jogo === 'casa') && this.persoTratar(ws, quem, msg)) return;

    if (this.jogo === 'esconde') return this.tratarMensagemEsconde(ws, quem, msg);

    if (this.jogo === 'casa') return this.tratarMensagemCasa(ws, quem, msg);

    if (JOGOS_CORRIDA.includes(this.jogo)) return this.tratarMensagemCorrida(ws, quem, msg);

    if (msg?.tipo === 'atualizar_estado_jogo' && this.jogo !== 'linha4') {
      if (quem < 1 || quem > this.maxJogadores) {
        this.enviar(ws, { tipo: 'erro', mensagem: 'Espectadores não alteram o jogo.' });
        return;
      }
      if (msg.estado && typeof msg.estado === 'object') {
        this.estado = msg.estado;
        this.salvar();
        this.broadcast(this.payloadSala({ autor: quem, acao: msg.acao || null }));
      }
      return;
    }

    if (this.jogo === 'linha4') {
      this.tratarMensagemLiga4(ws, quem, msg);
    }
  }

  webSocketClose(ws, codigo) {
    try { ws.close(); } catch {}
    const meta = this.metaDoSocket(ws);
    if (!this.configurado || meta.trocado) return;
    const j = meta.jogador;
    if (j && !this.assentosOcupados().has(j)) {
      if (codigo === FECHOU_SAIR) {   // saiu porque quis: libera na hora
        delete this.donos[j];
        delete this.ausentes[j];
        if (this.travaSemEle(j)) return this.cancelarSala(`${meta.nome} saiu. Partida cancelada, sem derrota.`);
      } else this.ausentes[j] = Date.now();   // caiu: guarda o lugar
      this.salvar();
    }
    if (this.jogo === 'esconde') this.aoSairEsconde();
    if (this.jogo === 'casa') this.aoSairCasa();
    this.broadcast(this.payloadSala());
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/sala/criar' && request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch {}

      const jogo = String(body.jogo || 'linha4');
      const maxJogadores = normalizarMaxJogadores(body.maxJogadores ?? (jogo === 'linha4' ? 2 : 4));
      const codigo = gerarCodigo(4);
      const id = env.SALAS.idFromName(codigo);
      const stub = env.SALAS.get(id);

      await stub.fetch(new Request('https://sala.internal/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jogo, maxJogadores }),
      }));

      return Response.json({ codigo, jogo, maxJogadores });
    }

    if (url.pathname === '/api/sala/info') {
      const codigo = (url.searchParams.get('codigo') || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(codigo)) return Response.json({ existe: false }, { status: 400 });
      return env.SALAS.get(env.SALAS.idFromName(codigo)).fetch('https://sala.internal/info');
    }

    if (url.pathname === '/ws/sala') {
      const codigo = (url.searchParams.get('codigo') || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(codigo)) {
        return new Response('Código de sala inválido.', { status: 400 });
      }
      const id = env.SALAS.idFromName(codigo);
      const stub = env.SALAS.get(id);
      const proxUrl = new URL(request.url);
      proxUrl.pathname = '/ws';
      return stub.fetch(new Request(proxUrl.toString(), request));
    }

    return env.ASSETS.fetch(request);
  },
};
