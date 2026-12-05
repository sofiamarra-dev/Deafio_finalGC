/* Destaque do elemento explicado: escurece o resto da tela, põe uma moldura verde em degraus em volta do elemento
   e uma setinha de pixel art pulando em cima dele. Sem elemento, só escurece a tela. */
import { el } from '../../util.js';

export function criarDestaque() {
  const foco = el('div', { className: 'guia-foco', 'aria-hidden': 'true' });
  const seta = el('div', { className: 'guia-seta', 'aria-hidden': 'true' });
  const fundo = el('div', { className: 'guia-escuro', 'aria-hidden': 'true' });
  const FOLGA = 14;

  function mostrar(r) {
    if (!r) { foco.hidden = true; seta.hidden = true; fundo.hidden = false; return; }
    fundo.hidden = true; foco.hidden = false; seta.hidden = false;
    Object.assign(foco.style, { left: `${r.left - FOLGA}px`, top: `${r.top - FOLGA}px`, width: `${r.width + FOLGA * 2}px`, height: `${r.height + FOLGA * 2}px` });
    const embaixo = r.top < 70;   // colado no topo da tela: a seta fica embaixo, apontando para cima
    seta.classList.toggle('guia-seta-embaixo', embaixo);
    Object.assign(seta.style, { left: `${r.left + r.width / 2 - 12}px`, top: embaixo ? `${r.bottom + FOLGA + 6}px` : `${r.top - FOLGA - 34}px` });
  }

  return { elementos: [fundo, foco, seta], mostrar, FOLGA };
}
