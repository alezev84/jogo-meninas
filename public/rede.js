'use strict';
/* Cliente WebSocket genérico para salas em Durable Objects.
   Suporta até 6 jogadores e múltiplos jogos via namespace RedeJogos. */

const RedeJogos = (() => {
  let ws = null;
  let handlers = null;
  let codigoAtual = null;
  let tentativa = 0; // muda a cada desconexão: cancela uma entrada que ainda estava sendo conferida

  const VOLTA_MS = 60000;                 // mesmo prazo do src/worker.js
  const FECHOU_SAIR = 4000, FECHOU_CANCELADA = 4002;
  let relogioFaixa = 0;

  // Identifica esta aba para a sala devolver o mesmo lugar depois de uma queda.
  const idAparelho = (() => {
    const novo = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      const salvo = sessionStorage.getItem('rede.id') || novo;
      sessionStorage.setItem('rede.id', salvo);
      return salvo;
    } catch { return novo; }
  })();

  // Faixa única de aviso: "Reconectando…" ou "Esperando fulano voltar".
  function faixa(texto) {
    let caixa = document.getElementById('faixa-rede');
    if (!caixa) {
      caixa = document.createElement('p');
      caixa.id = 'faixa-rede';
      caixa.setAttribute('role', 'status');
      document.body.append(caixa);
    }
    caixa.textContent = texto;
  }

  function limparFaixa() {
    clearInterval(relogioFaixa);
    faixa('');
  }

  // Contagem regressiva de quem caiu. Ao zerar, pede à sala para conferir o prazo.
  function esperarAusentes(ausentes = {}) {
    clearInterval(relogioFaixa);
    const restos = Object.values(ausentes);
    if (!restos.length) return faixa('');
    const fim = performance.now() + Math.min(...restos);
    const tique = () => {
      const s = Math.ceil((fim - performance.now()) / 1000);
      if (s > 0) return faixa(`📶 Alguém caiu. Esperando voltar: ${s} s`);
      limparFaixa();
      enviar({ tipo: 'sala_expirou' });
    };
    relogioFaixa = setInterval(tique, 1000);
    tique();
  }

  function wsUrl(codigo, opcoes = {}) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({ codigo, id: idAparelho });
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

    return abrirSocket(codigoAtual, cb, opcoes, minhaTentativa);
  }

  function abrirSocket(codigo, cb, opcoes, minhaTentativa) {
    return new Promise((resolve, reject) => {
      let abriu = false;
      const socket = new WebSocket(wsUrl(codigo, opcoes));
      ws = socket;

      socket.addEventListener('open', () => {
        abriu = true;
        resolve(codigo);
      });

      socket.addEventListener('message', ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (ws !== socket) return;
        if (msg.tipo === 'sala_cancelada') return encerrar(cb, msg.motivo);
        if (msg.ausentes) esperarAusentes(msg.ausentes);
        cb.onMensagem?.(msg);
      });

      socket.addEventListener('close', ev => {
        if (!abriu) return reject(new Error('Falha ao conectar na sala.'));
        if (ws !== socket) return;          // saímos de propósito ou já há outra conexão
        ws = null;
        if (ev.code === FECHOU_CANCELADA) return encerrar(cb, 'Partida cancelada, sem derrota.');
        reconectar(codigo, cb, opcoes, minhaTentativa);
      });

      socket.addEventListener('error', () => {
        if (!abriu) reject(new Error('Erro de conexão WebSocket.'));
      });
    });
  }

  function encerrar(cb, aviso) {
    desconectar();
    avisar(aviso);
    cb.onFechar?.({ aviso });
  }

  // Celular com a tela bloqueada ou Wi-Fi instável: tenta voltar ao mesmo lugar por 1 minuto.
  async function reconectar(codigo, cb, opcoes, minhaTentativa) {
    limparFaixa();
    faixa('📶 Conexão caiu. Reconectando…');
    const limite = Date.now() + VOLTA_MS;
    while (Date.now() < limite) {
      await new Promise(ok => setTimeout(ok, 2000));
      if (minhaTentativa !== tentativa) return;
      try {
        await conferirSala(codigo);
        if (minhaTentativa !== tentativa) return;
        await abrirSocket(codigo, cb, opcoes, minhaTentativa);
        faixa('');
        return;
      } catch (erro) {
        if (erro.aviso) return encerrar(cb, 'A sala foi encerrada.');
      }
    }
    if (minhaTentativa === tentativa) encerrar(cb, 'Não deu para voltar à sala.');
  }
   
  function enviar(payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }

  function desconectar() {
    tentativa++;
    limparFaixa();
    handlers = null;
    codigoAtual = null;
    if (ws) {
      try { ws.close(FECHOU_SAIR, 'sair'); } catch {}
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
