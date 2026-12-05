/* Animação do ovo chocando: o ovo treme três vezes (cada vez mais forte), a luz escapa pelas rachaduras,
   vem um clarão, os cacos da casca voam e o CodeMon salta para fora com brilhos em volta.
   Tudo em pixel art e com passos (steps), sem movimento borrado. A espécie vem do servidor. */
import { el } from '../util.js';
import { criarOvo } from './ovo.js';

const semMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* cacos da casca: para onde voam (dx, dy em px) e quanto giram */
const CACOS = [[-120, -90, -200], [-80, -140, 160], [-20, -160, -90], [50, -150, 120], [110, -100, -160],
  [130, -20, 200], [-135, -10, -120], [-60, 40, 90], [70, 50, -70], [0, -120, 240]];

/* Monta a cena dentro de `palco` e devolve uma promessa que termina quando a criatura já nasceu.
   aoNascer é chamado no momento do clarão (para revelar o nome). */
export function animarEclosao(palco, { cor, especie, forma = 1, aoNascer, aoClarao } = {}) {
  const ovo = el('div', { className: 'eclosao-ovo' }, criarOvo(5, { animar: false, cor }));
  const luz = el('div', { className: 'eclosao-luz', 'aria-hidden': 'true' });
  const clarao = el('div', { className: 'eclosao-clarao', 'aria-hidden': 'true' });
  const cena = el('div', { className: 'eclosao', role: 'img', 'aria-label': 'O ovo está chocando' }, luz, ovo, clarao);
  palco.replaceChildren(cena);

  const nascer = () => {
    ovo.remove();
    const criatura = el('div', { className: 'eclosao-criatura' }, criarOvo(6, { cor, especie, forma }));
    const brilhos = el('div', { className: 'eclosao-brilhos', 'aria-hidden': 'true' }, ...Array.from({ length: 8 }, (_, i) => el('i', { style: `--i:${i}` })));
    const cacos = CACOS.map(([dx, dy, giro], i) => el('i', {
      className: `eclosao-caco caco-${i % 3}`, 'aria-hidden': 'true', style: `--dx:${dx}px;--dy:${dy}px;--giro:${giro}deg`
    }));
    cena.append(criatura, brilhos, ...cacos);
    cena.classList.add('nasceu');
    cena.setAttribute('aria-label', 'O CodeMon nasceu');
    aoNascer?.();
  };

  if (semMovimento()) { nascer(); return Promise.resolve(); }

  const passos = [
    [0, () => cena.classList.add('treme-1')],
    [700, () => { cena.classList.remove('treme-1'); }],
    [1000, () => cena.classList.add('treme-2', 'brilha')],
    [1700, () => cena.classList.remove('treme-2')],
    [1950, () => cena.classList.add('treme-3', 'brilha-forte')],
    [2750, () => { cena.classList.remove('treme-3'); cena.classList.add('estoura'); aoClarao?.(); }],
    [2900, nascer]
  ];
  return new Promise(fim => {
    passos.forEach(([ms, acao]) => setTimeout(() => { if (cena.isConnected) acao(); }, ms));
    setTimeout(fim, 3900);
  });
}
