/* Página inicial (visitante): pouca coisa e bem clara. Uma cena pintada de batalha, uma frase, um botão,
   três ideias curtas e as cinco criaturas. */
import { el } from '../util.js';
import { criarCriatura, CRIATURAS } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { layoutPublico } from '../componentes/layout.js';
import { vestirBatalha } from '../componentes/cenario.js';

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

export function paginaInicio() {
  const heroi = el('section', { className: 'heroi' },
    el('div', { className: 'heroi-texto' },
      el('h1', {}, 'Aprenda Python ', el('em', {}, 'jogando'), '.'),
      el('p', { className: 'chamada' }, 'Resolva desafios, choque o seu ovo e vença o treinador de cada arena.'),
      el('div', { className: 'chamada-acoes' },
        el('a', { className: 'botao grande', href: '#cadastro' }, 'Começar agora'),
        el('a', { className: 'botao secundario grande', href: '#entrar' }, 'Já tenho conta'))),
    cena());

  const ideias = el('ul', { className: 'ideias' },
    [['estrela', 'Seis arenas', 'Do primeiro print até classes.'],
      ['raio', 'Uma criatura sua', 'Ela nasce do seu jeito de estudar.'],
      ['espadas', 'Duelos com a turma', 'Corrida de digitação de código, ao vivo.']]
      .map(([nomeIcone, titulo, texto]) => el('li', { className: 'ideia' },
        el('span', { className: 'ideia-icone' }, icone(nomeIcone, { tamanho: 28 })),
        el('div', {}, el('h2', {}, titulo), el('p', {}, texto)))));

  const criaturas = el('section', { className: 'faixa-criaturas', 'aria-label': 'As cinco criaturas' },
    el('ul', {}, Object.entries(CRIATURAS).map(([id, c]) => el('li', {},
      el('div', { className: 'faixa-criatura-desenho' }, criarCriatura(id)),
      el('span', {}, c.nome)))));

  return layoutPublico([heroi, ideias, criaturas], {
    acoesTopo: [el('a', { className: 'botao secundario pequeno', href: '#entrar' }, 'Entrar')]
  });
}
