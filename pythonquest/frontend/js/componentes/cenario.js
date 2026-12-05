/* Os cenários pintados em pixel art: as salas da trilha e o fundo das batalhas.
   Cada sala é uma pintura só (num canvas pequeno, ampliado com "pixelated"): chão com manchas naturais,
   um caminho que passa por baixo dos nós, enfeites do tema longe do caminho, luz e sombra.
   A pintura é refeita quando o tamanho da sala muda. Nada vem de imagem externa. */
import { reservarCenas, pintarCenas } from './cenas.js';
import { paginaAtual } from '../ciclo.js';
import {
  sorteador, ruido, rgb, corDaPaleta, novaTela, preencherPixels, px, elipse, ENFEITES
} from './pintura.js';

const ESCALA = 4; // 1 pixel do desenho = 4 pixels na tela

const TEMAS = [
  { // 1 · Arena do Terminal: campo florido
    nome: 'campo', chao: ['#2c5a26', '#336b2b', '#3d7d31', '#4a8f38', '#5aa242'], chaoEscala: 22,
    caminho: ['#8a6338', '#a37945', '#b88e57', '#c9a26a'], beiraCaminho: '#5e4222',
    folha: ['#1f5a24', '#2f7d32', '#4caf50', '#a5e07a'], tronco: ['#5c3a1a', '#7a5028'], fruta: '#ff5a5a',
    flor: ['#ffd84d', '#ff7a9c', '#ffffff', '#9ecbff'], tufo: ['#2a6a26', '#6cbf4a'],
    pedra: ['#6b7280', '#8a939b', '#c3c9cf'], agua: ['#2f7fc1', '#4aa3df', '#bfe6ff'], margem: '#7a5c34', vitoria: true,
    enfeites: { arvore: 6, arbusto: 6, flores: 10, pedra: 4, lago: 1 }, tufos: 0.014, particula: 'vagalume',
    ceu: ['#4aa3f0', '#7cc4ff', '#bfe6ff'], longe: ['#6f9fd0', '#8fb6dc'], perto: ['#2f7d32', '#3f8f45'], linha: 'arvores',
    plataforma: ['#3d7d31', '#5aa242', '#7cc85a', '#a5e07a'], terra: ['#5e4222', '#7a5c34']
  },
  { // 2 · Encruzilhadas: deserto ao entardecer
    nome: 'deserto', chao: ['#a8783f', '#b98a4c', '#c99b5a', '#d8ad6c', '#e6c184'], chaoEscala: 30,
    caminho: ['#8a6338', '#9b7244', '#ae8452', '#bd9461'], beiraCaminho: '#6b4c2a',
    folha: ['#2f5a2a', '#4f8a3a', '#7cb35a', '#b5e08a'], tronco: ['#5c3a1a', '#7a5028'], fruta: '#ff7a59',
    flor: ['#ff5a8a', '#ffd84d'], tufo: ['#8a7a3a', '#c2b064'],
    pedra: ['#8a5a3a', '#a8744c', '#d2a073'], agua: ['#2f7fc1', '#4aa3df', '#bfe6ff'], margem: '#8a6338',
    enfeites: { cacto: 7, pedra: 5, arbusto: 2, flores: 2, placa: 1, osso: 2, lago: 1 }, tufos: 0.009, particula: 'poeira',
    ceu: ['#e86a4a', '#f59a5a', '#ffd08a'], longe: ['#b0604a', '#c97a55'], perto: ['#b07b45', '#c99055'], linha: 'mesas',
    plataforma: ['#a8783f', '#c99b5a', '#e6c184', '#f3d9a8'], terra: ['#6b4c2a', '#8a6338']
  },
  { // 3 · Loop: neve e gelo
    nome: 'neve', chao: ['#a9c4d8', '#bfd5e6', '#d3e4f0', '#e6f1f8', '#f7fbfe'], chaoEscala: 26,
    caminho: ['#8aa4b8', '#9bb5c8', '#aec6d6', '#c0d4e2'], beiraCaminho: '#7891a6',
    folha: ['#1d4a3a', '#2a6a52', '#3d8a6a', '#7cc8a8'], tronco: ['#5c3a1a', '#7a5028'], neve: '#ffffff',
    flor: ['#7fc8f8'], tufo: ['#9bb5c8', '#ffffff'],
    pedra: ['#6b7280', '#8a939b', '#c3c9cf'], agua: ['#5aa0d0', '#8fc8ec', '#e6f6ff'], margem: '#ffffff',
    cristal: ['#5aa0d0', '#9fd6f8', '#ffffff'], luz: 'rgba(160,220,255,1)',
    enfeites: { pinheiro: 9, pedra: 5, cristal: 3, lago: 1 }, tufos: 0.006, particula: 'neve',
    ceu: ['#7f9fc0', '#a9c4dc', '#dceaf5'], longe: ['#9bb0c6', '#c9d8e6'], perto: ['#e6f1f8', '#ffffff'], linha: 'pinheiros',
    plataforma: ['#a9c4d8', '#d3e4f0', '#f7fbfe', '#ffffff'], terra: ['#7891a6', '#9bb5c8']
  },
  { // 4 · Baús: masmorra
    nome: 'masmorra', chao: ['#2f333a', '#3a3f47', '#454b54', '#525963', '#5f6772'], chaoEscala: 14, ladrilho: 'pedra',
    caminho: ['#6b1f2a', '#8a2a36', '#a33542', '#b84a55'], beiraCaminho: '#f2b443',
    folha: ['#1f3a24', '#2f5a32', '#4c7a44', '#7a9a6a'], tronco: ['#5c3a1a', '#7a5028'],
    flor: ['#6b7280'], tufo: ['#2b2f34', '#4b5563'],
    pedra: ['#4b5563', '#6b7280', '#9ca3af'],
    enfeites: { barril: 5, bau: 3, tocha: 6, caixa: 3, pedra: 3 }, tufos: 0, particula: 'brasa', escuro: 0.45,
    interior: 'tijolos', plataforma: ['#3a3f47', '#525963', '#6b7280', '#9ca3af'], terra: ['#1f2328', '#2f333a']
  },
  { // 5 · Engrenagens: oficina
    nome: 'oficina', chao: ['#3f4850', '#4a545d', '#56616b', '#636f7a', '#717e8a'], chaoEscala: 18, ladrilho: 'chapa',
    caminho: ['#2b2f34', '#3a3f47', '#f2b443', '#2b2f34'], beiraCaminho: '#f2b443', listrado: true,
    metal: ['#6f7a83', '#9aa5ae', '#d6dde3'], tronco: ['#5c3a1a', '#7a5028'],
    flor: ['#f2b443'], tufo: ['#3f4850', '#56616b'], pedra: ['#4b5563', '#6b7280', '#9ca3af'],
    enfeites: { engrenagem: 8, caixa: 4, barril: 3 }, tufos: 0, particula: 'faisca', escuro: 0.2,
    interior: 'canos', plataforma: ['#3f4850', '#56616b', '#717e8a', '#9aa5ae'], terra: ['#2b2f34', '#3f4850']
  },
  { // 6 · Moldes: caverna de cristais
    nome: 'caverna', chao: ['#1f1634', '#291d44', '#332553', '#3e2e63', '#4a3874'], chaoEscala: 20,
    caminho: ['#4a3874', '#5a4688', '#6b569c', '#7c66ae'], beiraCaminho: '#b98cf2',
    tronco: ['#5c3a1a', '#7a5028'], flor: ['#b98cf2'], tufo: ['#291d44', '#4a3874'],
    pedra: ['#3e2e63', '#54417a', '#7a66a0'], cristal: ['#7c4dcc', '#b98cf2', '#f0e2ff'], luz: 'rgba(185,140,242,1)',
    enfeites: { cristal: 10, pedra: 4, coluna: 3 }, tufos: 0, particula: 'brilho', escuro: 0.35,
    interior: 'caverna', plataforma: ['#291d44', '#3e2e63', '#54417a', '#7c66ae'], terra: ['#1a1230', '#291d44']
  }
];

export function temaDaSala(ordem) {
  return TEMAS[(ordem - 1) % TEMAS.length];
}

/* ---------- Chão ---------- */

function pintarChao(tela, t, semente) {
  const n = ruido(semente), detalhe = ruido(semente + 7), terreno = ruido(semente + 19);
  const paleta = t.chao.map(rgb);
  preencherPixels(tela, (x, y) => {
    // terreno: manchas grandes mais claras e mais escuras (dunas, clareiras), para o chão não parecer um papel de parede
    const relevo = t.ladrilho ? 0 : (terreno(x, y, 70) - 0.5) * 0.45;
    let v = n(x, y, t.chaoEscala) * 0.8 + detalhe(x, y, 5) * 0.35 - 0.08 + relevo;
    if (t.ladrilho === 'pedra') {
      const linha = Math.floor(y / 6), desloc = linha % 2 ? 4 : 0;
      const junta = y % 6 === 0 || (x + desloc) % 8 === 0;
      const pedraId = Math.floor((x + desloc) / 8) * 31 + linha * 17;
      v = junta ? 0.02 : 0.35 + ((pedraId * 2654435761 >>> 0) % 1000) / 1000 * 0.35 + detalhe(x, y, 3) * 0.25;
      if (!junta && (y % 6 === 1 || (x + desloc) % 8 === 1)) v += 0.18; // luz na beirada da pedra
    } else if (t.ladrilho === 'chapa') {
      const junta = y % 12 === 0 || x % 16 === 0;
      const rebite = (y % 12 === 2 || y % 12 === 10) && (x % 16 === 2 || x % 16 === 14);
      v = junta ? 0.05 : rebite ? 1 : 0.45 + n(x, y, 40) * 0.25 + (y % 12 === 1 ? 0.2 : 0);
    }
    return corDaPaleta(paleta, v, x, y);
  });
}

/* ---------- Caminho: uma curva suave passando pelo centro de cada nó ---------- */

function curva(pontos) {
  const saida = [];
  for (let i = 0; i < pontos.length - 1; i++) {
    const p0 = pontos[i - 1] || pontos[i], p1 = pontos[i], p2 = pontos[i + 1], p3 = pontos[i + 2] || p2;
    const passos = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 2));
    for (let k = 0; k < passos; k++) {
      const t = k / passos, t2 = t * t, t3 = t2 * t;
      saida.push([0, 1].map(e => 0.5 * ((2 * p1[e]) + (-p0[e] + p2[e]) * t + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * t2
        + (-p0[e] + 3 * p1[e] - 3 * p2[e] + p3[e]) * t3)));
    }
  }
  saida.push(pontos[pontos.length - 1]);
  return saida;
}

function pintarCaminho(tela, t, pontos, semente) {
  if (pontos.length < 2) return [];
  const { ctx, l, a } = tela;
  const amostras = curva(pontos);
  const mapa = new Uint8Array(l * a);
  const carimbar = (raio, valor) => amostras.forEach(([cx, cy]) => {
    for (let y = Math.floor(cy - raio); y <= cy + raio; y++) {
      for (let x = Math.floor(cx - raio); x <= cx + raio; x++) {
        if (x < 0 || y < 0 || x >= l || y >= a) continue;
        if ((x - cx) ** 2 + (y - cy) ** 2 <= raio * raio && mapa[y * l + x] < valor) mapa[y * l + x] = valor;
      }
    }
  });
  carimbar(7.5, 1);
  carimbar(6, 2);
  const n = ruido(semente + 3), paleta = t.caminho.map(rgb), beira = rgb(t.beiraCaminho);
  const listraA = rgb('#f2b443'), listraB = rgb('#1f2328');
  const img = ctx.getImageData(0, 0, l, a);
  for (let y = 0; y < a; y++) {
    for (let x = 0; x < l; x++) {
      const m = mapa[y * l + x];
      if (!m) continue;
      let c;
      if (m === 1) c = t.listrado ? ((x + y) % 6 < 3 ? listraA : listraB) : beira;
      else if (t.listrado) c = (x % 4 === 0 || y % 4 === 0) ? paleta[0] : paleta[1]; // grade de metal
      else {
        const acima = y > 0 && mapa[(y - 1) * l + x] === 1;
        c = corDaPaleta(paleta, n(x, y, 9) * 0.9 + (acima ? -0.4 : 0.05), x, y);
      }
      const i = (y * l + x) * 4;
      img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (!t.listrado && !t.ladrilho) { // pedrinhas soltas no caminho
    const s = sorteador(semente + 11);
    for (let i = 0; i < amostras.length / 10; i++) {
      const [cx, cy] = amostras[Math.floor(s() * amostras.length)];
      px(ctx, cx + s() * 8 - 4, cy + s() * 8 - 4, t.caminho[0], 2, 1);
      px(ctx, cx + s() * 8 - 4, cy + s() * 8 - 4, t.caminho[3], 1, 1);
    }
  }
  return amostras;
}

/* ---------- Enfeites longe do caminho e da faixa do título ---------- */

function espalharEnfeites(tela, t, { semente, caminho, livres, topo, densidade = 1 }) {
  const { ctx, l, a } = tela;
  const s = sorteador(semente + 5);
  const area = (l * (a - topo)) / 2600;
  const ocupados = [];
  const longeDoCaminho = (x, y, folga) => !caminho.some(([cx, cy]) => Math.abs(cx - x) < folga && Math.abs(cy - y) < folga
    && (cx - x) ** 2 + (cy - y) ** 2 < folga * folga);
  const livre = (x, y, raio) => !ocupados.some(([ox, oy, or]) => (ox - x) ** 2 + (oy - y) ** 2 < (or + raio) ** 2)
    && !livres.some(([x0, y0, x1, y1]) => x > x0 - raio && x < x1 + raio && y > y0 - raio && y < y1 + raio);
  const lista = [];
  for (const [nome, peso] of Object.entries(t.enfeites)) {
    const quantos = nome === 'lago' ? (a > 160 ? 1 : 0) : Math.round(peso * area * 0.12 * densidade);
    const raio = { arvore: 13, pinheiro: 11, lago: 22, coluna: 9, bau: 9, caixa: 8, barril: 7, cacto: 7, engrenagem: 8, cristal: 7 }[nome] || 6;
    for (let i = 0, tentativas = 0; i < quantos && tentativas < quantos * 30; tentativas++) {
      const x = 6 + s() * (l - 12), y = topo + 14 + s() * (a - topo - 18);
      if (!longeDoCaminho(x, y, raio + 10) || !livre(x, y, raio)) continue;
      ocupados.push([x, y, raio]);
      lista.push([nome, Math.round(x), Math.round(y)]);
      i++;
    }
  }
  // tufos de grama/pedrinhas soltas para o chão não ficar liso
  for (let i = 0; i < l * a * t.tufos; i++) {
    const x = Math.round(s() * l), y = Math.round(topo + s() * (a - topo));
    if (longeDoCaminho(x, y, 9)) ENFEITES.tufo(ctx, x, y, t);
  }
  const luzes = [];
  lista.sort((p, q) => (q[0] === 'lago') - (p[0] === 'lago') || p[2] - q[2])
    .forEach(([nome, x, y]) => ENFEITES[nome](ctx, x, y, t, s, luzes));
  return luzes;
}

/* Luz das tochas e cristais em anéis (degraus), como nos jogos de pixel art, em vez de um degradê liso. */
function luzEmDegraus(ctx, luzes) {
  luzes.forEach(([x, y, r, cor]) => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    [[0.62, 0.05], [0.44, 0.07], [0.28, 0.1], [0.14, 0.16]].forEach(([f, forca]) => {
      ctx.globalAlpha = forca;
      elipse(ctx, Math.round(x), Math.round(y), Math.round(r * f), Math.round(r * f), cor);
    });
    ctx.restore();
  });
}

function iluminar(tela, t, luzes) {
  const { ctx, l, a } = tela;
  if (t.escuro) {
    ctx.fillStyle = `rgba(5,4,12,${t.escuro})`;
    ctx.fillRect(0, 0, l, a);
  }
  // luz das tochas e cristais em anéis (degraus), como nos jogos de pixel art, em vez de um degradê liso
  luzEmDegraus(ctx, luzes);
  // vinheta em degraus: faixas nas bordas, cada uma um pouco mais escura
  for (let k = 0; k < 4; k++) {
    const m = Math.round(Math.min(l, a) * 0.05 * (k + 1));
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, 0, m, a); ctx.fillRect(l - m, 0, m, a); ctx.fillRect(0, a - Math.round(m * 0.6), l, Math.round(m * 0.6));
  }
}

/* ---------- Partículas (vagalumes, neve, brasas...) por cima da pintura ---------- */

function particulas(camada, t, semente, quantas = 16) {
  const s = sorteador(semente + 23);
  for (let i = 0; i < quantas; i++) {
    const p = document.createElement('i');
    p.className = `particula particula-${t.particula}`;
    p.style.left = `${Math.round(s() * 100)}%`;
    p.style.top = `${Math.round(s() * 100)}%`;
    p.style.setProperty('--atraso', `${(s() * 6).toFixed(2)}s`);
    p.style.setProperty('--duracao', `${(5 + s() * 5).toFixed(2)}s`);
    p.style.setProperty('--dx', `${Math.round(s() * 40 - 20)}px`);
    camada.append(p);
  }
}

/* ---------- Sala da trilha ---------- */

function centroRelativo(elemento, base) {
  const r = elemento.getBoundingClientRect(), b = base.getBoundingClientRect();
  return [(r.left + r.width / 2 - b.left) / ESCALA, (r.top + r.height / 2 - b.top) / ESCALA];
}

function caixaRelativa(elemento, base, folga = 2) {
  const r = elemento.getBoundingClientRect(), b = base.getBoundingClientRect();
  return [(r.left - b.left) / ESCALA - folga, (r.top - b.top) / ESCALA - folga, (r.right - b.left) / ESCALA + folga, (r.bottom - b.top) / ESCALA + folga];
}

function pintarSala(secao, ordem, fundo) {
  const larg = secao.clientWidth, alt = secao.clientHeight;
  if (!larg || !alt) return;
  const t = temaDaSala(ordem);
  const tela = novaTela(larg / ESCALA, alt / ESCALA);
  const semente = ordem * 101;
  pintarChao(tela, t, semente);
  const faixa = secao.querySelector('.faixa-modulo');
  const topo = faixa ? caixaRelativa(faixa, secao)[3] : 0;
  const nos = [...secao.querySelectorAll('.no')].map(no => centroRelativo(no, secao));
  const pontos = nos.length ? [[tela.l / 2, topo], ...nos, [tela.l / 2, tela.a + 4]] : [];
  const caminho = pintarCaminho(tela, t, pontos, semente);
  const livres = [...secao.querySelectorAll('.divisor-nivel span, .no')].map(e => caixaRelativa(e, secao, 4));
  const horizonte = secao.closest('.mundo') && faixa ? Math.round(caixaRelativa(faixa, secao, 0)[1] + (topo - caixaRelativa(faixa, secao, 0)[1]) * 0.55) : 0;
  // as cenas vivas da sala (lago com pescador, fonte, fogueira...) reservam o seu canto antes dos enfeites
  const ar = secao.querySelector('.sala-ar');
  const cenas = ar && secao.closest('.mundo') ? reservarCenas(tela, t, caminho, [...livres, [0, 0, tela.l, Math.max(topo, horizonte + 6)]], secao, ordem) : [];
  for (const c of cenas) livres.push([c.x, c.y, c.x + c.l, c.y + c.a]);
  const luzes = espalharEnfeites(tela, t, { semente, caminho, livres, topo: Math.max(topo, horizonte + 6) });
  if (ar) pintarCenas(tela, t, cenas, ar, luzes);
  if (horizonte > 8) pintarHorizonte(tela, t, horizonte, semente);
  iluminar(tela, t, luzes);
  fundo.replaceChildren(tela.canvas);
}

/* No mundo em tela cheia, o alto de cada sala mostra o que está longe: céu, montanhas e a linha de árvores
   (salas abertas) ou a parede (masmorra, oficina, caverna). A placa da sala fica pendurada na frente. */
function pintarHorizonte(telaDaSala, t, horizonte, semente) {
  // pinta numa tela só do horizonte e cola por cima: preencherPixels reescreve a tela inteira e apagaria o chão
  const tela = novaTela(telaDaSala.l, horizonte + 6);
  const { ctx, l } = tela;
  const s = sorteador(semente + 31);
  if (t.ceu) {
    ceuDeNoite(tela, t, horizonte, semente, l * 0.76, horizonte * 0.3);
    for (let i = 0; i < Math.max(3, Math.round(l / 70)); i++) nuvem(ctx, s() * l, 4 + s() * horizonte * 0.35, 4 + s() * 5);
    montanhasDeNoite(ctx, t, l, horizonte - 4, horizonte - 1, horizonte * 0.6, horizonte * 0.32, semente + 7, semente + 9);
    linhaDoHorizonte(ctx, t, l, horizonte + 1, s);
  } else {
    paredeInterna(tela, t, horizonte, semente + 13);
    px(ctx, 0, horizonte - 2, '#0b0d0f', l, 3);
    const luzes = [];
    if (t.interior === 'tijolos') for (let x = l * 0.1; x < l; x += 70) ENFEITES.tocha(ctx, x, horizonte - 3, t, s, luzes);
    luzEmDegraus(ctx, luzes);
  }
  // sombra curta no pé do horizonte: separa o longe do chão
  telaDaSala.ctx.drawImage(tela.canvas, 0, 0, l, horizonte + 2, 0, 0, l, horizonte + 2);
  for (let k = 0; k < 3; k++) { telaDaSala.ctx.fillStyle = `rgba(0,0,0,${0.28 - k * 0.08})`; telaDaSala.ctx.fillRect(0, horizonte + 2 + k, l, 1); }
}

/* Pinta a sala (e repinta quando ela muda de tamanho). */
export function vestirSala(secao, ordem, { comParticulas = true } = {}) {
  const t = temaDaSala(ordem);
  secao.classList.add('sala-cenario', `tema-${t.nome}`);
  const fundo = document.createElement('div');
  fundo.className = 'sala-pintura';
  fundo.setAttribute('aria-hidden', 'true');
  const ar = document.createElement('div');
  ar.className = 'sala-ar';
  ar.setAttribute('aria-hidden', 'true');
  if (comParticulas) particulas(ar, t, ordem, 30); // a sala ocupa a tela toda: mais vagalumes, neve etc.
  secao.prepend(fundo, ar);
  let ultimo = '', espera = null;
  const repintar = () => {
    if (!secao.isConnected) return;
    const chave = `${secao.clientWidth}x${secao.clientHeight}`;
    if (chave === ultimo) return;
    ultimo = chave;
    pintarSala(secao, ordem, fundo);
  };
  if ('ResizeObserver' in window) {
    const observador = new ResizeObserver(() => { clearTimeout(espera); espera = setTimeout(repintar, 120); });
    observador.observe(secao);
    paginaAtual().aoSair(() => { observador.disconnect(); clearTimeout(espera); });
  }
  requestAnimationFrame(() => requestAnimationFrame(repintar));
  if (document.fonts?.ready) document.fonts.ready.then(() => { ultimo = ''; repintar(); });
}

/* ---------- Fundo da batalha: céu, nuvens, montanhas, linha do horizonte, chão e plataformas ---------- */

function cordilheira(ctx, l, base, altura, cor, semente, escala, picos = false, neve = null) {
  const n = ruido(semente);
  for (let x = 0; x < l; x++) {
    let h = n(x, 0, escala) * altura;
    if (picos) h = Math.pow(n(x, 0, escala), 1.6) * altura * 1.4;
    const topo = Math.round(base - h);
    px(ctx, x, topo, cor, 1, base - topo + 1);
    if (neve && h > altura * 0.7) px(ctx, x, topo, neve, 1, Math.round((h - altura * 0.7) * 0.8) + 1);
  }
}

/* Nuvem de noite: azulada, com a beirada de cima clareada pela lua. */
function nuvem(ctx, x, y, tamanho) {
  const partes = [[0, 0, 1], [-0.9, 0.25, 0.7], [0.9, 0.2, 0.75], [-0.35, -0.35, 0.65], [0.4, -0.3, 0.6]];
  partes.forEach(([dx, dy, r]) => elipse(ctx, x + dx * tamanho, y + dy * tamanho * 0.6 - 1, r * tamanho, r * tamanho * 0.55, '#6f78ad'));
  partes.forEach(([dx, dy, r]) => elipse(ctx, x + dx * tamanho, y + dy * tamanho * 0.6 + 1, r * tamanho, r * tamanho * 0.6, '#2c3160'));
  partes.forEach(([dx, dy, r]) => elipse(ctx, x + dx * tamanho, y + dy * tamanho * 0.6, r * tamanho, r * tamanho * 0.55, '#434a80'));
}

/* Céu de noite (o mesmo das páginas): faixas de azul com pontilhado, estrelas e a lua crescente. */
const CEU_NOITE = ['#14162c', '#1a1c40', '#20234f', '#272b5c', '#2f3468'];
const LUA_NOITE = ['#fff4d6', '#f1dfae', '#c9b88f'];
function ceuDeNoite(tela, t, horizonte, semente, luaX, luaY) {
  const { ctx, l } = tela;
  const ceu = CEU_NOITE.map(rgb);
  preencherPixels(tela, (x, y) => y <= horizonte ? corDaPaleta(ceu, y / horizonte, x, y, 1) : null);
  const lx = Math.round(luaX), ly = Math.round(luaY), R = Math.max(4, Math.min(8, Math.round(horizonte * 0.16)));
  const s = sorteador(semente + 77);
  for (let i = 0; i < Math.round(l * horizonte / 140); i++) {
    const x = Math.floor(s() * l), y = Math.floor(s() * horizonte * 0.75), luz = s();
    if ((x - lx) ** 2 + (y - ly) ** 2 < (R + 6) ** 2) continue;
    px(ctx, x, y, luz > 0.85 ? '#ffffff' : luz > 0.45 ? '#c9c6ee' : '#6d6aa8');
    if (luz > 0.96) { ctx.fillStyle = 'rgba(201,198,238,.5)'; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => ctx.fillRect(x + dx, y + dy, 1, 1)); }
  }
  // lua crescente: um círculo claro com outro, da cor do céu, "comendo" um lado
  const comeX = Math.round(R * 0.5), comeY = Math.round(R * 0.38), r2 = R * R, c2 = (R - 1) ** 2 * 0.77;
  for (let y = ly - R; y <= ly + R; y++) for (let x = lx - R; x <= lx + R; x++) {
    const dentro = (x - lx) ** 2 + (y - ly) ** 2 <= r2;
    const comido = (x - lx - comeX) ** 2 + (y - ly + comeY) ** 2 <= c2;
    if (dentro && !comido) px(ctx, x, y, (x - lx + R / 2) + (y - ly - R / 2) < -R * 0.4 ? LUA_NOITE[0] : (x + y) % 7 === 0 ? LUA_NOITE[2] : LUA_NOITE[1]);
  }
}

/* Montanhas à noite: duas camadas azuladas; a neve dos picos fica num cinza-azul, sem brilhar. */
const MONTANHA_NOITE = { campo: ['#2b3060', '#353b6e'], deserto: ['#3a2c55', '#45345f'], neve: ['#34406e', '#4a5684'] };
function montanhasDeNoite(ctx, t, l, base1, base2, alt1, alt2, s1, s2) {
  const [longe, perto] = MONTANHA_NOITE[t.nome] || MONTANHA_NOITE.campo;
  cordilheira(ctx, l, base1, alt1, longe, s1, 40, true, t.nome === 'deserto' ? null : '#8a97c0');
  cordilheira(ctx, l, base2, alt2, perto, s2, 22);
}

function linhaDoHorizonte(ctx, t, l, base, s) {
  if (t.linha === 'arvores') {
    for (let x = -4; x < l + 6; x += 5 + Math.round(s() * 3)) {
      const r = 4 + Math.round(s() * 3);
      elipse(ctx, x, base - r + 1, r + 1, r + 1, '#163f1a');
      elipse(ctx, x, base - r, r, r, t.perto[0]);
      elipse(ctx, x - 1, base - r - 1, r * 0.6, r * 0.55, t.perto[1]);
    }
  } else if (t.linha === 'pinheiros') {
    for (let x = -2; x < l + 4; x += 4 + Math.round(s() * 3)) {
      const h = 10 + Math.round(s() * 8);
      for (let k = 0; k < h; k++) {
        const meia = Math.round((k / h) * 4) + 1;
        px(ctx, x - meia, base - h + k, k % 4 === 0 ? '#ffffff' : '#2a6a52', meia * 2, 1);
      }
    }
  } else if (t.linha === 'mesas') {
    for (let x = 0; x < l; x += 26 + Math.round(s() * 20)) {
      const w = 12 + Math.round(s() * 14), h = 6 + Math.round(s() * 10);
      px(ctx, x, base - h, '#8a4f3a', w, h + 1);
      px(ctx, x, base - h, '#b0604a', w, 2);
    }
  }
}

/* Sorteio fixo por posição: o mesmo bloco sempre tem a mesma cor, sem depender da ordem do desenho. */
function sorteioFixo(semente) {
  return (x, y) => {
    let n = (x * 374761393 + y * 668265263 + semente * 982451653) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
}

const PEDRA = {
  junta: [16, 17, 21], sombra: [34, 37, 43], tons: [[48, 52, 60], [54, 59, 67], [60, 65, 75], [68, 74, 84]],
  luz: [86, 93, 105], racha: [24, 26, 31], musgo: [47, 90, 50], musgoClaro: [76, 122, 68]
};

/* Parede da masmorra: blocos grandes de pedra, cada um com luz em cima e à esquerda, sombra embaixo e à direita,
   cantos lascados, rachaduras e musgo perto do chão. Colunas de pedra, rodapé e estandartes por cima. */
function paredeDePedra(tela, horizonte, semente, colunas) {
  const { ctx, l } = tela;
  const sf = sorteioFixo(semente);
  const BH = Math.max(5, Math.min(9, Math.round(horizonte / 6))), BW = BH * 2;
  const img = ctx.getImageData(0, 0, l, horizonte);
  for (let y = 0; y < horizonte; y++) {
    const fila = Math.floor(y / BH), ly = y % BH;
    const desloc = Math.floor(sf(fila, 7) * BW);
    const escurece = 0.62 + 0.38 * Math.min(1, y / (horizonte * 0.7)); // teto na sombra
    for (let x = 0; x < l; x++) {
      const xx = x + desloc, bx = Math.floor(xx / BW), lx = xx % BW;
      const b = sf(bx, fila);
      let c;
      const lascado = b > 0.82 && lx <= 2 && ly <= 1 && lx + ly <= 2;
      if (ly === 0 || lx === 0 || lascado) c = PEDRA.junta;
      else {
        c = PEDRA.tons[Math.floor(b * 4)];
        if (ly === 1 || lx === 1) c = PEDRA.luz;
        else if (ly === BH - 1 || lx === BW - 1) c = PEDRA.sombra;
        else {
          // furinho desenhado (2 pixels escuros com luz embaixo) em alguns blocos
          const fx = 3 + Math.floor(sf(bx, fila + 33) * (BW - 7)), fy = 2 + Math.floor(sf(bx, fila + 44) * (BH - 4));
          if (b > 0.5 && b < 0.75) {
            if (ly === fy && (lx === fx || lx === fx + 1)) c = PEDRA.sombra;
            else if (ly === fy + 1 && lx === fx + 1) c = PEDRA.luz;
          }
          if (b > 0.12 && b < 0.27) { // rachadura que desce torta
            const cx = 3 + Math.floor(sf(bx, fila + 99) * (BW - 6)) + Math.round(Math.sin(ly * 1.9 + bx) * 1.1);
            if (lx === cx && ly > 1) c = PEDRA.racha;
          }
        }
        // musgo nas duas fileiras de baixo, escorrendo das juntas
        if (y > horizonte - BH * 2 && ly >= BH - 2 && sf(x, fila + 50) < 0.3) c = ly === BH - 1 ? PEDRA.musgo : PEDRA.musgoClaro;
      }
      const i = (y * l + x) * 4;
      img.data[i] = c[0] * escurece; img.data[i + 1] = c[1] * escurece; img.data[i + 2] = c[2] * escurece; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // estandartes entre as colunas (ou espalhados, quando não há colunas)
  const posEstandartes = colunas.length > 1
    ? colunas.slice(1).map((x, i) => Math.round((x + colunas[i]) / 2))
    : Array.from({ length: Math.ceil(l / 48) }, (_, i) => 25 + i * 48);
  posEstandartes.forEach(x => estandarte(ctx, x, Math.min(26, Math.round(horizonte * 0.5))));

  if (colunas.length > 1) {
    // entre cada coluna e o estandarte: escudo com espadas cruzadas e, mais embaixo, correntes presas na parede
    colunas.slice(1).forEach((x, i) => {
      const quarto = (x - colunas[i]) / 4;
      escudoComEspadas(ctx, Math.round(colunas[i] + quarto), Math.round(horizonte * 0.36));
      correntes(ctx, Math.round(x - quarto), Math.round(horizonte * 0.28), Math.round(horizonte * 0.42));
    });
  }
  colunas.forEach(x => colunaDePedra(ctx, Math.round(x), horizonte, BH));
  colunas.forEach(x => { teia(ctx, Math.round(x) + BH, 0, 1); teia(ctx, Math.round(x) - BH, 0, -1); });

  // rodapé: uma fileira de pedras de capa, cada uma com chanfro, lasca e um pouco de musgo
  const yr = horizonte - 6;
  px(ctx, 0, yr - 1, '#101115', l, 6);
  const tonsCapa = ['#4b525d', '#535b67', '#454c56'];
  for (let x = -Math.floor(sf(3, 3) * 16), k = 0; x < l; k++) {
    const w = 12 + Math.floor(sf(k, 91) * 8);
    px(ctx, x + 1, yr, tonsCapa[k % 3], w - 1, 4);
    px(ctx, x + 1, yr, '#8a939e', w - 2, 1);
    px(ctx, x + 1, yr, '#6b7280', 1, 4);
    px(ctx, x + w - 1, yr + 1, '#30353d', 1, 3);
    px(ctx, x + 1, yr + 3, '#30353d', w - 1, 1);
    if (sf(k, 92) < 0.35) px(ctx, x + w - 3, yr, '#101115', 2, 1);                     // lasca
    if (sf(k, 93) < 0.3) { px(ctx, x + 3, yr + 3, '#2f5a32', 4, 1); px(ctx, x + 4, yr + 2, '#4c7a44', 2, 1); }
    x += w;
  }
}

function colunaDePedra(ctx, cx, horizonte, BH) {
  const w = BH * 2 - 2, x0 = cx - Math.round(w / 2), alt = Math.round(BH * 1.4);
  const tons = ['#4b525d', '#535b67', '#474e58', '#5a626e'];
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x0 + w + 1, 0, 2, horizonte - 6);   // sombra dura na parede
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x0 + w + 3, 0, 2, horizonte - 6);
  px(ctx, x0 - 1, 0, '#101115', w + 2, horizonte - 6);                               // contorno
  for (let y = 0, k = 0; y < horizonte - 12; y += alt, k++) {
    const h = Math.min(alt, horizonte - 12 - y);
    px(ctx, x0, y, tons[k % 4], w, h);
    px(ctx, x0, y + 1, '#7c8591', w - 2, 1);           // luz em cima
    px(ctx, x0, y + 1, '#6b7280', 2, h - 2);           // luz à esquerda
    px(ctx, x0 + w - 2, y + 1, '#353a42', 2, h - 1);   // sombra à direita
    px(ctx, x0, y + h - 1, '#353a42', w, 1);           // sombra embaixo
    px(ctx, x0, y, '#101115', w, 1);                   // junta
    if (k % 3 === 1) { px(ctx, x0 + w - 3, y + 1, '#101115', 3, 1); px(ctx, x0 + w - 2, y + 2, '#101115', 2, 1); } // canto lascado
    if (k % 3 === 2) { px(ctx, x0, y + h - 2, '#101115', 2, 1); px(ctx, x0, y + h - 3, '#101115', 1, 1); }
    if (k % 4 === 0 && h > 5) {                        // rachadinha em zigue-zague
      const rx = x0 + 4 + (k % 7);
      px(ctx, rx, y + 2, '#2a2e35'); px(ctx, rx + 1, y + 3, '#2a2e35'); px(ctx, rx + 1, y + 4, '#2a2e35'); px(ctx, rx, y + 5, '#2a2e35');
    }
    if (k % 2 === 0 && h > 4) { px(ctx, x0 + w - 6, y + 3, '#3c424b', 2, 1); px(ctx, x0 + w - 5, y + 4, '#6b7280'); } // furinho
  }
  // base em dois degraus
  const yb = horizonte - 12;
  [[3, 3], [5, 3]].forEach(([larg, alto], i) => {
    const y = yb + i * 3, xa = x0 - larg + 1, wa = w + (larg - 1) * 2;
    px(ctx, xa - 1, y - 1, '#101115', wa + 2, alto + 2);
    px(ctx, xa, y, '#5a616c', wa, alto);
    px(ctx, xa, y, '#8a939e', wa, 1);
    px(ctx, xa, y, '#6b7280', 1, alto);
    px(ctx, xa + wa - 2, y + 1, '#353a42', 2, alto - 1);
  });
  // musgo subindo pela base
  [[0, 3], [1, 5], [3, 2], [w - 3, 4], [w - 1, 2]].forEach(([dx, h]) => {
    px(ctx, x0 + dx, yb - 1 - h, '#2f5a32', 1, h); px(ctx, x0 + dx, yb - 1 - h, '#4c7a44', 1, 1);
  });
}

function escudoComEspadas(ctx, cx, cy) {
  // duas espadas cruzadas atrás
  for (let k = -9; k <= 9; k++) {
    px(ctx, cx + k, cy + k, '#101115', 2, 2); px(ctx, cx - k, cy + k, '#101115', 2, 2);
  }
  for (let k = -8; k <= 8; k++) {
    px(ctx, cx + k, cy + k, k < 5 ? '#c3c9cf' : '#6b4a2a', 1, 1); px(ctx, cx - k, cy + k, k < 5 ? '#c3c9cf' : '#6b4a2a', 1, 1);
  }
  px(ctx, cx + 4, cy + 6, '#f2b443', 3, 1); px(ctx, cx - 6, cy + 6, '#f2b443', 3, 1); // guardas
  // escudo de madeira com borda de ferro
  const linhas = [7, 9, 9, 9, 9, 9, 7, 5, 3];
  linhas.forEach((w, i) => px(ctx, cx - Math.floor(w / 2) - 1, cy - 4 + i, '#101115', w + 2, 1));
  px(ctx, cx - 4, cy - 5, '#101115', 9, 1); px(ctx, cx - 1, cy + 5, '#101115', 3, 1);
  linhas.forEach((w, i) => {
    const x0 = cx - Math.floor(w / 2);
    px(ctx, x0, cy - 4 + i, '#7c8591', w, 1);
    if (w > 2) px(ctx, x0 + 1, cy - 4 + i, i < 4 ? '#2f6fb0' : '#245a91', w - 2, 1);
  });
  px(ctx, cx, cy - 3, '#f2b443', 1, 6); px(ctx, cx - 2, cy - 1, '#f2b443', 5, 1); // cruz dourada
  px(ctx, cx - 3, cy - 3, '#5a9ad6', 1, 2);                                      // brilho
}

function correntes(ctx, x, y, comp) {
  [-3, 3].forEach((dx, lado) => {
    px(ctx, x + dx - 1, y - 1, '#101115', 3, 3); px(ctx, x + dx, y, '#9ca3af', 1, 1); // argola presa na pedra
    const c = comp - lado * 4;
    for (let k = 2; k < c; k += 2) {
      px(ctx, x + dx - (k % 4 ? 0 : 1), y + k, '#101115', k % 4 ? 1 : 3, 2);
      px(ctx, x + dx, y + k, k % 4 ? '#6b7280' : '#9ca3af', 1, 1);
    }
    px(ctx, x + dx - 2, y + c, '#101115', 5, 4); px(ctx, x + dx - 1, y + c + 1, '#6b7280', 3, 2); // algema
    px(ctx, x + dx, y + c + 1, '#101115', 1, 1);
  });
}

function teia(ctx, x, y, lado) {
  const cor = 'rgba(200,205,215,0.55)';
  ctx.fillStyle = cor;
  for (let k = 0; k < 7; k++) { ctx.fillRect(x + lado * k, y + k, 1, 1); ctx.fillRect(x + lado * k, y, 1, 1); ctx.fillRect(x, y + k, 1, 1); }
  for (let k = 0; k < 4; k++) { ctx.fillRect(x + lado * (4 - k), y + 1 + k * 0 + Math.round(k * 0.4), 1, 1); }
  [[3, 0], [3, 1], [2, 2], [1, 3], [0, 3], [5, 0], [5, 2], [4, 4], [2, 5], [0, 5]].forEach(([dx, dy]) => ctx.fillRect(x + lado * dx, y + dy, 1, 1));
}

/* Estandarte de pano: varão de madeira com pontas de ferro, pano com duas dobras (faixas de luz e sombra),
   barra dourada, a letra A (de Arena) e ponta em "rabo de andorinha" com franja. */
const DOBRAS = ['#c04656', '#a33542', '#8a2a36', '#7a2430', '#6b1f2a', '#8a2a36', '#a33542', '#a33542', '#8a2a36', '#7a2430', '#6b1f2a', '#561820'];
const SERPENTE = [ // 5 x 7: o "A" de Arena
  '.ggg.',
  'g...g',
  'g...g',
  'ggggg',
  'g...g',
  'g...g',
  'g...g'
];
function estandarte(ctx, x, comp) {
  const w = DOBRAS.length, x0 = Math.round(x - w / 2), topo = 6;
  // varão
  px(ctx, x0 - 4, 2, '#101115', w + 8, 4);
  px(ctx, x0 - 3, 3, '#7a5028', w + 6, 1); px(ctx, x0 - 3, 4, '#5c3a1a', w + 6, 1);
  [x0 - 6, x0 + w + 3].forEach(xp => { px(ctx, xp, 2, '#101115', 3, 4); px(ctx, xp + 1, 3, '#c3c9cf', 1, 1); px(ctx, xp + 1, 4, '#6b7280', 1, 1); });
  // argolas do pano no varão
  for (let k = 1; k < w; k += 4) { px(ctx, x0 + k - 1, 4, '#101115', 3, 3); px(ctx, x0 + k, 5, '#f2b443', 1, 1); }
  // pano, coluna por coluna (as dobras)
  px(ctx, x0 - 1, topo, '#101115', w + 2, comp + 1);
  DOBRAS.forEach((cor, i) => px(ctx, x0 + i, topo + 1, cor, 1, comp - 1));
  px(ctx, x0, topo + 1, '#4a141c', w, 1);                          // sombra embaixo do varão
  // barras douradas (com sombra), uma em cima e uma embaixo
  [topo + 3, topo + comp - 4].forEach(y => { px(ctx, x0 + 1, y, '#f2b443', w - 2, 1); px(ctx, x0 + 1, y + 1, '#b07b1c', w - 2, 1); });
  // emblema: a letra A dourada com contorno escuro
  const ex = Math.round(x - 2), ey = topo + Math.round(comp / 2) - 3;
  SERPENTE.forEach((linha, dy) => [...linha].forEach((c, dx) => {
    if (c === 'g') { px(ctx, ex + dx + 1, ey + dy + 1, '#3a0e14'); }
  }));
  SERPENTE.forEach((linha, dy) => [...linha].forEach((c, dx) => {
    if (c === 'g') px(ctx, ex + dx, ey + dy, dy < 3 ? '#ffd866' : '#f2b443');
    else if (c === 'e') px(ctx, ex + dx, ey + dy, '#101115');
  }));
  // ponta em rabo de andorinha, com franja dourada
  const fim = topo + comp;
  for (let k = 0; k < 4; k++) {
    const meia = Math.floor(w / 2) - k;
    px(ctx, x0 - 1 + k, fim + k, '#101115', meia + 1, 1);
    px(ctx, x + k, fim + k, '#101115', meia + 1, 1);
    DOBRAS.forEach((cor, i) => { if ((i >= k && i < w / 2 - k) || (i >= w / 2 + k && i < w - k)) px(ctx, x0 + i, fim + k - 1, cor, 1, 1); });
  }
  [[x0, fim + 3], [x0 + w - 1, fim + 3], [x0 + 2, fim + 2], [x0 + w - 3, fim + 2]].forEach(([fx, fy]) => px(ctx, fx, fy, '#f2b443', 1, 2));
}

/* Chão de lajes de pedra em perspectiva de verdade: as juntas fogem para o fundo, as lajes perto são maiores,
   cada laje tem luz em cima e à esquerda, sombra embaixo e à direita, rachaduras, pedrinhas e musgo nas juntas. */
function lajesDePedra(ctx, l, a, horizonte, ordem) {
  const sf = sorteioFixo(ordem * 71);
  const vy = horizonte - (a - horizonte) * 1.1;        // ponto de fuga acima da parede
  const prof = a - vy, TW = 30, TV = 13 / prof;
  const laje = (x, y) => {
    const d = (y - vy) / prof, u = (x - l / 2) / d + 1000, v = 1 / d;
    const iv = Math.floor(v / TV), su = u / TW + (iv % 2 ? 0.5 : 0);
    const iu = Math.floor(su);
    return [iu, iv, su - iu, v / TV - iv, d];
  };
  const img = ctx.getImageData(0, 0, l, a);
  for (let y = horizonte + 1; y < a; y++) {
    const perto = (y - horizonte) / (a - horizonte), luz = 0.5 + 0.5 * perto;
    for (let x = 0; x < l; x++) {
      const [iu, iv, fu, fv, d] = laje(x, y);
      const cima = laje(x, y - 1), baixo = laje(x, y + 1), esq = laje(x - 1, y), dir = laje(x + 1, y);
      const b = sf(iu, iv);
      let c = PEDRA.tons[Math.floor(b * 4)];
      if (cima[1] !== iv || esq[0] !== iu || cima[0] !== iu) {
        c = PEDRA.junta;
        const lado = x < l * 0.22 || x > l * 0.78;
        if (lado && sf(iu * 3 + x, iv) < 0.35) c = sf(x, y) < 0.5 ? PEDRA.musgo : PEDRA.musgoClaro;
      } else if (laje(x, y - 2)[1] !== iv || laje(x - 2, y)[0] !== iu) c = PEDRA.luz;
      else if (baixo[1] !== iv || dir[0] !== iu) c = PEDRA.sombra;
      else {
        if (b > 0.7 && b < 0.9) { // rachadura que atravessa a laje
          const linha = 0.25 + sf(iv, iu) * 0.5 + (fv - 0.5) * 0.5 + Math.sin(fv * 11) * 0.05;
          if (Math.abs(fu - linha) * TW * d < 0.55) c = PEDRA.racha;
        }
      }
      const i = (y * l + x) * 4;
      img.data[i] = c[0] * luz; img.data[i + 1] = c[1] * luz; img.data[i + 2] = c[2] * luz; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // pedrinhas soltas: contorno escuro, pedra e um pontinho de luz
  const sp = sorteador(ordem * 19);
  for (let i = 0; i < l / 14; i++) {
    const x = Math.round(sp() * l), y = Math.round(horizonte + 6 + Math.pow(sp(), 0.6) * (a - horizonte - 8));
    const g = y > horizonte + (a - horizonte) * 0.5 ? 2 : 1;
    px(ctx, x - 1, y - 1, '#16181c', g + 2, g + 1);
    px(ctx, x, y - 1, '#6b7280', g, g);
    px(ctx, x, y - 1, '#9ca3af', 1, 1);
  }
  // sombra que a parede joga no chão
  for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(0,0,0,${0.4 - k * 0.1})`; ctx.fillRect(0, horizonte + 1 + k, l, 1); }
}

function paredeInterna(tela, t, horizonte, semente, colunas = []) {
  const { ctx, l } = tela;
  const n = ruido(semente);
  if (t.interior === 'tijolos') {
    paredeDePedra(tela, horizonte, semente, colunas);
    return;
  } else if (t.interior === 'canos') {
    for (let y = 0; y < horizonte; y++) {
      for (let x = 0; x < l; x++) {
        const junta = y % 14 === 0 || x % 20 === 0;
        px(ctx, x, y, junta ? '#2b2f34' : n(x, y, 30) > 0.5 ? '#4a545d' : '#3f4850');
      }
    }
    [Math.round(horizonte * 0.3), Math.round(horizonte * 0.62)].forEach((y, i) => {
      px(ctx, 0, y - 1, '#15171b', l, 6); px(ctx, 0, y, i ? '#b07b1c' : '#6f7a83', l, 4); px(ctx, 0, y, i ? '#f2b443' : '#9aa5ae', l, 1);
      for (let x = 10 + i * 15; x < l; x += 34) px(ctx, x, y - 2, '#2b2f34', 4, 8);
    });
  } else {
    const paleta = t.chao.map(rgb);
    for (let y = 0; y < horizonte; y++) {
      for (let x = 0; x < l; x++) {
        const c = corDaPaleta(paleta, n(x, y, 16) * 0.8 - 0.05, x, y);
        px(ctx, x, y, `rgb(${c[0]},${c[1]},${c[2]})`);
      }
    }
    const s = sorteador(semente + 1);
    for (let x = 4; x < l; x += 9 + Math.round(s() * 10)) { // estalactites
      const h = 6 + Math.round(s() * 16);
      for (let k = 0; k < h; k++) px(ctx, x - Math.round((1 - k / h) * 3), k, '#1a1230', Math.round((1 - k / h) * 6) + 1, 1);
    }
  }
}

function plataforma(ctx, t, cx, cy, rx) {
  const ry = Math.max(4, Math.round(rx * 0.28));
  elipse(ctx, cx, cy + 3, rx + 1, ry + 1, '#0b0d0f');
  elipse(ctx, cx, cy + 3, rx, ry, t.terra[0]);
  elipse(ctx, cx, cy + 2, rx, ry, t.terra[1]);
  elipse(ctx, cx, cy, rx + 1, ry + 1, '#0b0d0f');
  elipse(ctx, cx, cy, rx, ry, t.plataforma[1]);
  elipse(ctx, cx - rx * 0.08, cy - ry * 0.18, rx * 0.86, ry * 0.7, t.plataforma[2]);
  elipse(ctx, cx - rx * 0.3, cy - ry * 0.4, rx * 0.4, ry * 0.3, t.plataforma[3]);
}

/* Chão de lajes de pedra (masmorra) ou de chapas de metal (oficina) em perspectiva:
   as fileiras ficam mais altas perto de quem olha, com junta escura, luz na beira de cima, rachaduras e musgo. */
function ladrilhosDoChao(ctx, t, l, a, horizonte, ordem) {
  const s = sorteador(ordem * 71);
  const pedra = t.ladrilho === 'pedra';
  const tons = pedra ? ['#3a3f47', '#424852', '#4b525d', '#353a42'] : ['#4a545d', '#56616b', '#505a64'];
  let y = horizonte + 1, fileira = 0;
  while (y < a) {
    const perto = (y - horizonte) / (a - horizonte);
    const h = Math.max(3, Math.round(3 + perto * 11));
    const largura = Math.round(h * (pedra ? 2.4 : 2.8));
    let x = -Math.round(s() * largura) - (fileira % 2 ? largura / 2 : 0);
    while (x < l) {
      const w = pedra ? largura + Math.round((s() - 0.5) * h) : largura;
      px(ctx, x, y, tons[Math.floor(s() * tons.length)], w, h);
      px(ctx, x, y, pedra ? '#5f6772' : '#717e8a', w, 1);              // luz na beira de cima
      px(ctx, x, y + h - 1, '#262a30', w, 1);                          // sombra embaixo
      px(ctx, x, y, '#15171b', 1, h);                                  // junta
      if (pedra) {
        if (h > 6 && s() < 0.22) {                                     // rachadura
          let cx = x + 2 + Math.round(s() * (w - 5)), cy = y + 1;
          for (let k = 0; k < h - 2; k++) { px(ctx, cx, cy + k, '#1c1f24'); if (s() < 0.5) cx += s() < 0.5 ? -1 : 1; }
        }
        if (s() < 0.18) { px(ctx, x + 1, y + h - 2, '#2f5a32', Math.max(2, Math.round(w * 0.3)), 1); px(ctx, x + 1, y + h - 3, '#4c7a44', 2, 1); } // musgo
        if (h > 5 && s() < 0.25) px(ctx, x + 2 + Math.round(s() * (w - 4)), y + 2, '#6b7280', 2, 1); // pedrinha
      } else if (h > 4) {                                              // rebites da chapa
        [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]].forEach(([dx, dy]) => px(ctx, x + dx, y + dy, '#9aa5ae'));
      }
      x += w;
    }
    px(ctx, 0, y, '#15171b', l, 1);                                    // junta entre fileiras
    y += h; fileira++;
  }
}

function pintarBatalha(arena, ordem, fundo, nuvens) {
  const larg = arena.clientWidth, alt = arena.clientHeight;
  if (!larg || !alt) return;
  const t = temaDaSala(ordem);
  const tela = novaTela(larg / ESCALA, alt / ESCALA);
  const { ctx, l, a } = tela;
  const s = sorteador(ordem * 53);
  const horizonte = Math.round(a * 0.4);
  if (t.ceu) {
    ceuDeNoite(tela, t, horizonte, ordem * 5, l * 0.6, horizonte * 0.3);
    montanhasDeNoite(ctx, t, l, horizonte - 6, horizonte - 2, horizonte * 0.55, horizonte * 0.3, ordem * 7, ordem * 9);
    linhaDoHorizonte(ctx, t, l, horizonte + 1, s);
  } else {
    paredeInterna(tela, t, horizonte, ordem * 13, t.interior === 'tijolos' ? [l * 0.12, l * 0.5, l * 0.88] : []);
    px(ctx, 0, horizonte - 2, '#0b0d0f', l, 3);
  }
  // chão do horizonte até embaixo, mais claro perto de quem olha
  const n = ruido(ordem * 17), paleta = t.chao.map(rgb);
  const img = ctx.getImageData(0, 0, l, a);
  for (let y = horizonte + 1; y < a; y++) {
    const perto = (y - horizonte) / (a - horizonte);
    for (let x = 0; x < l; x++) {
      const c = corDaPaleta(paleta, n(x, y * (1.6 - perto), t.chaoEscala) * 0.7 + perto * 0.35, x, y);
      const i = (y * l + x) * 4;
      img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (t.ladrilho === 'pedra') lajesDePedra(ctx, l, a, horizonte, ordem);
  else if (t.ladrilho === 'chapa') ladrilhosDoChao(ctx, t, l, a, horizonte, ordem);
  if (t.tufos) {
    for (let i = 0; i < l * (t.nome === 'neve' ? 0.3 : 0.9); i++) {
      const y = horizonte + 3 + Math.pow(s(), 0.7) * (a - horizonte - 3), x = s() * l;
      ENFEITES.tufo(ctx, x, y, t);
    }
  }
  // as plataformas ficam exatamente embaixo das criaturas
  arena.querySelectorAll('.lutador-palco').forEach(palco => {
    const r = palco.getBoundingClientRect(), b = arena.getBoundingClientRect();
    plataforma(ctx, t, (r.left + r.width / 2 - b.left) / ESCALA, (r.bottom - b.top) / ESCALA - 3, Math.round(r.width / ESCALA * 0.55));
  });
  const luzes = [];
  if (t.interior === 'tijolos') [l * 0.12, l * 0.5, l * 0.88].forEach(x => ENFEITES.tocha(ctx, x, horizonte - 3, t, s, luzes));
  if (t.interior === 'caverna') [l * 0.08, l * 0.92, l * 0.55].forEach(x => ENFEITES.cristal(ctx, x, horizonte + 6, t, s));
  if (t.interior === 'canos') [l * 0.1, l * 0.9].forEach(x => ENFEITES.engrenagem(ctx, x, horizonte + 8, t, s));
  if (t.nome === 'campo') { ENFEITES.flores(ctx, l * 0.06, a - 6, t, s); ENFEITES.flores(ctx, l * 0.94, a - 6, t, s); }  // simétrico
  if (t.nome === 'deserto') { ENFEITES.cacto(ctx, l * 0.05, a - 3, t, s); ENFEITES.pedra(ctx, l * 0.95, a - 3, t, s); }
  if (t.nome === 'neve') { ENFEITES.pinheiro(ctx, l * 0.04, a - 2, t, s); ENFEITES.pedra(ctx, l * 0.96, a - 3, t, s); }
  iluminar(tela, { ...t, escuro: t.escuro ? t.escuro * 0.6 : 0 }, luzes);
  fundo.replaceChildren(tela.canvas);

  // nuvens numa camada própria, que anda devagar
  if (t.ceu && nuvens) {
    const camada = novaTela(l * 2, horizonte);
    const sn = sorteador(ordem * 3);
    for (let i = 0; i < 8; i++) {
      const x = (i / 8) * l + sn() * 20, y = 6 + sn() * horizonte * 0.35, tam = 5 + sn() * 6;
      nuvem(camada.ctx, x, y, tam);
      nuvem(camada.ctx, x + l, y, tam); // repetida para o laço não ter emenda
    }
    nuvens.style.height = `${horizonte * ESCALA}px`;
    nuvens.replaceChildren(camada.canvas);
  }
}

/* Fundo pintado para a arena da batalha (treinador) ou do duelo. */
export function vestirBatalha(arena, ordem) {
  const t = temaDaSala(ordem);
  arena.classList.add('arena-pintada', `tema-${t.nome}`);
  const fundo = document.createElement('div');
  fundo.className = 'sala-pintura';
  const nuvens = document.createElement('div');
  nuvens.className = 'arena-nuvens';
  const ar = document.createElement('div');
  ar.className = 'sala-ar';
  [fundo, nuvens, ar].forEach(e => e.setAttribute('aria-hidden', 'true'));
  particulas(ar, t, ordem, 10);
  arena.prepend(fundo, nuvens, ar);
  let ultimo = '', espera = null;
  const repintar = () => {
    const chave = `${arena.clientWidth}x${arena.clientHeight}`;
    if (!arena.isConnected || chave === ultimo) return;
    ultimo = chave;
    pintarBatalha(arena, ordem, fundo, nuvens);
  };
  if ('ResizeObserver' in window) {
    const observador = new ResizeObserver(() => { clearTimeout(espera); espera = setTimeout(repintar, 120); });
    observador.observe(arena);
    paginaAtual().aoSair(() => { observador.disconnect(); clearTimeout(espera); });
  }
  requestAnimationFrame(() => requestAnimationFrame(repintar));
}
