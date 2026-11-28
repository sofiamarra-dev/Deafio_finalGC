/* As 5 criaturas do PythonQuest: monstrinhos originais em pixel art, cada um com tipo, habilidade
   e um nome tirado do Python. Qual nasce depende do jeito de estudar do aluno (servicos/criatura.py).
   Os desenhos ficam em criaturas-finas.js; o motor (criaturas-pixel.js) sombreia e contorna. */
import { Grade } from './criaturas-pixel.js';
import { RAPOSA, TATU, SALAMANDRA, FURAO, VAGALUME } from './criaturas-finas.js';

const LADO = 64; // grade fina: pixel menor, mais detalhe

const SVG = 'http://www.w3.org/2000/svg';
const PRETO = '#0e1116', BRANCO = '#ffffff';

export const CRIATURAS = {
  certeira: {
    desenho: RAPOSA,
    nomes: ['Assertinho', 'Assertor', 'Assertrix'], nome: 'Assertinho', tipo: 'Precisão', corTipo: '#38bdf8', habilidade: 'Assert Certeiro',
    tema: 'Raposa do deserto com orelhas de radar e um alvo na cauda. Confere tudo antes de agir, como um assert.',
  },
  persistente: {
    desenho: TATU,
    nomes: ['Whilinho', 'Whilodon', 'Whilossauro'], nome: 'Whilinho', tipo: 'Rocha', corTipo: '#a8a29e', habilidade: 'While True',
    tema: 'Tatu de pedra que se enrola como um laço while. Repete até conseguir, e cada erro deixa a armadura mais forte.',
  },
  exploradora: {
    desenho: SALAMANDRA,
    nomes: ['Pytinho', 'Pythorn', 'Pythondra'], nome: 'Pytinho', tipo: 'Fogo', corTipo: '#f97316', habilidade: 'import antigravity',
    tema: 'Salamandra de fogo nas cores do Python, azul e amarela. Vai além do caminho obrigatório atrás dos desafios extras.',
  },
  independente: {
    desenho: FURAO,
    nomes: ['Lambdinha', 'Lambdusk', 'Lambdark'], nome: 'Lambdinha', tipo: 'Sombra', corTipo: '#a78bfa', habilidade: 'Função Anônima',
    tema: 'Furão mascarado com um λ no peito, como as funções lambda, que não precisam de nome. Resolve tudo sozinho.',
  },
  constante: {
    desenho: VAGALUME,
    nomes: ['Yieldo', 'Yieldron', 'Yieldorus'], nome: 'Yieldo', tipo: 'Elétrico', corTipo: '#facc15', habilidade: 'Yield Diário',
    tema: 'Vaga-lume elétrico que acende um pouquinho por vez, como o yield. Cada gomo aceso é um dia de estudo.',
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
  g.elipse(6, 60, 5.6, 4.4, cor, true);
  for (let x = 0; x < 13; x++) {   // borda quebrada em zigue-zague
    const topo = 55 + (x % 3 === 1 ? 3 : x % 3 === 2 ? 1 : 0);
    for (let y = 54; y < topo; y++) { g.por(x, y, null); g.por(LADO - 1 - x, y, null); }
  }
  if (estilo === 'casca-dourada') return;
  const enfeite = { 'casca-listras': [[3, 60], [4, 60], [5, 60], [6, 60], [7, 60], [8, 60]],
    'casca-binaria': [[3, 59], [3, 60], [3, 61], [6, 59], [7, 59], [6, 60], [7, 60], [6, 61], [7, 61]],
    'casca-estrelas': [[6, 58], [5, 59], [6, 59], [7, 59], [6, 60]] }[estilo];
  g.pix(enfeite || [[4, 60], [5, 60], [4, 61], [5, 61]], estilo === 'casca-estrelas' ? '#f2b443' : estilo === 'casca-binaria' ? '#1f6f2b' : corMancha, true);
}

/* forma: 1 = acabou de nascer, 2 e 3 = evoluções compradas na lojinha (o servidor diz qual). */
export function nomeDaCriatura(especie, formaAtual = 1) {
  const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
  return criatura.nomes[Math.min(Math.max(formaAtual, 1), 3) - 1];
}

const cache = new Map();
function sprite(especie, nivel, comCasca, corMancha, estiloCasca) {
  const chave = [especie, nivel, comCasca, corMancha, estiloCasca].join('|');
  if (!cache.has(chave)) {
    const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
    const g = new Grade(criatura.desenho.paleta, LADO);
    criatura.desenho.formas[nivel - 1](g);
    if (comCasca) casca(g, corMancha, estiloCasca);
    const cores = g.pintar();
    // largura do pé no chão, para o tamanho da sombra
    const chao = [...cores.values()].flat().filter(([, y]) => y >= LADO - 6).map(([x]) => x);
    cache.set(chave, { cores, de: Math.min(...chao), ate: Math.max(...chao) });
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

  const desenho = sprite(especie, nivel, comCasca, corMancha, estiloCasca);
  const chao = document.createElementNS(SVG, 'ellipse');
  Object.entries({ cx: (desenho.de + desenho.ate) / 2, cy: LADO - 0.6, rx: (desenho.ate - desenho.de) / 2 + 1, ry: 2.2, fill: PRETO, opacity: 0.35 }).forEach(([k, v]) => chao.setAttribute(k, v));
  svg.appendChild(chao);

  const corpo = document.createElementNS(SVG, 'g');
  corpo.setAttribute('class', 'criatura-corpo');
  if (nivel === 3 && !silhueta) { // brilho da forma final, na cor do tipo
    const aura = document.createElementNS(SVG, 'circle');
    Object.entries({ cx: 32, cy: 32, r: 32, fill: criatura.corTipo, opacity: 0.14 }).forEach(([k, v]) => aura.setAttribute(k, v));
    corpo.appendChild(aura);
    const brilho = (x, y) => [[x, y - 2], [x, y - 1], [x - 2, y], [x - 1, y], [x, y], [x + 1, y], [x + 2, y], [x, y + 1], [x, y + 2]];
    caminhos(corpo, new Map([[criatura.corTipo, [...brilho(4, 6), ...brilho(59, 4), ...brilho(61, 48)]]]), 0.9);
  }
  caminhos(corpo, desenho.cores);
  svg.appendChild(corpo);
  return svg;
}
