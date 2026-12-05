/* Ícones 2D desenhados com quadradinhos (pixel art), sem imagens externas. */
const SVG = 'http://www.w3.org/2000/svg';

/* Cada ícone é uma grade de texto: cada letra é uma cor da paleta, "." é vazio. */
const PALETA = {
  v: '#00b312', V: '#3ddc4f', G: '#0a6e18', c: '#f3f3f3', g: '#8a939b', e: '#0b0d0f', d: '#f2b443', D: '#b07b1c',
  y: '#fff1b8', r: '#ff7a59', R: '#c4452f', a: '#e3e9ee', s: '#8e9aa5', m: '#7a5028', M: '#a8733d', p: '#a855f7', P: '#dcb8ff',
  // moeda (bytes)
  k: '#3d2208', h: '#a8601e', b: '#dc952f', l: '#f5c451', w: '#fff3b0', o: '#7a4212'
};

const ICONES = {
  /* Menu lateral (12 x 12): cada um mostra o que a página tem. */
  trilha: [ // Aprender: os nós da trilha em zigue-zague, dois feitos e o objetivo dourado no alto
    '........dd..', '.......dydd.', '.......dddD.', '......c.DD..', '..vv.c......', '.vVvv.......',
    '.vvvG.......', '..GG.c......', '......c.vv..', '.......vVvv.', '.......vvvG.', '........GG..'
  ],
  duelo: [ // Arena: duas espadas cruzadas (duelo ao vivo)
    'as........sa', '.as......sa.', '..as....sa..', '...as..sa...', '....assa....', '.....aa.....',
    '..d.saas.d..', '...da..ad...', '...md..dm...', '..m..dd..m..', '.m........m.', 'd..........d'
  ],
  prancheta: [ // Extras: as atividades que o professor passou
    '....ssss....', '.mmmsaasmmm.', '.mccccccccm.', '.mcvcggggcm.', '.mccccccccm.', '.mcvcgggccm.',
    '.mccccccccm.', '.mcvcggggcm.', '.mccccccccm.', '.mcgcgggccm.', '.mccccccccm.', '.mmmmmmmmmm.'
  ],
  evolucao: [ // Evolução: barras subindo e a seta de crescimento
    '.......ddddd', '..........dd', '.........d.d', '........d..d', '.......d....', '......d.....',
    '......VV....', '...VV.vG....', '...vG.vG....', 'VV.vG.vG....', 'vG.vG.vG....', 'gggggggggggg'
  ],
  lojinha: [ // Loja: a barraquinha, com um elixir e moedas no balcão
    '.mmmmmmmmmm.', 'rrccrrccrrcc', 'rrccrrccrrcc', 'RR..RR..RR..', '.m........m.', '.m..P.....m.',
    '.m.ppp.dd.m.', '.m.ppp.dD.m.', 'MMMMMMMMMMMM', 'mmmmmmmmmmmm', 'mMmmmMmmmMmm', 'mmmmmmmmmmmm'
  ],

  casa: [
    '....vv....', '...vVVv...', '..vVVVVv..', '.vVVVVVVv.', 'vvvvvvvvvv',
    '.cccccccc.', '.cc....cc.', '.cc.dd.cc.', '.cc.dd.cc.', '.cccddccc.'
  ],
  sair: [
    'gggggg....', 'g....g....', 'g....g..v.', 'g....g..vv', 'g...vvvvvv',
    'g...vvvvvv', 'g....g..vv', 'g....g..v.', 'g....g....', 'gggggg....'
  ],
  estrela: [
    '....cc....', '....cc....', '...cccc...', 'cccccccccc', '.cccccccc.',
    '..cccccc..', '..cccccc..', '.ccc..ccc.', '.cc....cc.', 'c........c'
  ],
  certo: [
    '..........', '.........c', '........cc', '.......cc.', 'c.....cc..',
    'cc...cc...', '.cc.cc....', '..ccc.....', '...c......', '..........'
  ],
  erro: [
    '..........', '.rr....rr.', '.rrr..rrr.', '..rrrrrr..', '...rrrr...', '...rrrr...', '..rrrrrr..', '.rrr..rrr.', '.rr....rr.', '..........'
  ],
  dica: [
    '...dddd...', '..dyyddd..', '.dyyddddd.', '.dydddddd.', '.dddddddd.', '..dddddd..', '...dDDd...', '...gggg...', '...gggg...', '....gg....'
  ],
  cadeado: [
    '...gggg...', '..g....g..', '..g....g..', '..g....g..', '.gggggggg.',
    '.gggggggg.', '.gggeeggg.', '.gggeeggg.', '.gggggggg.', '.gggggggg.'
  ],
  // os ícones do menu têm todos a mesma grade (12 x 12), para ficarem do mesmo tamanho lado a lado
  ranking: [
    '.dddddddddd.', 'dddyddddDddd', 'd.dyddddDd.d', 'd.ddddddDd.d', '.dddddddDdd.', '..ddddddDd..',
    '...ddddDd...', '.....dd.....', '.....dd.....', '....dDDd....', '..DDDDDDDD..', '..DDDDDDDD..'
  ],
  perfil: [
    '....cccc....', '...cccccc...', '...cccccc...', '...cccccc...', '...cccccc...', '....cccc....',
    '............', '..vvvvvvvv..', '.vvvvvvvvvv.', 'vvvvvvvvvvvv', 'vvvvvvvvvvvv', 'vvvvvvvvvvvv'
  ],
  trofeu: [
    'dddddddddd', 'd.dddddd.d', 'd.dddddd.d', '.dddddddd.', '..dddddd..',
    '...dddd...', '....dd....', '....dd....', '..DDDDDD..', '..DDDDDD..'
  ],
  escudo: [
    'vvvvvvvvvv', 'vVVVVVVVVv', 'vVccVVVVVv', 'vVcVVVVVVv', 'vVVVVVVVVv',
    'vVVVVVVVVv', '.vVVVVVVv.', '.vVVVVVVv.', '..vVVVVv..', '...vvvv...'
  ],
  moeda: [ // 16 x 16: aro claro em cima, sombra embaixo à direita, contorno marrom e o "$" em relevo
    '................', '....kkkkkkkk....', '...kwwwwwlllk...', '..kwwhhhhhhllk..',
    '.kwwhllwbbbhlhk.', '.kwhllwwwwbbbhk.', '.kwhlwwhwhhbbhk.', '.kwhlbwwwwbbbhk.',
    '.kwhbbbwhwwbbhk.', '.klhbbwwwwhhbok.', '.klhbbbwhhhbbok.', '.kllhbbbhbbbook.',
    '..kllbbbbbbook..', '...khhhhhoook...', '....kkkkkkkk....', '................'
  ],
  fogo: [
    '....r.....', '....rr....', '...rrr..r.', '..rrrrr.rr', '..rrdrrrrr',
    '.rrddrrrr.', '.rrdddrrr.', '.rrdddddr.', '..rdddddr.', '...rrrrr..'
  ],
  raio: [
    '.....dddd.', '....dddd..', '...dddd...', '..dddd....', '.ddddddd..',
    '....dddd..', '...dddd...', '..ddd.....', '.dd.......', 'd.........'
  ],
  grafico: [
    '..........', '........v.', '........v.', '.....v..v.', '.....v..v.',
    '..v..v..v.', '..v..v..v.', '..v..v..v.', '..v..v..v.', 'cccccccccc'
  ],
  pessoa: [
    '...cccc...', '..cccccc..', '..cccccc..', '..cccccc..', '...cccc...',
    '..........', '.vvvvvvvv.', 'vvvvvvvvvv', 'vvvvvvvvvv', 'vvvvvvvvvv'
  ],
  espadas: [
    'c........c', '.c......c.', '..c....c..', '...c..c...', '....cc....',
    '....cc....', '...d..d...', '..dDd.dDd.', '.d......d.', 'D........D'
  ],
  som: [
    '....c.....', '...cc..v..', '..ccc...v.', 'cccccv..v.', 'cccccc..v.',
    'cccccc..v.', 'cccccv..v.', '..ccc...v.', '...cc..v..', '....c.....'
  ],
  mudo: [
    '....c.....', '...cc.....', '..ccc.....', 'cccccr...r', 'cccccc.r.r',
    'cccccc..r.', 'cccccc.r.r', '..ccc.r...', '...cc.....', '....c.....'
  ],
  livro: [
    'cccc..cccc', 'cggc..cggc', 'cccc..cccc', 'cggcvvcggc', 'ccccvvcccc',
    'cggcvvcggc', 'ccccvvcccc', 'cggcvvcggc', 'cccccccccc', '..........'
  ]
};

/* pixel: em vez do tamanho total, o tamanho de cada pixel do desenho (todos os ícones com pixels iguais). */
export function icone(nome, { tamanho = 28, rotulo, pixel } = {}) {
  const grade = ICONES[nome];
  if (pixel) tamanho = grade[0].length * pixel;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${grade[0].length} ${grade.length}`);
  svg.setAttribute('width', tamanho);
  svg.setAttribute('height', tamanho);
  svg.setAttribute('shape-rendering', 'crispEdges');
  if (rotulo) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', rotulo); }
  else svg.setAttribute('aria-hidden', 'true');
  grade.forEach((linha, y) => [...linha].forEach((letra, x) => {
    if (!PALETA[letra]) return;
    const r = document.createElementNS(SVG, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1);
    r.setAttribute('fill', PALETA[letra]);
    svg.appendChild(r);
  }));
  return svg;
}
