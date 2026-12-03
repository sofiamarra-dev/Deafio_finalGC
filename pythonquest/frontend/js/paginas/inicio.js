/* Página inicial (visitante), em três partes: o topo com a cena de batalha, "Como funciona" em três passos
   e as cinco criaturas. */
import { el } from '../util.js';
import { criarCriatura, criarOvo, CRIATURAS } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { layoutPublico } from '../componentes/layout.js';
import { vestirBatalha } from '../componentes/cenario.js';
import { criarCenaLogin } from '../componentes/cena-login.js';

/* A cena do topo: duas criaturas se encarando no campo, com o mesmo fundo pintado das batalhas. */
function cena() {
  const lado = (classe, especie, forma) => el('div', { className: `lutador ${classe}` },
    el('div', { className: 'lutador-palco' }, el('div', { className: 'lutador-corpo' }, criarCriatura(especie, { forma, virado: classe === 'lutador-eu' }))));
  const arena = el('div', { className: 'batalha-arena cena-inicio', 'aria-hidden': 'true' },
    lado('lutador-ele', 'persistente', 2), lado('lutador-eu', 'exploradora', 2),
    el('p', { className: 'batalha-fala cena-fala' }, 'Pythorn usou ', el('code', {}, 'print("Olá")'), '! É super eficaz!'));
  vestirBatalha(arena, 1);
  return arena;
}

const titulo = (rotulo, texto, sub) => el('header', { className: 'secao-inicio-topo' },
  el('span', { className: 'secao-inicio-rotulo' }, rotulo),
  el('h2', {}, texto),
  sub ? el('p', {}, sub) : null);

/* Os três passos, cada um com um desenho em cima: o código certo, o ovo rachando e o duelo. */
function comoFunciona() {
  const codigo = el('pre', { className: 'passo-codigo', 'aria-hidden': 'true' },
    el('span', { className: 'cod-fn' }, 'print'), '(', el('span', { className: 'cod-str' }, '"Olá!"'), ')\n',
    el('span', { className: 'cod-saida' }, '> Olá!  ✓'));
  const ovo = el('div', { className: 'passo-ovo', 'aria-hidden': 'true' }, criarOvo(3));
  const duelo = el('div', { className: 'passo-duelo', 'aria-hidden': 'true' },
    el('div', { className: 'passo-duelo-bicho' }, criarCriatura('certeira')),
    el('span', { className: 'passo-duelo-vs' }, icone('duelo', { tamanho: 36 })),
    el('div', { className: 'passo-duelo-bicho virado' }, criarCriatura('constante', { virado: true })));

  const passos = [
    [codigo, 'Resolva desafios', 'Exercícios curtos de Python, do primeiro print até classes, em seis arenas.'],
    [ovo, 'Seu ovo choca', 'Cada acerto racha a casca. A criatura que nasce depende de quantos dias seguidos você estuda.'],
    [duelo, 'Duele com a turma', 'Corridas de digitação de código ao vivo contra colegas e o treinador de cada arena.']
  ];
  return el('section', { className: 'secao-inicio' },
    titulo('Como funciona', 'Três passos, e você já está jogando'),
    el('ol', { className: 'passos-inicio' }, passos.map(([desenho, nome, texto], i) => el('li', { className: 'passo-inicio' },
      el('div', { className: 'passo-desenho' }, desenho),
      el('span', { className: 'passo-numero' }, String(i + 1)),
      el('h3', {}, nome),
      el('p', {}, texto)))));
}

function criaturas() {
  return el('section', { className: 'secao-inicio' },
    titulo('As criaturas', 'Qual delas vai nascer do seu ovo?', 'Quem decide é a sua sequência: quantos dias seguidos você estudou quando o ovo chocar.'),
    // a ordem de CRIATURAS é a das faixas de sequência (servicos/criatura.py): 1 dia, 2 dias... 5 ou mais
    el('ul', { className: 'cartoes-criatura' }, Object.entries(CRIATURAS).map(([id, c], i, todas) =>
      el('li', { className: 'cartao-criatura', style: `--cor:${c.corTipo}` },
        el('span', { className: 'cartao-criatura-dias' }, i === todas.length - 1 ? `${i + 1}+ dias seguidos` : i === 0 ? '1 dia seguido' : `${i + 1} dias seguidos`),
        el('div', { className: 'cartao-criatura-desenho' }, criarCriatura(id)),
        el('strong', {}, c.nome),
        el('span', { className: 'chip-tipo' }, c.tipo)))));
}

export function paginaInicio() {
  const heroi = el('section', { className: 'heroi' },
    el('div', { className: 'heroi-texto' },
      el('span', { className: 'heroi-selo' }, icone('trilha', { tamanho: 18 }), 'Projeto do Geração Caldeira'),
      el('h1', {}, 'Aprenda Python ', el('em', {}, 'jogando'), '.'),
      el('p', { className: 'chamada' }, 'Resolva desafios, choque o seu ovo e vença o treinador de cada arena.'),
      el('div', { className: 'chamada-acoes' },
        el('a', { className: 'botao grande', href: '#cadastro' }, 'Começar agora'),
        el('a', { className: 'botao secundario grande', href: '#entrar' }, 'Já tenho conta')),
      el('ul', { className: 'heroi-numeros' },
        [['6', 'arenas'], ['5', 'criaturas'], ['1', 'ovo só seu']].map(([n, t]) => el('li', {}, el('strong', {}, n), ' ', t)))),
    cena());

  const pagina = layoutPublico([heroi, comoFunciona(), criaturas()], {
    acoesTopo: [el('a', { className: 'botao secundario pequeno', href: '#entrar' }, 'Entrar')]
  });
  pagina.classList.add('com-ceu');
  pagina.prepend(criarCenaLogin({ limpa: true }));   // o céu do login, só atrás do topo
  return pagina;
}
