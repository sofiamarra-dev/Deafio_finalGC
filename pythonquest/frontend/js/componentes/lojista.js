/* Richard, o lojista: personagem em pixel art (36 x 46), desenhado só para o PythonQuest.
   Cabelo repartido no meio, com volume dos dois lados, óculos escuros, barba, camiseta preta com corrente de ouro, braços tatuados com as mãos baixadas e relógio de prata.
   Cada letra da grade é uma cor da paleta; "." é vazio. (A grade foi gerada a partir de um desenho feito por partes, com contorno.) */
const SVG = 'http://www.w3.org/2000/svg';

const PALETA = {'O': '#120806', 'o': '#0b0b0e', 'n': '#26262c', 'N': '#6c6c78', 'h': '#3a2016', 'H': '#24120c', 'j': '#5a3424', 'J': '#7a4a32', 'l': '#f2c39a', 'L': '#d49870', 't': '#4b4b5a', 'b': '#18181c', 'B': '#0e0e10', 'G': '#f2b443', 'g': '#ffe08a', 'F': '#e0702a', 'k': '#4a4a52', 'K': '#34343a', 'm': '#4a2c16', 'M': '#6e4426', 'w': '#ffffff', 'W': '#d8d8d8', 'S': '#d8dde6', 's': '#8a93a6'};

const GRADE = [
  '..........OOOOO......OOOOO..........',
  '........OOjJJjjOO..OOjjjjjOO........',
  '.......OjJJjjjhhhOOhhhjjjjjjO.......',
  '......OjJjjhhhjjHOOHjjhhhjjjjO......',
  '......OjjhhhjjhhHOOHhhjjhhhjjO......',
  '......OhhhjjhhhjHOOHjhhhjjhhhO......',
  '......OhjjhhhjjhHOOHhjjhhhjjhO......',
  '......OhhhhjjhhHHOOHHhhjjhhhhO......',
  '......OhjhhhHHHHHHHHHHHHhhhjhO......',
  '......OhhHllllllllllllllllHhhO......',
  '......OhhHllllllllllllllllHhhO......',
  '......OhHHlllllllllllllllLhHhO......',
  '......OhHhlllllllllllllllLhHhO......',
  '......OhHHllllllllllllllLLhHhO......',
  '......OhhoooooooooooooooooohhO......',
  '......OhhonNNnnnollonNNnnnohhO......',
  '......OllonnnnnnollonnnnnnoLLO......',
  '......OllonnnnNnollonnnnNnoLLO......',
  '......OllloooooollllooooooLLLO......',
  '.......OhhlllllllLLlllllLLhhSO......',
  '.......OhHllllhhhhhhhhllLLHhsO......',
  '.......OhhlllhhhhhhhhhhlLLhhO.......',
  '.......OhhhhhhhhhhhhhhhhhhhhO.......',
  '.......OOlhHhhoooooooohhHhLOO.......',
  '........OlhhhHhhhHHhhHhhhhLO........',
  '........OOOOhhhhhHhhhhhhOOOO........',
  '.......OOOObbGhHhhhhHhGbbOOOO.......',
  '.......ObbbbbbGbbbbbbGbBBbbbO.......',
  '.......ObbbbbbbGbbbbGbbBBbbbO.......',
  '.......ObbbbbbbbFbbFbbbBBbbbO.......',
  '.......ObbbbbbbbbGGbbbbBBbbbO.......',
  '.......ObbbbbbbbbGGbbbbBBbbbO.......',
  '........OOObbbbbgFGGbbbBBOOO........',
  '..........ObbbbbGGGGbbbBBO..........',
  '..........ObbbbbbbbbbbbBBO..........',
  '..........ObbbbbbbbbbbbBBO..........',
  '..........OBBBBBBBBBBBBBBO..........',
  '..........OBBBBBBBBBBBBBBO..........',
  '...........OkkkKkkkkkkKkO...........',
  '...........OkkkKkkkkkkKkO...........',
  '....................................',
  '....................................',
  '....................................',
  '....................................',
  '....................................',
  '....................................'
];

/* Partes animadas, por cima do corpo: [linha, coluna, desenho]. "." é transparente.
   Cada parte tem vários quadros (braços: baixo, meio, gesto, aceno1, aceno2, aponta; boca: sorriso, fechada, surpresa, pensa;
   sobrancelha: normal, surpresa; pernas: parado, passo1, passo2). O SVG guarda qual quadro de cada parte aparece em
   data-braco-esq, data-braco-dir, data-boca, data-sobrancelha e data-pernas; o CSS mostra só esse.
   Quem troca os quadros é o controle de animação (componentes/guia/personagem.js). */
const QUADROS = {
  'braco-esq-baixo': [25, 0, ['.....OOOO', '....ObbbO', '....Obbbb', '....Oblbb', '....Oltlb', '....Otllb', '....Olltb', '....OltlO', '....OtllO', '....OlllO', '....OLllO', '.....OOO.']],
  'braco-dir-baixo': [25, 27, ['OOOO.....', 'ObbbO....', 'bbbbO....', 'bblbO....', 'bltlO....', 'blltO....', 'btllO....', 'OltlO....', 'OSsSO....', 'OlllO....', 'OllLO....', '.OOO.....']],
  'braco-esq-meio': [25, 0, ['.....OOOO', '....ObbbO', '....Obbbb', '....Oblbb', '...OOltlb', '..OltlO..', '.OlltO...', 'OlllO....', 'OLllO....', '.OOO.....']],
  'braco-dir-meio': [25, 27, ['OOOO.....', 'ObbbO....', 'bbbbO....', 'bblbO....', 'bltlOO...', '..OltlO..', '...OtllO.', '....OlllO', '....OllLO', '.....OOO.']],
  'braco-esq-gesto': [20, 0, ['.OOO....', 'OlllO...', 'OlllO...', 'OLllO...', '.OltO...', '.OtlOOOO', '.OllObbb', '.OltObbb', '.OtlObbb', '.OllObbb', '..OOOOOO']],
  'braco-dir-gesto': [20, 28, ['....OOO.', '...OlllO', '...OlllO', '...OllLO', '...OtlO.', 'OOOOltO.', 'bbbOllO.', 'bbbOtlO.', 'bbbOltO.', 'bbbOllO.', 'OOOOOO..']],
  'braco-esq-aceno1': [13, 0, ['.OOO....', 'OlllO...', 'OlllO...', 'OLllO...', '.OltO...', '.OtlO...', '.OllO...', '.OltO...', '.OtlO...', '.OllO...', '.ObbO...', '.ObbbO..', '..ObbbOO', '...Obbbb']],
  'braco-dir-aceno1': [13, 28, ['....OOO.', '...OlllO', '...OlllO', '...OllLO', '...OtlO.', '...OltO.', '...OllO.', '...OtlO.', '...OltO.', '...OllO.', '...ObbO.', '..ObbbO.', 'OObbbO..', 'bbbbO...']],
  'braco-esq-aceno2': [13, 0, ['..OOO...', '.OlllO..', '.OlllO..', '.OLllO..', '.OltO...', '.OtlO...', '.OllO...', '.OltO...', '.OtlO...', '.OllO...', '.ObbO...', '.ObbbO..', '..ObbbOO', '...Obbbb']],
  'braco-dir-aceno2': [13, 28, ['...OOO..', '..OlllO.', '..OlllO.', '..OllLO.', '...OtlO.', '...OltO.', '...OllO.', '...OtlO.', '...OltO.', '...OllO.', '...ObbO.', '..ObbbO.', 'OObbbO..', 'bbbbO...']],
  'braco-esq-aponta': [25, 0, ['....OOOO.', 'OOOOOltlb', 'Ollllltlb', 'OOOOllllb', '...OOOOOb']],
  'braco-dir-aponta': [25, 27, ['.OOOO....', 'bltlOOOOO', 'bltlllllO', 'bllllOOOO', 'bOOOOO...']],
  'boca-sorriso': [21, 14, ['owwwwwwo', 'oWWWWWWo']],
  'boca-fechada': [21, 14, ['hhhhhhhh', 'hooooooh']],
  'boca-surpresa': [21, 14, ['hhhoohhh', 'hhoBBohh']],
  'boca-pensa': [21, 14, ['hhhhhhhh', 'hhhhoooh']],
  'sobrancelha-normal': [10, 10, ['lHHHllllllllHHHl', 'lHHHHHllllHHHHHL']],
  'sobrancelha-surpresa': [9, 10, ['lHHHHllllllHHHHl', 'llllllllllllllll', 'llllllllllllllll']],
  'pernas-parado': [40, 10, ['.OkkkKkOOkkkKkO.', '.OkkkKkOOkkkKkO.', '.OkkkKkOOkkkKkO.', 'OMMMmmmOOMMMmmmO', 'OmmmmmmOOmmmmmmO', '.OOOOOO..OOOOOO.']],
  'pernas-passo1': [40, 10, ['.OkkkKkOOkkkKkO.', 'OMMMmmmOOkkkKkO.', 'OmmmmmmOOkkkKkO.', '.OOOOOO.OMMMmmmO', '........OmmmmmmO', '.........OOOOOO.']],
  'pernas-passo2': [40, 10, ['.OkKkkkOOkKkkkO.', '.OkKkkkOOmmmMMMO', '.OkKkkkOOmmmmmmO', 'OmmmMMMO.OOOOOO.', 'OmmmmmmO........', '.OOOOOO.........']]
};

function pintar(destino, linhas, y0, x0) {
  linhas.forEach((linha, y) => [...linha].forEach((letra, x) => {
    if (!PALETA[letra]) return;
    const r = document.createElementNS(SVG, 'rect');
    r.setAttribute('x', x0 + x); r.setAttribute('y', y0 + y); r.setAttribute('width', 1); r.setAttribute('height', 1);
    r.setAttribute('fill', PALETA[letra]);
    destino.append(r);
  }));
}

export function criarLojista({ pixel = 4 } = {}) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${GRADE[0].length} ${GRADE.length}`);
  svg.setAttribute('width', GRADE[0].length * pixel);
  svg.setAttribute('height', GRADE.length * pixel);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('class', 'vendedora lojista');
  svg.setAttribute('aria-hidden', 'true');
  Object.assign(svg.dataset, { bracoEsq: 'baixo', bracoDir: 'baixo', boca: 'sorriso', sobrancelha: 'normal', pernas: 'parado' });
  pintar(svg, GRADE, 0, 0);
  for (const [nome, [y0, x0, linhas]] of Object.entries(QUADROS)) {
    const grupo = document.createElementNS(SVG, 'g');
    grupo.setAttribute('class', `lj-quadro lj-${nome}`);
    pintar(grupo, linhas, y0, x0);
    svg.append(grupo);
  }
  return svg;
}
