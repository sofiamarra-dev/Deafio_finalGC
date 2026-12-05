/* Fundo da barraca da lojinha: a parede de tábuas de dentro da loja, com prateleiras cheias de frascos, potes e livros,
   e duas lanternas acesas. É só enfeite (não mostra nenhum número). Pintado num canvas pequeno e ampliado em pixel art. */
const ESCALA = 3;

// sorteio sempre igual, para a parede não mudar a cada vez que a tela abre
function sorteio(semente) {
  let s = semente;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

const MADEIRA = ['#4a2c16', '#56341a', '#3f2512'];
function pintar(ctx, L, A) {
  const px = (x, y, w, h, cor) => { ctx.fillStyle = cor; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const rng = sorteio(7);

  // parede de tábuas em pé, com a junta escura entre elas, veios e pregos
  const largura = 14;
  for (let x = 0, i = 0; x < L; x += largura, i++) {
    px(x, 0, largura, A, MADEIRA[i % 3]);
    px(x, 0, 1, A, '#2a170a');
    px(x + 1, 0, 1, A, 'rgba(255,200,140,.08)');
    for (let v = 0; v < 3; v++) px(x + 3 + Math.floor(rng() * 8), Math.floor(rng() * A), 1, 4 + Math.floor(rng() * 8), 'rgba(0,0,0,.18)');
    px(x + 6, 4, 1, 1, '#1a0e08'); px(x + 6, A - 6, 1, 1, '#1a0e08');
  }

  // a luz das lanternas: um brilho quente em degraus (sem degradê liso, para continuar pixel art)
  const lanternas = [L * 0.3, L * 0.5];
  for (const lx of lanternas) {
    for (const [r, a] of [[42, .05], [30, .06], [19, .08]]) {
      ctx.fillStyle = `rgba(255,190,90,${a})`;
      for (let y = -r; y <= r; y++) {
        const meia = Math.floor(Math.sqrt(r * r - y * y));
        ctx.fillRect(Math.round(lx - meia), Math.round(30 + y), meia * 2, 1);
      }
    }
  }

  // duas prateleiras com mãos-francesas e coisas em cima
  const prateleiras = [Math.round(A * 0.46), Math.round(A * 0.8)];
  for (const py of prateleiras) {
    let x = 4;
    while (x < L - 12) {
      x += objeto(px, x, py, rng);
      x += 2 + Math.floor(rng() * 4);
    }
    px(0, py, L, 3, '#7a4a26');
    px(0, py, L, 1, '#a06a3a');
    px(0, py + 3, L, 1, '#1a0e08');
    px(0, py + 4, L, 2, 'rgba(0,0,0,.25)');
    for (let x2 = 18; x2 < L; x2 += 56) sprite(px, SPRITES.maoFrancesa, FIXAS, x2, py + 10);
  }

  // as lanternas penduradas no alto
  for (const lx of lanternas) {
    const x = Math.round(lx) - 4;
    px(x + 4, 0, 1, 16, '#140c06');   // a corrente
    px(x + 4, 2, 1, 1, '#7d8eab'); px(x + 4, 7, 1, 1, '#7d8eab'); px(x + 4, 12, 1, 1, '#7d8eab');
    sprite(px, SPRITES.lanterna, FIXAS, x, 16 + SPRITES.lanterna.length);
  }

  // cantos um pouco mais escuros, para o meio chamar a atenção
  ctx.fillStyle = 'rgba(10,6,4,.22)';
  ctx.fillRect(0, 0, 6, A); ctx.fillRect(L - 6, 0, 6, A);
}

/* Objetos das prateleiras em pixel art, no mesmo estilo do ícone do elixir: contorno escuro (k), vidro (G/w),
   líquido com luz e sombra (L/l/S/D/b), rolha (C/c). Cada letra é um pixel; "." é vazio. */
const SPRITES = {
  redondo: [
    '...kkkkk...',
    '...kCcCk...',
    '...kkkkk...',
    '...kwGGk...',
    '...kwGGk...',
    '..kGwGGGk..',
    '.kGGGGGGGk.',
    'kLlSSSSSSLk',
    'kLlLLLLLLDk',
    'kLlLbLLLLDk',
    'kLLLLLLbDDk',
    '.kDLLLLLDk.',
    '..kkkkkkk..'],
  garrafa: [
    '..kkk..',
    '..kCk..',
    '..kkk..',
    '..kwk..',
    '..kGk..',
    '.kGwGk.',
    'kGGwGGk',
    'kSSSSSk',
    'kLlLLDk',
    'kLlLLDk',
    'kLlbLDk',
    'kLlLLDk',
    'kLLLDDk',
    'kkkkkkk'],
  pequeno: [
    '..kkkkk..',
    '..kCccCk.',
    '..kkkkkk.',
    '...kwGk..',
    '.kkGwGGkk',
    'kGGGGGGGk',
    'kLlSSSSLk',
    'kLlLLbLDk',
    'kLLLLLLDk',
    'kkkkkkkkk'].map(l => l.padEnd(9, '.')),
  pote: [
    '.kkkkkkk.',
    'kRRRRRRRk',
    'krrrrrrrk',
    '.kkkkkkk.',
    'kJjJJJJsk',
    'kJjPPPJsk',
    'kJjPPPJsk',
    'kJjJJJJsk',
    'kJJJJJssk',
    '.kkkkkkk.'],
  caixote: [
    'kkkkkkkkkkkk',
    'kmmmmmmmmmmk',
    'kMpMMMMMMpNk',
    'kNNNNNNNNNNk',
    'kMmMMNNMMMNk',
    'kMmMNMMNMMNk',
    'kNNNNNNNNNNk',
    'kMpMMMMMMpNk',
    'kkkkkkkkkkkk'],
  lanterna: [
    '...kkk...',
    '...k.k...',
    '..kkkkk..',
    '.khhhhhk.',
    'kkHHHHHkk',
    '.kyFFFyk.',
    '.kyFoFyk.',
    '.kyyoyyk.',
    '.kyyyyyk.',
    'kkHHHHHkk',
    '.khhhhhk.',
    '..kkkkk..'],
  maoFrancesa: [
    'kkkkkk',
    'kmNNNk',
    'kNNNk.',
    'kNNk..',
    'kNk...',
    'kk....']
};
const FIXAS = { k: '#140c06', C: '#a8743a', c: '#e6b980', G: '#b9dcea', w: '#ffffff',
  R: '#c4452f', r: '#8a2a1a', J: '#e8d8b0', j: '#fff6e2', s: '#b09a6e', P: '#c9a06a',
  M: '#a06a3a', m: '#c9905a', N: '#6a4020', p: '#c5d0e0',
  H: '#3e4f6e', h: '#7d8eab', y: '#ffd36a', F: '#fff3c4', o: '#ff9b40' };
const LIQUIDOS = [
  { L: '#2dd4a7', l: '#a7f3d0', S: '#6ee7c7', D: '#0f8f6f', b: '#ecfdf5' }, // verde-água
  { L: '#a855f7', l: '#e9d5ff', S: '#c084fc', D: '#6d28d9', b: '#fdf4ff' }, // roxo
  { L: '#ef4444', l: '#fecaca', S: '#f87171', D: '#991b1b', b: '#fff1f2' }, // vermelho
  { L: '#3b9be8', l: '#bfe3ff', S: '#7cc0f5', D: '#1d5a99', b: '#f0f9ff' }, // azul
  { L: '#f2b443', l: '#fff3c4', S: '#ffd36a', D: '#a06a1c', b: '#fffbea' }  // dourado
];

function sprite(px, desenho, cores, x, chao) {
  const alto = desenho.length;
  desenho.forEach((linha, y) => [...linha].forEach((letra, i) => {
    if (cores[letra]) px(x + i, chao - alto + y, 1, 1, cores[letra]);
  }));
  return desenho[0].length;
}

function objeto(px, x, chao, rng) {
  const t = rng();
  const liquido = LIQUIDOS[Math.floor(rng() * LIQUIDOS.length)];
  if (t < 0.24) return sprite(px, SPRITES.redondo, { ...FIXAS, ...liquido }, x, chao);
  if (t < 0.46) return sprite(px, SPRITES.garrafa, { ...FIXAS, ...liquido }, x, chao);
  if (t < 0.62) return sprite(px, SPRITES.pequeno, { ...FIXAS, ...liquido }, x, chao);
  if (t < 0.76) return sprite(px, SPRITES.pote, FIXAS, x, chao);
  if (t < 0.9) return livros(px, x, chao, rng);
  return sprite(px, SPRITES.caixote, FIXAS, x, chao);
}

const CAPAS = [
  ['#2f5f8a', '#6aa0d0', '#1d3a5a'], ['#a8321c', '#e2553a', '#5a1a10'],
  ['#2f8a3a', '#6ac07a', '#1d5a24'], ['#7a4a9a', '#b08ad0', '#4a2a6a'], ['#a06a1c', '#e0a84a', '#5a3a10']
];
const K = '#140c06', OURO = '#f2b443', OURO_ESC = '#a06a1c', PAPEL = '#f3e3c3', PAPEL_ESC = '#c9b48a';

/* um livro em pé visto pela lombada: contorno, cantos de cima arredondados, luz à esquerda, sombra à direita,
   duas faixas douradas com relevo e a etiqueta do título. */
function livroEmPe(px, x, chao, h, [base, luz, sombra]) {
  for (let y = 0; y < h; y++) {
    const X = x, Y = chao - h + y;
    const topo = y === 0, fundo = y === h - 1;
    if (topo) { px(X + 1, Y, 4, 1, K); continue; }
    if (fundo) { px(X, Y, 6, 1, K); continue; }
    px(X, Y, 1, 1, K); px(X + 5, Y, 1, 1, K);
    let a = base, b = base;
    if (y === 2 || y === h - 4) { a = OURO; b = OURO; }
    else if (y === 3 || y === h - 3) { a = OURO_ESC; b = OURO_ESC; }
    else if (y >= Math.floor(h / 2) - 1 && y <= Math.floor(h / 2)) { a = PAPEL; b = PAPEL_ESC; }
    px(X + 1, Y, 1, 1, y === 2 || y === h - 4 ? OURO : luz);
    px(X + 2, Y, 1, 1, a); px(X + 3, Y, 1, 1, b);
    px(X + 4, Y, 1, 1, sombra);
  }
  return 5;
}

/* um livro deitado: a capa com luz em cima e as páginas aparecendo do lado */
function livroDeitado(px, x, chao, w, [base, luz, sombra]) {
  const Y = chao - 5;
  px(x + 1, Y, w - 2, 1, K); px(x, Y + 1, w, 3, K); px(x + 1, Y + 4, w - 2, 1, K);
  px(x + 1, Y + 1, w - 5, 1, luz); px(x + 1, Y + 2, w - 5, 1, base); px(x + 1, Y + 3, w - 5, 1, sombra);
  px(x + 3, Y + 2, 2, 1, OURO);
  px(x + w - 4, Y + 1, 3, 3, PAPEL); px(x + w - 4, Y + 2, 3, 1, PAPEL_ESC);
  return w;
}

function livros(px, x, chao, rng) {
  const capa = () => CAPAS[Math.floor(rng() * CAPAS.length)];
  if (rng() < 0.35) {   // pilha deitada
    const w = 13 + Math.floor(rng() * 3);
    livroDeitado(px, x + 1, chao, w - 1, capa());
    livroDeitado(px, x, chao - 4, w, capa());
    if (rng() < 0.6) livroDeitado(px, x + 2, chao - 8, w - 3, capa());
    return w + 1;
  }
  let w = 0;
  const quantos = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < quantos; i++) w += livroEmPe(px, x + w, chao, 11 + Math.floor(rng() * 5), capa());
  return w + 1;
}

export function criarFundoLoja() {
  const caixa = document.createElement('div');
  caixa.className = 'sala-pintura loja-parede';
  caixa.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  caixa.appendChild(canvas);
  let ultimo = '';
  new ResizeObserver(() => {
    const L = Math.max(1, Math.ceil(caixa.clientWidth / ESCALA)), A = Math.max(1, Math.ceil(caixa.clientHeight / ESCALA));
    if (`${L}x${A}` === ultimo) return;
    ultimo = `${L}x${A}`;
    canvas.width = L; canvas.height = A;
    pintar(canvas.getContext('2d'), L, A);
  }).observe(caixa);
  return caixa;
}
