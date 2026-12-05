/* Caixa de diálogo de RPG: moldura em pixel art com cantos arredondados em degrau, plaquinha com o nome de quem fala,
   texto que aparece letra por letra, setinha piscando quando a fala terminou e os botões Continuar e Pular. */
import { el } from '../../util.js';

const semMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function criarDialogo({ nome, aoContinuar, aoPular, textoPular = 'Pular tutorial' }) {
  const titulo = el('h2', { className: 'guia-titulo', id: 'guia-titulo' });
  const texto = el('p', { className: 'guia-texto' });
  const leitor = el('p', { className: 'visualmente-oculto', 'aria-live': 'polite' });   // o leitor de tela recebe a frase inteira de uma vez
  const indicador = el('span', { className: 'guia-indicador', 'aria-hidden': 'true' });
  const contador = el('span', { className: 'guia-contador' });
  const continuar = el('button', { type: 'button', className: 'botao pequeno', onclick: () => aoContinuar() }, 'Continuar');
  const pular = el('button', { type: 'button', className: 'botao pequeno secundario', onclick: () => aoPular() }, textoPular);
  const elemento = el('div', { className: 'guia-dialogo', role: 'dialog', 'aria-labelledby': 'guia-titulo', 'aria-modal': 'false' },
    el('p', { className: 'guia-nome' }, nome),
    titulo, texto, leitor, indicador,
    el('div', { className: 'guia-acoes' }, contador, el('div', {}, pular, continuar)));
  // clicar no texto também avança (como nos jogos)
  texto.addEventListener('click', () => aoContinuar());

  let digitando = null, frase = '', aoTerminar = null;

  function terminar() {
    clearInterval(digitando); digitando = null;
    texto.textContent = frase;
    elemento.classList.add('fala-completa');
    const fim = aoTerminar; aoTerminar = null;
    fim?.();
  }

  /* escreve a fala aos poucos; a promessa termina quando a fala estiver inteira na tela */
  function escrever(novoTitulo, novaFrase, { passo = '', ultimo = false } = {}) {
    clearInterval(digitando);
    frase = novaFrase;
    titulo.textContent = novoTitulo || '';
    titulo.hidden = !novoTitulo;
    leitor.textContent = `${novoTitulo ? novoTitulo + '. ' : ''}${novaFrase}`;
    contador.textContent = passo;
    continuar.textContent = ultimo ? 'Bora jogar!' : 'Continuar';
    elemento.classList.remove('fala-completa');
    elemento.classList.remove('entra');
    void elemento.offsetWidth;
    elemento.classList.add('entra');
    return new Promise(fim => {
      aoTerminar = fim;
      if (semMovimento()) { terminar(); return; }
      let n = 0;
      texto.textContent = '';
      digitando = setInterval(() => {
        n += 1;
        texto.textContent = frase.slice(0, n);
        if (n >= frase.length) terminar();
      }, 24);
    });
  }

  return {
    elemento, escrever, terminar,
    get digitando() { return digitando !== null; },
    focar() { continuar.focus({ preventScroll: true }); },
    destruir() { clearInterval(digitando); elemento.remove(); }
  };
}
