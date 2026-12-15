'use strict';
/* Batalha naval. REGRAS em funções puras, TELA só desenha. Mar = 64 casas numeradas de 0 a 63. */

/* ---------- 1. Regras (ficam em regras-naval.js, as mesmas da sala online) ---------- */
const { REGRAS_NAVAL, L, CASAS, linhaDe, colunaDe, nomeCasa, vizinhas, casasDoNavio, cabeNavio, sortearFrota, arrumar, afundou, atirar, visaoDoAtirador } = RegrasNaval;

/* ---------- 2. Computador (recebe só a VISÃO do atirador: não espia os seus navios) ---------- */
function tiroDoComputador(mapa, tamanhos, nivel) {
  const livres = [...mapa.keys()].filter(i => !mapa[i]);
  const sorteio = lista => lista[Math.floor(Math.random() * lista.length)];
  if (nivel === 'facil') {
    const perto = mapa.flatMap((v, i) => v === 'acerto' ? vizinhas(i).filter(j => !mapa[j]) : []);
    return perto.length && Math.random() > .4 ? sorteio(perto) : sorteio(livres);
  }
  // Esperto: conta de quantas formas os navios restantes cabem em cada casa. Posições que passam por acertos pesam muito mais.
  const peso = Array(CASAS).fill(0);
  for (const tamanho of tamanhos) for (const vertical of [true, false]) for (let i = 0; i < CASAS; i++) {
    const casas = casasDoNavio(i, tamanho, vertical);
    if (!casas || casas.some(j => mapa[j] === 'agua' || mapa[j] === 'afundado')) continue;
    const acertos = casas.filter(j => mapa[j] === 'acerto').length;
    casas.forEach(j => { peso[j] += 20 ** acertos; });
  }
  const melhor = Math.max(...livres.map(i => peso[i]));
  return sorteio(livres.filter(i => peso[i] === melhor));
}

/* ---------- 3. Tela ---------- */
const CHAVE_NAVAL = 'naval.v1';
const ajustesNaval = { navalModo: 'robo', navalNivel: 'facil' };
let naval = null, telaNaval = null, esperaNaval = null;

const navalDupla = () => ajustesNaval.navalModo === 'amiga';
const nomeNaval = i => navalDupla() ? `Jogadora ${i + 1}` : i === 0 ? 'Você' : 'Robô';
// fases: arrumar -> (passe) -> jogar -> (troca -> passe) -> fim

function novaNaval() {
  clearTimeout(esperaNaval);
  if (ajustesNaval.navalModo === 'online') return NavalOnline.abrir();
  NavalOnline.fechar();
  try {
    naval = { frotas: [sortearFrota(), sortearFrota()], tiros: [[], []], vez: 0, vencedor: null };
    telaNaval = { fase: navalDupla() ? 'passe' : 'arrumar', depois: 'arrumar', dono: 0, escolhido: null, frase: '' };
    $('nav-nivel').classList.toggle('hidden', navalDupla());
    desenharNaval();
  } catch (erro) {
    console.error(erro);
    avisar('Não deu para começar a batalha. Toque em “Outra partida”.');
  }
}

function arrumarNavio(casa) {
  const { escolhido, frase } = arrumar(naval.frotas[telaNaval.dono], telaNaval.escolhido, casa);
  Object.assign(telaNaval, { escolhido, frase });
}

function disparar(casa) {
  const quem = naval.vez, tiro = atirar(naval, casa);
  if (!tiro) return;
  naval = tiro.estado;
  const texto = { agua: 'Água! 💦', acertou: 'Acertou! 💥', afundou: `Afundou o ${tiro.navio?.nome}! 🚢` }[tiro.resultado];
  telaNaval.frase = `${nomeNaval(quem)}: ${texto}`;
  if (naval.vencedor !== null) {
    telaNaval.fase = 'fim';
    telaNaval.dono = naval.vencedor;
    if (!navalDupla()) contarResultado(CHAVE_NAVAL, naval.vencedor === 0);
  } else if (navalDupla() && naval.vez !== quem) telaNaval.fase = 'troca';
  desenharNaval();
  seguirNaval();
}

function seguirNaval() {
  clearTimeout(esperaNaval);
  if (navalDupla() || naval.vencedor !== null || naval.vez !== 1) return;
  esperaNaval = setTimeout(() => {
    const [minha] = naval.frotas;
    const restantes = minha.filter(n => !afundou(n, naval.tiros[1])).map(n => n.casas.length);
    disparar(tiroDoComputador(visaoDoAtirador(minha, naval.tiros[1]), restantes, ajustesNaval.navalNivel));
  }, 900);
}

const SINAL = { agua: '•', acerto: '✕', afundado: '✕' };
const DESCRICAO = { '': 'não atirada', agua: 'água', acerto: 'acerto', afundado: 'navio afundado', navio: 'navio' };

function desenharNaval() {
  const { fase, dono, escolhido, frase } = telaNaval;
  const eu = navalDupla() ? (fase === 'troca' ? 1 - naval.vez : fase === 'jogar' ? naval.vez : dono) : 0;
  const arrumando = fase === 'arrumar', escondido = fase === 'passe';
  const alvo = 1 - eu;
  const visao = visaoDoAtirador(naval.frotas[alvo], naval.tiros[eu]);

  // mar grande: na arrumação é o meu; na batalha é o do adversário
  $('nav-mar').classList.toggle('hidden', escondido);
  [...$('nav-mar').children].forEach((casa, i) => {
    let estado = visao[i], travada = estado !== '' || fase !== 'jogar' || naval.vez !== eu;
    let marcado = false;
    if (arrumando) {
      const navio = naval.frotas[dono].find(n => n.casas.includes(i));
      estado = navio ? 'navio' : '';
      marcado = navio?.nome === escolhido && Boolean(navio);
      travada = false;
    } else if (fase === 'fim' && !estado && naval.frotas[alvo].some(n => n.casas.includes(i))) estado = 'navio';
    casa.className = `${estado}${marcado ? ' sel' : ''}${!arrumando && i === naval.tiros[eu].at(-1) ? ' ultimo' : ''}`;
    casa.textContent = SINAL[estado] ?? '';
    casa.setAttribute('aria-disabled', String(travada));      // aria-disabled mantém o foco do teclado
    casa.setAttribute('aria-label', `${nomeCasa(i)}: ${DESCRICAO[estado]}${marcado ? ', escolhido' : ''}`);
  });

  // lista de navios: os meus na arrumação, os do adversário na batalha
  const lista = naval.frotas[arrumando ? dono : alvo];
  $('nav-frota').classList.toggle('hidden', escondido);
  $('nav-frota').replaceChildren(...lista.map(n => el('li', {
    className: !arrumando && afundou(n, naval.tiros[eu]) ? 'fora' : '',
    textContent: `${n.nome} ${'■'.repeat(n.casas.length)}`,
  })));

  // mar pequeno: onde o adversário já atirou em mim
  const semMini = arrumando || escondido;
  $('nav-meu').classList.toggle('hidden', semMini);
  $('nav-titulo-meu').classList.toggle('hidden', semMini);
  const recebidos = visaoDoAtirador(naval.frotas[eu], naval.tiros[alvo]);
  [...$('nav-meu').children].forEach((casa, i) => {
    const estado = recebidos[i] || (naval.frotas[eu].some(n => n.casas.includes(i)) ? 'navio' : '');
    casa.className = `${estado}${i === naval.tiros[alvo].at(-1) ? ' ultimo' : ''}`;
    casa.textContent = SINAL[estado] ?? '';
  });
  const inteiros = naval.frotas[eu].filter(n => !afundou(n, naval.tiros[alvo])).length;
  $('nav-meu').setAttribute('aria-label', `Meu mar: ${inteiros} navios inteiros`);

  $('nav-vez').textContent = fase === 'passe' ? `Passe o aparelho para a ${nomeNaval(dono)}.`
    : arrumando ? frase || `${navalDupla() ? `${nomeNaval(dono)}, e` : 'E'}sconda seus navios. Toque num navio para mudar.`
    : fase === 'fim' ? `${frase} ${naval.vencedor === 0 && !navalDupla() ? 'Você venceu' : `${nomeNaval(naval.vencedor)} venceu`}! 🏆`
    : fase === 'troca' ? frase
    : `${frase} ${!navalDupla() && naval.vez === 1 ? 'Vez do Robô…' : `${navalDupla() ? `Vez da ${nomeNaval(eu)}` : 'Sua vez'}: atire!`}`;

  $('nav-arrumar').classList.toggle('hidden', !arrumando);
  const seguir = $('nav-seguir');
  seguir.classList.toggle('hidden', fase !== 'passe' && fase !== 'troca');
  seguir.textContent = fase === 'passe' ? '👀 Estou pronta' : 'Passar a vez →';

  const p = lerPlacar(CHAVE_NAVAL);
  $('nav-placar').textContent = navalDupla() ? '' : `Suas vitórias: ${p.vitorias} · derrotas: ${p.derrotas}`;
}

/* ---------- 4. Eventos ---------- */
// As 64 casas são criadas uma única vez; depois só mudam de classe (rápido e sem perder o foco)
$('nav-mar').append(...Array.from({ length: CASAS }, (_, i) => {
  const casa = el('button', { type: 'button', tabIndex: i ? -1 : 0 });
  casa.dataset.i = i;
  return casa;
}));
$('nav-meu').append(...Array.from({ length: CASAS }, () => el('span')));

$('nav-mar').addEventListener('click', e => {
  const botao = e.target.closest('button');
  if (!botao || botao.getAttribute('aria-disabled') === 'true') return;
  const casa = Number(botao.dataset.i);
  if (NavalOnline.aberta()) return NavalOnline.tocar(casa);
  if (telaNaval.fase === 'arrumar') { arrumarNavio(casa); desenharNaval(); } else disparar(casa);
});
// Teclado: um único Tab entra no mar e as setas andam pelas casas
$('nav-mar').addEventListener('keydown', e => {
  const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -L, ArrowDown: L }[e.key];
  const i = Number(e.target.dataset.i);
  if (!passo || Number.isNaN(i)) return;
  e.preventDefault();
  const novo = i + passo;
  if (novo < 0 || novo >= CASAS || (Math.abs(passo) === 1 && linhaDe(novo) !== linhaDe(i))) return;
  const casas = $('nav-mar').children;
  casas[i].tabIndex = -1; casas[novo].tabIndex = 0; casas[novo].focus();
});
$('nav-sortear').addEventListener('click', () => {
  if (NavalOnline.aberta()) return NavalOnline.sortear(); naval.frotas[telaNaval.dono] = sortearFrota(); telaNaval.escolhido = null; telaNaval.frase = ''; desenharNaval(); });
$('nav-pronto').addEventListener('click', () => {
  if (NavalOnline.aberta()) return NavalOnline.pronto();
  Object.assign(telaNaval, { escolhido: null, frase: '' });
  if (!navalDupla()) telaNaval.fase = 'jogar';
  else if (telaNaval.dono === 0) Object.assign(telaNaval, { fase: 'passe', depois: 'arrumar', dono: 1 });
  else Object.assign(telaNaval, { fase: 'passe', depois: 'jogar', dono: 0 });
  desenharNaval();
});
$('nav-seguir').addEventListener('click', () => {
  if (telaNaval.fase === 'troca') Object.assign(telaNaval, { fase: 'passe', depois: 'jogar', dono: naval.vez });
  else Object.assign(telaNaval, { fase: telaNaval.depois, frase: '' });
  desenharNaval();
});
$('nav-outra').addEventListener('click', () => (NavalOnline.aberta() ? NavalOnline.recomecar() : novaNaval()));
$('nav-ajustes').addEventListener('change', novaNaval);

JOGOS.naval = {
  nome: 'Batalha naval', icone: '🚢',
  ajuda: [
    'Primeiro esconda seus 5 navios: toque num navio e depois no mar para mover; toque nele de novo para girar.',
    'Depois atire no mar do adversário. ✕ é acerto, • é água.',
    'Acertou? Atira de novo!',
    'Os navios nunca se encostam, nem na diagonal. Quando um afunda, a água em volta aparece.',
    'Vence quem afundar os 5 navios primeiro.',
    'Online: uma pessoa cria a sala e passa o código; a outra entra com ele. Cada uma esconde seus navios no próprio aparelho.',
  ],
  iniciar() {
    const modo = escolha(ajustesNaval, 'Jogar contra', 'navalModo', [['robo','Robô'],['amiga','Amiga'],['online','Online']]);
    const nivel = escolha(ajustesNaval, 'Robô', 'navalNivel', [['facil','Fácil'],['esperto','Esperto']]);
    nivel.id = 'nav-nivel';
    $('nav-ajustes').replaceChildren(modo, nivel);
    novaNaval();
  },
  parar() { clearTimeout(esperaNaval); NavalOnline.fechar(); },
};
