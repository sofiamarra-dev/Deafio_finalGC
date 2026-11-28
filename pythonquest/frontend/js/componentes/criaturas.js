/* As 5 criaturas do PythonQuest: monstrinhos originais em pixel art, cada um com tipo, habilidade
   e um nome tirado do Python. Qual nasce depende do jeito de estudar do aluno (servicos/criatura.py).
   Os desenhos usam o motor de criaturas-pixel.js: formas simples, sombra e contorno automáticos. */
import { Grade, LADO } from './criaturas-pixel.js';

const SVG = 'http://www.w3.org/2000/svg';
const PRETO = '#0e1116', BRANCO = '#ffffff';
const LAMBDA = ['#..', '.#.', '#.#']; // λ em 3x3

/* ---------- Certeira: coruja que mira (assert) ---------- */
const CORUJA = {
  corpo: ['#4a64a0', '#2c3b63', '#7290d0'], asa: ['#2c3b63', '#1b2542', '#4a64a0'],
  barriga: ['#e3e9f5', '#a9b6d3', BRANCO], bico: ['#f5a524', '#b8650a', '#ffd166'], crista: ['#22d3ee', '#0e9fb8', '#a5f3fc']
};
function corujaCabeca(g, { olho = '#ffd23f', monoculo = false } = {}) {
  g.elipse(17, 12, 8, 6.5, 'corpo');
  g.poli([[10, 9], [7, 1], [14, 6]], 'corpo', true);
  g.elipse(13.5, 12, 3.5, 3.5, 'barriga', true);
  g.elipse(13.5, 12, 2.1, 2.1, olho, true);
  g.pix([[13, 12]], PRETO, true).pix([[12, 11], [19, 11]], BRANCO);
  g.pix([[10, 8], [11, 8], [12, 9], [13, 9], [14, 9]], '#1b2542', true);
  g.poli([[15.5, 14], [18.5, 14], [17, 17.5]], 'bico');
  if (monoculo) g.anel(20.5, 12.5, 4, '#22d3ee');
}
function corujaCorpo(g) {
  g.elipse(17, 23, 8, 8, 'corpo');
  g.elipse(17, 24.5, 5, 6, 'barriga');
  [21, 24, 27].forEach(y => g.pix([[15, y], [16, y + 1]], '#8796bd', true));
  g.ret(13, 30, 3, 2, 'bico', true);
}
const certeira = [
  g => { // Assertinho: filhote redondo, olhos de alvo
    g.elipse(9, 23, 2.5, 5, 'asa', true);
    g.elipse(17, 21.5, 8.5, 9, 'corpo');
    g.poli([[10, 16], [9, 10], [14, 14]], 'corpo', true);
    g.elipse(17, 25, 5, 5.5, 'barriga');
    g.elipse(13.5, 19, 3, 3, BRANCO, true);
    g.elipse(13.5, 19, 1.9, 1.9, '#ffd23f', true);
    g.pix([[13, 19]], PRETO, true).pix([[12, 18], [19, 18]], BRANCO);
    g.poli([[15.5, 21], [18.5, 21], [17, 24]], 'bico');
    g.pix([[8, 22], [8, 23], [9, 24]], '#22d3ee', true);
    g.ret(13, 30, 3, 2, 'bico', true);
  },
  g => { // Assertor: coruja de monóculo-mira, asas com circuitos
    g.poli([[11, 15], [5, 20], [4, 27], [8, 30], [12, 27]], 'asa', true);
    g.pix([[7, 21], [7, 22], [7, 23], [8, 24], [9, 24], [9, 25]], '#22d3ee', true);
    corujaCorpo(g);
    corujaCabeca(g, { monoculo: true });
  },
  g => { // Assertrix: asas abertas, crista de cristal e mira dourada no peito
    g.poli([[12, 14], [2, 8], [3, 12], [0, 15], [3, 17], [0, 20], [4, 22], [2, 25], [7, 26], [12, 24]], 'asa', true);
    g.pix([[4, 15], [5, 15], [6, 15], [7, 16], [8, 16], [9, 17], [3, 21], [4, 21], [5, 21], [6, 20], [7, 20], [9, 21]], '#22d3ee', true);
    g.poli([[11, 7], [10, 0], [13.5, 4], [17, -1], [20.5, 4], [24, 0], [23, 7]], 'crista');
    corujaCorpo(g);
    corujaCabeca(g, { olho: '#22d3ee' });
    g.anel(17, 24.5, 3.2, '#ffd23f').pix([[16, 24], [17, 24]], '#ffd23f');
  }
];

/* ---------- Persistente: fera de pedra que não desiste (while) ---------- */
const PEDRA = {
  casco: ['#7b7570', '#4d4844', '#a8a29b'], pele: ['#8fa3b3', '#5c6f80', '#bccbd6'],
  placa: ['#b9b2a8', '#7d766d', '#e2ddd5'], cristal: ['#34d399', '#059669', '#a7f3d0']
};
const laco = (g, cx, cy, r) => { g.anel(cx, cy, r, '#34d399', 1); g.pix([[Math.round(cx + r) - 1, Math.round(cy) - 2], [Math.round(cx + r), Math.round(cy) - 2]], '#34d399'); };
const persistente = [
  g => { // Whilinho: tatuzinho de pedra com o laço do while no casco
    g.poli([[7, 24], [2, 27], [7, 27]], 'pele');
    g.ret(9, 26, 4, 5, 'pele').ret(20, 26, 4, 5, 'pele');
    g.elipse(16, 23, 10, 7.5, 'casco');
    g.ret(7, 27, 19, 1, 'placa');
    g.elipse(27, 23, 4.5, 4, 'pele');
    g.elipse(28, 22, 1.4, 1.4, BRANCO).pix([[28, 22]], PRETO).pix([[30, 25], [29, 25]], '#5c6f80');
    laco(g, 16, 21, 3);
  },
  g => { // Whilodon: placas nas costas e chifre
    g.poli([[5, 21], [0, 23], [5, 25]], 'pele').elipse(1.5, 23.5, 1.5, 1.8, 'placa');
    g.poli([[7, 17], [8, 9], [12, 15]], 'placa').poli([[12, 14], [15, 6], [18, 13]], 'placa').poli([[18, 14], [21, 8], [23, 16]], 'placa');
    g.ret(6, 25, 5, 6, 'pele').ret(18, 25, 5, 6, 'pele');
    g.elipse(15, 21, 12, 8, 'casco');
    g.ret(4, 26, 23, 1, 'placa');
    g.elipse(28, 20, 5, 4.6, 'pele');
    g.poli([[30, 16], [33, 11], [32, 18]], 'placa');
    g.elipse(28.5, 19, 1.4, 1.4, BRANCO).pix([[29, 19]], PRETO).pix([[27, 17], [28, 17], [29, 18]], '#3d4c59');
    g.pix([[29, 23], [30, 23], [31, 22]], '#3d4c59');
    g.pix([[7, 30], [9, 30], [19, 30], [21, 30]], '#34d399');
    laco(g, 15, 19, 3.6);
  },
  g => { // Whilossauro: placas viraram cristal verde que brilha a cada tentativa
    g.poli([[5, 20], [0, 21], [5, 25]], 'pele').poli([[0, 18], [1, 24], [3, 21]], 'cristal');
    g.poli([[5, 17], [5, 6], [10, 14]], 'cristal').poli([[10, 13], [13, 2], [17, 12]], 'cristal').poli([[17, 13], [21, 4], [23, 15]], 'cristal');
    g.ret(5, 25, 6, 6, 'pele').ret(18, 25, 6, 6, 'pele');
    g.elipse(15, 20.5, 13, 8.5, 'casco');
    g.ret(3, 26, 25, 1, 'cristal');
    g.elipse(28.5, 19, 5.2, 5, 'pele');
    g.poli([[30, 15], [33.9, 7], [32.5, 17]], 'cristal').poli([[26, 15], [26, 10], [28, 14]], 'placa');
    g.elipse(29, 18, 1.4, 1.4, '#a7f3d0').pix([[29, 18]], PRETO).pix([[27, 16], [28, 16], [29, 17]], '#3d4c59');
    g.pix([[29, 22], [30, 22], [31, 21], [32, 21]], '#3d4c59');
    laco(g, 15, 18.5, 4.2);
    g.pix([[15, 18]], '#a7f3d0');
  }
];

/* ---------- Exploradora: serpente de fogo azul e amarela, as cores do Python ---------- */
const COBRA = {
  azul: ['#3b77c4', '#24508a', '#6aa6ec'], amarelo: ['#ffd43b', '#c99a0e', '#fff09a'],
  fogo: ['#ff7a29', '#d1401b', '#ffd166'], chama: ['#ffd166', '#ff7a29', '#fff4c2']
};
const olhosCobra = (g, y, cor = BRANCO) => { g.elipse(14, y, 1.8, 1.8, cor, true); g.pix([[14, y]], PRETO, true).pix([[13, y - 1], [20, y - 1]], BRANCO); };
const exploradora = [
  g => { // Pytinho: cobrinha enrolada, rabo em chama
    g.poli([[23, 27], [29, 22], [26, 28]], 'azul');
    g.elipse(29.5, 19, 2.2, 3.2, 'fogo').poli([[28, 18], [30, 11], [31.5, 18]], 'fogo').elipse(29.5, 20, 1, 1.6, 'chama');
    g.elipse(17, 27, 9, 4, 'amarelo');
    g.elipse(17, 23, 6.5, 3.3, 'azul');
    g.elipse(17, 19.5, 3, 3.5, 'azul').elipse(17, 21, 1.6, 2.6, 'amarelo');
    g.elipse(17, 14, 6.2, 4.6, 'azul');
    olhosCobra(g, 14);
    g.pix([[16, 18], [17, 18]], '#ff4d6d').pix([[15, 19], [18, 19]], '#ff4d6d');
    g.pix([[16, 10], [17, 10]], 'amarelo');
  },
  g => { // Pythorn: chifres de brasa e asinhas
    g.poli([[24, 28], [31, 23], [27, 29]], 'azul');
    g.elipse(31, 20, 2.2, 3, 'fogo').poli([[29.5, 19], [31.5, 12], [33, 19]], 'fogo').elipse(31, 21, 1, 1.5, 'chama');
    g.poli([[12, 18], [5, 12], [5, 19], [8, 22], [12, 22]], 'fogo', true);
    g.elipse(17, 27.5, 10, 3.8, 'amarelo');
    g.elipse(16, 22, 5, 5, 'azul').elipse(16, 22.5, 2.4, 3.8, 'amarelo');
    g.elipse(17, 15, 4, 4, 'azul').elipse(17, 16, 1.8, 2.6, 'amarelo');
    g.poli([[12, 7], [10, 1], [15, 5]], 'fogo', true);
    g.elipse(17, 9, 6.5, 4.5, 'azul');
    olhosCobra(g, 9, '#ffd43b');
    g.pix([[10, 7], [11, 7], [12, 8]], '#1a3a66', true);
    g.pix([[16, 12], [17, 12]], '#ff4d6d');
  },
  g => { // Pythondra: dragão-serpente com juba de fogo e asas grandes
    g.poli([[12, 17], [1, 6], [2, 12], [0, 15], [4, 18], [1, 22], [11, 23]], 'fogo', true);
    g.pix([[3, 9], [4, 10], [5, 11], [6, 12], [3, 15], [4, 15], [5, 15], [6, 16], [3, 20], [4, 20], [5, 20]], '#d1401b', true);
    g.poli([[25, 28], [31, 24], [28, 29]], 'azul');
    g.elipse(17, 27.5, 11, 4, 'amarelo');
    g.elipse(16, 21.5, 5.5, 5.5, 'azul').elipse(16, 22, 2.6, 4, 'amarelo');
    g.elipse(17, 14.5, 4.2, 4, 'azul').elipse(17, 15.5, 1.9, 2.6, 'amarelo');
    g.poli([[10, 9], [6, 2], [12, 5], [14, 0], [17, 4], [20, 0], [22, 5], [28, 2], [24, 9]], 'fogo');
    g.poli([[13, 5], [14, 2], [16, 5]], 'chama').poli([[18, 5], [20, 2], [21, 5]], 'chama');
    g.elipse(17, 9, 6.5, 4.5, 'azul');
    olhosCobra(g, 9, '#ffd43b');
    g.pix([[10, 7], [11, 7], [12, 8], [13, 8]], '#1a3a66', true);
    g.pix([[15, 12], [16, 12], [17, 12], [18, 12]], '#1a3a66');
  }
];

/* ---------- Independente: gato das sombras, o λ (lambda) é a função sem nome ---------- */
const GATO = {
  pelo: ['#4b3a78', '#2d2250', '#7461b0'], roxo: ['#a855f7', '#7e22ce', '#d8b4fe'],
  lenco: ['#e11d48', '#9f1239', '#fb7185'], capa: ['#241c44', '#140f2a', '#3a2f66']
};
const independente = [
  g => { // Lambdinha: gatinho sentado com lenço e λ na testa
    g.poli([[22, 29], [28, 26], [29, 19], [27, 17], [26, 22], [22, 25]], 'pelo').pix([[27, 18], [28, 18], [28, 19]], 'roxo');
    g.elipse(17, 25, 7, 6, 'pelo');
    g.elipse(14, 30, 2, 1.5, 'pelo', true);
    g.poli([[11, 12], [11, 5], [15.5, 10]], 'pelo', true).poli([[12, 10], [12, 7], [14, 10]], 'roxo', true);
    g.elipse(17, 15, 7, 5.5, 'pelo');
    g.elipse(13.5, 15.5, 2.2, 2, '#fde047', true).ret(13, 14, 1, 3, PRETO, true).pix([[12, 14], [19, 14]], BRANCO);
    g.texto(16, 10, LAMBDA, '#c084fc');
    g.pix([[16, 18], [17, 18]], '#fb7185');
    g.ret(11, 20, 13, 2, 'lenco').poli([[19, 21], [25, 24], [23, 25.5], [18.5, 22]], 'lenco');
  },
  g => { // Lambdusk: gato ninja de máscara, cachecol ao vento
    g.poli([[22, 28], [30, 22], [29, 11], [27, 12], [27, 20], [22, 24]], 'pelo');
    g.texto(27, 8, LAMBDA, '#c084fc');
    g.poli([[11, 17], [3, 14], [5, 18], [1, 21], [11, 20]], 'lenco');
    g.ret(13, 27, 3, 4, 'pelo', true);
    g.elipse(10.5, 22, 2, 4, 'pelo', true);
    g.elipse(17, 22.5, 6.5, 7, 'pelo');
    g.ret(11, 16, 13, 2, 'lenco');
    g.texto(15, 21, ['##...', '.##..', '..#..', '.#.#.', '#...#'].map(l => l.slice(0, 5)), '#c084fc');
    g.poli([[11, 8], [10, 1], [15, 6]], 'pelo', true).poli([[12, 6], [11.5, 3], [14, 6]], 'roxo', true);
    g.elipse(17, 11, 7, 5.5, 'pelo');
    g.ret(10, 10, 14, 3, '#1a1530');
    g.ret(12, 11, 3, 1, '#e9d5ff', true);
    g.pix([[16, 14], [17, 14]], '#2d2250');
  },
  g => { // Lambdark: pantera de capa, duas caudas com chama roxa
    g.poli([[10, 15], [3, 32], [31, 32], [24, 15]], 'capa');
    g.poli([[22, 26], [31, 20], [31, 9], [29, 10], [29, 18], [22, 23]], 'pelo').poli([[12, 26], [3, 20], [3, 9], [5, 10], [5, 18], [12, 23]], 'pelo');
    g.elipse(30, 7.5, 1.6, 2.4, 'roxo').elipse(4, 7.5, 1.6, 2.4, 'roxo').pix([[30, 4], [4, 4]], '!#d8b4fe');
    g.ret(13, 27, 3, 4, 'pelo', true);
    g.elipse(17, 22.5, 7, 7, 'pelo');
    g.texto(15, 20, ['##...', '.##..', '..#..', '.#.#.', '#...#'], '#e9d5ff');
    g.ret(10, 15, 14, 2, 'roxo');
    g.poli([[11, 8], [9, 0], [15, 5]], 'pelo', true).poli([[12, 6], [11, 2.5], [14, 5]], 'roxo', true);
    g.elipse(17, 10.5, 7.5, 5.5, 'pelo');
    g.ret(12, 10, 3, 2, '#f0abfc', true).pix([[13, 10], [20, 10]], BRANCO);
    g.pix([[11, 8], [12, 9], [13, 9]], '#140f2a', true);
    g.pix([[16, 14], [17, 14]], '#140f2a');
  }
];

/* ---------- Constante: besouro elétrico que faz um pouquinho por dia (yield) ---------- */
const BESOURO = {
  casco: ['#f2c12e', '#b88a0b', '#ffe680'], corpo: ['#2b2f3a', '#1a1d25', '#4a5163'],
  asa: ['#7dd3fc', '#38bdf8', '#e0f2fe'], raio: ['#fde047', '#ca8a04', '#fef9c3']
};
/* Quadradinhos verdes de "commit por dia" no casco. */
const commits = (g, linhas, acesos) => {
  for (let j = 0; j < linhas; j++) for (let i = 0; i < 2; i++) {
    const x = 11 + i * 2, y = 20 + j * 2, n = j * 4 + i;
    g.pix([[x, y]], acesos.includes(n) ? '#3ddc4f' : '#a87c0a');
    g.pix([[LADO - 1 - x, y]], acesos.includes(n + 2) ? '#3ddc4f' : '#a87c0a');
  }
};
const antenas = (g, y) => {
  g.pix([[13, y + 3], [12, y + 2], [12, y + 1], [11, y]], 'corpo', true);
  g.pix([[11, y - 1], [10, y]], 'raio', true);
};
const constante = [
  g => { // Yieldo: besourinho redondo com antenas de raio
    g.ret(9, 26, 2, 4, 'corpo', true).ret(10, 21, 2, 3, 'corpo', true);
    antenas(g, 8);
    g.elipse(17, 15, 5.2, 4, 'corpo');
    g.elipse(14.5, 15, 1.6, 1.6, '#7dd3fc', true).pix([[14, 15]], PRETO, true).pix([[13, 14], [20, 14]], BRANCO);
    g.elipse(17, 24, 8.5, 7, 'casco');
    g.ret(16, 18, 2, 13, 'corpo');
    commits(g, 3, [0, 3, 5, 6]);
  },
  g => { // Yieldron: chifre de raio e pernas fortes
    g.ret(8, 26, 3, 5, 'corpo', true).ret(7, 19, 3, 3, 'corpo', true);
    g.poli([[14.5, 9], [17, 0], [19.5, 9]], 'corpo').poli([[16, 6], [18, 3], [17.5, 5], [19, 5], [16.5, 9], [17, 6.5]], 'raio');
    antenas(g, 6);
    g.elipse(17, 12, 5.5, 4, 'corpo');
    g.ret(13, 11, 3, 2, '#7dd3fc', true).pix([[14, 12]], PRETO, true);
    g.elipse(17, 22, 9.5, 8.5, 'casco');
    g.ret(16, 15, 2, 16, 'corpo');
    commits(g, 4, [0, 1, 2, 4, 6, 7, 9, 11, 12, 15]);
    g.pix([[3, 12], [4, 13], [3, 14], [30, 16], [29, 17], [30, 18]], '!#fde047');
  },
  g => { // Yieldorus: asas de energia abertas e chifre-relâmpago
    g.poli([[13, 16], [1, 6], [0, 14], [4, 22], [12, 22]], 'asa', true);
    g.pix([[3, 9], [5, 11], [7, 13], [9, 15], [3, 15], [6, 17], [9, 19]], '#e0f2fe', true);
    g.ret(8, 26, 3, 5, 'corpo', true);
    g.poli([[13, 9], [16, -1], [18, 4], [21, 0], [21, 9]], 'raio');
    antenas(g, 5);
    g.elipse(17, 12, 6, 4.2, 'corpo');
    g.ret(13, 11, 3, 2, '#fef9c3', true).pix([[14, 12]], PRETO, true);
    g.elipse(17, 22, 10, 8.8, 'casco');
    g.ret(16, 15, 2, 16, 'corpo');
    commits(g, 4, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  }
];

export const CRIATURAS = {
  certeira: {
    nomes: ['Assertinho', 'Assertor', 'Assertrix'], nome: 'Assertinho', tipo: 'Precisão', corTipo: '#38bdf8', habilidade: 'Assert Certeiro',
    tema: 'Coruja de olhos de mira. Confere tudo antes de agir, como um assert, e quase nunca erra.',
    paleta: CORUJA, formas: certeira, sombra: 9
  },
  persistente: {
    nomes: ['Whilinho', 'Whilodon', 'Whilossauro'], nome: 'Whilinho', tipo: 'Rocha', corTipo: '#a8a29e', habilidade: 'While True',
    tema: 'Fera de pedra com o laço do while no casco. Repete até conseguir, e cada erro deixa a armadura mais forte.',
    paleta: PEDRA, formas: persistente, sombra: 13
  },
  exploradora: {
    nomes: ['Pytinho', 'Pythorn', 'Pythondra'], nome: 'Pytinho', tipo: 'Fogo', corTipo: '#f97316', habilidade: 'import antigravity',
    tema: 'Serpente de fogo nas cores do Python. Não fica só no caminho obrigatório: vai atrás dos desafios extras.',
    paleta: COBRA, formas: exploradora, sombra: 11
  },
  independente: {
    nomes: ['Lambdinha', 'Lambdusk', 'Lambdark'], nome: 'Lambdinha', tipo: 'Sombra', corTipo: '#a78bfa', habilidade: 'Função Anônima',
    tema: 'Gato das sombras com um λ na testa, como as funções lambda, que não precisam de nome. Resolve tudo sozinho.',
    paleta: GATO, formas: independente, sombra: 9
  },
  constante: {
    nomes: ['Yieldo', 'Yieldron', 'Yieldorus'], nome: 'Yieldo', tipo: 'Elétrico', corTipo: '#facc15', habilidade: 'Yield Diário',
    tema: 'Besouro elétrico que entrega um pouquinho por vez, como o yield. Cada quadradinho verde no casco é um dia de estudo.',
    paleta: BESOURO, formas: constante, sombra: 10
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

const cache = new Map();
function sprite(especie, nivel, comCasca, corMancha, estiloCasca) {
  const chave = [especie, nivel, comCasca, corMancha, estiloCasca].join('|');
  if (!cache.has(chave)) {
    const criatura = CRIATURAS[especie] || CRIATURAS.exploradora;
    const g = new Grade(criatura.paleta);
    criatura.formas[nivel - 1](g);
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
  Object.entries({ cx: 17, cy: 32.6, rx: criatura.sombra, ry: 1.4, fill: PRETO, opacity: 0.35 }).forEach(([k, v]) => chao.setAttribute(k, v));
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
