'use strict';
/* Cliente WebSocket genérico para salas em Durable Objects.
   Suporta até 6 jogadores e múltiplos jogos via namespace RedeJogos. */

const RedeJogos = (() => {
  let ws = null;
  let handlers = null;
  let codigoAtual = null;
  let tentativa = 0; // muda a cada desconexão: cancela uma entrada que ainda estava sendo conferida

  function wsUrl(codigo, opcoes = {}) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({ codigo });
    if (opcoes.nome) qs.set('nome', String(opcoes.nome).slice(0, 24));
    if (opcoes.jogo) qs.set('jogo', String(opcoes.jogo));
    if (opcoes.maxJogadores) qs.set('max', String(opcoes.maxJogadores));
    return `${proto}//${location.host}/ws/sala?${qs.toString()}`;
  }

  async function criarSala({ jogo = 'linha4', maxJogadores = 4 } = {}) {
    const resp = await fetch('/api/sala/criar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jogo, maxJogadores }),
    });
    if (!resp.ok) throw new Error('Não foi possível criar a sala.');
    const data = await resp.json();
    return {
      codigo: String(data.codigo || '').toUpperCase(),
      jogo: data.jogo || jogo,
      maxJogadores: Number(data.maxJogadores || maxJogadores),
    };
  }

// Só entra em sala que já foi criada: código digitado errado não abre uma sala vazia.
  async function conferirSala(codigo) {
    const resp = await fetch(`/api/sala/info?codigo=${encodeURIComponent(codigo)}`);
    if (resp.status === 404 || resp.status === 400) {
      const erro = new Error('Sala não encontrada.');
      erro.aviso = 'Não existe sala com esse código. Confira as letras.';
      throw erro;
    }
    if (!resp.ok) throw new Error('Não foi possível conferir a sala.');
  }

  async function conectar(codigo, callbacks = {}, opcoes = {}) {
    desconectar();
    const minhaTentativa = tentativa;
    await conferirSala(String(codigo || '').trim().toUpperCase());
    if (minhaTentativa !== tentativa) throw new Error('Entrada cancelada.');
    codigoAtual = String(codigo || '').trim().toUpperCase();
    const cb = callbacks || {};
    handlers = cb;

    return new Promise((resolve, reject) => {
      let abriu = false;
      const socket = new WebSocket(wsUrl(codigoAtual, opcoes));
      ws = socket;

      socket.addEventListener('open', () => {
        abriu = true;
        resolve(codigoAtual);
      });

      socket.addEventListener('message', ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        cb.onMensagem?.(msg);
      });

      socket.addEventListener('close', ev => {
        if (ws === socket) ws = null;
        if (!abriu) reject(new Error('Falha ao conectar na sala.'));
        cb.onFechar?.(ev);
      });

      socket.addEventListener('error', () => {
        if (!abriu) reject(new Error('Erro de conexão WebSocket.'));
        cb.onErro?.();
      });
    });
  }
   
  function enviar(payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }

  function desconectar() {
    tentativa++;
    handlers = null;
    codigoAtual = null;
    if (ws) {
      try { ws.close(1000, 'sair'); } catch {}
      ws = null;
    }
  }

  return {
    criarSala,
    conectar,
    enviar,
    desconectar,
    codigoAtivo: () => codigoAtual,
    conectado: () => Boolean(ws && ws.readyState === WebSocket.OPEN),
  };
})();
