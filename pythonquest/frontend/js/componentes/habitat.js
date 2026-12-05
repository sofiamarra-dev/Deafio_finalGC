/* O habitat da criatura no topo do perfil: um cantinho em pixel art que muda conforme o tipo dela,
   com a criatura descansando num ninho de palha (e as cascas do ovo do lado, depois que ela nasceu).
   Sombra: caverna de cristais. Fogo: vulcão e lava. Planta: clareira. Água: beira do lago. Elétrico: tempestade.
   Antes de nascer: a noite com colinas, igual à tela de entrada.
   Pintado em canvas na resolução de 1/3 e ampliado 3x sem borrar (pixels iguais); duas camadas, com a criatura no meio. */
import { el } from '../util.js';

const ESCALA = 3;

function sorteio(texto) {
  let a = [...texto].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pincel(ctx) {
  const p = {
    px: (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); },
    ret: (x, y, l, a, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(l), Math.round(a)); },
    // faixas de cor de cima para baixo, com pontilhado na troca de uma faixa para outra
    degrade: (L, y0, y1, cores) => {
      for (let y = y0; y < y1; y++) for (let x = 0; x < L; x++) {
        const t = (y - y0) / (y1 - y0) * cores.length + ((x + y) % 2 ? 0.3 : -0.3);
        p.px(x, y, cores[Math.max(0, Math.min(cores.length - 1, Math.floor(t)))]);
      }
    },
    elipse: (cx, cy, rx, ry, c, so = () => true) => {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 && so(x, y)) p.px(x, y, c);
    },
    // triângulo apoiado numa linha (para cima) ou pendurado nela (para baixo), com a beirada esquerda iluminada
    triangulo: (cx, base, larg, alt, c, paraBaixo = false, luz = null) => {
      for (let i = 0; i < alt; i++) {
        const l = Math.max(1, Math.round(larg * (1 - i / alt))), x0 = Math.round(cx - l / 2), y = paraBaixo ? base + i : base - 1 - i;
        p.ret(x0, y, l, 1, c);
        if (luz) p.px(x0, y, luz);
      }
    },
    // cristal: corpo com lado claro e lado escuro e a ponta em cima
    cristal: (x, base, larg, alt, [claro, medio, escuro]) => {
      const ponta = Math.ceil(larg / 2);
      for (let i = 0; i < alt; i++) {
        const y = base - 1 - i;
        const l = i < alt - ponta ? larg : Math.max(1, larg - 2 * (i - (alt - ponta)) );
        const x0 = x + Math.floor((larg - l) / 2);
        p.ret(x0, y, l, 1, medio);
        p.px(x0, y, claro); if (l > 2) p.px(x0 + 1, y, claro);
        p.px(x0 + l - 1, y, escuro);
      }
    },
    // brilho em volta de um ponto: pontilhado por fora, cheio por dentro
    halo: (cx, cy, r, c, limite) => {
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (y < limite && (d < r * 0.55 || (d < r && (x + y) % 2 === 0))) p.px(x, y, c);
      }
    }
  };
  return p;
}

/* ---------- os habitats (cada um pinta o fundo e devolve as partículas animadas) ---------- */
const HABITATS = {
  // Sombra: caverna com estalactites, estalagmites e cristais roxos brilhando; vagalumes
  independente(p, L, A, chao, r) {
    p.degrade(L, 0, chao, ['#0b0817', '#110c22', '#18122f', '#1f173c']);
    for (let i = 0; i < 8; i++) p.triangulo(r() * L, chao, 6 + r() * 9, 8 + r() * 16, '#16102b', false, '#221a40');
    for (let x = -2; x < L; x += 5 + Math.floor(r() * 7)) p.triangulo(x, 0, 3 + r() * 5, 4 + r() * 14, '#2a2148', true, '#3d3166');
    for (const cx of [L * 0.14, L * 0.86]) p.halo(cx, chao - 7, 16, '#261c4a', chao);
    p.ret(0, chao, L, A - chao, '#1d1636'); p.ret(0, chao, L, 1, '#3d3166');
    for (let i = 0; i < L / 4; i++) p.px(r() * L, chao + 2 + r() * (A - chao - 3), '#2c2250');
    const roxo = ['#ddd0ff', '#a78bfa', '#5b3fb8'];
    p.cristal(Math.round(L * 0.14) - 6, chao + 1, 5, 18, roxo); p.cristal(Math.round(L * 0.14) - 1, chao + 1, 6, 26, roxo); p.cristal(Math.round(L * 0.14) + 5, chao + 1, 4, 13, roxo);
    p.cristal(Math.round(L * 0.86) - 8, chao + 1, 4, 14, roxo); p.cristal(Math.round(L * 0.86) - 4, chao + 1, 6, 24, roxo); p.cristal(Math.round(L * 0.86) + 2, chao + 1, 5, 17, roxo);
    return Array.from({ length: 9 }, () => ({ tipo: 'pisca', x: r() * L, y: 8 + r() * (chao - 16), cor: '#ddd0ff', brilho: '#7b5fd8', vel: 1 + r() * 2, fase: r() * 9, anda: 2 + r() * 3 }));
  },
  // Fogo: vulcão soltando lava ao fundo, poças de lava no chão de rocha; brasas subindo
  persistente(p, L, A, chao, r) {
    p.degrade(L, 0, chao, ['#120606', '#1c0908', '#2a0e0a', '#3c150c']);
    p.triangulo(L * 0.25, chao, L * 0.5, chao * 0.45, '#1e0a08');
    const vx = Math.round(L * 0.72), alt = Math.round(chao * 0.62);
    p.triangulo(vx, chao, L * 0.62, alt, '#2a0f0c', false, '#3e1810');
    p.halo(vx, chao - alt - 1, 6, '#3e1610', chao - alt + 1);
    p.ret(vx - 3, chao - alt, 6, 2, '#ff7a1a'); p.ret(vx - 2, chao - alt, 4, 1, '#ffe08a');
    for (let y = chao - alt + 2, x = vx; y < chao; y++) { if (y % 4 === 0) x += (y % 8 ? 1 : -1); p.px(x, y, '#ff8a2a'); if (y % 3) p.px(x + 1, y, '#c43a10'); }
    p.ret(0, chao, L, A - chao, '#2a1410'); p.ret(0, chao, L, 1, '#5a2414');
    for (const [cx, rx] of [[L * 0.13, 12], [L * 0.88, 10]]) {
      p.elipse(cx, chao + 6, rx + 1, 4, '#120606'); p.elipse(cx, chao + 6, rx, 3, '#ff7a1a');
      p.elipse(cx, chao + 6, rx * 0.6, 2, '#ffb347'); p.elipse(cx, chao + 6, rx * 0.25, 1, '#ffe08a');
    }
    for (let i = 0; i < 6; i++) { const x = r() * L, y = chao + 3 + r() * (A - chao - 5); p.elipse(x, y, 3, 2, '#3a1c16'); p.px(x - 1, y - 1, '#8a3a1c'); }
    return Array.from({ length: 12 }, () => ({ tipo: 'sobe', x: r() * L, y: chao + r() * 4, altura: chao * (0.5 + r() * 0.4), cor: '#ffb347', cor2: '#c43a10', vel: 0.12 + r() * 0.18, fase: r() }));
  },
  // Planta: clareira de floresta com raios de sol, árvores dos lados e flores; folhas caindo
  exploradora(p, L, A, chao, r) {
    p.degrade(L, 0, chao, ['#4aa3df', '#6bb8e8', '#93cdf0', '#bfe3f5']);
    for (let x = 0; x < L; x += 9) p.elipse(x + r() * 4, chao - 4, 8 + r() * 4, 6 + r() * 3, '#5aa860', (_, y) => y < chao);
    for (let y = 0; y < chao; y++) for (let x = 0; x < L; x++) if ((x + y) % 30 < 6 && (x + y) % 2 && y % 2) p.px(x, y, 'rgba(255,250,210,.28)');
    const arvore = (cx, tam) => {
      p.ret(cx - 2, chao - tam * 1.2, 5, tam * 1.2, '#5a3a1e'); p.ret(cx - 2, chao - tam * 1.2, 1, tam * 1.2, '#7a5230');
      p.elipse(cx, chao - tam * 1.5, tam * 0.9, tam * 0.75, '#1f5a2a');
      p.elipse(cx - tam * 0.2, chao - tam * 1.6, tam * 0.75, tam * 0.6, '#2f7a3a');
      p.elipse(cx - tam * 0.35, chao - tam * 1.75, tam * 0.4, tam * 0.3, '#49b64f');
    };
    arvore(L * 0.06, 20); arvore(L * 0.95, 22); arvore(L * 0.2, 13); arvore(L * 0.8, 12);
    p.ret(0, chao, L, A - chao, '#3f9a3a'); p.ret(0, chao, L, 1, '#7ee06a');
    for (let i = 0; i < L / 2; i++) { const x = r() * L, y = chao + 2 + r() * (A - chao - 3); p.px(x, y, '#2f7a2a'); p.px(x, y - 1, '#5fbf4a'); }
    for (let i = 0; i < 10; i++) { const x = r() * L, y = chao + 3 + r() * (A - chao - 5), c = r() < 0.5 ? '#ff9aa8' : '#ffe08a'; p.px(x - 1, y, c); p.px(x + 1, y, c); p.px(x, y - 1, c); p.px(x, y + 1, c); p.px(x, y, '#ffffff'); }
    return [
      ...Array.from({ length: 6 }, () => ({ tipo: 'cai', x: r() * L, y: -2, altura: chao + 6, cor: '#49b64f', cor2: '#86e070', vel: 0.06 + r() * 0.08, fase: r() })),
      ...Array.from({ length: 5 }, () => ({ tipo: 'pisca', x: r() * L, y: chao * 0.3 + r() * chao * 0.6, cor: '#fff3c4', vel: 1.5 + r(), fase: r() * 9, anda: 3 }))
    ];
  },
  // Água: beira do lago no fim da tarde, juncos e vitórias-régias; o ninho numa ilhota de areia; brilhos na água
  certeira(p, L, A, chao, r) {
    const horizonte = chao - 20;
    p.degrade(L, 0, horizonte, ['#24345e', '#33508a', '#5776ae', '#86a6d0']);
    for (let x = 0; x < L; x += 6) p.elipse(x + r() * 3, horizonte, 5 + r() * 3, 3 + r() * 3, '#1c3448', (_, y) => y < horizonte);
    p.degrade(L, horizonte, A, ['#2a6a9a', '#1f5a88', '#184c76', '#123e62']);
    for (let i = 0; i < L / 3; i++) { const x = r() * L, y = horizonte + 2 + r() * (A - horizonte - 2), l = 2 + r() * 5; p.ret(x, y, l, 1, r() < 0.5 ? '#5aaee0' : '#2f78b0'); }
    p.elipse(L / 2, chao + 3, 30, 7, '#8a6a3a'); p.elipse(L / 2, chao + 2, 29, 6, '#d8b878'); p.elipse(L / 2 - 4, chao + 1, 20, 3, '#f0d496');
    const juncos = cx => {
      for (let i = 0; i < 6; i++) {
        const x = Math.round(cx + (i - 3) * 2 + r() * 2), alt = 10 + r() * 12, base = chao + 6 + r() * 3;
        p.ret(x, base - alt, 1, alt, i % 2 ? '#2f7a3a' : '#49a04a');
        if (i % 2) { p.ret(x - 0.5, base - alt - 3, 2, 4, '#7a4a1e'); p.px(x, base - alt - 4, '#2f7a3a'); }
      }
    };
    juncos(L * 0.1); juncos(L * 0.9);
    for (const [cx, cy] of [[L * 0.22, chao + 10], [L * 0.78, chao + 12], [L * 0.68, chao + 6]]) {
      p.elipse(cx, cy, 4, 1.6, '#2f8a3a'); p.px(cx + 2, cy, '#1f5a88'); p.px(cx - 2, cy - 1, '#5fcf5a');
    }
    p.px(L * 0.22 - 1, chao + 9, '#ff9aa8'); p.px(L * 0.22, chao + 8, '#ffc2cc');
    return Array.from({ length: 10 }, () => ({ tipo: 'pisca', x: r() * L, y: horizonte + 3 + r() * (A - horizonte - 4), cor: '#ffffff', brilho: '#9fd8ff', vel: 1.5 + r() * 2, fase: r() * 9, anda: 0 }));
  },
  // Elétrico: planalto de pedra numa tempestade, nuvens pesadas e cristais amarelos; raios de vez em quando
  constante(p, L, A, chao, r) {
    p.degrade(L, 0, chao, ['#11162a', '#1a2136', '#232c44', '#2e3852']);
    for (let i = 0; i < 5; i++) p.triangulo(r() * L, chao, 20 + r() * 20, 10 + r() * 12, '#1a2034', false, '#262e46');
    for (let x = -4; x < L + 8; x += 10) {
      const y = 2 + r() * 6;
      p.elipse(x, y, 9, 6, '#2a3348'); p.elipse(x + 1, y - 1, 8, 5, '#3e4a66'); p.elipse(x - 2, y - 3, 4, 2, '#56627e');
    }
    for (const cx of [L * 0.14, L * 0.86]) p.halo(cx, chao - 6, 14, '#2e3550', chao);
    p.ret(0, chao, L, A - chao, '#2a2f3a'); p.ret(0, chao, L, 1, '#4a5266');
    for (let i = 0; i < 7; i++) { const x = r() * L, y = chao + 3 + r() * (A - chao - 5); p.elipse(x, y, 3, 2, '#363c4a'); p.px(x - 1, y - 1, '#5a6276'); }
    const amarelo = ['#fff7b0', '#facc15', '#a8820c'];
    p.cristal(Math.round(L * 0.14) - 5, chao + 1, 5, 16, amarelo); p.cristal(Math.round(L * 0.14), chao + 1, 6, 24, amarelo);
    p.cristal(Math.round(L * 0.86) - 6, chao + 1, 6, 22, amarelo); p.cristal(Math.round(L * 0.86) + 1, chao + 1, 4, 13, amarelo);
    return [
      { tipo: 'raio', x: L * 0.3, altura: chao * 0.7, periodo: 4.2, fase: 0 },
      { tipo: 'raio', x: L * 0.68, altura: chao * 0.6, periodo: 5.5, fase: 2.4 },
      ...Array.from({ length: 6 }, () => ({ tipo: 'pisca', x: (r() < 0.5 ? L * 0.14 : L * 0.86) + (r() - 0.5) * 16, y: chao - 4 - r() * 22, cor: '#fff7b0', vel: 3 + r() * 3, fase: r() * 9, anda: 1 }))
    ];
  },
  // ainda no ovo: a noite com lua e colinas, como na tela de entrada
  ovo(p, L, A, chao, r) {
    p.degrade(L, 0, chao, ['#121530', '#1d1c44', '#352858', '#5e3460']);
    const lx = L * 0.8, ly = chao * 0.3;
    p.elipse(lx, ly, 6, 6, '#fff3c4', (x, y) => ((x + 0.5 - lx - 3) / 5) ** 2 + ((y + 0.5 - ly + 2) / 5) ** 2 > 1);
    p.elipse(L * 0.2, chao + 8, L * 0.4, 18, '#24552e'); p.elipse(L * 0.85, chao + 10, L * 0.35, 16, '#24552e');
    p.ret(0, chao, L, A - chao, '#2f6a3a'); p.ret(0, chao, L, 1, '#4a8a4a');
    for (let i = 0; i < L / 3; i++) p.px(r() * L, chao + 2 + r() * (A - chao - 3), '#3f7a44');
    return Array.from({ length: 14 }, () => ({ tipo: 'pisca', x: r() * L, y: r() * chao * 0.8, cor: '#ffffff', vel: 0.8 + r() * 1.5, fase: r() * 9, anda: 0 }));
  }
};

function particula(p, q, t) {
  const s = t / 1000;
  if (q.tipo === 'pisca') {
    const v = Math.sin(s * q.vel + q.fase);
    if (v < -0.2) return;
    const x = q.x + Math.sin(s * 0.7 + q.fase) * q.anda, y = q.y + Math.cos(s * 0.5 + q.fase) * q.anda;
    p.px(x, y, q.cor);
    if (v > 0.75 && q.brilho) { p.px(x + 1, y, q.brilho); p.px(x - 1, y, q.brilho); p.px(x, y + 1, q.brilho); p.px(x, y - 1, q.brilho); }
  } else if (q.tipo === 'sobe') {
    const k = (s * q.vel + q.fase) % 1;
    p.px(q.x + Math.sin(k * 7 + q.fase * 6) * 2, q.y - k * q.altura, k < 0.6 ? q.cor : q.cor2);
  } else if (q.tipo === 'cai') {
    const k = (s * q.vel + q.fase) % 1, x = q.x + Math.sin(k * 9 + q.fase * 6) * 5, y = q.y + k * q.altura;
    p.px(x, y, q.cor); p.px(x + 1, y, q.cor2);
  } else if (q.tipo === 'raio') {
    const k = (s + q.fase) % q.periodo;
    if (k > 0.3) return;
    let x = Math.round(q.x);
    for (let y = 0; y < q.altura; y++) {
      if (y % 5 === 0) x += (Math.floor(y / 5) % 2 ? 3 : -2);
      p.px(x, y, k < 0.12 ? '#ffffff' : '#fff3a0'); p.px(x + 1, y, '#facc15');
    }
  }
}

/* o ninho de palha: a parte de trás fica atrás da criatura e a beirada da frente cobre os pés dela */
function ninhoAtras(p, cx, cy) {
  p.elipse(cx, cy + 4, 24, 3, 'rgba(0,0,0,.35)');
  p.elipse(cx, cy, 20, 5, '#5a3a0e', (x, y) => y < cy);
  p.elipse(cx, cy, 18, 4, '#8a5a14', (x, y) => y < cy && (x + y) % 3 !== 0);
}
function ninhoFrente(p, cx, cy, nasceu) {
  const palha = (x, y) => (x * 2 + y * 3) % 7 === 0 ? '#ffe08a' : (x * 5 + y) % 9 === 0 ? '#8a5a14' : ['#f2b443', '#b07b1c', '#f2b443', '#d89a2a'][(x * 7 + y * 13) % 4];
  p.elipse(cx, cy, 21, 6, '#2a1e08', (x, y) => y >= cy);
  p.elipse(cx, cy, 20, 5, null, () => false);
  for (let y = Math.floor(cy); y <= cy + 5; y++) for (let x = Math.floor(cx - 20); x <= cx + 20; x++)
    if (((x + 0.5 - cx) / 20) ** 2 + ((y + 0.5 - cy) / 5) ** 2 <= 1) p.px(x, y, y === Math.floor(cy) ? '#ffe08a' : palha(x, y));
  [[-15, -1], [-9, -2], [-8, -1], [6, -1], [11, -2], [12, -1], [-2, -1], [17, -1]].forEach(([dx, dy]) => p.px(cx + dx, cy + dy, '#ffe08a'));
  if (!nasceu) return;
  // metades de casca (o = contorno, b = branco, c = claro, s = sombra)
  const desenhar = (x0, y0, linhas) => linhas.forEach((linha, j) => [...linha].forEach((ch, i) => {
    const cor = { o: '#0b0d0f', b: '#ffffff', c: '#f3f3f3', s: '#c9cfd4' }[ch];
    if (cor) p.px(x0 + i, y0 + j, cor);
  }));
  desenhar(cx - 26, cy - 3, ['.o...o..', 'obo.obo.', 'obcobcso', 'obccccso', 'occcccso', '.osssso.', '..oooo..']);
  desenhar(cx + 20, cy - 1, ['o.o.o.', 'bobobo', 'occcso', '.osso.', '..oo..']);
}

export function criarHabitat(conteudo, { especie, nasceu }) {
  const qual = nasceu && HABITATS[especie] ? especie : 'ovo';
  const fundo = el('canvas', { className: 'habitat-fundo' });
  const frente = el('canvas', { className: 'habitat-frente' });
  const bicho = el('div', { className: 'habitat-bicho' }, conteudo);
  const caixa = el('div', { className: `habitat habitat-${qual}`, 'aria-hidden': 'true' }, fundo, bicho, frente);
  const base = document.createElement('canvas');
  let particulas = [], tamanho = '';

  function montar() {
    const L = Math.ceil(caixa.clientWidth / ESCALA), A = Math.ceil(caixa.clientHeight / ESCALA);
    if (!L || !A || `${L}x${A}` === tamanho) return;
    tamanho = `${L}x${A}`;
    for (const c of [fundo, frente, base]) { c.width = L; c.height = A; }
    for (const c of [fundo, frente]) { c.style.width = `${L * ESCALA}px`; c.style.height = `${A * ESCALA}px`; }
    const chao = A - 16, cx = Math.round(L / 2), cy = chao - 1;
    const p = pincel(base.getContext('2d'));
    particulas = HABITATS[qual](p, L, A, chao, sorteio(qual));
    ninhoAtras(p, cx, cy);
    const f = frente.getContext('2d'); f.clearRect(0, 0, L, A);
    ninhoFrente(pincel(f), cx, cy, nasceu);
    bicho.style.bottom = `${(A - cy - 2) * ESCALA}px`;
    desenhar(performance.now());
  }
  function desenhar(t) {
    const ctx = fundo.getContext('2d');
    ctx.drawImage(base, 0, 0);
    const p = pincel(ctx);
    particulas.forEach(q => particula(p, q, t));
  }

  new ResizeObserver(montar).observe(caixa);
  const parado = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let jaApareceu = false;
  const relogio = setInterval(() => {
    if (caixa.isConnected) { jaApareceu = true; if (!parado && tamanho) desenhar(performance.now()); }
    else if (jaApareceu) clearInterval(relogio);
  }, 120);
  return caixa;
}
