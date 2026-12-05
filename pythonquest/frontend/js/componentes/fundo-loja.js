/* Fundo da barraca da lojinha: a parede de tábuas de dentro da loja, com prateleiras cheias de frascos, potes e livros,
   e duas lanternas acesas. É só enfeite (não mostra nenhum número). Pintado num canvas pequeno e ampliado em pixel art. */
const ESCALA = 3;

// sorteio sempre igual, para a parede não mudar a cada vez que a tela abre
function sorteio(semente) {
  let s = semente;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

const MADEIRA = ['#4a2c16', '#56341a', '#3f2512'];
const FRASCOS = [
  ['#3ddc84', '#a8f5c8', '#1d8a4f'], // verde
  ['#8a5ad8', '#cdb2ff', '#4f2f8a'], // roxo
  ['#e2553a', '#ff9b80', '#8a2a1a'], // vermelho
  ['#3aa8e2', '#a8e0ff', '#1f5f8a'], // azul
  ['#f2b443', '#ffe08a', '#a06a1c']  // dourado
];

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
      const tipo = rng();
      if (tipo < 0.5) x += frasco(px, x, py, FRASCOS[Math.floor(rng() * FRASCOS.length)], rng);
      else if (tipo < 0.7) x += pote(px, x, py, rng);
      else if (tipo < 0.85) x += livros(px, x, py, rng);
      else x += caixote(px, x, py);
      x += 2 + Math.floor(rng() * 4);
    }
    px(0, py, L, 3, '#7a4a26');
    px(0, py, L, 1, '#a06a3a');
    px(0, py + 3, L, 1, '#1a0e08');
    px(0, py + 4, L, 2, 'rgba(0,0,0,.25)');
    for (let x2 = 18; x2 < L; x2 += 56) { px(x2, py + 4, 3, 5, '#5a3620'); px(x2 + 3, py + 4, 2, 2, '#5a3620'); px(x2, py + 9, 1, 1, '#1a0e08'); }
  }

  // as lanternas penduradas no alto
  for (const lx of lanternas) {
    const x = Math.round(lx) - 3, y = 16;
    px(x + 3, 0, 1, y + 8, '#1a0e08');
    px(x, y + 8, 7, 2, '#1a0e08');
    px(x, y + 10, 7, 8, '#1a0e08');
    px(x + 1, y + 11, 5, 6, '#ffd36a');
    px(x + 2, y + 12, 2, 3, '#fff3c4');
    px(x, y + 18, 7, 1, '#1a0e08');
  }

  // cantos um pouco mais escuros, para o meio chamar a atenção
  ctx.fillStyle = 'rgba(10,6,4,.22)';
  ctx.fillRect(0, 0, 6, A); ctx.fillRect(L - 6, 0, 6, A);
}

function frasco(px, x, chao, [cor, luz, sombra], rng) {
  const alto = rng() < 0.5;
  const w = 7, h = alto ? 10 : 7;
  const topo = chao - h;
  px(x + 2, topo - 4, 3, 2, '#c9a06a');      // rolha
  px(x + 2, topo - 2, 3, 2, '#1a0e08');      // gargalo
  px(x + 3, topo - 2, 1, 2, 'rgba(255,255,255,.4)');
  px(x, topo, w, h, '#1a0e08');              // contorno
  px(x + 1, topo + 1, w - 2, h - 1, cor);
  px(x + 1, topo + h - 3, w - 2, 2, sombra);
  px(x + 2, topo + 2, 1, 2, luz);
  return w;
}

function pote(px, x, chao, rng) {
  const w = 9, h = 8 + Math.floor(rng() * 3), topo = chao - h;
  px(x, topo, w, h, '#1a0e08');
  px(x + 1, topo + 1, w - 2, h - 1, '#c9b48a');
  px(x + 1, topo + 1, w - 2, 2, '#8a2a1a');  // tampa de pano
  px(x + 1, topo + h - 2, w - 2, 1, '#9a8460');
  px(x + 2, topo + 4, 1, 2, '#fff6e2');
  return w;
}

function livros(px, x, chao, rng) {
  const cores = ['#2f5f8a', '#8a2a1a', '#2f8a3a', '#a06a1c'];
  let w = 0;
  for (let i = 0; i < 3; i++) {
    const h = 9 + Math.floor(rng() * 4);
    px(x + w, chao - h, 3, h, '#1a0e08');
    px(x + w + 1, chao - h + 1, 2, h - 1, cores[Math.floor(rng() * cores.length)]);
    px(x + w + 1, chao - h + 3, 2, 1, '#f2b443');
    w += 3;
  }
  return w + 1;
}

function caixote(px, x, chao) {
  const w = 12, h = 9, topo = chao - h;
  px(x, topo, w, h, '#1a0e08');
  px(x + 1, topo + 1, w - 2, h - 2, '#a06a3a');
  px(x + 1, topo + 4, w - 2, 1, '#7a4a26');
  px(x + 1, topo + 1, w - 2, 1, '#c9905a');
  return w;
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
