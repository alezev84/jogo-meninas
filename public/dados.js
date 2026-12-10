'use strict';
/* ÚNICO lugar que fala com o armazenamento.
   Na versão com Supabase, é aqui que entra a sincronização com a nuvem.

   Perfis: cada criança tem as suas chaves ("p2:meuAvatar.v1"). O perfil 1 usa as chaves sem
   prefixo, então tudo que já estava salvo neste aparelho vira dele, sem migração. */
const CHAVE_PERFIS = 'perfis.v1';
const MAX_PERFIS = 4;

const Dados = {
  chaveDe: (chave, id) => id > 1 ? `p${id}:${chave}` : chave,
  lerCru(chave) {
    try { return JSON.parse(localStorage.getItem(chave)); }
    catch (erro) { console.warn('Dado ilegível:', chave, erro); return null; }
  },
  gravarCru(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch (erro) { console.warn('Não salvou:', chave, erro); return false; }
  },
  // Dado salvo é sempre validado
  perfis() {
    const p = this.lerCru(CHAVE_PERFIS);
    const lista = (Array.isArray(p?.lista) ? p.lista : [])
      .filter(x => Number.isInteger(x?.id) && x.id > 0 && typeof x.apelido === 'string' && x.apelido)
      .slice(0, MAX_PERFIS);
    const ativo = lista.some(x => x.id === p?.ativo) ? p.ativo : lista[0]?.id ?? 1;
    const proximo = Math.max(Number.isInteger(p?.proximo) ? p.proximo : 1, ...lista.map(x => x.id + 1));
    return { lista, ativo, proximo };
  },
  salvarPerfis(p) { return this.gravarCru(CHAVE_PERFIS, p); },
  apagarPerfil(id) {   // só perfis 2 em diante: o 1 guarda as chaves sem prefixo
    if (id <= 1) return;
    try { Object.keys(localStorage).filter(k => k.startsWith(`p${id}:`)).forEach(k => localStorage.removeItem(k)); }
    catch (erro) { console.warn('Não apagou:', erro); }
  },
  ler(chave, id = this.ativo) { return this.lerCru(this.chaveDe(chave, id)); },
  gravar(chave, valor) { return this.gravarCru(this.chaveDe(chave, this.ativo), valor); },
};
Dados.ativo = Dados.perfis().ativo;
