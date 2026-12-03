/* Pincéis de pixel art para os cenários: sorteio com semente, ruído suave, pontilhado (dithering),
   e desenhos com luz e sombra (árvores, pedras, cristais...). Tudo desenhado num canvas pequeno,
   que depois é ampliado com "pixelated" para ficar com cara de jogo 2D. */

export function sorteador(semente) {
  let s = (semente >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* Ruído suave (value noise) com 3 camadas: dá manchas naturais de grama, areia, neve. */
export function ruido(semente) {
  const h = (x, y) => {
    let n = (x * 374761393 + y * 668265263 + semente * 982451653) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const suave = t => t * t * (3 - 2 * t);
  const camada = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = suave(x - xi), yf = suave(y - yi);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x, y, escala = 24) => {
    let v = 0, amp = 0.55, f = 1 / escala, total = 0;
    for (let i = 0; i < 3; i++) { v += camada(x * f, y * f) * amp; total += amp; amp *= 0.5; f *= 2.1; }
    return v / total;
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.5);
export const pontilhado = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* Escolhe a cor da paleta (escura → clara) para um valor 0..1, com pontilhado nas transições. */
export function corDaPaleta(paleta, v, x, y, forca = 0.9) {
  const i = Math.round(Math.max(0, Math.min(1, v)) * (paleta.length - 1) + pontilhado(x, y) * forca);
  return paleta[Math.max(0, Math.min(paleta.length - 1, i))];
}

/* Uma tela de pixels: escreve direto num ImageData (rápido) e depois desenha por cima com fillRect. */
export function novaTela(largura, altura) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(largura));
  canvas.height = Math.max(1, Math.round(altura));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx, l: canvas.width, a: canvas.height };
}

export function preencherPixels(tela, funcao) {
  const { ctx, l, a } = tela;
  const img = ctx.createImageData(l, a);
  for (let y = 0; y < a; y++) {
    for (let x = 0; x < l; x++) {
      const c = funcao(x, y);
      if (!c) continue;
      const i = (y * l + x) * 4;
      img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------- Formas básicas (em pixels inteiros) ---------- */

export function px(ctx, x, y, cor, l = 1, a = 1) {
  ctx.fillStyle = cor;
  ctx.fillRect(Math.round(x), Math.round(y), l, a);
}

export function elipse(ctx, cx, cy, rx, ry, cor) {
  ctx.fillStyle = cor;
  for (let y = -ry; y <= ry; y++) {
    const meia = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry || 1))));
    if (meia > 0) ctx.fillRect(Math.round(cx - meia), Math.round(cy + y), meia * 2, 1);
  }
}

export function sombra(ctx, x, y, rx, ry = Math.max(1, Math.round(rx / 3))) {
  ctx.globalAlpha = 0.32;
  elipse(ctx, x, y, rx, ry, '#000000');
  ctx.globalAlpha = 1;
}

export function brilho(ctx, x, y, raio, cor, forca = 0.35) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, raio);
  g.addColorStop(0, cor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = forca;
  ctx.fillStyle = g;
  ctx.fillRect(x - raio, y - raio, raio * 2, raio * 2);
  ctx.restore();
}

/* ---------- Enfeites com luz vindo de cima à esquerda ---------- */

const CONTORNO = '#14170f';

/* Copa redonda: contorno, sombra, cor, luz e um brilho. */
function copa(ctx, x, y, r, [escura, media, clara, luz]) {
  elipse(ctx, x, y, r + 1, r + 1, CONTORNO);
  elipse(ctx, x, y, r, r, escura);
  elipse(ctx, x - r * 0.15, y - r * 0.2, r * 0.82, r * 0.78, media);
  elipse(ctx, x - r * 0.32, y - r * 0.38, r * 0.5, r * 0.45, clara);
  elipse(ctx, x - r * 0.42, y - r * 0.5, Math.max(1, r * 0.18), Math.max(1, r * 0.15), luz);
}

export const ENFEITES = {
  arvore(ctx, x, y, t, s) {
    const r = Math.round(7 + s() * 4);
    sombra(ctx, x + 2, y + 1, r + 2, 3);
    px(ctx, x - 2, y - r - 2, CONTORNO, 5, r + 3);
    px(ctx, x - 1, y - r - 2, t.tronco[0], 3, r + 2);
    px(ctx, x - 1, y - r - 2, t.tronco[1], 1, r + 2);
    const cy = y - r * 1.6;
    copa(ctx, x - r * 0.55, cy + 2, r * 0.7, t.folha);
    copa(ctx, x + r * 0.5, cy + 3, r * 0.65, t.folha);
    copa(ctx, x, cy - 2, r * 0.85, t.folha);
    if (s() < 0.35) [[-3, 0], [2, 3], [4, -3]].forEach(([dx, dy]) => px(ctx, x + dx, cy + dy, t.fruta, 2, 2));
  },
  arbusto(ctx, x, y, t, s) {
    const r = Math.round(4 + s() * 2);
    sombra(ctx, x + 1, y + 1, r + 3, 2);
    copa(ctx, x - r * 0.6, y - r * 0.6, r * 0.75, t.folha);
    copa(ctx, x + r * 0.6, y - r * 0.55, r * 0.7, t.folha);
    copa(ctx, x, y - r, r * 0.85, t.folha);
    if (s() < 0.5) { px(ctx, x - 2, y - r - 2, t.flor[0], 2, 2); px(ctx, x + 2, y - r, t.flor[1], 2, 2); }
  },
  pinheiro(ctx, x, y, t, s) {
    const h = Math.round(16 + s() * 8);
    sombra(ctx, x + 2, y + 1, 7, 2);
    px(ctx, x - 1, y - 4, t.tronco[0], 3, 5);
    for (let i = 0; i < 4; i++) {
      const base = y - 3 - i * (h / 5), larg = Math.round((4 - i) * 2.6 + 2);
      for (let k = 0; k < 6; k++) {
        const meia = Math.round(larg * (k + 1) / 6);
        px(ctx, x - meia - 1, base - 6 + k, CONTORNO, meia * 2 + 2, 1);
        px(ctx, x - meia, base - 6 + k, t.folha[1], meia * 2, 1);
        px(ctx, x - meia, base - 6 + k, t.folha[2], Math.max(1, Math.round(meia * 0.7)), 1);
        if (t.neve && k < 2) px(ctx, x - meia, base - 6 + k, t.neve, meia * 2, 1);
      }
    }
  },
  pedra(ctx, x, y, t, s) {
    const r = Math.round(3 + s() * 4);
    sombra(ctx, x + 1, y + 1, r + 2, 2);
    elipse(ctx, x, y - r * 0.5, r + 1, r * 0.75 + 1, CONTORNO);
    elipse(ctx, x, y - r * 0.5, r, r * 0.75, t.pedra[0]);
    elipse(ctx, x - r * 0.2, y - r * 0.7, r * 0.75, r * 0.5, t.pedra[1]);
    elipse(ctx, x - r * 0.35, y - r * 0.85, r * 0.35, r * 0.22, t.pedra[2]);
    if (t.neve) elipse(ctx, x - r * 0.1, y - r * 1.05, r * 0.7, r * 0.25, t.neve);
  },
  flores(ctx, x, y, t, s) {
    for (let i = 0; i < 6; i++) {
      const fx = x + Math.round(s() * 12 - 6), fy = y + Math.round(s() * 6 - 3);
      px(ctx, fx, fy, t.folha[0], 1, 2);
      const cor = t.flor[i % t.flor.length];
      px(ctx, fx - 1, fy - 1, cor); px(ctx, fx + 1, fy - 1, cor); px(ctx, fx, fy - 2, cor); px(ctx, fx, fy - 1, '#fff6b0');
    }
  },
  tufo(ctx, x, y, t) {
    px(ctx, x - 2, y - 2, t.tufo[0], 1, 2); px(ctx, x, y - 3, t.tufo[1], 1, 3); px(ctx, x + 2, y - 2, t.tufo[0], 1, 2);
  },
  cacto(ctx, x, y, t, s) {
    const h = Math.round(10 + s() * 6);
    sombra(ctx, x + 2, y + 1, 5, 2);
    const tronco = (bx, by, alt) => {
      px(ctx, bx - 3, by - alt - 1, CONTORNO, 6, alt + 1);
      px(ctx, bx - 2, by - alt, t.folha[1], 4, alt);
      px(ctx, bx - 2, by - alt, t.folha[2], 1, alt);
      for (let k = 2; k < alt; k += 3) px(ctx, bx + 1, by - k, t.folha[0]);
    };
    tronco(x, y, h);
    tronco(x - 5, y - h * 0.4, h * 0.35); px(ctx, x - 4, y - h * 0.45, t.folha[1], 3, 2);
    if (s() < 0.7) { tronco(x + 5, y - h * 0.55, h * 0.3); px(ctx, x + 2, y - h * 0.6, t.folha[1], 3, 2); }
    if (s() < 0.5) px(ctx, x - 1, y - h - 2, t.flor[0], 2, 2);
  },
  osso(ctx, x, y, t) {
    px(ctx, x - 4, y - 2, '#e8dcc2', 8, 2); px(ctx, x - 5, y - 3, '#e8dcc2', 2, 4); px(ctx, x + 3, y - 3, '#e8dcc2', 2, 4);
  },
  placa(ctx, x, y, t) {
    sombra(ctx, x + 1, y + 1, 5, 2);
    px(ctx, x - 1, y - 12, CONTORNO, 3, 13); px(ctx, x, y - 12, t.tronco[0], 1, 12);
    px(ctx, x - 8, y - 15, CONTORNO, 16, 7); px(ctx, x - 7, y - 14, t.tronco[1], 14, 5); px(ctx, x - 7, y - 14, '#c9a56a', 14, 1);
    px(ctx, x - 5, y - 12, CONTORNO, 3, 1); px(ctx, x - 1, y - 12, CONTORNO, 5, 1);
    px(ctx, x + 7, y - 13, t.tronco[1], 2, 3);
  },
  cristal(ctx, x, y, t, s) {
    const h = Math.round(8 + s() * 8);
    brilho(ctx, x, y - h / 2, h * 1.6, t.luz, 0.45);
    sombra(ctx, x + 1, y + 1, 5, 2);
    const ponta = (bx, alt, larg) => {
      for (let k = 0; k < alt; k++) {
        const meia = Math.max(1, Math.round(larg * Math.min(1, (alt - k) / (alt * 0.5))));
        px(ctx, bx - meia - 1, y - k, CONTORNO, meia * 2 + 2, 1);
        px(ctx, bx - meia, y - k, t.cristal[0], meia * 2, 1);
        px(ctx, bx - meia, y - k, t.cristal[1], meia, 1);
        if (k % 3 === 0) px(ctx, bx - meia, y - k, t.cristal[2], 1, 1);
      }
    };
    ponta(x - 3, h * 0.6, 2); ponta(x + 3, h * 0.7, 2); ponta(x, h, 3);
  },
  barril(ctx, x, y, t) {
    sombra(ctx, x + 1, y + 1, 6, 2);
    px(ctx, x - 6, y - 13, CONTORNO, 12, 14);
    px(ctx, x - 5, y - 12, '#8a5a2b', 10, 12);
    px(ctx, x - 5, y - 12, '#a86f38', 3, 12);
    px(ctx, x - 5, y - 10, '#3b4148', 10, 1); px(ctx, x - 5, y - 4, '#3b4148', 10, 1);
    px(ctx, x - 4, y - 13, '#6b4220', 8, 1);
  },
  bau(ctx, x, y) {
    sombra(ctx, x + 1, y + 1, 8, 2);
    px(ctx, x - 8, y - 11, CONTORNO, 16, 12);
    px(ctx, x - 7, y - 10, '#9a6334', 14, 10);
    px(ctx, x - 7, y - 10, '#b87b42', 14, 3);
    px(ctx, x - 7, y - 7, '#6b4220', 14, 1);
    px(ctx, x - 7, y - 10, '#f2b443', 1, 10); px(ctx, x + 6, y - 10, '#f2b443', 1, 10);
    px(ctx, x - 1, y - 8, '#fde047', 2, 3);
  },
  tocha(ctx, x, y, t, s, luzes) {
    px(ctx, x - 1, y - 10, CONTORNO, 3, 11); px(ctx, x, y - 10, '#5c3a1a', 1, 10);
    px(ctx, x - 2, y - 12, '#3b4148', 5, 2);
    px(ctx, x - 1, y - 15, '#f97316', 3, 3); px(ctx, x, y - 17, '#fde047', 1, 3);
    luzes.push([x, y - 14, 34, 'rgba(255,170,60,1)']);
  },
  engrenagem(ctx, x, y, t, s) {
    const r = Math.round(5 + s() * 4);
    sombra(ctx, x + 1, y + 1, r + 1, 2);
    const cy = y - r - 1;
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI / 4;
      const dx = x + Math.cos(ang) * (r + 2), dy = cy + Math.sin(ang) * (r + 2);
      px(ctx, dx - 2, dy - 2, CONTORNO, 5, 5);
      px(ctx, dx - 1, dy - 1, t.metal[0], 3, 3);
    }
    elipse(ctx, x, cy, r + 1, r + 1, CONTORNO);
    elipse(ctx, x, cy, r, r, t.metal[0]);
    elipse(ctx, x - 1, cy - 1, r - 1, r - 1, t.metal[1]);
    elipse(ctx, x, cy, Math.max(1, r * 0.35), Math.max(1, r * 0.35), CONTORNO);
    px(ctx, x - r * 0.5, cy - r * 0.6, t.metal[2], 2, 1);
  },
  caixa(ctx, x, y) {
    sombra(ctx, x + 1, y + 1, 7, 2);
    px(ctx, x - 7, y - 13, CONTORNO, 14, 14);
    px(ctx, x - 6, y - 12, '#b07b1c', 12, 12);
    px(ctx, x - 6, y - 12, '#c99536', 12, 2);
    for (let k = 0; k < 12; k++) { px(ctx, x - 6 + k, y - 12 + k, '#7a5512'); px(ctx, x + 5 - k, y - 12 + k, '#7a5512'); }
  },
  lago(ctx, x, y, t, s) {
    const rx = Math.round(14 + s() * 8), ry = Math.round(rx * 0.45);
    elipse(ctx, x, y, rx + 2, ry + 2, t.margem);
    elipse(ctx, x, y, rx, ry, t.agua[0]);
    elipse(ctx, x + 2, y + 1, rx - 3, ry - 2, t.agua[1]);
    px(ctx, x - rx * 0.4, y - ry * 0.3, t.agua[2], 5, 1);
    px(ctx, x + rx * 0.2, y + ry * 0.1, t.agua[2], 3, 1);
    if (t.vitoria) { elipse(ctx, x + rx * 0.4, y - 1, 3, 2, '#4caf50'); px(ctx, x + rx * 0.4 - 1, y - 2, '#ff9ecf', 2, 1); }
  },
  coluna(ctx, x, y, t) {
    sombra(ctx, x + 2, y + 1, 7, 2);
    px(ctx, x - 6, y - 26, CONTORNO, 12, 27);
    px(ctx, x - 5, y - 25, t.pedra[0], 10, 25);
    px(ctx, x - 5, y - 25, t.pedra[1], 3, 25);
    px(ctx, x - 7, y - 27, CONTORNO, 14, 4); px(ctx, x - 6, y - 26, t.pedra[2], 12, 2);
    px(ctx, x - 7, y - 2, CONTORNO, 14, 3); px(ctx, x - 6, y - 2, t.pedra[1], 12, 2);
  }
};
