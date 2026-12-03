/* Lojinha: o aluno gasta bytes. Os itens ficam em quatro abas:
   Criatura (elixires), Sequência (escudo e conserto), Batalhas (cenário, golpe, comemoração) e Perfil (título, moldura).
   Preço, saldo e requisitos são conferidos no servidor; aqui só mostramos o que ele respondeu. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { layoutApp } from '../componentes/layout.js';
import { criarOvo, criarCriatura, CORES_OVO } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { tocar } from '../componentes/som.js';
import { abrirModal } from '../componentes/modal.js';
import { soltarConfete } from '../componentes/confete.js';
import { criarElixir } from '../componentes/elixir.js';
import { vestirBatalha } from '../componentes/cenario.js';
import { cartaoJogador } from './trilha.js';

/* [aba, nome da aba, ícone, [[categoria (ou lista de categorias), título da seção, explicação], ...]] */
const ABAS = [
  ['criatura', 'Criatura', 'evolucao', [
    ['evolucao', 'Elixires de evolução', 'Sua criatura nasce no fim da primeira sala. Dê um elixir e ela evolui na hora: forma 2 e forma final.']]],
  ['sequencia', 'Sequência', 'escudo', [
    [['escudo', 'recuperar'], 'Proteja sua sequência', 'O escudo você compra antes: se pular um dia, ele é gasto sozinho. ' +
      'Esqueceu ontem e não tinha escudo? O conserto, comprado hoje, devolve a sequência como estava.']]],
  ['batalhas', 'Batalhas', 'espadas', [
    ['cenario', 'Cenário dos duelos', 'O lugar onde acontecem os seus duelos na Arena. Sem nenhum escolhido, é o campo gramado.'],
    ['golpe', 'Efeito do golpe', 'Como fica a bola de energia quando sua criatura ataca, nos duelos e contra os treinadores.'],
    ['comemoracao', 'Comemoração de vitória', 'A frase que sua criatura solta quando vence uma batalha. O rival também vê!']]],
  ['perfil', 'Perfil', 'trofeu', [
    ['titulo', 'Títulos', 'Aparece embaixo do seu nome no perfil e no ranking. Alguns só saem para quem tem a conquista.'],
    ['moldura', 'Molduras', 'Uma borda em volta do seu nome no ranking e do topo do seu perfil.']]]
];
const VISUAIS = new Set(['cenario', 'golpe', 'comemoracao', 'titulo', 'moldura']);
const FORMA_DO_ITEM = { 'evolucao-2': 2, 'evolucao-3': 3 };
let abaAtual = 'criatura';

function aparencia(dados, extra = {}) {
  return { animar: false, cor: sessao.usuario?.avatar, pintura: sessao.usuario?.pintura, especie: dados.criatura?.especie, forma: dados.forma, ...extra };
}

/* ---------- O desenho de cada item ---------- */

function previaCenario(ordem) {
  const caixa = el('div', { className: 'loja-previa loja-previa-cenario' });
  vestirBatalha(caixa, ordem);
  return caixa;
}

/* Uma bolinha que atravessa a caixa sem parar, no estilo do golpe (o mesmo CSS da batalha). */
function previaGolpe(estilo) {
  const rastros = [3, 2, 1].map(i => el('i', { className: `previa-rastro golpe-estilo-${estilo}`, style: `--atraso:${i * 0.07}s` },
    estilo === 'binario' ? (i % 2 ? '1' : '0') : ''));
  return el('div', { className: 'loja-previa loja-previa-golpe', 'aria-hidden': 'true' },
    ...rastros, el('i', { className: `previa-bola golpe-estilo-${estilo}` }));
}

function previaComemoracao(frase, dados) {
  return el('div', { className: 'loja-previa loja-previa-comemora', 'aria-hidden': 'true' },
    el('span', { className: 'balao-comemora' }, frase),
    dados.criatura ? criarCriatura(dados.criatura.especie, { forma: dados.forma, pintura: CORES_OVO[sessao.usuario?.pintura] }) : null);
}

function previaNome(dados, { titulo = null, moldura = null }) {
  return el('div', { className: 'loja-previa loja-previa-nome', 'aria-hidden': 'true' },
    el('div', { className: `cartao-nome${moldura ? ' moldura-' + moldura : ''}` },
      el('strong', {}, sessao.usuario?.nome?.split(' ')[0] || 'Você'),
      titulo ? el('span', { className: 'titulo-jogador' }, titulo) : el('span', { className: 'texto-2' }, `Nível ${dados.nivel}`)));
}

function vitrineDoItem(item, dados) {
  switch (item.categoria) {
    case 'escudo': return el('div', { className: 'loja-icone' }, icone('escudo', { tamanho: 56 }));
    case 'recuperar': return el('div', { className: 'loja-icone loja-icone-conserto' }, icone('fogo', { tamanho: 56 }));
    case 'evolucao': return el('div', { className: 'loja-previa loja-previa-elixir' }, criarElixir(FORMA_DO_ITEM[item.id], { rotulo: item.nome }));
    case 'cenario': return previaCenario(item.valor);
    case 'golpe': return previaGolpe(item.valor);
    case 'comemoracao': return previaComemoracao(item.valor, dados);
    case 'titulo': return previaNome(dados, { titulo: item.valor });
    case 'moldura': return previaNome(dados, { moldura: item.valor });
    default: return null;
  }
}

/* ---------- Cartão, botões e seções ---------- */

function detalheDoItem(item, dados) {
  if (item.categoria === 'evolucao' && !item.possui && dados.criatura) {
    return el('p', { className: 'efeito-item' }, 'Evolui para ', el('strong', {}, dados.criatura.formas[FORMA_DO_ITEM[item.id] - 1]));
  }
  if (item.categoria === 'recuperar' && dados.consertar) {
    return el('p', { className: 'efeito-item' }, 'Sua sequência volta para ', el('strong', {}, dados.consertar === 1 ? '1 dia' : `${dados.consertar} dias`));
  }
  return null;
}

function seloDoItem(item) {
  if (item.usando) return el('span', { className: 'selo-item selo-uso' }, 'Em uso');
  if (item.possui) return el('span', { className: 'selo-item' }, item.categoria === 'evolucao' ? 'Bebeu!' : 'Seu');
  return item.motivo ? el('span', { className: 'motivo-item' }, item.motivo) : null;
}

function botaoDoItem(item, dados, agir) {
  if (item.possui && item.categoria === 'evolucao') return null;
  if (item.possui && VISUAIS.has(item.categoria)) {
    return item.usando
      ? el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () => agir(() => api.usarItem(item.categoria, null), `${item.nome}: guardado.`) }, 'Tirar')
      : el('button', { type: 'button', className: 'botao pequeno', onclick: () => agir(() => api.usarItem(item.categoria, item.id), `Agora você usa: ${item.nome}.`) }, 'Usar');
  }
  const depois = item.categoria === 'evolucao' ? novo => mostrarEvolucao(novo, FORMA_DO_ITEM[item.id]) : null;
  const sucesso = item.categoria === 'recuperar' ? 'Sequência consertada!'
    : VISUAIS.has(item.categoria) ? `Você comprou e já está usando: ${item.nome}!` : `Você comprou: ${item.nome}!`;
  return el('button', { type: 'button', className: 'botao pequeno', disabled: !item.pode_comprar,
    onclick: () => agir(() => api.comprar(item.id), sucesso, depois) },
    icone('moeda', { tamanho: 18 }), `${item.preco}`);
}

function cartaoItem(item, dados, agir) {
  const travado = !item.pode_comprar && !item.possui;
  return el('li', { className: `item-loja${travado ? ' item-travado' : ''}${item.usando ? ' item-em-uso' : ''}` },
    vitrineDoItem(item, dados),
    el('div', { className: 'item-texto' },
      el('h3', {}, item.nome),
      el('p', { className: 'texto-2' }, item.descricao),
      detalheDoItem(item, dados),
      seloDoItem(item)),
    botaoDoItem(item, dados, agir));
}

/* A cena do elixir: o frasco vira em cima da criatura, ela pisca em branco cada vez mais rápido
   (como nas evoluções dos jogos de monstrinho) e aparece na forma nova. */
function mostrarEvolucao(depois, forma) {
  const { especie, formas } = depois.criatura;
  const de = formas[forma - 2], para = formas[forma - 1];
  const pintura = CORES_OVO[sessao.usuario?.pintura];
  const criatura = el('div', { className: 'evolucao-criatura' }, criarCriatura(especie, { forma: forma - 1, rotulo: de, pintura }));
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
    criatura.replaceChildren(criarCriatura(especie, { forma, rotulo: para, pintura }));
    palco.classList.add('evoluiu');
    titulo.textContent = `${de} evoluiu para ${para}!`;
    frase.textContent = forma === 3 ? 'Essa é a forma final. Ela chegou ao máximo!' : 'Com o Elixir supremo, ela chega à forma final.';
    tocar('ovo');
    soltarConfete(80);
  }, 3300);
}

function topo(dados) {
  const g = dados.ganhos;
  return el('section', { className: 'loja-topo' },
    el('div', { className: 'loja-palco' }, criarOvo(dados.ovo, { ...aparencia(dados), animar: true })),
    el('div', { className: 'loja-saldo' },
      el('p', { className: 'saldo-numero' }, icone('moeda', { tamanho: 32 }), el('span', {}, String(dados.saldo)), el('small', {}, 'bytes')),
      el('p', { className: 'texto-2' },
        `Você ganhou ${g.do_xp} com XP, ${g.das_conquistas} com conquistas e ${g.das_batalhas} com batalhas.`),
      el('p', { className: 'texto-2' }, 'Cada exercício novo que você acerta dá bytes (metade do XP). Refazer não dá.')),
    el('ul', { className: 'loja-resumo' },
      el('li', {}, icone('fogo', { tamanho: 20 }), dados.sequencia === 1 ? '1 dia seguido' : `${dados.sequencia} dias seguidos`),
      el('li', {}, icone('escudo', { tamanho: 20 }), dados.escudos === 1 ? '1 escudo guardado' : `${dados.escudos} escudos guardados`)));
}

function painelDaAba(aba, dados, agir) {
  const [, , , secoes] = ABAS.find(a => a[0] === aba);
  return el('div', { className: 'painel-loja', role: 'tabpanel' }, secoes.map(([categoria, titulo, texto]) =>
    el('section', { className: 'secao-loja' },
      el('h2', {}, titulo),
      el('p', { className: 'texto-2' }, texto),
      el('ul', { className: 'grade-loja' }, dados.itens.filter(i => [categoria].flat().includes(i.categoria)).map(i => cartaoItem(i, dados, agir))))));
}

/* Quantos itens dá para comprar agora em cada aba: um numerozinho chama o aluno para lá. */
function abas(dados, trocar) {
  return el('div', { className: 'abas abas-loja', role: 'tablist', 'aria-label': 'Partes da loja' }, ABAS.map(([aba, nome, ic, secoes]) => {
    const categorias = new Set(secoes.flatMap(s => [s[0]].flat()));
    const novos = dados.itens.filter(i => categorias.has(i.categoria) && i.pode_comprar).length;
    return el('button', { type: 'button', className: 'aba', role: 'tab', 'aria-selected': String(aba === abaAtual), onclick: () => trocar(aba) },
      icone(ic, { tamanho: 18 }), nome, novos ? el('span', { className: 'aba-contador', title: `${novos} para comprar agora` }, String(novos)) : null);
  }));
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
    area.replaceChildren(...[topo(dados), abas(dados, aba => { abaAtual = aba; desenhar(); }), aviso, painelDaAba(abaAtual, dados, agir)].filter(Boolean));
  };
  async function agir(pedido, sucesso, depois = null) {
    area.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      dados = await pedido();
      if (depois) depois(dados);
      if (trilha.criatura) trilha.criatura.forma = dados.forma;
      Object.assign(trilha.jogador.sequencia, { escudos: dados.escudos, dias: dados.sequencia });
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
    el('p', { className: 'texto-2' }, 'Gaste seus bytes com a sua criatura, a sua sequência e o seu visual. A loja não vende XP, dica nem resposta.'),
    area), { ativo: 'loja', lateral: [lateral] });
}
