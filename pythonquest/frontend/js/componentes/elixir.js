/* Frasco de elixir em pixel art (14x18), para a lojinha e para a cena da evolução.
   forma 2 = Elixir de evolução (verde-água); forma 3 = Elixir supremo (roxo, com brilhos em volta). */
const SVG = 'http://www.w3.org/2000/svg';

const DESENHO = [
  '....kkkkkk....',
  '....kCCCCk....',
  '....kCccCk....',
  '...kkkkkkkk...',
  '....kGwGGk....',
  '....kGwGGk....',
  '...kGGwGGGk...',
  '..kGGGGGGGGk..',
  '.kGSSSSSSSSGk.',
  '.kLlLLLLLLLLk.',
  'kLlLLLLLLLLLLk',
  'kLlLLLbLLLLLLk',
  'kLLLLLLLLbLLDk',
  'kLLLbLLLLLLLDk',
  'kLLLLLLLLLLDDk',
  '.kDLLLLLLLDDk.',
  '..kDDDDDDDDk..',
  '...kkkkkkkk...',
];

const FIXAS = { k: '#0e1116', C: '#c48f56', c: '#e6b980', G: '#b9dcea', w: '#ffffff' };
const LIQUIDOS = {
  2: { L: '#2dd4a7', l: '#a7f3d0', S: '#6ee7c7', D: '#0f8f6f', b: '#ecfdf5' },
  3: { L: '#a855f7', l: '#e9d5ff', S: '#c084fc', D: '#6d28d9', b: '#fdf4ff' },
};
const BRILHO = 'M0 -2h1v2h2v1h-2v2h-1v-2h-2v-1h2z'; // estrelinha de 5 px

export function criarElixir(forma = 2, { rotulo } = {}) {
  const cores = { ...FIXAS, ...(LIQUIDOS[forma] || LIQUIDOS[2]) };
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-3 -3 20 24');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.classList.add('elixir', `elixir-${forma}`);
  if (rotulo) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', rotulo); } else svg.setAttribute('aria-hidden', 'true');
  const caminhos = {};
  DESENHO.forEach((linha, y) => [...linha].forEach((c, x) => {
    if (!cores[c]) return;
    (caminhos[cores[c]] ||= []).push(`M${x} ${y}h1v1h-1z`);
  }));
  for (const [cor, partes] of Object.entries(caminhos)) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', partes.join(''));
    p.setAttribute('fill', cor);
    svg.appendChild(p);
  }
  if (forma >= 3) for (const [x, y] of [[-1, 6], [15, 3], [16, 14]]) {
    const b = document.createElementNS(SVG, 'path');
    b.setAttribute('d', BRILHO);
    b.setAttribute('fill', '#facc15');
    b.setAttribute('transform', `translate(${x} ${y})`);
    b.classList.add('elixir-brilho');
    svg.appendChild(b);
  }
  return svg;
}
