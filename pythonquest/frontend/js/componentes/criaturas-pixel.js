/* Motor de sprites em pixel art para as criaturas: cada desenho é feito com formas simples
   (elipses, polígonos, retângulos) numa grade de 34x34. Depois o motor sombreia sozinho
   (luz de cima à esquerda, sombra embaixo à direita, com pontilhado) e contorna a silhueta. */
export const LADO = 34;
const CONTORNO = '#0e1116';

export class Grade {
  constructor(paleta, lado = LADO) {
    this.paleta = paleta;           // material -> [base, sombra, luz]
    this.lado = lado;
    this.m = new Array(lado * lado).fill(null);
  }
  pegar(x, y) { const L = this.lado; return x < 0 || y < 0 || x >= L || y >= L ? null : this.m[y * L + x]; }
  por(x, y, mat) { const L = this.lado; if (x >= 0 && y >= 0 && x < L && y < L) this.m[y * L + x] = mat; }

  /* Traço grosso por uma lista de pontos, com espessura indo de r0 até r1 (rabos, pescoços, braços). */
  traco(pontos, r0, r1, mat) {
    const trechos = pontos.slice(1).map((p, i) => [pontos[i], p, Math.hypot(p[0] - pontos[i][0], p[1] - pontos[i][1])]);
    const total = trechos.reduce((s, t) => s + t[2], 0) || 1;
    let andado = 0;
    for (const [a, b, d] of trechos) {
      for (let k = 0; k <= Math.ceil(d * 2); k++) {
        const t = d ? k / Math.ceil(d * 2) : 0;
        const r = r0 + (r1 - r0) * ((andado + d * t) / total);
        this.elipse(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r, r, mat);
      }
      andado += d;
    }
    return this;
  }

  /* Cada forma aceita espelho = true para desenhar também do outro lado (simetria no x = 17). */
  elipse(cx, cy, rx, ry, mat, espelho = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.por(x, y, mat);
      }
    if (espelho) this.elipse(this.lado - cx, cy, rx, ry, mat);
    return this;
  }
  anel(cx, cy, r, mat, espessura = 0.9) {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - espessura) this.por(x, y, mat);
      }
    return this;
  }
  ret(x, y, w, h, mat, espelho = false) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.por(i, j, mat);
    if (espelho) this.ret(this.lado - x - w, y, w, h, mat);
    return this;
  }
  poli(pontos, mat, espelho = false) {
    const xs = pontos.map(p => p[0]), ys = pontos.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5, py = y + 0.5;
        let dentro = false;
        for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
          const [xi, yi] = pontos[i], [xj, yj] = pontos[j];
          if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) dentro = !dentro;
        }
        if (dentro) this.por(x, y, mat);
      }
    if (espelho) this.poli(pontos.map(([x, y]) => [this.lado - x, y]), mat);
    return this;
  }
  /* Pixels soltos: lista de [x, y]. */
  pix(lista, mat, espelho = false) {
    lista.forEach(([x, y]) => { this.por(x, y, mat); if (espelho) this.por(this.lado - 1 - x, y, mat); });
    return this;
  }
  /* Sprite desenhado à mão: cada letra é um material (ou cor) da legenda, "." é vazio.
     Fica centralizado e apoiado no chão (última linha da grade). Devolve a origem para enfeites. */
  sprite(linhas, legenda, { dx = 0 } = {}) {
    const largura = Math.max(...linhas.map(l => l.length));
    const x0 = Math.floor((this.lado - largura) / 2) + dx, y0 = this.lado - 1 - linhas.length;
    linhas.forEach((l, j) => [...l].forEach((c, i) => { if (legenda[c]) this.por(x0 + i, y0 + j, legenda[c]); }));
    this.celula = true;
    return { x0, y0 };
  }
  /* Desenho em texto: cada "#" vira um pixel, a partir de (x, y). */
  texto(x, y, linhas, mat) {
    linhas.forEach((l, j) => [...l].forEach((c, i) => { if (c === '#') this.por(x + i, y + j, mat); }));
    return this;
  }

  /* Sombreia, contorna e devolve { cor: [[x, y], ...] }. */
  pintar() {
    const mesmo = (x, y, mat) => this.pegar(x, y) === mat;
    const cores = new Map();
    const pinta = (x, y, cor) => { if (!cores.has(cor)) cores.set(cor, []); cores.get(cor).push([x, y]); };
    const k = this.lado > 40 ? 2 : 1; // em grade fina, a luz e a sombra têm 2 px
    for (let y = 0; y < this.lado; y++) for (let x = 0; x < this.lado; x++) {
      const mat = this.pegar(x, y);
      if (mat === null) {
        const vizinho = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
          const v = this.pegar(x + a, y + b);
          return v !== null && !String(v).startsWith('!');
        });
        if (vizinho) pinta(x, y, CONTORNO);
        continue;
      }
      const tons = this.paleta[mat];
      if (!tons) { pinta(x, y, String(mat).replace(/^!/, '')); continue; } // cor chapada (olhos, símbolos)
      const [base, escuro, claro] = tons;
      let cor = base;
      if (!mesmo(x, y + k, mat) || !mesmo(x + k, y + k, mat) || !mesmo(x + 1, y + 1, mat)) cor = escuro;
      else if (!mesmo(x, y - 1, mat) || !mesmo(x - 1, y - 1, mat) || (k > 1 && !mesmo(x - 1, y - 2, mat))) cor = claro;
      else if (this.celula && (!mesmo(x, y + 2, mat) || !mesmo(x + 2, y + 1, mat))) cor = escuro; // sombra de 2 px, estilo cel
      else if (!this.celula && (!mesmo(x + 1, y + 2, mat) || !mesmo(x, y + 2, mat)) && (x + y) % 2 === 0) cor = escuro;
      pinta(x, y, cor);
    }
    return cores;
  }
}
