/* A porta entre as salas, em pixel art 2D: arco de pedra, porta de madeira com ferragens e duas tochas.
   Trancada: correntes e cadeado. Aberta: a folha gira para o lado e sai uma luz verde da próxima sala. */
const SVG = 'http://www.w3.org/2000/svg';
const COR = {
  pedra: '#6b7280', pedraEscura: '#4b5563', pedraClara: '#9ca3af', contorno: '#0b0d0f',
  madeira: '#9a6334', madeiraEscura: '#6b4220', ferro: '#2b3138', ouro: '#f2b443',
  luz: '#3ddc4f', luzForte: '#b9f6c0', fundo: '#071a0b', corrente: '#a3acb5',
  cabo: '#5c3a1a', chama: '#f97316', chamaClara: '#fde047'
};
const LARGURA = 32, ALTURA = 30;
const CX = 16; // centro

function px(alvo, x, y, cor, larg = 1, alt = 1) {
  const r = document.createElementNS(SVG, 'rect');
  r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', larg); r.setAttribute('height', alt);
  r.setAttribute('fill', cor);
  alvo.appendChild(r);
}

/* Meia-largura da abertura em cada linha: reta embaixo, arredondada em cima (o arco). */
function meiaAbertura(y) {
  const topo = 4;
  if (y < topo) return -1;
  const arco = [2, 4, 5, 6, 6];
  return y - topo < arco.length ? arco[y - topo] : 7;
}

function tocha(alvo, x) {
  px(alvo, x, 13, COR.contorno, 3, 1);
  px(alvo, x + 1, 14, COR.cabo, 1, 5);
  px(alvo, x, 12, COR.ferro, 3, 1);
  const fogo = document.createElementNS(SVG, 'g');
  fogo.setAttribute('class', 'porta-chama');
  px(fogo, x, 10, COR.chama, 3, 2);
  px(fogo, x + 1, 8, COR.chama, 1, 2);
  px(fogo, x + 1, 10, COR.chamaClara, 1, 2);
  alvo.appendChild(fogo);
}

export function desenharPorta(aberta) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${LARGURA} ${ALTURA}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('porta-desenho');

  if (aberta) {
    // brilho da próxima sala, espalhado pelo chão
    px(svg, CX - 11, ALTURA - 2, COR.luz, 22, 1);
    px(svg, CX - 9, ALTURA - 1, COR.luz, 18, 1);
  }
  // arco de pedra (2 pixels de espessura, com tijolos alternados)
  for (let y = 2; y < ALTURA - 1; y++) {
    const meia = meiaAbertura(y);
    const externa = y === 2 ? 6 : y === 3 ? 8 : y === 4 ? 9 : 10; // contorno de fora do arco
    for (let x = CX - externa; x < CX + externa; x++) {
      const dentro = meia >= 0 && x >= CX - meia && x < CX + meia;
      if (dentro) continue;
      const borda = x === CX - externa || x === CX + externa - 1 || y === 2;
      const tijolo = (Math.floor((x + (y % 4 < 2 ? 0 : 2)) / 4) + Math.floor(y / 2)) % 2;
      px(svg, x, y, borda ? COR.contorno : (y % 2 === 0 && x % 4 === (y % 4 === 0 ? 0 : 2) ? COR.pedraEscura
        : tijolo ? COR.pedra : COR.pedraClara));
    }
  }
  px(svg, CX - 5, 1, COR.contorno, 10, 1);
  px(svg, CX - 1, 2, COR.ouro, 2, 1); // pedra-chave dourada

  // a abertura
  for (let y = 4; y < ALTURA - 1; y++) {
    const meia = meiaAbertura(y);
    if (meia < 0) continue;
    for (let x = CX - meia; x < CX + meia; x++) {
      if (aberta) {
        const perto = Math.abs(x - CX + 0.5) < meia - 2 && y > 8;
        px(svg, x, y, perto ? (y > ALTURA - 6 ? COR.luz : COR.fundo) : COR.contorno);
      } else {
        const tabua = (x - (CX - meia)) % 3 === 2;
        px(svg, x, y, tabua ? COR.madeiraEscura : COR.madeira);
      }
    }
  }
  if (aberta) {
    // degraus de luz e a folha da porta girada para a esquerda
    px(svg, CX - 4, ALTURA - 4, COR.luzForte, 8, 1);
    px(svg, CX - 3, ALTURA - 7, COR.luzForte, 6, 1);
    px(svg, CX - 2, ALTURA - 10, COR.luz, 4, 1);
    const folha = document.createElementNS(SVG, 'g');
    folha.setAttribute('class', 'porta-folha-aberta');
    for (let y = 6; y < ALTURA - 1; y++) px(folha, CX - 7, y, y % 7 === 3 ? COR.ferro : COR.madeiraEscura, 2, 1);
    px(folha, CX - 7, 6, COR.contorno, 2, 1);
    svg.appendChild(folha);
  } else {
    // ferragens e maçaneta
    px(svg, CX - 7, 10, COR.ferro, 14, 1);
    px(svg, CX - 7, ALTURA - 6, COR.ferro, 14, 1);
    [CX - 6, CX + 5].forEach(x => { px(svg, x, 10, '#566170'); px(svg, x, ALTURA - 6, '#566170'); });
    px(svg, CX + 3, 17, COR.ouro, 2, 2);
    px(svg, CX + 3, 19, '#b07b1c', 2, 1);
    // correntes cruzadas
    for (let i = 0; i < 12; i++) {
      px(svg, CX - 6 + i, 12 + i, i % 2 ? COR.ferro : COR.corrente);
      px(svg, CX + 5 - i, 12 + i, i % 2 ? COR.ferro : COR.corrente);
    }
  }
  // soleira
  px(svg, CX - 10, ALTURA - 1, COR.pedraEscura, 20, 1);
  tocha(svg, 1);
  tocha(svg, LARGURA - 4);
  return svg;
}
