/* O personagem guia (o Richard) solto na tela, com o controle das animações.
   O desenho vem de componentes/lojista.js: cada parte (braços, boca, sobrancelha, pernas) tem quadros, e aqui
   escolhemos qual quadro aparece e por quanto tempo. Assim os movimentos passam por quadros intermediários
   (o braço sobe em dois tempos, não pula de baixo para cima) e só acontecem quando têm motivo.

   Animações: parado (respira e mexe a cabeça de leve), andar, acenar, falar (boca e corpo), comemorar,
   surpresa, pensar e apontar para um lado. */
import { el } from '../../util.js';
import { criarLojista } from '../lojista.js';

const LARGURA = 144, ALTURA = 184;   // 36 x 46 pixels de desenho, cada um com 4 pixels de tela
const semMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function criarPersonagem({ pixel = 4 } = {}) {
  const svg = criarLojista({ pixel });
  const pensamento = el('div', { className: 'guia-pensamento', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
  const exclamacao = el('div', { className: 'guia-exclamacao', 'aria-hidden': 'true' }, '!');
  const brilhos = el('div', { className: 'guia-brilhos', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i'));
  const corpo = el('div', { className: 'guia-corpo' }, svg);
  const elemento = el('div', { className: 'guia-personagem', 'data-pose': 'parado' }, pensamento, exclamacao, brilhos, corpo);

  let sequencia = null, boca = null, pernas = null, x = null, y = null;
  let expressaoBoca = 'sorriso';

  const quadro = (parte, nome) => { svg.dataset[parte] = nome; };
  const parar = () => { clearTimeout(sequencia); sequencia = null; };

  /* toca uma lista de [{parte: quadro}, ms] em ordem; termina na última */
  function tocar(passos) {
    parar();
    if (semMovimento()) { Object.entries(passos[passos.length - 1][0]).forEach(([p, q]) => quadro(p, q)); return Promise.resolve(); }
    return new Promise(fim => {
      let i = 0;
      const proximo = () => {
        const [partes, ms] = passos[i];
        Object.entries(partes).forEach(([p, q]) => quadro(p, q));
        i++;
        if (i < passos.length) sequencia = setTimeout(proximo, ms);
        else { sequencia = null; fim(); }
      };
      proximo();
    });
  }

  const braco = lado => (lado === 'dir' ? 'bracoDir' : 'bracoEsq');
  const outro = lado => (lado === 'dir' ? 'bracoEsq' : 'bracoDir');

  /* poses: a expressão do rosto, o que os braços fazem e um enfeite (pensamento, "!" ou brilhos) */
  function pose(nome, lado = 'esq') {
    elemento.dataset.pose = nome;
    const b = braco(lado), o = outro(lado);
    expressaoBoca = nome === 'surpresa' ? 'surpresa' : nome === 'pensa' ? 'pensa' : 'sorriso';
    quadro('boca', expressaoBoca);
    quadro('sobrancelha', nome === 'surpresa' ? 'surpresa' : 'normal');
    if (nome === 'aceno') {
      return tocar([[{ [o]: 'baixo', [b]: 'meio' }, 110], [{ [b]: 'aceno1' }, 200], [{ [b]: 'aceno2' }, 200], [{ [b]: 'aceno1' }, 200],
        [{ [b]: 'aceno2' }, 200], [{ [b]: 'aceno1' }, 160], [{ [b]: 'meio' }, 110], [{ [b]: 'baixo' }, 0]]);
    }
    if (nome === 'aponta') return tocar([[{ [o]: 'baixo', [b]: 'meio' }, 110], [{ [b]: 'aponta' }, 0]]);
    if (nome === 'pensa') return tocar([[{ [o]: 'baixo', bracoDir: 'meio' }, 120], [{ bracoDir: 'gesto' }, 0]]);
    if (nome === 'surpresa') return tocar([[{ bracoEsq: 'meio', bracoDir: 'meio' }, 90], [{ bracoEsq: 'gesto', bracoDir: 'gesto' }, 0]]);
    if (nome === 'comemora') {
      return tocar([[{ bracoEsq: 'meio', bracoDir: 'meio' }, 100], [{ bracoEsq: 'aceno1', bracoDir: 'aceno2' }, 180],
        [{ bracoEsq: 'aceno2', bracoDir: 'aceno1' }, 180], [{ bracoEsq: 'aceno1', bracoDir: 'aceno2' }, 180],
        [{ bracoEsq: 'aceno2', bracoDir: 'aceno1' }, 180], [{ bracoEsq: 'meio', bracoDir: 'meio' }, 100], [{ bracoEsq: 'baixo', bracoDir: 'baixo' }, 0]]);
    }
    if (nome === 'fala') {   // um gesto só, no começo da fala, e volta a descansar
      return tocar([[{ [o]: 'baixo', [b]: 'meio' }, 130], [{ [b]: 'gesto' }, 650], [{ [b]: 'meio' }, 130], [{ [b]: 'baixo' }, 0]]);
    }
    return tocar([[{ bracoEsq: 'baixo', bracoDir: 'baixo' }, 0]]);
  }

  /* falando: a boca abre e fecha e o corpo balança de leve */
  function falar(ligado) {
    clearInterval(boca); boca = null;
    elemento.classList.toggle('falando', ligado);
    quadro('boca', expressaoBoca);
    if (!ligado || semMovimento()) return;
    let aberta = true;
    boca = setInterval(() => { aberta = !aberta; quadro('boca', aberta ? expressaoBoca : 'fechada'); }, 140);
  }

  /* um pulinho de alegria (fim de cada etapa) */
  function pulinho() {
    elemento.classList.remove('pulinho');
    void elemento.offsetWidth;
    elemento.classList.add('pulinho');
  }

  /* anda até (nx, ny): desliza suave, com as pernas alternando e o corpo subindo e descendo a cada passo */
  function moverPara(nx, ny, { andar = true } = {}) {
    nx = Math.round(nx); ny = Math.round(ny);
    const longe = x === null ? 0 : Math.hypot(nx - x, ny - y);
    x = nx; y = ny;
    if (!andar || longe < 4 || semMovimento()) {
      elemento.style.transition = 'none';
      Object.assign(elemento.style, { left: `${nx}px`, top: `${ny}px` });
      void elemento.offsetWidth;
      elemento.style.transition = '';
      return Promise.resolve();
    }
    const ms = Math.min(1100, 380 + longe * 0.9);
    elemento.style.transitionDuration = `${ms}ms`;
    elemento.classList.add('andando');
    // vira para o lado para onde está indo
    corpo.classList.toggle('virado', nx < parseFloat(elemento.style.left || nx));
    Object.assign(elemento.style, { left: `${nx}px`, top: `${ny}px` });
    clearInterval(pernas);
    let passo = 0;
    pernas = setInterval(() => { passo++; quadro('pernas', passo % 2 ? 'passo1' : 'passo2'); }, 150);
    return new Promise(fim => setTimeout(() => {
      clearInterval(pernas); pernas = null;
      quadro('pernas', 'parado');
      elemento.classList.remove('andando');
      corpo.classList.remove('virado');
      fim();
    }, ms));
  }

  /* entra na tela andando a partir da borda de baixo */
  function entrar(nx, ny) {
    moverPara(nx + (nx > window.innerWidth / 2 ? 260 : -260), window.innerHeight + 20, { andar: false });
    return moverPara(nx, ny);
  }

  function destruir() { parar(); clearInterval(boca); clearInterval(pernas); elemento.remove(); }

  return { elemento, svg, pose, falar, pulinho, moverPara, entrar, destruir, largura: LARGURA * pixel / 4, altura: ALTURA * pixel / 4 };
}
