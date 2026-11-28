/* Lição de conceitos: cartões um de cada vez (texto + exemplo de código) e, no fim, a pergunta do quiz.
   Os cartões vêm do servidor (campo "blocos" do exercício do tipo conceito). */
import { el } from '../util.js';
import { textoRico } from '../util.js';

export function criarLicao(exercicio, { aoChegarNoQuiz, cartoes = exercicio.blocos || [], textoFinal = 'Ir para a pergunta', pular = false }) {
  let atual = 0;
  const area = el('section', { className: 'licao', 'aria-live': 'polite' });
  const pontos = el('div', { className: 'licao-pontos', 'aria-hidden': 'true' }, cartoes.map(() => el('i')));
  const voltar = el('button', { type: 'button', className: 'botao secundario', onclick: () => ir(atual - 1) }, 'Voltar');
  const avancar = el('button', { type: 'button', className: 'botao', onclick: () => ir(atual + 1) }, 'Próximo');

  function ir(indice) {
    if (indice >= cartoes.length) {
      area.hidden = true;
      aoChegarNoQuiz();
      return;
    }
    atual = Math.max(0, indice);
    const c = cartoes[atual];
    [...pontos.children].forEach((p, i) => p.classList.toggle('feito', i <= atual));
    voltar.disabled = atual === 0;
    avancar.textContent = atual === cartoes.length - 1 ? textoFinal : 'Próximo';
    area.replaceChildren(
      el('div', { className: 'licao-topo' },
        el('p', { className: 'licao-contagem' }, `${pular ? 'Antes de começar · ' : ''}Cartão ${atual + 1} de ${cartoes.length}`),
        pular ? el('button', { type: 'button', className: 'licao-pular', onclick: () => ir(cartoes.length) }, 'Pular') : null),
      pontos,
      el('div', { className: 'cartao licao-cartao' },
        el('h2', {}, c.titulo),
        textoRico(c.texto),
        c.codigo ? el('pre', { className: 'codigo-bloco' }, el('code', {}, c.codigo.replace(/\n$/, ''))) : null),
      el('div', { className: 'licao-acoes' }, voltar, avancar));
    avancar.focus({ preventScroll: true });
  }
  ir(0);
  return area;
}
