/* Lojinha: o aluno gasta bytes com elixires de evolução, ninhos, cascas e escudos de sequência.
   Preço, saldo e requisitos são conferidos no servidor; aqui só mostramos o que ele respondeu. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { layoutApp } from '../componentes/layout.js';
import { criarOvo, criarCriatura } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { tocar } from '../componentes/som.js';
import { abrirModal } from '../componentes/modal.js';
import { soltarConfete } from '../componentes/confete.js';
import { criarElixir } from '../componentes/elixir.js';
import { cartaoJogador } from './trilha.js';

const SECOES = [
  ['evolucao', 'Elixires de evolução', 'Sua criatura nasce no fim da primeira sala. Dê um elixir para ela e ela evolui na hora: forma 2 e forma final.'],
  ['escudo', 'Escudo de sequência', 'Pulou um dia? O escudo é gasto sozinho e sua sequência continua.'],
  ['ninho', 'Ninhos', 'Onde o seu ovo fica e, depois que ela nasce, a sua criatura. Aparece na trilha, no perfil e no ranking.'],
  ['casca', 'Cascas', 'O desenho da casca. Depois que a criatura nasce, os pedaços da casca ficam do lado dela.']
];

function aparencia(dados, extra = {}) {
  return { animar: false, cor: sessao.usuario?.avatar, ninho: dados.equipado.ninho, casca: dados.equipado.casca,
    especie: dados.criatura?.especie, forma: dados.forma, ...extra };
}

const FORMA_DO_ITEM = { 'evolucao-2': 2, 'evolucao-3': 3 };

const nomeDoItem = item => item.nome;

/* "Evolui para Pythorn": para quem a criatura vira com esse elixir. */
function efeitoDoElixir(item, dados) {
  if (!dados.criatura) return null;
  return el('p', { className: 'efeito-elixir' }, 'Evolui para ', el('strong', {}, dados.criatura.formas[FORMA_DO_ITEM[item.id] - 1]));
}

function vitrineDoItem(item, dados) {
  if (item.categoria === 'escudo') return el('div', { className: 'loja-icone' }, icone('escudo', { tamanho: 56 }));
  if (item.categoria === 'evolucao')
    return el('div', { className: 'loja-previa loja-previa-elixir' }, criarElixir(FORMA_DO_ITEM[item.id], { rotulo: item.nome }));
  const previa = { ...dados, equipado: { ...dados.equipado, [item.categoria]: item.id } };
  return el('div', { className: 'loja-previa' }, criarOvo(dados.ovo, aparencia(previa)));
}

function botaoDoItem(item, dados, agir) {
  if (item.categoria === 'evolucao' && item.possui) return null;
  if (item.categoria !== 'escudo' && item.possui) {
    return item.equipado
      ? el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () => agir(() => api.equipar(item.categoria, null), `${item.nome} guardado.`) }, 'Tirar')
      : el('button', { type: 'button', className: 'botao contorno-verde pequeno', onclick: () => agir(() => api.equipar(item.categoria, item.id), `Agora seu ovo usa: ${item.nome}.`) }, 'Usar');
  }
  return el('button', { type: 'button', className: 'botao pequeno', disabled: !item.pode_comprar,
    onclick: () => agir(() => api.comprar(item.id), `Você comprou: ${nomeDoItem(item, dados)}!`,
      item.categoria === 'evolucao' ? novo => mostrarEvolucao(dados, novo, FORMA_DO_ITEM[item.id]) : null) },
    icone('moeda', { tamanho: 18 }), `${item.preco}`);
}

function cartaoItem(item, dados, agir) {
  const situacao = item.equipado ? el('span', { className: 'selo-item selo-uso' }, 'Em uso')
    : item.possui && item.categoria === 'evolucao' ? el('span', { className: 'selo-item selo-uso' }, 'Bebeu!')
    : item.possui && item.categoria !== 'escudo' ? el('span', { className: 'selo-item' }, 'Seu')
    : item.motivo ? el('span', { className: 'motivo-item' }, item.motivo) : null;
  return el('li', { className: `item-loja${item.equipado ? ' item-equipado' : ''}${!item.pode_comprar && !item.possui ? ' item-travado' : ''}` },
    vitrineDoItem(item, dados),
    el('div', { className: 'item-texto' },
      el('h3', {}, nomeDoItem(item, dados)),
      el('p', { className: 'texto-2' }, item.descricao),
      item.categoria === 'evolucao' && !item.possui ? efeitoDoElixir(item, dados) : null,
      situacao),
    botaoDoItem(item, dados, agir));
}

/* A cena do elixir: o frasco vira em cima da criatura, ela pisca em branco cada vez mais rápido
   (como nas evoluções dos jogos de monstrinho) e aparece na forma nova. */
function mostrarEvolucao(antes, depois, forma) {
  const { especie, formas } = depois.criatura;
  const de = formas[forma - 2], para = formas[forma - 1];
  const criatura = el('div', { className: 'evolucao-criatura' }, criarCriatura(especie, { forma: forma - 1, rotulo: de }));
  const frasco = el('div', { className: 'evolucao-frasco' }, criarElixir(forma));
  const palco = el('div', { className: 'evolucao-palco' }, criatura, frasco);
  const titulo = el('p', { className: 'ovo-nome' }, `${de} bebeu o elixir...`);
  const frase = el('p', { className: 'texto-2' }, 'Tem alguma coisa acontecendo!');
  const modal = abrirModal({
    titulo: 'Elixir de evolução',
    conteudo: el('div', { className: 'evolucao evolucao-elixir' }, palco, titulo, frase),
    acoes: [el('button', { className: 'botao', type: 'button', onclick: () => modal.fechar() }, 'Continuar')]
  });
  tocar('elixir');
  setTimeout(() => criatura.classList.add('evoluindo'), 1100);
  setTimeout(() => {
    criatura.classList.remove('evoluindo');
    criatura.replaceChildren(criarCriatura(especie, { forma, rotulo: para }));
    palco.classList.add('evoluiu');
    titulo.textContent = `${de} evoluiu para ${para}!`;
    frase.textContent = forma === 3 ? 'Essa é a forma final. Ela chegou ao máximo!' : 'Com o Elixir supremo, ela chega à forma final.';
    tocar('ovo');
    soltarConfete(80);
  }, 3300);
}

function conteudo(dados, agir, aviso) {
  const topo = el('section', { className: 'loja-topo' },
    el('div', { className: 'loja-palco' }, criarOvo(dados.ovo, { ...aparencia(dados), animar: true })),
    el('div', { className: 'loja-saldo' },
      el('p', { className: 'saldo-numero' }, icone('moeda', { tamanho: 32 }), el('span', {}, String(dados.saldo)), el('small', {}, 'bytes')),
      el('p', { className: 'texto-2' },
        `Você ganhou ${dados.ganhos.do_xp} bytes com XP e ${dados.ganhos.das_conquistas} com conquistas.`),
      el('p', { className: 'texto-2' }, 'Cada exercício novo que você acerta dá bytes (metade do XP). Refazer não dá.'),
      el('p', { className: 'loja-escudos' }, icone('escudo', { tamanho: 20 }),
        dados.escudos === 1 ? '1 escudo guardado' : `${dados.escudos} escudos guardados`)));
  const secoes = SECOES.map(([categoria, titulo, texto]) => el('section', { className: 'secao-loja' },
    el('h2', {}, titulo),
    el('p', { className: 'texto-2' }, texto),
    el('ul', { className: 'grade-loja' }, dados.itens.filter(i => i.categoria === categoria).map(i => cartaoItem(i, dados, agir)))));
  return el('div', {}, topo, aviso, ...secoes);
}

export async function paginaLoja() {
  let dados, trilha;
  try { [dados, trilha] = await Promise.all([api.loja(), api.trilha()]); }
  catch (erro) { if (erro.status === 401) { irPara('entrar'); return el('div'); } throw erro; }

  const area = el('div', { className: 'area-loja' });
  const lateral = el('div', {}, cartaoJogador({ ...trilha.jogador, bytes: dados.saldo }));
  const desenhar = (mensagem = null, erro = false) => {
    dados.ovo = trilha.ovo.estagio;
    const aviso = mensagem ? el('p', { className: `aviso${erro ? ' erro' : ''}`, role: 'status' }, mensagem) : null;
    area.replaceChildren(conteudo(dados, agir, aviso));
  };
  async function agir(pedido, sucesso, depois = null) {
    area.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      const antes = dados;
      dados = await pedido();
      if (depois) depois(dados, antes);
      if (sessao.usuario) Object.assign(sessao.usuario, dados.equipado); // o ovo da trilha já aparece com o item
      if (trilha.criatura) trilha.criatura.forma = dados.forma;
      trilha.jogador.sequencia.escudos = dados.escudos;
      lateral.replaceChildren(cartaoJogador({ ...trilha.jogador, bytes: dados.saldo }));
      desenhar(sucesso);
      tocar('moeda');
    } catch (e) {
      desenhar(e.message, true);
      tocar('bloqueado');
    }
  }
  desenhar();
  return layoutApp(el('div', { className: 'pagina-loja' },
    el('h1', { className: 'titulo-pagina' }, 'Lojinha'),
    el('p', { className: 'texto-2' }, 'Gaste seus bytes para evoluir sua criatura e deixar o ovo com a sua cara. A loja não vende XP, dica nem resposta.'),
    area), { ativo: 'loja', lateral: [lateral] });
}
