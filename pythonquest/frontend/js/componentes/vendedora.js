/* A Bia, vendedora da lojinha: personagem em pixel art (29 x 59), desenhada só para o PythonQuest.
   Em pé, de três quartos, com lenço verde amarrado, cabelo ruivo, blusa creme, colete azul-noite,
   avental dourado com bolso, calça e botas. Cada letra da grade é uma cor da paleta; "." é vazio.
   (A grade foi gerada a partir de um desenho feito por partes, com contorno e sombra.) */
const SVG = 'http://www.w3.org/2000/svg';

const PALETA = { a: '#0a3a12', b: '#3ddc4f', c: '#a8f5b0', d: '#00b312', e: '#007a0c', f: '#2a1410', g: '#ffe6cf', h: '#d06a3a', i: '#a8482a', j: '#f09a5a', k: '#7a3220', l: '#f6cfae', m: '#e0a882', n: '#3a2418', o: '#ffffff', p: '#1a1420', q: '#2f8a3a', r: '#ff9aa8', s: '#c4452f', t: '#3a3020', u: '#fff6e2', v: '#0f1a2a', w: '#f3e3c3', x: '#3e4f6e', y: '#2a3854', z: '#c9b48a', A: '#3a2408', B: '#fff3c4', C: '#ffe08a', D: '#1d2a44', E: '#f2b443', F: '#b07b1c', G: '#10141f', H: '#56688a', I: '#1a0e08', J: '#a06a3a', K: '#7a4a26', L: '#4a2c16' };

const GRADE = [
  '............aaa..............',
  '.........aaabbbaaa...........',
  '.......aabbccbbdddaa.........',
  '......abbbbddddddddda........',
  '.....abddaaaaaadeeeeef.......',
  '....adaaagfhhfgaaaaaaif.aaaa.',
  '...aaahfhfhjhhfifiiiaaifbbbda',
  '..aahhfhhjjiiiiiiffiiiaabbda.',
  '...fhfhiiiiiiiiikkfiiiiaddda.',
  '..fhfiiiiffiiiikffkfiiaddda..',
  '..fhfiiifllffkkfllffiiaddeea.',
  '.fhfiikfkllllkflllmfiiiaeeeea',
  '.fhhffkkllllllkkllmmfiiiaaea.',
  '.fhhngopplllloppllmniiiikkf..',
  '.fhhngopplllloppllmniiiikkf..',
  '.fhhnlpqqllllpqqllmniiiikkf..',
  '.fhhnlpqqllllpqqllmniiiikkf..',
  '..fhnrrlllllllrrmmmniiikkf...',
  '.fhhinlllllllllmmmniiiikkf...',
  '.fiiinllllsslmmmmmniiikkf....',
  '.fiiiinmmlllmmmmmniiiikkf....',
  '.fiiiiinnmmmmmmnniiiikkkf....',
  '.fiiiiiiinnnnnniiiikkkkkf....',
  '.fiiiiiiiiknllniiikkkkkkf....',
  '..fiiiiiikknlmniikkkkkkkf....',
  '...fttttkkflmmnkkkkttttt.....',
  '...tuuutvvvttttvvvvvuuut.....',
  '..tuuwwtxxvuuuuvxxxvuuut.....',
  '..tuuwwtyxvwwwwvxyxvuwuwt....',
  '.tuuwwtyyyvwwwwvxyxvuwwwt....',
  '.tuuwwtyyyvwwwwvxyyyvuwwt....',
  '.tuwwwtyyyvwwwwvxyyyvwwwzt...',
  'tuuwwtxyyABAAAAAByyyvwwzzt...',
  'tuwwwtxyyACCCCCCAyyDvwwzzt...',
  'twwwztyyyACEEEEEAyyDvwzzzt...',
  'twwwwztyyACEEEEEAyDDtwzzzt...',
  '.twzwztyACEEEEEEEADvwzwzzt...',
  '.tzzwznnCCEEEEEEEADvwzwzzt...',
  '..tzznglnCEFFFFFFADtzzzzt....',
  '...tznllnEEEEEEEFADtznnzt....',
  '...tznmmnEEEEEEEFADnnglnn....',
  '....tnmnEEEEEEEEFADngllmn....',
  '......GHAEEEEEEEFFAnlmmmn....',
  '.....GHAEEEEEEEFFFFAnmmn.....',
  '.....GHAFEEEEEFFFFFA.nn......',
  '.....GHAFFFFFFFFFFFA.........',
  '.....GHAAAAFFFAAAAAG.........',
  '.....GHxxxyAAGHxxxxyG........',
  '.....GxxxyyG.GxxxxyyG........',
  '.....GxxxyyG.GxxxxyyG........',
  '....GxxxxyyG..GxyxyyG........',
  '....GxIIIIyG..GxyIIIyG.......',
  '....IIJJKKII..GyIJJJII.......',
  '...IJJKKKKLI..GyIJKKKKI......',
  '..IJKKKKKLLI..IIKKKKKLLI.....',
  '..IKKKKKKLLI..IKKKKKKLLI.....',
  '..IKKLLLLLLI..IKKLLLLLLI.....',
  '...ILLLLLLI....ILLLLLLI......',
  '....IIIIII......IIIIII.......'
];

export function criarVendedora({ pixel = 3 } = {}) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${GRADE[0].length} ${GRADE.length}`);
  svg.setAttribute('width', GRADE[0].length * pixel);
  svg.setAttribute('height', GRADE.length * pixel);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('class', 'vendedora');
  svg.setAttribute('aria-hidden', 'true');
  GRADE.forEach((linha, y) => [...linha].forEach((letra, x) => {
    if (!PALETA[letra]) return;
    const r = document.createElementNS(SVG, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1);
    r.setAttribute('fill', PALETA[letra]);
    svg.appendChild(r);
  }));
  return svg;
}
