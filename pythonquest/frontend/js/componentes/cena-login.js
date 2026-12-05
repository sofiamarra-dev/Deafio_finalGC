/* Fundo das telas de conta (Entrar, Criar conta, senha): uma cena calma em pixel art que ocupa a tela toda.
   Céu de entardecer, lua, poucas estrelas piscando, morros ao longe e o ovo num ninho no alto de uma colina.
   O desenho é feito no tamanho da janela (1 pixel de pixel art = ESCALA pixels da tela) e refeito quando ela muda.
   Nada vem de imagem externa; o ovo é o mesmo SVG do resto do site.
   Versão limpa (página inicial): só o céu e as estrelas, num degradê que termina no grafite da página. */
import { el } from '../util.js';
import { criarOvo } from './ovo.js';

const LIMPO = ['#1c1d44', '#1a1b3a', '#181a30', '#171927', '#16181f', '#15181b'];  // céu que some no grafite
const CEU = ['#121530', '#191c3f', '#22224d', '#2e275a', '#432d66', '#5e3569', '#7d406b'];
const LONGE = ['#2a2350', '#30285a'];
const PERTO = ['#355a3a', '#2c4d33'];
const GRAMA = ['#1f4a27', '#285c2f', '#337038', '#3f8442'];
const BEIRA = '#5aa64f';
const LUA = ['#fff4d6', '#f1dfae', '#c9b88f'];
const NINHO = ['#4a2f17', '#6b4423', '#8a5a2e', '#a8733d'];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const limiar = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

function aleatorio(semente) {
  let s = semente >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* Faixas de cor com pontilhado entre elas (o degradê "de videogame"). */
function faixa(cores, t, x, y) {
  const pos = Math.max(0, Math.min(0.9999, t)) * (cores.length - 1);
  const i = Math.floor(pos);
  return cores[Math.min(cores.length - 1, pos - i > limiar(x, y) ? i + 1 : i)];
}

/* Onde fica cada coisa, para um desenho de L x A pixels. */
function medidas(L, A, estreita) {
  const horizonte = Math.round(A * 0.62);
  const colinaX = estreita ? Math.round(L / 2) : Math.round(L * 0.2);
  const colinaTopo = Math.round(A * (estreita ? 0.8 : 0.72));
  const meiaLargura = Math.max(40, L * 0.22);
  const chao = Math.round(A * 0.9);
  return {
    horizonte, colinaX, colinaTopo, lua: [Math.round(L * 0.8), Math.max(14, Math.round(A * 0.15))],
    colina: x => Math.min(chao, colinaTopo + Math.round(((x - colinaX) / meiaLargura) ** 2 * 30)),
    morroLonge: x => horizonte - Math.round(6 + 5 * Math.sin(x / 9) + 3 * Math.sin(x / 4.3 + 1)),
    morroPerto: x => horizonte + 4 - Math.round(4 + 4 * Math.sin(x / 13 + 2) + 2 * Math.sin(x / 5.1))
  };
}

function pintarFundo(ctx, L, A, m, limpa, comOvo = true) {
  const pinta = (x, y, cor) => { ctx.fillStyle = cor; ctx.fillRect(x, y, 1, 1); };
  const ceu = limpa ? LIMPO : CEU;
  for (let y = 0; y < (limpa ? A : m.horizonte + 4); y++) for (let x = 0; x < L; x++) pinta(x, y, faixa(ceu, y / (limpa ? A : m.horizonte), x, y));

  if (limpa) return;                                   // versão limpa: só o céu (as estrelas vêm depois)
  const [lx, ly] = m.lua;                              // lua crescente: um círculo claro com outro, da cor do céu, comendo um lado
  for (let y = ly - 10; y < ly + 10; y++) for (let x = lx - 10; x < lx + 10; x++) {
    const dentro = (x - lx) ** 2 + (y - ly) ** 2 <= 64;
    const comido = (x - lx - 4) ** 2 + (y - ly + 3) ** 2 <= 49;
    if (dentro && !comido) pinta(x, y, (x - lx + 4) + (y - ly - 4) < -3 ? LUA[0] : (x + y) % 7 === 0 ? LUA[2] : LUA[1]);
  }

  for (let x = 0; x < L; x++) {                        // morros do fundo, em duas camadas
    for (let y = m.morroLonge(x); y < A; y++) pinta(x, y, faixa(LONGE, (y - m.horizonte + 14) / 30, x, y));
    for (let y = m.morroPerto(x); y < A; y++) pinta(x, y, faixa(PERTO, (y - m.horizonte + 4) / 30, x, y));
  }

  const sorte = aleatorio(7);
  for (let x = 0; x < L; x++) {                        // a colina da frente e o campo, com a beirada de grama clara
    const topo = m.colina(x);
    for (let y = topo; y < A; y++) pinta(x, y, faixa(GRAMA, 1 - (y - topo) / 34, x, y));
    pinta(x, topo, BEIRA);
    if (sorte() < 0.3) pinta(x, topo - 1, GRAMA[3]);  // tufinhos
  }

  if (comOvo) for (let y = 0; y < 6; y++) for (let x = -12 + y; x <= 12 - y; x++) {   // ninho de gravetos, embaixo do ovo
    pinta(m.colinaX + x, m.colinaTopo - 3 + y, y === 0 && Math.abs(x) > 9 ? NINHO[3] : NINHO[Math.abs(x * 3 + y * 5) % 4]);
  }
}

/* Estrelas: poucas, espalhadas, longe da lua. Cada uma pisca no seu ritmo. */
function sortearEstrelas(L, m) {
  const sorte = aleatorio(42), lista = [];
  const quantas = Math.max(8, Math.min(30, Math.round(L * m.horizonte / 500)));
  for (let tentativa = 0; lista.length < quantas && tentativa < 2000; tentativa++) {
    const x = 2 + Math.floor(sorte() * (L - 4)), y = 2 + Math.floor(sorte() * (m.horizonte * 0.7));
    if ((x - m.lua[0]) ** 2 + (y - m.lua[1]) ** 2 < 260) continue;
    if (lista.some(e => Math.abs(e.x - x) + Math.abs(e.y - y) < 14)) continue;
    lista.push({ x, y, fase: sorte() * Math.PI * 2, grande: lista.length % 4 === 0 });
  }
  return lista;
}

function pintarEstrelas(ctx, estrelas, t) {
  for (const e of estrelas) {
    const luz = 0.5 + 0.5 * Math.sin(t / 900 + e.fase);
    ctx.fillStyle = luz > 0.75 ? '#ffffff' : luz > 0.35 ? '#c9c6ee' : '#6d6aa8';
    ctx.fillRect(e.x, e.y, 1, 1);
    if (e.grande && luz > 0.6) {
      ctx.fillStyle = 'rgba(201,198,238,.55)';
      ctx.fillRect(e.x - 1, e.y, 1, 1); ctx.fillRect(e.x + 1, e.y, 1, 1);
      ctx.fillRect(e.x, e.y - 1, 1, 1); ctx.fillRect(e.x, e.y + 1, 1, 1);
    }
  }
}

export function criarCenaLogin({ limpa = false, comOvo = !limpa } = {}) {
  const tela = el('canvas', { className: 'cena-login-tela' });
  const ctx = tela.getContext('2d');
  const ovo = el('div', { className: 'cena-login-ovo', hidden: !comOvo }, criarOvo(0));
  const cena = el('div', { className: limpa ? 'cena-login cena-limpa' : 'cena-login', 'aria-hidden': 'true' }, tela, ovo);
  const fundo = document.createElement('canvas');
  let estrelas = [];

  function montar() {
    const largura = window.innerWidth, altura = window.innerHeight;
    const escala = largura < 600 ? 3 : 4;
    const L = Math.ceil(largura / escala), A = Math.ceil(altura / escala);
    const m = medidas(L, A, largura < 900);
    tela.width = fundo.width = L; tela.height = fundo.height = A;
    tela.style.width = `${L * escala}px`; tela.style.height = `${A * escala}px`;   // ampliação inteira: pixels iguais
    if (limpa) m.lua = [-999, -999];                 // sem lua: nenhuma estrela é afastada
    pintarFundo(fundo.getContext('2d'), L, A, m, limpa, comOvo);
    estrelas = sortearEstrelas(L, limpa ? { ...m, horizonte: Math.round(A * 0.75) } : m);
    Object.assign(ovo.style, {
      left: `${(m.colinaX - 9.5) * escala}px`, top: `${(m.colinaTopo - 20) * escala}px`, width: `${19 * escala}px`
    });
    desenhar(performance.now());
  }
  const desenhar = t => { ctx.drawImage(fundo, 0, 0); pintarEstrelas(ctx, estrelas, t); };

  let espera;
  const aoMudarTamanho = () => { clearTimeout(espera); espera = setTimeout(montar, 120); };
  window.addEventListener('resize', aoMudarTamanho);
  montar();

  const parado = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let jaApareceu = false;                              // a cena é criada antes de entrar na página
  const relogio = setInterval(() => {
    if (cena.isConnected) { jaApareceu = true; if (!parado) desenhar(performance.now()); }
    else if (jaApareceu) { clearInterval(relogio); window.removeEventListener('resize', aoMudarTamanho); }
  }, 250);
  return cena;
}
