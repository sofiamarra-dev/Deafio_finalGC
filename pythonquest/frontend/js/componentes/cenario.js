/* Os cenários pintados em pixel art: as salas da trilha e o fundo das batalhas.
   Cada sala é uma pintura só (num canvas pequeno, ampliado com "pixelated"): chão com manchas naturais,
   um caminho que passa por baixo dos nós, enfeites do tema longe do caminho, luz e sombra.
   A pintura é refeita quando o tamanho da sala muda. Nada vem de imagem externa. */
import { reservarCenas, pintarCenas } from './cenas.js';
import { paginaAtual } from '../ciclo.js';
import {
  sorteador, ruido, rgb, corDaPaleta, novaTela, preencherPixels, px, elipse, brilho, ENFEITES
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

function iluminar(tela, t, luzes) {
  const { ctx, l, a } = tela;
  if (t.escuro) {
    ctx.fillStyle = `rgba(5,4,12,${t.escuro})`;
    ctx.fillRect(0, 0, l, a);
  }
  luzes.forEach(([x, y, r, cor]) => brilho(ctx, x, y, r, cor, 0.5));
  // vinheta: as bordas um pouco mais escuras puxam o olho para o caminho
  const g = ctx.createRadialGradient(l / 2, a / 2, Math.min(l, a) * 0.35, l / 2, a / 2, Math.max(l, a) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, l, a);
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
    const ceu = t.ceu.map(rgb);
    preencherPixels(tela, (x, y) => y <= horizonte ? corDaPaleta(ceu, y / horizonte, x, y, 1) : null);
    if (t.nome === 'deserto') { elipse(ctx, l * 0.78, horizonte * 0.4, 9, 9, '#ffe0a8'); elipse(ctx, l * 0.78, horizonte * 0.4, 7, 7, '#fff3d0'); }
    else elipse(ctx, l * 0.85, horizonte * 0.25, 5, 5, '#fff7d6');
    for (let i = 0; i < Math.max(3, Math.round(l / 70)); i++) nuvem(ctx, s() * l, 4 + s() * horizonte * 0.35, 4 + s() * 5);
    cordilheira(ctx, l, horizonte - 4, horizonte * 0.6, t.longe[0], semente + 7, 40, true, t.nome === 'deserto' ? null : '#eef5fb');
    cordilheira(ctx, l, horizonte - 1, horizonte * 0.32, t.longe[1], semente + 9, 22);
    linhaDoHorizonte(ctx, t, l, horizonte + 1, s);
  } else {
    paredeInterna(tela, t, horizonte, semente + 13);
    px(ctx, 0, horizonte - 2, '#0b0d0f', l, 3);
    const luzes = [];
    if (t.interior === 'tijolos') for (let x = l * 0.1; x < l; x += 70) ENFEITES.tocha(ctx, x, horizonte - 3, t, s, luzes);
    luzes.forEach(([x, y, r, cor]) => brilho(ctx, x, y, r, cor, 0.5));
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

function nuvem(ctx, x, y, tamanho) {
  const partes = [[0, 0, 1], [-0.9, 0.25, 0.7], [0.9, 0.2, 0.75], [-0.35, -0.35, 0.65], [0.4, -0.3, 0.6]];
  partes.forEach(([dx, dy, r]) => elipse(ctx, x + dx * tamanho, y + dy * tamanho * 0.6 + 1, r * tamanho, r * tamanho * 0.6, '#c9dff0'));
  partes.forEach(([dx, dy, r]) => elipse(ctx, x + dx * tamanho, y + dy * tamanho * 0.6, r * tamanho, r * tamanho * 0.55, '#ffffff'));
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

function paredeInterna(tela, t, horizonte, semente) {
  const { ctx, l } = tela;
  const n = ruido(semente);
  if (t.interior === 'tijolos') {
    for (let y = 0; y < horizonte; y++) {
      for (let x = 0; x < l; x++) {
        const linha = Math.floor(y / 5), desloc = linha % 2 ? 5 : 0;
        const junta = y % 5 === 0 || (x + desloc) % 10 === 0;
        const v = junta ? '#15171b' : n(x, y, 6) > 0.55 ? '#454b54' : n(x, y, 6) > 0.4 ? '#3a3f47' : '#30343b';
        px(ctx, x, y, v);
      }
    }
    for (let x = 18; x < l; x += 48) { // estandartes
      px(ctx, x, 6, '#15171b', 14, 2); px(ctx, x + 1, 8, '#8a2a36', 12, 18); px(ctx, x + 1, 8, '#a33542', 4, 18);
      px(ctx, x + 5, 13, '#f2b443', 4, 4);
      for (let k = 0; k < 4; k++) px(ctx, x + 1 + k * 3, 26, '#8a2a36', 2, 2);
    }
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

function pintarBatalha(arena, ordem, fundo, nuvens) {
  const larg = arena.clientWidth, alt = arena.clientHeight;
  if (!larg || !alt) return;
  const t = temaDaSala(ordem);
  const tela = novaTela(larg / ESCALA, alt / ESCALA);
  const { ctx, l, a } = tela;
  const s = sorteador(ordem * 53);
  const horizonte = Math.round(a * 0.4);
  if (t.ceu) {
    const ceu = t.ceu.map(rgb);
    preencherPixels(tela, (x, y) => y <= horizonte ? corDaPaleta(ceu, y / horizonte, x, y, 1) : null);
    if (t.nome === 'deserto') { elipse(ctx, l * 0.7, horizonte * 0.55, 10, 10, '#ffe0a8'); elipse(ctx, l * 0.7, horizonte * 0.55, 8, 8, '#fff3d0'); }
    else elipse(ctx, l * 0.82, horizonte * 0.25, 6, 6, '#fff7d6');
    cordilheira(ctx, l, horizonte - 6, horizonte * 0.55, t.longe[0], ordem * 7, 40, true, t.nome === 'deserto' ? null : '#eef5fb');
    cordilheira(ctx, l, horizonte - 2, horizonte * 0.3, t.longe[1], ordem * 9, 22);
    linhaDoHorizonte(ctx, t, l, horizonte + 1, s);
  } else {
    paredeInterna(tela, t, horizonte, ordem * 13);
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
