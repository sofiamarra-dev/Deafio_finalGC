/* Página inicial (visitante): pouca coisa e bem clara. Uma cena pintada de batalha, uma frase, um botão,
   três ideias curtas e as cinco criaturas. */
import { el } from '../util.js';
import { criarCriatura, CRIATURAS } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { layoutPublico } from '../componentes/layout.js';
import { vestirBatalha } from '../componentes/cenario.js';
import { Grade } from '../componentes/criaturas-pixel.js';

const SVG = 'http://www.w3.org/2000/svg';
function svgNo(tag, attrs, pai) {
  const n = document.createElementNS(SVG, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  if (pai) pai.appendChild(n);
  return n;
}

/* Whilodon enrolado numa bola (a defesa do tatu), em pixel art com as cores do sprite:
   casca laranja com faixas, espinhos claros em cima e a chama do rabo aparecendo do lado. */
function bolaDeTatu() {
  const g = new Grade({
    casca: ['#e8892b', '#a6461e', '#f7b955'],
    faixa: ['#9c3f1c', '#6e2a14', '#c25a26'],
    espinho: ['#f3d7a0', '#c9a46a', '#fff1cf'],
    fogo: ['#fb923c', '#ea580c', '#fde047'],
  });
  g.elipse(17, 19, 12.5, 12.5, 'casca');
  for (let y = 0; y < g.lado; y++) for (let x = 0; x < g.lado; x++)   // faixas curvas da armadura
    if (g.pegar(x, y) === 'casca' && Math.hypot(x + 0.5 - 3, y + 0.5 - 8) % 6 < 1.5) g.por(x, y, 'faixa');
  g.poli([[9, 10], [11, 3], [14, 8]], 'espinho').poli([[15, 8], [18, 1], [21, 7.5]], 'espinho').poli([[22, 9], [27, 4], [26, 11]], 'espinho');
  g.poli([[28, 21], [33, 13], [32, 23], [29, 27]], 'fogo');
  const svg = svgNo('svg', { viewBox: '0 0 34 34', class: 'cena-bola', 'shape-rendering': 'crispEdges' });
  for (const [cor, pixels] of g.pintar()) svgNo('path', { d: pixels.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join(''), fill: cor }, svg);
  return el('div', { className: 'cena-bola-lugar' }, svg);
}

/* O chicote de vinhas sai do Pythorn e acerta a bola. A curva é medida nas posições reais dos dois bichos
   (e medida de novo quando a cena muda de tamanho); o CSS só anima o traço indo e voltando. */
function chicote(arena) {
  const svg = svgNo('svg', { class: 'cena-vinha' });
  const tracos = ['vinha-contorno', 'vinha', 'vinha-luz'].map(classe => svgNo('path', { class: classe, pathLength: 100 }, svg));
  const faisca = svgNo('g', {}, svg);
  svgNo('path', { class: 'vinha-faisca', d: 'M-1 -9h2v6h6v2h-6v6h-2v-6h-6v-2h6z' }, faisca);
  const ajustar = () => {
    const pythorn = arena.querySelector('.lutador-eu .lutador-corpo'), bola = arena.querySelector('.cena-bola-lugar');
    if (!arena.isConnected || !pythorn || !bola) return;
    const a = arena.getBoundingClientRect(), p = pythorn.getBoundingClientRect(), b = bola.getBoundingClientRect();
    const sx = p.left - a.left + p.width * 0.7, sy = p.top - a.top + p.height * 0.5;     // boca do Pythorn
    const ex = b.left - a.left + b.width * 0.18, ey = b.top - a.top + b.height * 0.5;    // lado esquerdo da bola
    svg.setAttribute('viewBox', `0 0 ${a.width} ${a.height}`);
    const d = `M${sx} ${sy} Q${(sx + ex) / 2} ${Math.min(sy, ey) - a.height * 0.28} ${ex} ${ey}`;
    tracos.forEach(t => t.setAttribute('d', d));
    faisca.setAttribute('transform', `translate(${ex} ${ey})`);
  };
  if ('ResizeObserver' in window) new ResizeObserver(ajustar).observe(arena);
  requestAnimationFrame(() => requestAnimationFrame(ajustar));
  return svg;
}

/* A cena do topo: o Pythorn ataca com um chicote de vinhas e o Whilodon, que é um tatu, vira uma bola para se defender.
   Mesmo fundo pintado das batalhas. */
function cena() {
  const lado = (classe, especie, forma, ...extras) => el('div', { className: `lutador ${classe}` },
    el('div', { className: 'lutador-palco' }, el('div', { className: 'lutador-corpo' },
      criarCriatura(especie, { forma, virado: classe === 'lutador-eu' }), ...extras)));
  const arena = el('div', { className: 'batalha-arena cena-inicio', 'aria-hidden': 'true' },
    lado('lutador-ele', 'persistente', 2, bolaDeTatu()), lado('lutador-eu', 'exploradora', 2),
    el('p', { className: 'batalha-fala cena-fala' }, 'Pythorn usou Chicote de Vinhas! Whilodon usou ',
      el('code', {}, 'while True:'), ' e virou uma bola!'));
  arena.append(chicote(arena));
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
      ['espadas', 'Duelos com a turma', 'Ao vivo, com perguntas de Python.']]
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
