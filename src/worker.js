'use strict';

const COLS = 7;
const LINS = 6;
const CODIGOS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function gerarCodigo(tamanho = 4) {
  let saida = '';
  for (let i = 0; i < tamanho; i++) {
    saida += CODIGOS[Math.floor(Math.random() * CODIGOS.length)];
  }
  return saida;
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

function criarEstadoInicial() {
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
    this.estado = criarEstadoInicial();
  }

  socketsAtivos() {
    return this.ctx.getWebSockets();
  }

  jogadorDoSocket(ws) {
    const meta = ws.deserializeAttachment();
    return meta?.jogador ?? null;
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
        ws.send(raw);
      } catch {
        // ignora socket já fechado
      }
    }
  }

  ocupados() {
    return new Set(
      this.socketsAtivos()
        .map(ws => this.jogadorDoSocket(ws))
        .filter(j => j === 1 || j === 2)
    );
  }

  payloadEstado(extra = {}) {
    return {
      tipo: 'estado',
      estado: this.estado,
      jogadoresConectados: [...this.ocupados()].sort(),
      ...extra,
    };
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/info') {
      return Response.json({
        existe: true,
        jogadoresConectados: this.ocupados().size,
      });
    }

    if (url.pathname !== '/ws') {
      return new Response('Rota inválida na sala', { status: 400 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Esperado WebSocket', { status: 426 });
    }

    const ocupados = this.ocupados();
    let papel = null;
    if (!ocupados.has(1)) papel = 1;
    else if (!ocupados.has(2)) papel = 2;
    else papel = 0; // espectador, caso 3+ abram o mesmo código

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ jogador: papel });

    this.enviar(server, {
      tipo: 'boas_vindas',
      jogador: papel,
      estado: this.estado,
      jogadoresConectados: [...this.ocupados()].sort(),
    });

    this.broadcast(this.payloadEstado());
    return new Response(null, { status: 101, webSocket: client });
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

    if (msg?.tipo === 'jogar') {
      if (quem !== 1 && quem !== 2) {
        this.enviar(ws, { tipo: 'erro', mensagem: 'A sala já tem 2 jogadores.' });
        return;
      }
      if (this.ocupados().size < 2) {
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

      this.broadcast(this.payloadEstado({ ultimaColuna: Number(msg.col) }));
      return;
    }

    if (msg?.tipo === 'reiniciar') {
      if (quem !== 1 && quem !== 2) return;
      this.estado = criarEstadoInicial();
      this.broadcast(this.payloadEstado({ reiniciou: true }));
    }
  }

  webSocketClose(ws) {
    try { ws.close(); } catch {}
    this.broadcast(this.payloadEstado());
  }

  webSocketError(ws) {
    try { ws.close(); } catch {}
    this.broadcast(this.payloadEstado());
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/sala/criar' && request.method === 'POST') {
      const codigo = gerarCodigo(4);
      const id = env.SALAS.idFromName(codigo);
      const stub = env.SALAS.get(id);
      await stub.fetch(new Request('https://sala.internal/info'));
      return Response.json({ codigo });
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
