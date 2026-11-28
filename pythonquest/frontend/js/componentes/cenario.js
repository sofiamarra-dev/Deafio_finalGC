/* O cenário de cada sala (arena) da trilha, em pixel art 2D:
   - um piso que se repete (desenhado uma vez num canvas, com variações sorteadas por uma semente fixa),
   - enfeites nas laterais (árvores, pedras, baús, engrenagens...), longe do caminho dos nós,
   - partículas no ar (vagalumes, neve, brasas...).
   Nada vem de imagem externa. */

/* Sorteio com semente: o mesmo cenário sempre sai igual. */
function sorteador(semente) {
  let s = semente >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* Cada tema: cores do piso, um desenho por cima de alguns ladrilhos, enfeites e partículas. */
const TEMAS = [
  { // Sala 1 · Arena do Terminal: um campo com flores, árvores e vagalumes
    piso: ['#2f6b34', '#2a6230', '#357539', '#285c2d'], detalhe: ['#4c9a3f', '#5fb14a'], florzinha: ['#f2b443', '#ff7a59', '#e7e08a'],
    enfeites: ['arvore', 'arbusto', 'pedra', 'arvore', 'flores'], ceu: ['#5ab4f0', '#bfe6ff'], morro: '#3f8f45', plataforma: ['#7cc85a', '#4f9a3a'],
    particula: 'vagalume', borda: '#1d4a22'
  },
  { // Sala 2 · Encruzilhadas: estrada de terra, placas e cactos
    piso: ['#8a6a3f', '#7f6139', '#957447', '#775a34'], detalhe: ['#a88653', '#6b5030'], florzinha: ['#5b8f3a', '#c9a56a'],
    enfeites: ['placa', 'cacto', 'pedra', 'cacto', 'placa'], ceu: ['#f0a35a', '#ffe0a8'], morro: '#b07b45', plataforma: ['#c9a56a', '#957447'],
    particula: 'poeira', borda: '#5a4326'
  },
  { // Sala 3 · Loop: neve, pinheiros e cristais de gelo
    piso: ['#cfe3ef', '#c3d9e8', '#d9ebf5', '#b9d0e0'], detalhe: ['#ffffff', '#a9c4d8'], florzinha: ['#7fc8f8', '#ffffff'],
    enfeites: ['pinheiro', 'gelo', 'pinheiro', 'pedra-neve', 'gelo'], ceu: ['#8fb7d8', '#e8f3fb'], morro: '#a9c4d8', plataforma: ['#f3f8fc', '#b9d0e0'],
    particula: 'neve', borda: '#8fb0c6'
  },
  { // Sala 4 · Baús: masmorra de pedra com baús, barris e tochas
    piso: ['#4a4f57', '#444951', '#50565e', '#3f444b'], detalhe: ['#5d636c', '#363a40'], florzinha: ['#6b7280', '#2b2f34'],
    enfeites: ['bau', 'barril', 'tocha', 'barril', 'bau'], ceu: ['#1c1f24', '#3a3f47'], morro: '#2b2f34', plataforma: ['#6b7280', '#4a4f57'],
    particula: 'brasa', borda: '#2b2f34'
  },
  { // Sala 5 · Engrenagens: chapas de metal, engrenagens e canos
    piso: ['#5b6670', '#55606a', '#616c76', '#4f5a63'], detalhe: ['#8a96a0', '#3f4850'], florzinha: ['#c08a3e', '#8a96a0'],
    enfeites: ['engrenagem', 'cano', 'engrenagem', 'cano', 'engrenagem'], ceu: ['#3f4a55', '#7d8a96'], morro: '#4f5a63', plataforma: ['#8a96a0', '#5b6670'],
    particula: 'faisca', borda: '#3a434b'
  },
  { // Sala 6 · Moldes: caverna de cristais roxos e colunas
    piso: ['#3b2d55', '#36294f', '#41325d', '#312548'], detalhe: ['#54417a', '#2a1f3f'], florzinha: ['#b98cf2', '#f3f3f3'],
    enfeites: ['cristal', 'coluna', 'cristal', 'coluna', 'cristal'], ceu: ['#1a1230', '#46336e'], morro: '#2a1f3f', plataforma: ['#7c4dcc', '#41325d'],
    particula: 'brilho', borda: '#251b38'
  }
];

/* Desenhos dos enfeites: cada letra é uma cor (paleta abaixo), "." é vazio. */
const COR = {
  e: '#0b0d0f', v: '#2f7d32', V: '#4caf50', w: '#81c784', m: '#6d4c2f', M: '#4e342e', p: '#8a939b', P: '#6b7280', q: '#b0b8bf',
  a: '#f2b443', A: '#b07b1c', r: '#ff7a59', b: '#f3f3f3', c: '#5b8f3a', C: '#3f6e28', n: '#ffffff', N: '#cfe3ef',
  g: '#7fc8f8', G: '#4aa3df', o: '#f97316', y: '#fde047', f: '#9aa5ae', F: '#6f7a83', k: '#b98cf2', K: '#7c4dcc', l: '#e3d1ff',
  s: '#a3acb5', t: '#3d6b5a'
};
const ENFEITES = {
  arvore: [
    '....vvvv....', '..vvVVVVvv..', '.vVVwVVVVVv.', 'vVVVVVVwVVVv', 'vVwVVVVVVVVv', 'vVVVVVVVwVVv',
    '.vVVVVwVVVv.', '..vvVVVVvv..', '....vmmv....', '.....mm.....', '.....mm.....', '....mmmm....'
  ],
  arbusto: ['..vvvvv...', '.vVVwVVv..', 'vVVVVVwVv.', 'vVwVVVVVVv', 'vVVVVrVVVv', '.vvvvvvvv.'],
  pedra: ['...pppp...', '..pqqppp..', '.pqpppPPp.', 'pppppPPPPp', 'pPPPPPPPPp', '.eeeeeeee.'],
  flores: ['.r...a..b.', 'rar.aya.bab', '.c...c...c.', '.c..cc..cc.', 'cc...c...c.'],
  placa: ['aaaaaaaaaa', 'aAAAAAAAAa', 'aAbbAAbbAa', 'aAAAAAAAAa', 'aaaaaaaaaa', '....mm....', '....mm....', '....mm....', '...mmmm...'],
  cacto: ['....c.....', '...cCc....', 'c..cCc....', 'cc.cCc..c.', '.cccCc.cc.', '...cCccc..', '...cCc....', '...cCc....', '..mmmmm...'],
  pinheiro: [
    '.....n.....', '....nvn....', '...nvVvn...', '....vVv....', '..nvVVVvn..', '...vVVVv...', '.nvVVVVVvn.',
    '..vVVVVVv..', 'nvVVVVVVVvn', '.....m.....', '.....m.....'
  ],
  gelo: ['....g.....', '...gng....', '..gGngg...', '.gGgnGg.g.', '.gGgngG.gn', 'gGGgnGGgGg', 'NNNNNNNNNN'],
  'pedra-neve': ['...nnnn...', '..nnnnnn..', '.pnnnnnpp.', 'ppppppPPPp', 'pPPPPPPPPp', '.eeeeeeee.'],
  bau: ['.AAAAAAAA.', 'AaaaaaaaaA', 'AaaaaaaaaA', 'AAAAyyAAAA', 'AmmmyymmmA', 'AmmmmmmmmA', 'AmmmmmmmmA', 'AAAAAAAAAA'],
  barril: ['.mMMMMMm.', 'mMmmmmmMm', 'ssssssssss', 'mMmmmmmMm', 'mMmmmmmMm', 'ssssssssss', 'mMmmmmmMm', '.mMMMMMm.'],
  tocha: ['...y...', '..yoy..', '..ooo..', '..ooo..', '.eeeee.', '...m...', '...m...', '...m...', '...m...', '..mmm..'],
  engrenagem: [
    '....ff....', '.f.ffff.f.', '.ffffffff.', '.ffFFFFff.', 'fffFeeFfff', 'fffFeeFfff', '.ffFFFFff.', '.ffffffff.', '.f.ffff.f.', '....ff....'
  ],
  cano: ['fffffffff', 'FsssssssF', 'fffffffff', '...fsf...', '...fsf...', '...fsf...', '..fffff..', '..FsssF..', '..fffff..'],
  cristal: ['....l.....', '...lkl....', '...kKk..l.', '..lkKk.lk.', '..kKKk.kK.', '.lkKKkkkK.', '.kKKKKkKKk', 'KKKKKKKKKK'],
  coluna: ['kkkkkkkk', '.KKKKKK.', '.klKKKk.', '.klKKKk.', '.klKKKk.', '.klKKKk.', '.klKKKk.', '.KKKKKK.', 'kkkkkkkk']
};

function sprite(nome, escala) {
  const grade = ENFEITES[nome];
  const largura = Math.max(...grade.map(l => l.length));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${largura} ${grade.length}`);
  svg.setAttribute('width', largura * escala);
  svg.setAttribute('height', grade.length * escala);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  grade.forEach((linha, y) => [...linha].forEach((letra, x) => {
    if (!COR[letra]) return;
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1);
    r.setAttribute('fill', COR[letra]);
    svg.appendChild(r);
  }));
  return svg;
}

/* O piso: 16x16 "pixels" de 4 px, guardado em cache por sala. */
const cachePiso = new Map();
function piso(indice) {
  if (cachePiso.has(indice)) return cachePiso.get(indice);
  const t = TEMAS[indice];
  const N = 32, P = 4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N * P;
  const ctx = canvas.getContext('2d');
  const sorte = sorteador(indice * 97 + 13);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      ctx.fillStyle = t.piso[Math.floor(sorte() * t.piso.length)];
      ctx.fillRect(x * P, y * P, P, P);
    }
  }
  if (indice === 3 || indice === 4) { // ladrilhos e chapas: linhas de junta
    ctx.fillStyle = t.detalhe[1];
    ctx.fillRect(0, 0, N * P, P / 2);
    ctx.fillRect(0, 16 * P, N * P, P / 2);
    ctx.fillRect(0, 0, P / 2, 16 * P);
    ctx.fillRect(16 * P, 16 * P, P / 2, 16 * P);
    if (indice === 4) {
      ctx.fillStyle = t.detalhe[0];
      [[3, 3], [29, 3], [3, 29], [29, 29], [13, 13], [19, 19]].forEach(([x, y]) => ctx.fillRect(x * P, y * P, P, P));
    }
  } else {
    for (let i = 0; i < 16; i++) { // tufos e manchinhas
      const x = Math.floor(sorte() * (N - 2)), y = Math.floor(sorte() * (N - 2));
      ctx.fillStyle = t.detalhe[i % 2];
      ctx.fillRect(x * P, (y + 1) * P, P, P); ctx.fillRect((x + 1) * P, y * P, P, P); ctx.fillRect((x + 2) * P, (y + 1) * P, P, P);
    }
  }
  for (let i = 0; i < 3; i++) { // um ou outro pontinho colorido (flor, pedrinha, cristal)
    ctx.fillStyle = t.florzinha[i % t.florzinha.length];
    ctx.fillRect(Math.floor(sorte() * N) * P, Math.floor(sorte() * N) * P, P, P);
  }
  const url = canvas.toDataURL();
  cachePiso.set(indice, url);
  return url;
}

/* Põe o cenário dentro de uma sala da trilha ou da arena de batalha (mesmos temas). */
export function vestirSala(secao, ordem, { comParticulas = true, quantos = 10, prefixo = 'sala' } = {}) {
  const indice = (ordem - 1) % TEMAS.length;
  const t = TEMAS[indice];
  secao.classList.add('sala-cenario', `tema-${indice}`);
  secao.style.setProperty('--piso', `url(${piso(indice)})`);
  secao.style.setProperty('--borda-sala', t.borda);
  secao.style.setProperty('--ceu-1', t.ceu[0]);
  secao.style.setProperty('--ceu-2', t.ceu[1]);
  secao.style.setProperty('--morro', t.morro);
  secao.style.setProperty('--plataforma-1', t.plataforma[0]);
  secao.style.setProperty('--plataforma-2', t.plataforma[1]);
  const sorte = sorteador(ordem * 31 + 7);
  const enfeites = document.createElement('div');
  enfeites.className = 'sala-enfeites';
  enfeites.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < quantos; i++) {
    const nome = t.enfeites[i % t.enfeites.length];
    const lado = i % 2 ? 'direita' : 'esquerda';
    const item = document.createElement('div');
    item.className = `enfeite enfeite-${lado} enfeite-${nome}`;
    item.style.top = `${8 + (i * 88) / Math.max(quantos, 1) + sorte() * 4}%`;
    item.style.setProperty('--x', `${Math.round(sorte() * 5)}%`);
    item.style.setProperty('--atraso', `${(sorte() * 3).toFixed(2)}s`);
    item.append(sprite(nome, nome === 'arvore' || nome === 'pinheiro' ? 6 : 5));
    enfeites.append(item);
  }
  if (comParticulas) {
    for (let i = 0; i < 14; i++) {
      const p = document.createElement('i');
      p.className = `particula particula-${t.particula}`;
      p.style.left = `${Math.round(sorte() * 100)}%`;
      p.style.top = `${Math.round(sorte() * 100)}%`;
      p.style.setProperty('--atraso', `${(sorte() * 6).toFixed(2)}s`);
      p.style.setProperty('--duracao', `${(5 + sorte() * 5).toFixed(2)}s`);
      p.style.setProperty('--dx', `${Math.round(sorte() * 40 - 20)}px`);
      enfeites.append(p);
    }
  }
  secao.prepend(enfeites);
}
