/* Ranking: geral, da semana e da turma. Tudo calculado no servidor a partir do XP gravado nos envios. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { criarOvo } from '../componentes/ovo.js';
import { cartaoOvoTurma } from './trilha.js';
import { criarCenaLogin } from '../componentes/cena-login.js';
import { icone } from '../componentes/icones.js';

const ESCOPOS = [['geral', 'Geral'], ['semana', 'Esta semana'], ['turma', 'Minha turma']];
let escopoAtual = 'geral';

function linhaRanking(l, escopo) {
  // título e moldura vêm da loja
  return el('li', { className: `linha-ranking${l.eu ? ' linha-eu' : ''}${l.posicao <= 3 ? ' top-' + l.posicao : ''}${l.moldura ? ' moldura-' + l.moldura : ''}` },
    el('span', { className: 'ranking-posicao' }, String(l.posicao)),
    el('span', { className: 'ranking-ovo' }, criarOvo(l.ovo, { animar: false, cor: l.cor, especie: l.especie, forma: l.forma })),
    el('a', { className: 'ranking-nome', href: '#perfil/' + l.id },
      el('span', {}, l.nome, l.eu ? el('small', {}, ' (você)') : null),
      l.titulo ? el('span', { className: 'titulo-jogador' }, l.titulo) : null),
    el('span', { className: 'ranking-nivel' }, `Nível ${l.nivel}`),
    el('span', { className: 'ranking-xp' }, `${l.xp} XP`, escopo === 'semana' ? el('small', {}, ' na semana') : null,
      escopo === 'turma' && l.xp_turma ? el('small', { className: 'ranking-partes' }, `trilha ${l.xp_trilha} + turma ${l.xp_turma}`) : null));
}

/* O pódio fica em cima do morro do mundo pintado, com pedestais de pedra do 1º ao 10º lugar.
   Uma escadinha só, subindo do 10º até o 1º (o mais alto, na ponta direita); do 4º ao 10º os pedestais são menores. Lugar sem ninguém aparece como vaga livre. */
const ORDEM_PODIO = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
function podio(linhas) {
  return el('section', { className: 'ranking-palco', 'aria-hidden': 'true' },
    podioLugares(ORDEM_PODIO.map(p => [linhas[p - 1], p])));
}

function podioLugares(ordem) {
  return el('div', { className: 'podio' }, ordem.map(([l, posicao]) => !l
    ? el('div', { className: `podio-lugar podio-vago lugar-${posicao}${posicao > 3 ? ' podio-pequeno' : ''}` },
        el('span', { className: 'podio-nome' }, 'Vaga livre'),
        el('div', { className: 'podio-degrau' }, el('span', { className: 'podio-medalha' }, String(posicao))))
    : el('a', { className: `podio-lugar lugar-${l.posicao}${l.posicao > 3 ? ' podio-pequeno' : ''}`, href: '#perfil/' + l.id },
      el('div', { className: 'podio-ovo' }, criarOvo(l.ovo, { cor: l.cor, especie: l.especie, forma: l.forma })),
      el('span', { className: 'podio-nome' }, l.nome),
      l.titulo && l.posicao <= 3 ? el('span', { className: 'titulo-jogador' }, l.titulo) : null,
      el('span', { className: 'podio-xp' }, `${l.xp} XP`),
      el('div', { className: 'podio-degrau' }, el('span', { className: 'podio-medalha' }, String(l.posicao))))));
}

async function conteudoRanking(escopo) {
  const dados = await api.ranking(escopo);
  if (dados.sem_turma) {
    return el('div', { className: 'cartao vazio' },
      el('p', {}, 'Você ainda não está em uma turma.'),
      el('p', { className: 'texto-2' }, 'Peça o código da turma ao seu professor. Ele é usado na hora de criar a conta.'));
  }
  if (!dados.linhas.length) return el('div', { className: 'cartao vazio' }, el('p', {}, 'Ninguém ganhou XP ainda nesse período. Que tal ser o primeiro?'));
  const lista = el('ol', { className: 'lista-ranking' }, dados.linhas.map(l => linhaRanking(l, escopo)));
  const fora = dados.eu && !dados.linhas.some(l => l.eu)
    ? el('ol', { className: 'lista-ranking lista-eu' }, linhaRanking(dados.eu, escopo)) : null;
  const temPodio = dados.linhas.length >= 1;
  return el('div', { className: `ranking-conteudo${temPodio ? ' com-podio' : ''}` },
    el('div', { className: 'ranking-coluna-palco' }, temPodio ? podio(dados.linhas) : null),
    el('div', { className: 'ranking-coluna-lista' }, ...(dados.ovos_turma || []).map(cartaoOvoTurma),
      el('section', { className: 'ranking-painel' }, el('h2', { className: 'ranking-painel-titulo' }, icone('trofeu', { tamanho: 20 }), 'Classificação'), lista, fora),
      escopo === 'semana' ? el('p', { className: 'nota-ranking' }, 'O ranking da semana recomeça toda segunda-feira à meia-noite.') : null,
      escopo === 'turma' ? el('p', { className: 'nota-ranking' }, 'Na turma, conta o XP da trilha mais o XP das atividades que o professor publicou.') : null));
}

export async function paginaRanking() {
  let trilha;
  try { trilha = await api.trilha(); }
  catch (erro) { if (erro.status === 401) { irPara('entrar'); return el('div'); } throw erro; }

  const area = el('div', { className: 'area-ranking', 'aria-live': 'polite' });
  const abas = el('div', { className: 'abas', role: 'tablist' });
  async function mostrar(escopo) {
    escopoAtual = escopo;
    abas.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.escopo === escopo)));
    area.replaceChildren(el('p', { className: 'carregando' }, 'Carregando…'));
    try { area.replaceChildren(await conteudoRanking(escopo)); }
    catch (erro) { area.replaceChildren(el('p', { className: 'aviso erro' }, erro.message)); }
  }
  ESCOPOS.forEach(([escopo, nome]) => {
    const b = el('button', { type: 'button', className: 'aba', role: 'tab', onclick: () => mostrar(escopo) }, nome);
    b.dataset.escopo = escopo;
    abas.append(b);
  });
  mostrar(escopoAtual);
  // o mesmo céu noturno das telas de entrada na tela toda, placa pendurada por correntes e painel de RPG
  const mundo = el('div', { className: 'ranking-mundo' },
    criarCenaLogin({ comOvo: false, morroEm: () => document.querySelector('.ranking-palco') }),
    el('div', { className: 'ranking-cena' },
      el('header', { className: 'ranking-placa' },
        el('h1', {}, 'Ranking'),
        el('p', {}, 'O XP conta só na primeira vez que você acerta.'),
        abas),
      area));
  return layoutApp(mundo, { ativo: 'ranking', jogador: trilha.jogador, largo: 'mundo' });
}
