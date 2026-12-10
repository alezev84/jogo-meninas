'use strict';
/* Tela "Quem vai brincar?". Usa Dados (dados.js) e o desenho do avatar (avatar.js).
   Trocar de perfil recarrega a página: assim nenhum jogo fica com dados da outra criança. */

const SESSAO_PERFIL = 'perfilEscolhido';
let editando = null;   // id em edição, 'novo' ou null
let confirmarApagar = false;

const jaEscolheu = () => { try { return Boolean(sessionStorage.getItem(SESSAO_PERFIL)); } catch { return false; } };
const marcarEscolha = () => { try { sessionStorage.setItem(SESSAO_PERFIL, '1'); } catch { /* sem sessão: só pergunta de novo */ } };

function entrarComo(id) {
  const p = Dados.perfis();
  if (!Dados.salvarPerfis({ ...p, ativo: id })) { avisar('Este navegador não deixou salvar.'); return; }
  marcarEscolha();
  if (id === Dados.ativo) { $('perfis').close(); desenharBotaoPerfil(); }
  else location.reload();
}

function desenharBotaoPerfil() {
  const p = Dados.perfis();
  const atual = p.lista.find(x => x.id === p.ativo);
  $('trocar-perfil').textContent = atual ? `👤 ${atual.apelido} · trocar` : '👤 Quem vai brincar?';
}

function desenharPerfis() {
  const { lista, ativo } = Dados.perfis();
  $('perfis-lista').replaceChildren(...lista.map(({ id, apelido }) => {
    const rosto = el('canvas', { width: 64, height: 64 });
    rosto.setAttribute('aria-hidden', 'true');
    desenharAvatar(rosto, validar(Dados.ler(CHAVE, id)?.atual));
    const entrar = el('button', { type: 'button', className: 'perfil' }, rosto, el('span', { textContent: apelido }));
    entrar.dataset.entrar = id;
    if (id === ativo) entrar.setAttribute('aria-current', 'true');
    const editar = el('button', { type: 'button', textContent: '✏️', ariaLabel: `Editar o perfil de ${apelido}` });
    editar.dataset.editar = id;
    return el('li', {}, entrar, editar);
  }));
  const formAberto = editando !== null || !lista.length;
  $('perfil-form').classList.toggle('hidden', !formAberto);
  $('perfil-novo').classList.toggle('hidden', formAberto || lista.length >= MAX_PERFIS);
  $('perfil-fechar').classList.toggle('hidden', !lista.length);
  $('perfil-apagar').classList.toggle('hidden', !(editando > 1));
  $('perfil-apagar').textContent = confirmarApagar ? '⚠️ Toque de novo para apagar tudo' : '🗑️ Apagar perfil';
  $('perfis-vazio').classList.toggle('hidden', Boolean(lista.length));
}

function abrirForm(alvo) {
  editando = alvo;
  confirmarApagar = false;
  $('perfil-apelido').value = Dados.perfis().lista.find(x => x.id === alvo)?.apelido ?? '';
  desenharPerfis();
  $('perfil-apelido').focus();
}

function abrirPerfis() {
  editando = null;
  confirmarApagar = false;
  desenharPerfis();
  if (!$('perfis').open) $('perfis').showModal();
}

$('trocar-perfil').addEventListener('click', abrirPerfis);
$('perfil-novo').addEventListener('click', () => abrirForm('novo'));
$('perfil-fechar').addEventListener('click', () => { marcarEscolha(); $('perfis').close(); });
// sem nenhum perfil ainda, o Esc não fecha
$('perfis').addEventListener('cancel', e => { if (!Dados.perfis().lista.length) e.preventDefault(); });
$('perfis-lista').addEventListener('click', e => {
  const dados = e.target.closest('button')?.dataset;
  if (dados?.entrar) entrarComo(Number(dados.entrar));
  else if (dados?.editar) abrirForm(Number(dados.editar));
});
$('perfil-form').addEventListener('submit', e => {
  e.preventDefault();
  const apelido = $('perfil-apelido').value.trim().slice(0, 12);
  if (!apelido) { avisar('Escreva um apelido.'); return; }
  const p = Dados.perfis();
  const repetido = p.lista.some(x => x.id !== editando && x.apelido.toLocaleLowerCase() === apelido.toLocaleLowerCase());
  if (repetido) { avisar('Já existe um perfil com esse apelido.'); return; }
  if (Number.isInteger(editando)) {
    Dados.salvarPerfis({ ...p, lista: p.lista.map(x => x.id === editando ? { ...x, apelido } : x) });
    desenharBotaoPerfil();
    abrirPerfis();
    return;
  }
  const id = p.lista.length ? p.proximo : 1;   // o primeiro perfil herda o que já estava salvo
  if (!Dados.salvarPerfis({ ...p, lista: [...p.lista, { id, apelido }], proximo: Math.max(p.proximo, id + 1) })) { avisar('Este navegador não deixou salvar.'); return; }
  entrarComo(id);
});
$('perfil-apagar').addEventListener('click', () => {
  if (!confirmarApagar) { confirmarApagar = true; desenharPerfis(); return; }
  const p = Dados.perfis(), lista = p.lista.filter(x => x.id !== editando);
  const eraAtivo = editando === Dados.ativo;
  Dados.apagarPerfil(editando);
  Dados.salvarPerfis({ ...p, lista, ativo: eraAtivo ? lista[0]?.id ?? 1 : p.ativo });
  if (eraAtivo) location.reload(); else abrirPerfis();
});

try {
  desenharBotaoPerfil();
  const { length } = Dados.perfis().lista;
  if (!length || (length > 1 && !jaEscolheu())) abrirPerfis();
} catch (erro) {
  console.error(erro);
  avisar('Os perfis não abriram. Recarregue a página.');
}
