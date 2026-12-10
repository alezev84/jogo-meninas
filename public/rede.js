'use strict';
/* Cliente WebSocket para salas em Durable Objects.
   Namespace isolado: RedeJogos */

const RedeJogos = (() => {
  let ws = null;
  let handlers = null;
  let codigoAtual = null;

  function wsUrl(codigo) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws/sala?codigo=${encodeURIComponent(codigo)}`;
  }

  async function criarSala() {
    const resp = await fetch('/api/sala/criar', { method: 'POST' });
    if (!resp.ok) throw new Error('Não foi possível criar a sala.');
    const data = await resp.json();
    return String(data.codigo || '').toUpperCase();
  }

  function conectar(codigo, callbacks) {
    desconectar();
    codigoAtual = String(codigo || '').trim().toUpperCase();
    handlers = callbacks || {};

    return new Promise((resolve, reject) => {
      let abriu = false;
      const socket = new WebSocket(wsUrl(codigoAtual));
      ws = socket;

      socket.addEventListener('open', () => {
        abriu = true;
        resolve(codigoAtual);
      });

      socket.addEventListener('message', ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        handlers.onMensagem?.(msg);
      });

      socket.addEventListener('close', ev => {
        if (ws === socket) ws = null;
        if (!abriu) reject(new Error('Falha ao conectar na sala.'));
        handlers.onFechar?.(ev);
      });

      socket.addEventListener('error', () => {
        if (!abriu) reject(new Error('Erro de conexão WebSocket.'));
        handlers.onErro?.();
      });
    });
  }

  function enviar(payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }

  function desconectar() {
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
