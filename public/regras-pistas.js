'use strict';
/* Regras puras do jogo das 3 pistas. Usadas pelo navegador (e, no online, pelo servidor). */
(() => {
  const PIS = { pontos: [3, 2, 1], maxTexto: 30, rodadas: [5, 8, 10] };

  // minúsculas, sem acento nem pontuação, espaços únicos
  const pisNorm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const semArtigo = s => s.replace(/^(o|a|os|as|um|uma) /, '');

  // Resposta EXATA: acento, maiúscula e artigo ("o elefante") não importam; errar letra ou usar plural não vale.
  function pisConfere(resposta, item) {
    const r = semArtigo(pisNorm(resposta));
    if (!r) return false;
    return [item.resposta, ...(item.aceitas ?? [])].some(alvo => r === semArtigo(pisNorm(alvo)));
  }

  // Sequência de vezes de uma rodada. Solo: dica 1, 2, 3. Duelo: quem começa alterna; a 3ª dica vale para os dois.
  function pisTurnos(jogadores, inicio = 0) {
    if (jogadores === 1) return [{ dica: 0, j: 0 }, { dica: 1, j: 0 }, { dica: 2, j: 0 }];
    const o = 1 - inicio;
    return [{ dica: 0, j: inicio }, { dica: 1, j: o }, { dica: 2, j: inicio }, { dica: 2, j: o }];
  }
  const pisPontos = dica => PIS.pontos[dica] ?? 0;

  globalThis.RegrasPistas = { PIS, pisNorm, pisConfere, pisTurnos, pisPontos };
})();
