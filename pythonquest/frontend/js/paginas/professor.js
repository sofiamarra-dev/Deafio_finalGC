/* Painel do professor: abas na lateral e um seletor de turma no topo, comum a todas as abas.
   A turma e a aba ficam na URL: #professor/turma/3/visao. Recarregar mantém as duas.
   Cada aba mora num arquivo em js/paginas/professor/. Uma aba só entra aqui quando a funcionalidade dela existe. */
import { el, irPara } from '../util.js';
import { sessao } from '../estado.js';
import { api } from '../api.js';
import { layoutPublico } from '../componentes/layout.js';
import { icone } from '../componentes/icones.js';
import { abaTurmas } from './professor/turmas.js';
import { abaVisao } from './professor/visao.js';
import { abaAtividades } from './professor/atividades.js';
import { abaEdicao } from './professor/edicao.js';
import { abaConquistas } from './professor/conquistas.js';
import { abaGraficos } from './professor/graficos.js';
import { abaAlunos } from './professor/alunos.js';

/* [id na URL, nome, ícone, precisa de turma?, desenhar({ turmas, turma, parametros })] */
const ABAS = [
  ['turmas', 'Turmas', 'casa', false, abaTurmas],
  ['visao', 'Visão da turma', 'estrela', true, abaVisao],
  ['graficos', 'Gráficos', 'grafico', true, abaGraficos],
  ['alunos', 'Alunos', 'pessoa', true, abaAlunos],
  ['atividades', 'Atividades', 'prancheta', false, abaAtividades],
  ['edicao', 'Edição', 'livro', false, abaEdicao],
  ['conquistas', 'Conquistas', 'trofeu', false, abaConquistas],
];
const ABA_PADRAO = 'visao';
const CHAVE_TURMA = 'pq-professor-turma'; // última turma escolhida neste navegador (só para abrir nela)

function lembrarTurma(id) { try { localStorage.setItem(CHAVE_TURMA, String(id)); } catch { /* sem localStorage */ } }
function turmaLembrada() { try { return Number(localStorage.getItem(CHAVE_TURMA)) || null; } catch { return null; } }

function rota(turmaId, aba, ...resto) {
  return ['professor', ...(turmaId ? ['turma', turmaId] : []), aba, ...resto].join('/');
}

/* Lê a URL: #professor, #professor/turmas, #professor/turma/ID, #professor/turma/ID/ABA/... */
function lerParametros(parametros) {
  if (parametros[0] === 'turma' && parametros[1]) {
    return { turmaId: Number(parametros[1]), aba: parametros[2] || ABA_PADRAO, resto: parametros.slice(3) };
  }
  return { turmaId: null, aba: parametros[0] || null, resto: parametros.slice(1) };
}

function seletorDeTurma(turmas, turma, aba) {
  if (!turmas.length) return null;
  const select = el('select', { id: 'seletor-turma', 'aria-label': 'Turma' },
    turmas.map(t => el('option', { value: t.id, selected: turma && t.id === turma.id }, t.nome + (t.encerrada ? ' (encerrada)' : ''))));
  select.addEventListener('change', () => irPara(rota(select.value, aba)));
  return el('label', { className: 'prof-seletor' }, el('span', {}, 'Turma'), select);
}

function menuDeAbas(abaAtual, turma) {
  return el('nav', { className: 'prof-abas', 'aria-label': 'Partes do painel' },
    ABAS.map(([id, nome, ic]) => el('a', { className: 'menu-item', href: '#' + rota(turma?.id, id),
      'aria-current': id === abaAtual ? 'page' : null }, icone(ic, { tamanho: 24 }), el('span', {}, nome))));
}

function semTurma() {
  return el('div', { className: 'cartao vazio' },
    el('p', {}, 'Crie uma turma primeiro.'),
    el('a', { className: 'botao', href: '#professor/turmas' }, 'Ir para Turmas'));
}

function turmaNaoEncontrada() {
  return el('div', { className: 'cartao vazio' },
    el('p', { className: 'aviso erro' }, 'Turma não encontrada.'),
    el('a', { className: 'botao secundario', href: '#professor/turmas' }, 'Ver suas turmas'));
}

export async function paginaProfessor(...parametros) {
  let { turmaId, aba, resto } = lerParametros(parametros);
  const turmas = await api.turmasDoProfessor().catch(() => []);

  // Sem turma na URL: abre na última turma escolhida (ou na primeira) para a URL sempre dizer qual turma está aberta.
  if (!turmaId && turmas.length) {
    const lembrada = turmas.find(t => t.id === turmaLembrada()) || turmas[0];
    location.replace('#' + rota(lembrada.id, aba || ABA_PADRAO, ...resto));
    return el('div');
  }
  if (!aba) aba = turmas.length ? ABA_PADRAO : 'turmas';
  const definicao = ABAS.find(a => a[0] === aba) || ABAS.find(a => a[0] === ABA_PADRAO);
  aba = definicao[0];
  const turma = turmas.find(t => t.id === turmaId) || null;
  if (turma) lembrarTurma(turma.id);

  let conteudo;
  if (definicao[3] && !turmas.length) conteudo = semTurma();
  else if (turmaId && !turma) conteudo = turmaNaoEncontrada();
  else {
    try { conteudo = await definicao[4]({ turmas, turma, parametros: resto, rota: (...p) => rota(turma?.id, aba, ...p) }); }
    catch (erro) { conteudo = el('p', { className: 'aviso erro' }, erro.message); }
  }

  const sair = el('button', { className: 'botao secundario pequeno', type: 'button', onclick: async () => {
    await sessao.sair(); irPara('entrar');
  } }, 'Sair');

  return layoutPublico(el('div', { className: 'prof-painel' },
    menuDeAbas(aba, turma),
    el('div', { className: 'prof-area' },
      el('header', { className: 'prof-topo' },
        el('div', {}, el('h1', { className: 'titulo-pagina' }, definicao[1]),
          el('p', { className: 'texto-2' }, `Olá, ${sessao.usuario.nome}`)),
        el('div', { className: 'prof-topo-acoes' }, seletorDeTurma(turmas, turma, aba), sair)),
      conteudo)));
}
