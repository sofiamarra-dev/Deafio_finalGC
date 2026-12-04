/* As 5 criaturas do PythonQuest, cada uma com tipo, habilidade e um nome tirado do Python.
   Qual nasce depende do jeito de estudar do aluno, comparado com a turma (servicos/criatura.py).
   A arte é do pacote "MyPixelWorld #01" de Scarloxy (scarloxy.itch.io), que permite uso comercial:
   cada forma tem tiras de 4 quadros de 96 px
   para a animação de parado e a de ataque (img/criaturas/). */

const LADO = 96;   // tamanho de um quadro do pacote
const PE = 92;     // linha do chão: todo bicho de frente fica com os pés aqui
const SVG = 'http://www.w3.org/2000/svg';
const PRETO = '#0e1116';
const QUADRO_MS = 140;

/* Cada forma: [arquivo, linha do pé no quadro, primeiro x, último x] (medidos no sprite de frente).
   Quem tem só um bicho no pacote cresce de forma em forma (escala). */
export const CRIATURAS = {
  certeira: {
    arte: [['certeira-1', 67, 25, 71], ['certeira-2', 76, 11, 80], ['certeira-3', 91, 0, 96]],
    nomes: ['Splashy', 'Splashor', 'Splashrix'], nome: 'Splashy', tipo: 'Água', corTipo: '#38bdf8', habilidade: 'Assert Certeiro',
    tema: 'Golfinho que mira antes de pular e quase nunca erra, como um assert. Cresce até virar uma serpente do mar.',
  },
  persistente: {
    arte: [['persistente-1', 71, 27, 71], ['persistente-2', 78, 10, 81], ['persistente-3', 93, 0, 95]],
    nomes: ['Whilinho', 'Whilodon', 'Whilossauro'], nome: 'Whilinho', tipo: 'Fogo', corTipo: '#f97316', habilidade: 'While True',
    tema: 'Tatu de fogo que repete até conseguir, como um laço while. Cada erro deixa a armadura mais forte, até virar lava.',
  },
  exploradora: {
    arte: [['exploradora-1', 68, 24, 69], ['exploradora-2', 74, 12, 77], ['exploradora-3', 89, 0, 95]],
    nomes: ['Pytinho', 'Pythorn', 'Pythondra'], nome: 'Pytinho', tipo: 'Planta', corTipo: '#4ade80', habilidade: 'import antigravity',
    tema: 'Felino de folhas que não para no mínimo: quanto mais exercício, mais ele cresce. Na forma final vira um leão de juba de floresta.',
  },
  independente: {
    arte: [['independente-1', 70, 20, 83]], escalas: [0.8, 1, 1.2],
    nomes: ['Lambdinha', 'Lambdusk', 'Lambdark'], nome: 'Lambdinha', tipo: 'Sombra', corTipo: '#a78bfa', habilidade: 'Função Anônima',
    tema: 'Anta da noite com estrelas no pelo. Como uma função lambda, não precisa de nome nem de ajuda: resolve sozinha.',
  },
  constante: {
    arte: [['constante-1', 73, 29, 69]], escalas: [0.8, 1, 1.2],
    nomes: ['Yieldo', 'Yieldron', 'Yieldorus'], nome: 'Yieldo', tipo: 'Elétrico', corTipo: '#facc15', habilidade: 'Yield Diário',
    tema: 'Serpente elétrica que solta a carga um pouquinho por vez, como o yield: pega uma dica, entende e chega lá.',
  }
};

const nada = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function no(tag, attrs, pai) {
  const n = document.createElementNS(SVG, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  if (pai) pai.appendChild(n);
  return n;
}

/* forma: 1 = acabou de nascer, 2 e 3 = evoluções compradas na lojinha (o servidor diz qual). */
export function nomeDaCriatura(especie, formaAtual = 1) {
  const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
  return criatura.nomes[Math.min(Math.max(formaAtual, 1), 3) - 1];
}

/* Janela de 96x96 que recorta um quadro da tira (clipPath: um <svg> aninhado pegaria o CSS de "svg"). */
let janelas = 0;
function janela(pai) {
  const id = `criatura-janela-${++janelas}`;
  no('rect', { x: 0, y: 0, width: LADO, height: LADO }, no('clipPath', { id }, pai));
  return no('g', { 'clip-path': `url(#${id})` }, pai);
}

/* Uma tira de 4 quadros, mostrada um quadro por vez. */
function tira(pai, arquivo, classe, animada) {
  const g = janela(pai);
  const img = no('image', { href: `img/criaturas/${arquivo}.png`, x: 0, y: 0, width: LADO * 4, height: LADO, class: classe }, g);
  if (animada && !nada())
    no('animate', { attributeName: 'x', values: '0;-96;-192;-288', dur: `${QUADRO_MS * 4}ms`, calcMode: 'discrete', repeatCount: 'indefinite' }, img);
  return g;
}

/* virado: true espelha o bicho para olhar para a direita (o do aluno, na batalha). */
export function criarCriatura(especie, { silhueta = false, rotulo, forma: nivelForma = 1, virado = false } = {}) {
  const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
  const nivel = Math.min(Math.max(nivelForma, 1), 3);
  const [arquivo, pe, de, ate] = criatura.arte[Math.min(nivel, criatura.arte.length) - 1];
  const escala = criatura.escalas ? criatura.escalas[nivel - 1] : 1;
  const meio = (de + ate) / 2;

  const svg = no('svg', { viewBox: `0 0 ${LADO} ${LADO}`, role: 'img', overflow: 'visible',
    'aria-label': rotulo || (silhueta ? 'Criatura em formação' : nomeDaCriatura(especie, nivel)) });
  svg.style.imageRendering = 'pixelated';
  svg.classList.add('criatura', 'criatura-pixel', `criatura-forma-${nivel}`);
  if (silhueta) svg.classList.add('silhueta');

  no('ellipse', { cx: LADO / 2, cy: PE, rx: Math.min(((ate - de) / 2) * escala * 0.8, 44), ry: 3.5, fill: PRETO, opacity: 0.3 }, svg);

  const corpo = no('g', { class: 'criatura-corpo' }, svg);
  const corAura = criatura.corTipo;
  if (nivel === 3 && !silhueta) { // brilho da forma final, na cor do tipo
    no('circle', { cx: 48, cy: 50, r: 44, fill: corAura, opacity: 0.13 }, corpo);
    const brilho = (x, y) => `M${x} ${y - 3}h1v2h2v1h-2v2h-1v-2h-2v-1h2z`;
    no('path', { d: brilho(8, 12) + brilho(88, 8) + brilho(90, 70), fill: corAura, opacity: 0.9 }, corpo);
  }
  // virado: o bicho de frente espelhado, olhando para a direita (o do aluno, na batalha)
  const arte = no('g', { class: 'criatura-arte', transform: `translate(48 ${PE}) scale(${virado ? -escala : escala} ${escala}) translate(${-meio} ${-pe})` }, corpo);
  tira(arte, `${arquivo}-parado`, 'criatura-parado', true);
  tira(arte, `${arquivo}-ataque`, 'criatura-ataque', false).style.display = 'none';
  return svg;
}

/* Toca a animação de ataque uma vez. */
export function animarAtaque(svg) {
  const ataque = svg?.querySelector('.criatura-ataque');
  if (!ataque || nada()) return;
  const parado = svg.querySelector('.criatura-parado').parentNode, quadros = ataque.parentNode;
  parado.style.display = 'none'; quadros.style.display = '';
  let quadro = 0;
  ataque.setAttribute('x', 0);
  const passo = setInterval(() => {
    quadro += 1;
    if (quadro < 4) { ataque.setAttribute('x', -LADO * quadro); return; }
    clearInterval(passo);
    quadros.style.display = 'none'; parado.style.display = '';
  }, QUADRO_MS);
}
