/* Imagem de uma conquista do professor: tamanho fixo e pixelada (combina com a pixel art). Sem imagem, o troféu padrão.
   A imagem vem do servidor, que conferiu o tipo pelo conteúdo do arquivo (nunca SVG). */
import { el } from '../util.js';
import { icone } from './icones.js';

export function imagemConquista(c, tamanho = 64) {
  if (!c.tem_imagem) {
    return el('span', { className: 'conquista-prof-imagem conquista-prof-padrao', style: `width:${tamanho}px;height:${tamanho}px`,
      'aria-hidden': 'true' }, icone('trofeu', { tamanho: Math.round(tamanho * 0.6) }));
  }
  return el('img', { className: 'conquista-prof-imagem', src: `/api/conquistas/${c.id}/imagem?v=${encodeURIComponent(c.versao_imagem || '')}`,
    width: tamanho, height: tamanho, alt: '', loading: 'lazy' });
}

/* Um cartão: imagem, nome e descrição. */
export function cartaoConquista(c, ...extra) {
  return el('div', { className: 'conquista-prof' }, imagemConquista(c),
    el('div', { className: 'conquista-prof-texto' }, el('strong', {}, c.nome), c.descricao ? el('p', {}, c.descricao) : null, ...extra));
}
