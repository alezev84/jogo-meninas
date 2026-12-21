'use strict';
/* Moedas 🪙 (versão de teste): ganhar e acompanhar. Ainda não há loja.
   Guardadas por perfil neste aparelho (Dados). Com o Supabase, o servidor passa a guardar e conferir.
   Regras (ajuste os números em MOEDAS_REGRAS):
   - vitória: educativos valem mais; empate vale pouco; quem perde não ganha (nem perde);
   - 1ª vitória do dia: bônus; meta da semana: vencer em 5 jogos diferentes;
   - contra abuso: depois de 10 prêmios no dia, e a partir do 3º prêmio seguido no mesmo jogo, o ganho cai pela metade. */

const MOEDAS_REGRAS = {
  base: { educativo: 10, estrategia: 8, comum: 5 },
  empate: 2,
  bonusDia: 10,
  metaSemana: { jogos: 5, premio: 30 },
  limiteDia: 10,
  seguidosNoMesmoJogo: 3,
  porAcertoEducativo: 1,   // quiz/tabuada: 4 + 1 por acerto (até 10 acertos)
};
const MOEDAS_CATEGORIA = {
  educativo: ['quiz', 'tabuada', 'pistas', 'adedonha', 'numeros'],
  estrategia: ['xadrez', 'naval', 'linha4'],
};

const Moedas = (() => {
  const CHAVE = 'moedas.v1';
  const hoje = () => new Date().toLocaleDateString('sv');   // AAAA-MM-DD no horário do aparelho
  const semanaDe = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toLocaleDateString('sv'); };   // segunda-feira da semana
  const nomeJogo = id => JOGOS[id]?.nome ?? id;
  const categoriaDe = id => Object.entries(MOEDAS_CATEGORIA).find(([, ids]) => ids.includes(id))?.[0] ?? 'comum';

  function ler() {   // sempre validado: dado salvo pode estar velho ou mexido
    const b = Dados.ler(CHAVE) ?? {};
    const n = (v, max = 1e9) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
    return {
      saldo: n(b.saldo), total: n(b.total), dia: typeof b.dia === 'string' ? b.dia : '', premiosDia: n(b.premiosDia, 1e4),
      seguido: { jogo: typeof b.seguido?.jogo === 'string' ? b.seguido.jogo : '', n: n(b.seguido?.n, 1e4) },
      semana: { id: typeof b.semana?.id === 'string' ? b.semana.id : '', jogos: Array.isArray(b.semana?.jogos) ? b.semana.jogos.filter(x => typeof x === 'string').slice(0, 30) : [], paga: Boolean(b.semana?.paga) },
      historico: (Array.isArray(b.historico) ? b.historico : []).filter(h => h && Number.isFinite(h.v)).slice(0, 20).map(h => ({ t: String(h.t ?? '').slice(0, 20), jogo: String(h.jogo ?? '').slice(0, 30), v: Math.floor(h.v), m: String(h.m ?? '').slice(0, 60) })),
    };
  }

  const saldo = () => ler().saldo;

  /* Chamado quando o jogo mostra um resultado. `cl` = classificação do modal; `texto` = texto do resultado.
     Devolve { ganho, linhas } para o modal mostrar, ou null se não houve prêmio. */
  function premiar(cl, texto = '') {
    const jogo = typeof jogoAberto === 'string' ? jogoAberto : '';
    if (!jogo || cl.titulo === 'Fim de jogo') return null;
    const empate = cl.icone === '🤝';
    const cat = categoriaDe(jogo);
    const d = ler(), dia = hoje(), semana = semanaDe();
    if (d.dia !== dia) { d.dia = dia; d.premiosDia = 0; }
    if (d.semana.id !== semana) d.semana = { id: semana, jogos: [], paga: false };

    let base = empate ? MOEDAS_REGRAS.empate : MOEDAS_REGRAS.base[cat];
    const acerto = cat === 'educativo' && !empate && texto.match(/(\d+)\s*\/\s*(\d+)/);
    if (acerto) base = 4 + Math.min(10, Number(acerto[1])) * MOEDAS_REGRAS.porAcertoEducativo;
    let fator = 1;
    const linhas = [];
    if (d.premiosDia >= MOEDAS_REGRAS.limiteDia) { fator /= 2; linhas.push('Muitas partidas hoje: ganho reduzido.'); }
    const mesmo = d.seguido.jogo === jogo ? d.seguido.n : 0;
    if (mesmo + 1 >= MOEDAS_REGRAS.seguidosNoMesmoJogo) { fator /= 2; linhas.push('Que tal variar de jogo? Repetir rende menos.'); }
    let ganho = Math.max(1, Math.floor(base * fator));
    const motivos = [empate ? 'Empate' : 'Vitória'];

    if (!d.historico.some(h => h.t.startsWith(dia) && h.v > 0)) { ganho += MOEDAS_REGRAS.bonusDia; linhas.push(`Primeira do dia: +${MOEDAS_REGRAS.bonusDia} 🪙`); }
    if (!empate && !d.semana.jogos.includes(jogo)) d.semana.jogos.push(jogo);
    if (!d.semana.paga && d.semana.jogos.length >= MOEDAS_REGRAS.metaSemana.jogos) {
      d.semana.paga = true; ganho += MOEDAS_REGRAS.metaSemana.premio; linhas.push(`Meta da semana cumprida: +${MOEDAS_REGRAS.metaSemana.premio} 🪙`);
    }
    d.saldo += ganho; d.total += ganho; d.premiosDia++;
    d.seguido = { jogo, n: mesmo + 1 };
    d.historico.unshift({ t: `${dia} ${new Date().toTimeString().slice(0, 5)}`, jogo: nomeJogo(jogo), v: ganho, m: motivos[0] });
    d.historico.length = Math.min(d.historico.length, 20);
    Dados.gravar(CHAVE, d);
    atualizar();
    return { ganho, linhas };
  }

  /* ---------- tela ---------- */
  function atualizar() {
    const alvo = document.getElementById('carteira-saldo');
    if (alvo) alvo.textContent = String(saldo());
  }

  function abrirCarteira() {
    const d = ler();
    const semanaAtual = d.semana.id === semanaDe() ? d.semana : { jogos: [], paga: false };
    const meta = MOEDAS_REGRAS.metaSemana;
    const hojeGanho = d.historico.filter(h => h.t.startsWith(hoje()) && h.v > 0).reduce((s, h) => s + h.v, 0);
    const caixa = el('dialog', { className: 'ajuda' },
      el('h2', { textContent: `🪙 ${d.saldo} moedas` }),
      el('p', { textContent: `Hoje: +${hojeGanho} · Total já ganho: ${d.total}` }),
      el('p', { textContent: `Meta da semana: vença em ${meta.jogos} jogos diferentes (${Math.min(meta.jogos, semanaAtual.jogos.length)}/${meta.jogos})${semanaAtual.paga ? ' ✅' : ` e ganhe ${meta.premio} 🪙`}.` }),
      el('h3', { textContent: 'Últimos prêmios' }),
      d.historico.length
        ? el('ul', { className: 'carteira-lista' }, ...d.historico.slice(0, 10).map(h => el('li', { textContent: `+${h.v} 🪙 · ${h.jogo} (${h.m}) · ${h.t.slice(5)}` })))
        : el('p', { textContent: 'Ainda não há prêmios. Vença um jogo para começar!' }),
      el('p', { className: 'carteira-nota', textContent: 'Educativos rendem mais. A loja vem em breve.' }),
      el('button', { type: 'button', textContent: 'Fechar', onclick: () => caixa.close() }));
    caixa.addEventListener('close', () => caixa.remove());
    caixa.addEventListener('click', e => { if (e.target === caixa) caixa.close(); });
    document.body.append(caixa);
    caixa.showModal();
  }

  document.getElementById('carteira-abrir')?.addEventListener('click', abrirCarteira);
  const tela = document.getElementById('tela-jogos');
  if (tela) new MutationObserver(atualizar).observe(tela, { attributes: true, attributeFilter: ['class'] });   // troca de perfil: atualiza o saldo ao voltar aos jogos
  atualizar();

  return { premiar, saldo, atualizar, abrirCarteira };
})();
