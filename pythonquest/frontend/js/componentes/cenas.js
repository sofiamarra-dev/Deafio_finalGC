/* Cenas vivas no fundo de cada sala da trilha: um cantinho com história e animação, em pixel art.

   Campo: lago com um pescador, a boia mexendo e um peixe que pula; uma fonte jorrando e uma lagoa com carpas. Deserto: acampamento com fogueira e uma bola de
   feno rolando. Neve: boneco de neve e um pinguim no buraco do gelo. Masmorra: tesouro brilhando e um morcego.
   Oficina: cano soltando vapor e uma máquina com luz piscando. Caverna: cogumelos que brilham e um morcego.

   A parte parada é pintada no mesmo canvas do cenário (cenario.js). A parte que mexe vira "sprites": tiras de quadros
   desenhadas com grades de letras (como os ícones), mostradas um quadro por vez (CSS em trilha.css, "Cenas vivas"). */
import { px, elipse, ENFEITES } from './pintura.js';

const ESCALA = 4;

/* ---------- sprites: grade de letras -> tira de quadros (imagem) ---------- */
const cacheSprite = new Map();
function tiraDeQuadros(quadros, cores) {
  const chave = JSON.stringify([quadros, cores]);
  if (cacheSprite.has(chave)) return cacheSprite.get(chave);
  const a = quadros[0].length, l = quadros[0][0].length;
  const tela = document.createElement('canvas');
  tela.width = l * quadros.length; tela.height = a;
  const ctx = tela.getContext('2d');
  quadros.forEach((grade, q) => grade.forEach((linha, y) => [...linha].forEach((letra, x) => {
    if (!cores[letra]) return;
    ctx.fillStyle = cores[letra];
    ctx.fillRect(q * l + x, y, 1, 1);
  })));
  const saida = { url: tela.toDataURL(), l, a, n: quadros.length };
  cacheSprite.set(chave, saida);
  return saida;
}

/* Um sprite na camada de cima da sala. x, y em pixels do desenho (1 = 4 px na tela). */
function sprite(quadros, cores, x, y, { classe = '', ms = 600, atraso = 0 } = {}) {
  const t = tiraDeQuadros(quadros, cores);
  const e = document.createElement('i');
  e.className = `cena cena-sprite ${classe}`;
  e.style.cssText = `left:${x * ESCALA}px;top:${y * ESCALA}px;width:${t.l * ESCALA}px;height:${t.a * ESCALA}px;`
    + `background-image:url(${t.url});background-size:${t.l * t.n * ESCALA}px ${t.a * ESCALA}px;`
    + `--tira:${t.l * t.n * ESCALA}px;--quadros:${t.n};--dur:${ms * t.n}ms;--atraso:${atraso}ms`;
  if (t.n < 2) e.classList.add('cena-parado');
  return e;
}

/* ---------- personagens que falam: um balãozinho aparece de vez em quando, e na hora quando você clica ---------- */
const FALAS = {
  pescador: ['Hoje o peixe tá mordendo!', 'Psiu! Assim você espanta os peixes.', 'Pescar é igual um while: espera até dar certo.',
    'Ontem pesquei um bug. Soltei de volta.', 'Já fez o desafio de hoje?', 'O maior peixe daqui se chama Python. Juro!',
    'Calma, errar faz parte. Eu perco isca toda hora.', 'Se travar, abre o guia da sala. Ajuda muito!'],
  pinguim: ['Quá! Quer dizer: oi!', 'Esse gelo é mais firme que um if bem feito.', 'Peixe fresquinho, direto do buraco!',
    'Frio? Que frio?', 'Estuda um pouquinho todo dia. Igual eu nado!']
};
function falante(e, tipo) {
  const falas = FALAS[tipo];
  const balao = document.createElement('span');
  balao.className = 'cena cena-balao';
  balao.style.left = `calc(${e.style.left} + ${e.style.width} / 2)`;
  balao.style.top = e.style.top;
  balao.hidden = true;
  e.classList.add('cena-falante');
  e.setAttribute('role', 'button'); e.setAttribute('tabindex', '0');
  e.setAttribute('aria-label', tipo === 'pescador' ? 'Conversar com o pescador' : 'Conversar com o pinguim');
  let vez = Math.floor(Math.random() * falas.length), some = null, proxima = null;
  const falar = () => {
    balao.textContent = falas[vez++ % falas.length];
    balao.hidden = false;
    balao.classList.remove('cena-balao-entra'); void balao.offsetWidth; balao.classList.add('cena-balao-entra');
    e.classList.add('cena-falando');
    clearTimeout(some);
    some = setTimeout(() => { balao.hidden = true; e.classList.remove('cena-falando'); }, 3800);
  };
  // sozinho: de tempos em tempos, só nas salas abertas e enquanto a sala estiver na tela
  const agendar = () => {
    proxima = setTimeout(() => {
      if (!e.isConnected) return;
      if (!e.closest('.sala-bloqueado, .sala-em_producao')) falar();
      agendar();
    }, 14000 + Math.random() * 12000);
  };
  setTimeout(agendar, 2000);
  e.addEventListener('click', ev => { ev.stopPropagation(); falar(); });
  e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); falar(); } });
  return [e, balao];
}

/* ---------- desenhos ---------- */
const PESCADOR = [
  '....kkkk....', '...kHHHHk...', '..kHHHHHHk..', 'kkhhhhhhhhkk', '...kssssk...', '...ksskSk...', '...kSsssk...',
  '..kBBBBBBk..', '.kBBBBBBBsk.', '.kbBBBBBBk..', '.kbbbbbbbk..', '.kPPPPPPPPPk', '.kpppppPPPPk', '..kkkkkkkkk.'
];
const CORES_PESCADOR = { k: '#1d1a16', H: '#e8c46a', h: '#b48a34', s: '#f2c193', S: '#c98f62', B: '#3b6fd1', b: '#284d99',
  P: '#6b4a2a', p: '#4a3220', R: '#8a5a2c', L: '#e9eef2' };

/* O pescador com a vara: a ponta sobe e desce um pixel; a linha cai até a boia. */
function quadrosPescador() {
  return [1, 2].map(ponta => {
    const g = Array.from({ length: 18 }, (_, y) => (PESCADOR[y] || '').padEnd(26, '.').split(''));
    const [x0, y0, x1, y1] = [9, 8, 23, ponta];
    for (let i = 0; i <= 14; i++) {        // a vara, da mão até a ponta
      const x = Math.round(x0 + (x1 - x0) * i / 14), y = Math.round(y0 + (y1 - y0) * i / 14);
      if (g[y][x] === '.') g[y][x] = 'R';
    }
    for (let y = ponta + 1; y < 18; y++) g[y][24] = 'L';   // a linha
    return g.map(l => l.join(''));
  });
}

const PEIXE = [['..kkkk...', '.kfffFk.k', 'kfkffFFkk', '.kFFFFk.k', '..kkkk...']];
const CORES_PEIXE = { k: '#12304a', f: '#8fd0ff', F: '#3f86c8' };
const RESPINGO = [
  ['....w....', '.w..w..w.', '..w.w.w..', '.wwwwwww.'],
  ['w...w...w', '.w.....w.', '.........', '..wwwww..']
];
const BOIA = [['.k.', 'krk', 'kwk', '.k.']];
const CORES_AGUA = { w: '#e6f6ff', k: '#1d1a16', r: '#e8433a' };

const CHAMA = [
  ['...y..', '..yy..', '..yoy.', '.yooy.', '.oroo.', 'orrrro', '.rrrr.'],
  ['..y...', '..yy..', '.yoy..', '.yooy.', '.oorr.', 'orrrro', '.rrrr.'],
  ['......', '...y..', '..yoy.', '.yoroy', '.orro.', 'orrrro', '.rrrr.']
];
const CORES_FOGO = { y: '#ffe680', o: '#ff9a2a', r: '#e0441e' };
const FENO = [['..kkk..', '.kfkfk.', 'kfkFkfk', 'kkFfFkk', 'kfkFkfk', '.kfkfk.', '..kkk..']];
const CORES_FENO = { k: '#6b4a22', f: '#c99a52', F: '#e2bb72' };

const PINGUIM = [
  ['..kkkk..', '.kKKKKk.', 'kKwkwkKk', 'kKwwwwKk', 'kKKyyKKk', 'kKwwwwKk', 'kKwwwwKk', 'kKwwwwKk', '.kkwwkk.', '.yy..yy.'],
  ['........', '..kkkk..', '.kKKKKk.', 'kKwkwkKk', 'kKwwwwKk', 'kKKyyKKk', 'kKwwwwKk', 'kKwwwwKk', '.kkwwkk.', 'yy....yy']
];
const CORES_PINGUIM = { k: '#0d1420', K: '#26364c', w: '#f4f8fb', y: '#f2a33a' };

const MORCEGO = [
  ['k.......k', 'kk.kkk.kk', '.kkkrkkk.', '..kkkkk..', '....k....'],
  ['.........', '...kkk...', 'kkkkrkkkk', 'k.kkkkk.k', '....k....']
];
const CORES_MORCEGO = { k: '#1b1424', r: '#ff5a5a' };
const BRILHO = [['..w..', '..w..', 'wwyww', '..w..', '..w..'], ['.....', '..w..', '.wyw.', '..w..', '.....'], ['.....', '.....', '..y..', '.....', '.....']];
const CORES_BRILHO = { w: '#ffffff', y: '#fff3b0' };
const VAPOR = [
  ['......', '..ww..', '.wwww.', '..ww..', '......', '......'],
  ['..ww..', '.wwwww', 'wwWwww', '.wwww.', '......', '......'],
  ['.w..w.', 'w.ww.w', '.w..w.', '......', '......', '......']
];
const CORES_VAPOR = { w: '#dfe6ea', W: '#ffffff' };
const LUZ = [['kkkk', 'krrk', 'krrk', 'kkkk'], ['kkkk', 'kRRk', 'kRRk', 'kkkk']];
const CORES_LUZ = { k: '#1f2328', r: '#ff4a3a', R: '#5a1a14' };

/* A água da fonte: um jato no meio e dois arcos caindo até a bacia; os pingos andam um passo por quadro. */
function quadrosFonte() {
  const L = 25, A = 22;
  return [0, 1, 2].map(q => {
    const g = Array.from({ length: A }, () => Array(L).fill('.'));
    for (let y = 0; y <= 8; y++) if ((y + q) % 3) g[y][12] = y % 2 ? 'b' : 'w';
    for (const lado of [-1, 1]) {
      for (let k = 1; k <= 20; k++) {
        const x = 12 + lado * Math.round(k / 2), y = Math.round(1 + 20 * (k / 20) ** 2);
        if ((k + q) % 3 && y < A) g[y][x] = k % 2 ? 'w' : 'b';
      }
      g[A - 1][12 + lado * (9 + (q % 2))] = 'w';                 // respingo na bacia
    }
    return g.map(l => l.join(''));
  });
}
const CORES_FONTE = { w: '#e6f6ff', b: '#8fd0ff' };
const CARPA = [['.oooo.o', 'koOOooo', '.oooo.o']];
const CORES_CARPA = { o: '#f08a24', O: '#ffd2a0', k: '#1d1a16' };
const CARPA_BRANCA = { o: '#f4f1ea', O: '#e8433a', k: '#1d1a16' };

/* Cenas a mais, que entram junto com a cena do tema (o campo ganha a fonte e a lagoa). */
const EXTRAS = {
  fonte: { l: 30, a: 30, pintar(ctx, t, x, y) {
    elipse(ctx, x + 15, y + 26, 15, 4, 'rgba(0,0,0,.22)');           // sombra no chão
    elipse(ctx, x + 15, y + 24, 14, 5, t.pedra[0]);                  // bacia de pedra
    elipse(ctx, x + 15, y + 23, 13, 4, t.pedra[2]);
    elipse(ctx, x + 15, y + 23, 11, 3, t.agua[0]);
    elipse(ctx, x + 15, y + 23, 9, 2, t.agua[1]);
    px(ctx, x + 10, y + 22, t.agua[2], 3, 1); px(ctx, x + 18, y + 24, t.agua[2], 2, 1);
    px(ctx, x + 1, y + 24, t.pedra[1], 28, 2);                       // frente da bacia
    for (let k = 3; k < 28; k += 5) px(ctx, x + k, y + 24, t.pedra[0], 1, 2);
    px(ctx, x + 13, y + 12, t.pedra[1], 5, 11);                      // coluna
    px(ctx, x + 16, y + 12, t.pedra[0], 2, 11); px(ctx, x + 13, y + 12, t.pedra[2], 1, 11);
    elipse(ctx, x + 15, y + 11, 6, 2, t.pedra[0]);                   // tigela de cima
    elipse(ctx, x + 15, y + 10, 5, 1, t.agua[1]);
    return [
      sprite(quadrosFonte(), CORES_FONTE, x + 3, y + 2, { classe: 'cena-fonte', ms: 160 }),
      sprite(BRILHO, CORES_BRILHO, x + 20, y + 20, { ms: 300, atraso: 700 })
    ];
  } },
  lagoa: { l: 48, a: 24, pintar(ctx, t, x, y) {
    elipse(ctx, x + 24, y + 13, 23, 10, t.margem);
    elipse(ctx, x + 24, y + 13, 21, 8.5, t.agua[0]);
    elipse(ctx, x + 25, y + 14, 17, 6, t.agua[1]);
    px(ctx, x + 14, y + 9, t.agua[2], 5, 1); px(ctx, x + 30, y + 17, t.agua[2], 4, 1); px(ctx, x + 36, y + 10, t.agua[2], 3, 1);
    for (const [fx, fy] of [[x + 9, y + 12], [x + 36, y + 16], [x + 30, y + 7]]) {   // vitórias-régias
      elipse(ctx, fx, fy, 3, 1.5, '#2f7d32'); elipse(ctx, fx, fy, 2, 1, '#4caf50'); px(ctx, fx + 1, fy - 1, t.agua[1], 2, 1);
    }
    px(ctx, x + 9, y + 11, '#ff9aa8', 1, 1); px(ctx, x + 30, y + 6, '#fff3b0', 1, 1);
    for (const [jx, jy] of [[x + 2, y + 11], [x + 4, y + 9], [x + 45, y + 12], [x + 43, y + 15]]) {
      px(ctx, jx, jy, '#2f7d32', 1, 4); px(ctx, jx, jy - 1, '#6b4a2a', 1, 2);
    }
    const carpa = (cores, cx, cy, vai, ms, atraso) => {
      const e = sprite(CARPA, cores, cx, cy, { classe: 'cena-carpa', atraso });
      e.style.setProperty('--vai', `${vai * ESCALA}px`); e.style.setProperty('--nado', `${ms}ms`);
      return e;
    };
    return [
      carpa(CORES_CARPA, x + 12, y + 12, 18, 9000, 0),
      carpa(CARPA_BRANCA, x + 18, y + 15, 14, 7000, 1800),
      carpa(CORES_CARPA, x + 16, y + 9, 12, 11000, 4200),
      sprite(PEIXE, CORES_PEIXE, x + 14, y + 13, { classe: 'cena-peixe cena-peixe-lagoa' }),
      sprite(RESPINGO, CORES_AGUA, x + 12, y + 13, { classe: 'cena-respingo cena-peixe-lagoa', ms: 200 }),
      sprite(RESPINGO, CORES_AGUA, x + 24, y + 13, { classe: 'cena-respingo cena-respingo-volta cena-peixe-lagoa', ms: 200 }),
      sprite(BRILHO, CORES_BRILHO, x + 34, y + 11, { ms: 300, atraso: 1500 })
    ];
  } }
};
const CENAS_A_MAIS = { campo: ['fonte', 'lagoa'] };

/* ---------- cenas por tema: pintam o que é parado e devolvem os sprites ---------- */
const CENAS = {
  campo: { l: 74, a: 30, pintar(ctx, t, x, y) {
    // lago com margem, reflexos e juncos
    elipse(ctx, x + 48, y + 19, 27, 11, t.margem);
    elipse(ctx, x + 48, y + 19, 25, 9.5, t.agua[0]);
    elipse(ctx, x + 50, y + 20, 21, 7.5, t.agua[1]);
    px(ctx, x + 38, y + 15, t.agua[2], 6, 1); px(ctx, x + 58, y + 22, t.agua[2], 4, 1);
    for (const [jx, jy] of [[x + 24, y + 13], [x + 26, y + 12], [x + 71, y + 16], [x + 73, y + 18], [x + 69, y + 25]]) {
      px(ctx, jx, jy, '#2f7d32', 1, 4); px(ctx, jx, jy - 1, '#6b4a2a', 1, 2);
    }
    // píer de madeira entrando no lago
    px(ctx, x + 14, y + 17, '#3e2a16', 22, 5);
    px(ctx, x + 14, y + 17, '#a0723e', 22, 3);
    for (let k = 0; k < 22; k += 4) px(ctx, x + 14 + k, y + 17, '#6b4a22', 1, 3);
    px(ctx, x + 16, y + 22, '#3e2a16', 2, 4); px(ctx, x + 32, y + 22, '#3e2a16', 2, 4);
    return [
      ...falante(sprite(quadrosPescador(), CORES_PESCADOR, x + 12, y + 3, { classe: 'cena-pescador', ms: 900 }), 'pescador'),
      sprite(BOIA, CORES_AGUA, x + 35, y + 20, { classe: 'cena-boia' }),
      sprite(PEIXE, CORES_PEIXE, x + 52, y + 17, { classe: 'cena-peixe' }),
      sprite(RESPINGO, CORES_AGUA, x + 50, y + 17, { classe: 'cena-respingo', ms: 200 }),
      sprite(RESPINGO, CORES_AGUA, x + 62, y + 17, { classe: 'cena-respingo cena-respingo-volta', ms: 200 })
    ];
  } },
  deserto: { l: 60, a: 26, pintar(ctx, t, x, y) {
    // barraca listrada
    for (let k = 0; k < 14; k++) {
      px(ctx, x + 14 - k, y + 6 + k, '#3e2a16', 1, 1); px(ctx, x + 15 + k, y + 6 + k, '#3e2a16', 1, 1);
      px(ctx, x + 15 - k, y + 6 + k, k % 4 < 2 ? '#e2553a' : '#f3e2c0', k * 2 - 1 > 0 ? k * 2 - 1 : 1, 1);
    }
    px(ctx, x + 12, y + 14, '#3e2a16', 6, 6); px(ctx, x + 13, y + 15, '#5c3a1a', 4, 5);
    // lenha da fogueira e pedras em volta
    px(ctx, x + 38, y + 20, '#5c3a1a', 9, 2); px(ctx, x + 39, y + 19, '#7a5028', 7, 1);
    for (const [px0, py0] of [[x + 35, y + 21], [x + 47, y + 21], [x + 37, y + 23], [x + 45, y + 23]]) elipse(ctx, px0, py0, 2, 1.5, '#8a5a3a');
    return [
      sprite(CHAMA, CORES_FOGO, x + 39, y + 12, { classe: 'cena-chama', ms: 150 }),
      sprite(FENO, CORES_FENO, 0, y + 22, { classe: 'cena-feno' })
    ];
  } },
  neve: { l: 56, a: 28, pintar(ctx, t, x, y) {
    // boneco de neve
    elipse(ctx, x + 10, y + 21, 6.5, 5.5, '#7891a6'); elipse(ctx, x + 10, y + 21, 5.5, 4.5, '#ffffff');
    elipse(ctx, x + 10, y + 13, 4.5, 4, '#7891a6'); elipse(ctx, x + 10, y + 13, 3.5, 3, '#ffffff');
    px(ctx, x + 8, y + 12, '#1d1a16'); px(ctx, x + 11, y + 12, '#1d1a16'); px(ctx, x + 9, y + 14, '#f2a33a', 3, 1);
    px(ctx, x + 6, y + 16, '#c4452f', 9, 2); px(ctx, x + 7, y + 7, '#1d1a16', 6, 3); px(ctx, x + 5, y + 10, '#1d1a16', 10, 1);
    px(ctx, x + 10, y + 19, '#1d1a16'); px(ctx, x + 10, y + 22, '#1d1a16');
    // buraco no gelo
    elipse(ctx, x + 40, y + 22, 9, 3.5, '#9bb5c8'); elipse(ctx, x + 40, y + 22, 7.5, 2.5, '#1f4f7a'); px(ctx, x + 36, y + 21, '#5aa0d0', 4, 1);
    return [
      ...falante(sprite(PINGUIM, CORES_PINGUIM, x + 24, y + 12, { classe: 'cena-pinguim', ms: 500 }), 'pinguim'),
      sprite(PEIXE, CORES_PEIXE, x + 38, y + 20, { classe: 'cena-peixe cena-peixe-gelo' })
    ];
  } },
  masmorra: { l: 44, a: 24, pintar(ctx, t, x, y) {
    ENFEITES.bau(ctx, x + 14, y + 16);
    for (let k = 0; k < 16; k++) elipse(ctx, x + 22 + (k * 7) % 16, y + 20 - (k % 3), 1.5, 1, k % 2 ? '#f2b443' : '#ffd77a'); // moedas
    ENFEITES.barril(ctx, x + 36, y + 16, t);
    return [
      sprite(BRILHO, CORES_BRILHO, x + 24, y + 13, { classe: 'cena-brilho', ms: 260 }),
      sprite(BRILHO, CORES_BRILHO, x + 30, y + 16, { classe: 'cena-brilho', ms: 260, atraso: 900 }),
      sprite(MORCEGO, CORES_MORCEGO, x + 20, y - 4, { classe: 'cena-morcego', ms: 160 })
    ];
  } },
  oficina: { l: 40, a: 28, pintar(ctx, t, x, y) {
    // cano saindo do chão, com curva e válvula
    px(ctx, x + 8, y + 8, '#1f2328', 6, 20); px(ctx, x + 9, y + 8, '#9aa5ae', 4, 20); px(ctx, x + 9, y + 8, '#d6dde3', 1, 20);
    px(ctx, x + 6, y + 18, '#1f2328', 10, 3); px(ctx, x + 7, y + 19, '#f2b443', 8, 1);
    // máquina com painel
    px(ctx, x + 22, y + 12, '#1f2328', 16, 14); px(ctx, x + 23, y + 13, '#56616b', 14, 12); px(ctx, x + 23, y + 13, '#717e8a', 14, 2);
    px(ctx, x + 25, y + 20, '#2b2f34', 10, 3); px(ctx, x + 26, y + 21, '#3ddc4f', 4, 1);
    return [
      sprite(VAPOR, CORES_VAPOR, x + 8, y + 1, { classe: 'cena-vapor', ms: 260 }),
      sprite(LUZ, CORES_LUZ, x + 32, y + 15, { classe: 'cena-luz', ms: 500 })
    ];
  } },
  caverna: { l: 44, a: 24, pintar(ctx, t, x, y, luzes) {
    // cogumelos que brilham
    for (const [cx, cy, r] of [[x + 10, y + 18, 4], [x + 17, y + 20, 3], [x + 30, y + 17, 5]]) {
      px(ctx, cx - 1, cy, '#e8e0f0', 2, 4);
      elipse(ctx, cx, cy, r + 1, r * .6 + 1, '#1a1230'); elipse(ctx, cx, cy, r, r * .6, '#4fd8e0'); px(ctx, cx - 1, cy - 1, '#c8fbff', 2, 1);
      luzes.push([cx, cy, r * 3, 'rgba(79,216,224,1)']);
    }
    return [
      sprite(BRILHO, { w: '#b8f4ff', y: '#ffffff' }, x + 8, y + 10, { classe: 'cena-brilho', ms: 260 }),
      sprite(BRILHO, { w: '#e0c8ff', y: '#ffffff' }, x + 34, y + 9, { classe: 'cena-brilho', ms: 260, atraso: 1300 }),
      sprite(MORCEGO, { k: '#140e22', r: '#b98cf2' }, x + 18, y - 6, { classe: 'cena-morcego', ms: 160 })
    ];
  } }
};

/* Acha cantos livres da sala para as cenas: longe do caminho, dos pontos, da placa, dos painéis e umas das outras.
   Devolve a lista de caixas em pixels do desenho (as que não couberem ficam de fora). */
export function reservarCenas(tela, t, caminho, livres, secao, ordem) {
  const lista = CENAS[t.nome] ? [CENAS[t.nome], ...(CENAS_A_MAIS[t.nome] || []).map(n => EXTRAS[n])] : [];
  const mundo = secao.closest('.mundo');
  const estilo = mundo ? getComputedStyle(mundo) : null;
  const esq = ((parseFloat(estilo?.getPropertyValue('--mapa-l')) || 0) + 24) / ESCALA;
  const dir = tela.l - ((parseFloat(estilo?.getPropertyValue('--missao-l')) || 0) + 24) / ESCALA;
  const topo = Math.max(...livres.filter(c => c[3] < tela.a * 0.4).map(c => c[3]), 0) + 10;
  const folga = 12;
  const ocupado = [...livres];
  const pertoDoCaminho = (x0, y0, x1, y1) => caminho.some(([cx, cy]) => cx > x0 - folga && cx < x1 + folga && cy > y0 - folga && cy < y1 + folga);
  const bate = (x0, y0, x1, y1) => ocupado.some(([a0, b0, a1, b1]) => a0 < x1 + 6 && a1 > x0 - 6 && b0 < y1 + 6 && b1 > y0 - 6);
  const caixas = [];
  lista.forEach((cena, k) => {
    let melhor = null;
    const lado = (ordem + k) % 2 ? 1 : -1;               // alterna o lado: de uma sala para a outra e entre as cenas
    for (let y = topo; y + cena.a < tela.a - 8; y += 4) {
      for (let x = esq; x + cena.l < dir; x += 4) {
        if (pertoDoCaminho(x, y, x + cena.l, y + cena.a) || bate(x, y, x + cena.l, y + cena.a)) continue;
        const nota = Math.abs(y + cena.a / 2 - tela.a * (0.3 + 0.2 * k)) + (lado * (x - tela.l / 2) < 0 ? 40 : 0);
        if (!melhor || nota < melhor.nota) melhor = { x: Math.round(x), y: Math.round(y), l: cena.l, a: cena.a, nota, cena };
      }
    }
    if (melhor) { caixas.push(melhor); ocupado.push([melhor.x, melhor.y, melhor.x + melhor.l, melhor.y + melhor.a]); }
  });
  return caixas;
}

/* Pinta a parte parada e coloca os sprites na camada de cima (ar). */
export function pintarCenas(tela, t, caixas, ar, luzes) {
  ar.querySelectorAll('.cena').forEach(e => e.remove());
  for (const caixa of caixas) caixa.cena.pintar(tela.ctx, t, caixa.x, caixa.y, luzes).forEach(s => ar.append(s));
}
