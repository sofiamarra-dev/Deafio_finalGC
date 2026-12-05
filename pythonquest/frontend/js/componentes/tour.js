/* Ponte para o tutorial com o Richard (componentes/guia/tutorial.js), para quem já importava daqui. */
import { tutorialAutomatico, recomecarTutorial } from './guia/tutorial.js';

/* Na trilha: começa para quem é novo ou continua de onde parou; com forcar, recomeça do zero. */
export function tourDaTrilha({ forcar = false } = {}) {
  if (forcar) recomecarTutorial();
  else tutorialAutomatico();
}
