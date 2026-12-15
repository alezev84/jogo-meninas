'use strict';
/* Regras da batalha naval em funções puras. Usadas pelo aparelho (naval.js, naval-online.js)
   e pela sala online (src/worker.js), para os dois sempre concordarem. Mar = 64 casas, de 0 a 63. */
globalThis.RegrasNaval = (() => {
  const REGRAS_NAVAL = {
    lado: 8,
    repeteAoAcertar: true,
    navios: [['Porta-aviões', 4], ['Cruzador', 3], ['Submarino', 3], ['Lancha', 2], ['Bote', 2]],
  };
  const L = REGRAS_NAVAL.lado, CASAS = L * L;
  const linhaDe = i => Math.floor(i / L), colunaDe = i => i % L;
  const nomeCasa = i => `${'ABCDEFGH'[colunaDe(i)]}${linhaDe(i) + 1}`;

  // Casas vizinhas (com ou sem as diagonais)
  function vizinhas(i, diagonais = false) {
    const passos = [[-1, 0], [1, 0], [0, -1], [0, 1], ...(diagonais ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [])];
    return passos.map(([dl, dc]) => [linhaDe(i) + dl, colunaDe(i) + dc])
      .filter(([l, c]) => l >= 0 && l < L && c >= 0 && c < L).map(([l, c]) => l * L + c);
  }
  // Casas ocupadas por um navio, ou null se ele sair do mar
  function casasDoNavio(inicio, tamanho, vertical) {
    if (!Number.isInteger(inicio) || inicio < 0 || inicio >= CASAS) return null;
    const fim = (vertical ? linhaDe(inicio) : colunaDe(inicio)) + tamanho;
    return fim > L ? null : Array.from({ length: tamanho }, (_, k) => inicio + k * (vertical ? L : 1));
  }
  // Navios não podem se encostar, nem na diagonal
  function cabeNavio(frota, casas, ignorar) {
    if (!casas) return false;
    const proibidas = new Set(frota.filter(n => n !== ignorar).flatMap(n => n.casas.flatMap(i => [i, ...vizinhas(i, true)])));
    return casas.every(i => !proibidas.has(i));
  }
  function sortearFrota() {
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const frota = [];
      const deuCerto = REGRAS_NAVAL.navios.every(([nome, tamanho]) => {
        const opcoes = [true, false].flatMap(vertical => [...Array(CASAS).keys()].map(i => ({ nome, vertical, casas: casasDoNavio(i, tamanho, vertical) })))
          .filter(o => cabeNavio(frota, o.casas));
        if (!opcoes.length) return false;
        frota.push(opcoes[Math.floor(Math.random() * opcoes.length)]);
        return true;
      });
      if (deuCerto) return frota;
    }
    throw new Error('Não foi possível montar a frota');
  }
  // Confere uma frota vinda de fora (a sala não confia no aparelho): devolve a frota limpa ou null
  function validarFrota(frota) {
    if (!Array.isArray(frota) || frota.length !== REGRAS_NAVAL.navios.length) return null;
    const limpa = [];
    for (const [nome, tamanho] of REGRAS_NAVAL.navios) {
      const n = frota.find(x => x?.nome === nome);
      if (!n || !Array.isArray(n.casas)) return null;
      const vertical = Boolean(n.vertical), casas = casasDoNavio(n.casas[0], tamanho, vertical);
      if (!casas || casas.length !== n.casas.length || casas.some((c, k) => c !== n.casas[k])) return null;
      if (!cabeNavio(limpa, casas)) return null;
      limpa.push({ nome, vertical, casas });
    }
    return limpa;
  }

  // Arrumação: toque num navio para escolher; toque no mar para mover; toque nele de novo para girar.
  // Muda a frota e devolve o navio escolhido e a frase para a tela.
  function arrumar(frota, escolhido, casa) {
    const tocado = frota.find(n => n.casas.includes(casa));
    const atual = frota.find(n => n.nome === escolhido);
    if (tocado && tocado !== atual) return { escolhido: tocado.nome, frase: `${tocado.nome}: toque no mar para mover, ou nele de novo para girar.` };
    if (!atual) return { escolhido, frase: 'Toque num navio para escolher.' };
    const vertical = tocado ? !atual.vertical : atual.vertical;
    const casas = casasDoNavio(tocado ? atual.casas[0] : casa, atual.casas.length, vertical);
    if (!cabeNavio(frota, casas, atual)) return { escolhido, frase: 'Aí não cabe: os navios não podem sair do mar nem se encostar.' };
    Object.assign(atual, { casas, vertical });
    return { escolhido, frase: `${atual.nome} no lugar!` };
  }

  const afundou = (navio, tiros) => navio.casas.every(i => tiros.includes(i));

  // tiros[j] = casas em que o jogador j já atirou (no mar do adversário)
  function atirar(e, casa) {
    const quem = e.vez, alvo = e.frotas[1 - quem];
    if (!Number.isInteger(casa) || casa < 0 || casa >= CASAS) return null;
    if (e.vencedor !== null || e.tiros[quem].includes(casa)) return null;
    const meus = [...e.tiros[quem], casa];
    const navio = alvo.find(n => n.casas.includes(casa));
    const resultado = !navio ? 'agua' : afundou(navio, meus) ? 'afundou' : 'acertou';
    const venceu = alvo.every(n => afundou(n, meus));
    const troca = !venceu && (resultado === 'agua' || !REGRAS_NAVAL.repeteAoAcertar);
    return { resultado, navio, estado: { ...e, tiros: e.tiros.map((t, i) => i === quem ? meus : t), vez: troca ? 1 - quem : quem, vencedor: venceu ? quem : null } };
  }

  // O que o atirador pode saber: água, acerto, afundado e a água em volta de navio afundado
  function visaoDoAtirador(frotaAlvo, tiros) {
    const mapa = Array(CASAS).fill('');
    for (const i of tiros) mapa[i] = frotaAlvo.some(n => n.casas.includes(i)) ? 'acerto' : 'agua';
    for (const n of frotaAlvo.filter(n => afundou(n, tiros))) {
      n.casas.forEach(i => { mapa[i] = 'afundado'; });
      n.casas.flatMap(i => vizinhas(i, true)).forEach(i => { if (!mapa[i]) mapa[i] = 'agua'; });
    }
    return mapa;
  }

  return { REGRAS_NAVAL, L, CASAS, linhaDe, colunaDe, nomeCasa, vizinhas, casasDoNavio, cabeNavio, sortearFrota, validarFrota, arrumar, afundou, atirar, visaoDoAtirador };
})();
