/* As 5 criaturas do PythonQuest: monstrinhos originais em pixel art, cada um com tipo, habilidade
   e um nome tirado do Python. Qual nasce depende do jeito de estudar do aluno (servicos/criatura.py).
   Os desenhos ficam em criaturas-desenhos.js; o motor (criaturas-pixel.js) sombreia e contorna. */
import { Grade, LADO } from './criaturas-pixel.js';
import { CERTEIRA, PERSISTENTE, EXPLORADORA, INDEPENDENTE, CONSTANTE } from './criaturas-desenhos.js';

const SVG = 'http://www.w3.org/2000/svg';
const PRETO = '#0e1116', BRANCO = '#ffffff';

export const CRIATURAS = {
  certeira: {
    desenho: CERTEIRA,
    nomes: ['Assertinho', 'Assertor', 'Assertrix'], nome: 'Assertinho', tipo: 'Precisão', corTipo: '#38bdf8', habilidade: 'Assert Certeiro',
    tema: 'Coruja de olhos de mira. Confere tudo antes de agir, como um assert, e quase nunca erra.',
  },
  persistente: {
    desenho: PERSISTENTE,
    nomes: ['Whilinho', 'Whilodon', 'Whilossauro'], nome: 'Whilinho', tipo: 'Rocha', corTipo: '#a8a29e', habilidade: 'While True',
    tema: 'Fera de pedra com o laço do while no casco. Repete até conseguir, e cada erro deixa a armadura mais forte.',
  },
  exploradora: {
    desenho: EXPLORADORA,
    nomes: ['Pytinho', 'Pythorn', 'Pythondra'], nome: 'Pytinho', tipo: 'Fogo', corTipo: '#f97316', habilidade: 'import antigravity',
    tema: 'Serpente de fogo nas cores do Python. Não fica só no caminho obrigatório: vai atrás dos desafios extras.',
  },
  independente: {
    desenho: INDEPENDENTE,
    nomes: ['Lambdinha', 'Lambdusk', 'Lambdark'], nome: 'Lambdinha', tipo: 'Sombra', corTipo: '#a78bfa', habilidade: 'Função Anônima',
    tema: 'Gato das sombras com um λ na testa, como as funções lambda, que não precisam de nome. Resolve tudo sozinho.',
  },
  constante: {
    desenho: CONSTANTE,
    nomes: ['Yieldo', 'Yieldron', 'Yieldorus'], nome: 'Yieldo', tipo: 'Elétrico', corTipo: '#facc15', habilidade: 'Yield Diário',
    tema: 'Besouro elétrico que entrega um pouquinho por vez, como o yield. Cada quadradinho verde no casco é um dia de estudo.',
  }
};

function caminhos(svg, cores, opacidade = null) {
  for (const [cor, pixels] of cores) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', pixels.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join(''));
    p.setAttribute('fill', cor);
    if (opacidade) p.setAttribute('opacity', opacidade);
    svg.appendChild(p);
  }
}

/* Pedaços de casca no chão, ao lado da criatura que acabou de nascer, no estilo da casca comprada. */
function casca(g, corMancha, estilo) {
  const cor = estilo === 'casca-dourada' ? 'dourada' : 'casca';
  g.paleta = { ...g.paleta, casca: ['#f3f3f3', '#b9c0c7', BRANCO], dourada: ['#f6d365', '#c99a2e', '#fff6cc'] };
  g.elipse(3.5, 31, 3.4, 2.8, cor, true);
  for (let x = 0; x < 8; x++) for (let y = 27; y <= 29 - (x % 2) * 2 + (x % 3 === 0 ? 0 : 0); y++) { g.por(x, y, null); g.por(LADO - 1 - x, y, null); }
  const enfeite = { 'casca-listras': [[1, 31], [2, 31], [3, 31], [4, 31]], 'casca-binaria': [[1, 30], [1, 31], [3, 30], [4, 30], [3, 31], [4, 31]],
    'casca-estrelas': [[3, 30], [2, 31], [3, 31], [4, 31], [3, 32]] }[estilo];
  if (estilo === 'casca-dourada') return;
  g.pix(enfeite || [[2, 31], [3, 31]], estilo === 'casca-estrelas' ? '#f2b443' : estilo === 'casca-binaria' ? '#1f6f2b' : corMancha, true);
}

/* forma: 1 = acabou de nascer, 2 e 3 = evoluções compradas na lojinha (o servidor diz qual). */
export function nomeDaCriatura(especie, formaAtual = 1) {
  const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
  return criatura.nomes[Math.min(Math.max(formaAtual, 1), 3) - 1];
}

const larguraDoSprite = linhas => Math.max(...linhas.map(l => l.length));

const cache = new Map();
function sprite(especie, nivel, comCasca, corMancha, estiloCasca) {
  const chave = [especie, nivel, comCasca, corMancha, estiloCasca].join('|');
  if (!cache.has(chave)) {
    const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
    const { paleta, cores, formas } = criatura.desenho;
    const g = new Grade(paleta);
    const legenda = { ...Object.fromEntries(Object.keys(paleta).map(k => [k, k])), ...cores };
    g.sprite(formas[nivel - 1], legenda);
    if (comCasca) casca(g, corMancha, estiloCasca);
    cache.set(chave, g.pintar());
  }
  return cache.get(chave);
}

export function criarCriatura(especie, { silhueta = false, comCasca = false, corMancha = '#00b312', estiloCasca = null, rotulo, forma: nivelForma = 1 } = {}) {
  const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
  const nivel = Math.min(Math.max(nivelForma, 1), 3);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `-1 -1 ${LADO + 2} ${LADO + 2}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', rotulo || (silhueta ? 'Criatura em formação' : nomeDaCriatura(especie, nivel)));
  svg.classList.add('criatura', 'criatura-pixel', `criatura-forma-${nivel}`);
  if (silhueta) svg.classList.add('silhueta');

  const chao = document.createElementNS(SVG, 'ellipse');
  Object.entries({ cx: 17, cy: 32.6, rx: larguraDoSprite(criatura.desenho.formas[nivel - 1]) / 2 - 1, ry: 1.4, fill: PRETO, opacity: 0.35 }).forEach(([k, v]) => chao.setAttribute(k, v));
  svg.appendChild(chao);

  const corpo = document.createElementNS(SVG, 'g');
  corpo.setAttribute('class', 'criatura-corpo');
  if (nivel === 3 && !silhueta) { // brilho da forma final, na cor do tipo
    const aura = document.createElementNS(SVG, 'circle');
    Object.entries({ cx: 17, cy: 17, r: 17, fill: criatura.corTipo, opacity: 0.14 }).forEach(([k, v]) => aura.setAttribute(k, v));
    corpo.appendChild(aura);
    caminhos(corpo, new Map([[criatura.corTipo, [[1, 3], [2, 2], [3, 3], [2, 4], [31, 1], [32, 26], [31, 27], [33, 27], [32, 28]]]]), 0.9);
  }
  caminhos(corpo, sprite(especie, nivel, comCasca, corMancha, estiloCasca));
  svg.appendChild(corpo);
  return svg;
}
