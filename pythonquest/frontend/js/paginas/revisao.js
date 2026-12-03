/* Revisar meus erros: os exercícios que o aluno já errou, para refazer em sequência.
   Um exercício sai da lista quando o aluno acerta de novo depois do último erro (regra no servidor,
   em servicos/painel.py). Refazer não dá XP: é só treino. */
import { el, irPara, plural } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { icone } from '../componentes/icones.js';
import { cartaoJogador } from './trilha.js';

const CHAVE = 'pq-revisao';

/* A fila de revisão fica nesta aba: o exercício usa para saber qual é o próximo da revisão. */
export function filaDeRevisao() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE)) || []; } catch { return []; }
}
function guardarFila(ids) {
  try { sessionStorage.setItem(CHAVE, JSON.stringify(ids)); } catch { /* sem armazenamento: volta para a lista a cada exercício */ }
}
export function proximoDaRevisao(atual) {
  const fila = filaDeRevisao();
  const i = fila.indexOf(atual);
  if (i === -1) return undefined;   // não está revisando este exercício
  return fila[i + 1] || null;        // null = acabou a fila
}

function itemDaRevisao(p) {
  const situacao = p.concluido
    ? 'Você já acertou. Acerte mais uma vez para tirar da lista.'
    : 'Ainda não concluído. Acerte para concluir e depois mais uma vez para revisar.';
  return el('li', { className: 'cartao item-revisao' },
    el('div', { className: 'item-revisao-texto' },
      el('p', { className: 'item-revisao-sala' }, p.sala),
      el('h3', {}, p.titulo),
      el('p', { className: 'texto-2' }, `${plural(p.erros, 'erro')}${p.erro_comum ? ` · mais comum: ${p.erro_comum}` : ''}`),
      el('p', { className: 'campo-ajuda' }, situacao)),
    el('a', { className: 'botao secundario pequeno', href: '#exercicio/' + encodeURIComponent(p.id) }, p.concluido ? 'Refazer' : 'Tentar'));
}

export async function paginaRevisao() {
  let dados, trilha;
  try { [dados, trilha] = await Promise.all([api.revisao(), api.trilha()]); }
  catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return layoutApp(el('p', { className: 'aviso erro' }, erro.message), { ativo: 'evolucao' });
  }
  const ids = dados.pendentes.map(p => p.id);
  guardarFila(ids);

  const topo = el('header', { className: 'revisao-topo' },
    el('h1', { className: 'titulo-pagina' }, 'Revisar meus erros'),
    el('p', { className: 'texto-2' }, 'Os exercícios em que você já errou. Refaça em sequência: cada um sai da lista quando você acerta de novo. Refazer não dá XP, mas deixa a matéria firme para as batalhas.'));

  const conteudo = dados.pendentes.length
    ? [el('div', { className: 'revisao-acoes' },
        el('a', { className: 'botao', href: '#exercicio/' + encodeURIComponent(ids[0]) }, `Começar revisão (${plural(ids.length, 'exercício')})`),
        dados.revisados ? el('span', { className: 'revisao-feitos' }, icone('certo', { tamanho: 20 }), `${plural(dados.revisados, 'revisado', 'revisados')}`) : null),
      el('ul', { className: 'lista-revisao' }, dados.pendentes.map(itemDaRevisao))]
    : [el('div', { className: 'cartao revisao-vazia' },
        icone('trofeu', { tamanho: 48 }),
        el('h2', {}, dados.revisados ? 'Tudo revisado!' : 'Nenhum erro para revisar'),
        el('p', { className: 'texto-2' }, dados.revisados
          ? `Você já revisou ${plural(dados.revisados, 'exercício')}. Quando errar algum, ele aparece aqui.`
          : 'Quando você errar um exercício, ele aparece aqui para treinar de novo.'),
        el('a', { className: 'botao', href: '#trilha' }, 'Voltar para a trilha'))];

  return layoutApp(el('div', { className: 'pagina-revisao' }, topo, conteudo), { ativo: 'evolucao', lateral: [cartaoJogador(trilha.jogador)] });
}
