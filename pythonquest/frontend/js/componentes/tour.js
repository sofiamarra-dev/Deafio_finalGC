/* Tour de boas-vindas: na primeira visita à trilha, um balão aponta cada parte do jogo.
   Fica guardado neste navegador que o aluno já viu; dá para pular a qualquer hora (Esc também fecha). */
import { el } from '../util.js';
import { paginaAtual } from '../ciclo.js';
import { tocar } from './som.js';

const CHAVE = 'pq-tour-visto';
/* "a, b" = tenta a primeiro, depois b (ordem de preferência, não ordem na página). */
const achar = alvo => alvo.split(',').map(s => document.querySelector(s.trim())).find(Boolean);

export function tourJaVisto() {
  try { return localStorage.getItem(CHAVE) === 'sim'; } catch { return true; }
}
function marcarVisto() {
  try { localStorage.setItem(CHAVE, 'sim'); } catch { /* sem armazenamento: aparece de novo na próxima visita */ }
}

/* passos: [{ alvo: seletor CSS, titulo, texto }]. Passos cujo alvo não está na tela são pulados. */
export function iniciarTour(passos) {
  const visiveis = passos.filter(p => achar(p.alvo));
  if (!visiveis.length) return;
  let i = 0;
  const foco = el('div', { className: 'tour-foco', 'aria-hidden': 'true' });
  const titulo = el('h2', { className: 'tour-titulo', id: 'tour-titulo' });
  const texto = el('p', { className: 'tour-texto' });
  const contador = el('span', { className: 'tour-contador' });
  const proximo = el('button', { type: 'button', className: 'botao pequeno' });
  const pular = el('button', { type: 'button', className: 'botao pequeno secundario' }, 'Pular tour');
  const balao = el('div', { className: 'tour-balao', role: 'dialog', 'aria-labelledby': 'tour-titulo', 'aria-modal': 'false' },
    titulo, texto, el('div', { className: 'tour-acoes' }, contador, el('div', {}, pular, proximo)));
  const camada = el('div', { className: 'tour' }, foco, balao);

  function fechar() {
    marcarVisto();
    camada.remove();
    document.removeEventListener('keydown', teclas);
    window.removeEventListener('resize', posicionar);
  }
  function teclas(e) { if (e.key === 'Escape') fechar(); }

  function posicionar() {
    const alvo = achar(visiveis[i].alvo);
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    const folga = 8;
    Object.assign(foco.style, { left: `${r.left - folga}px`, top: `${r.top - folga}px`, width: `${r.width + folga * 2}px`, height: `${r.height + folga * 2}px` });
    const largura = 320, alturaBalao = balao.offsetHeight || 170;
    // à direita do alvo se couber; senão à esquerda; senão embaixo
    let x = r.right + 20, y = r.top;
    if (x + largura > window.innerWidth - 16) x = r.left - largura - 20;
    if (x < 16) { x = Math.min(Math.max(16, r.left), window.innerWidth - largura - 16); y = r.bottom + 20; }
    y = Math.min(Math.max(16, y), window.innerHeight - alturaBalao - 16);
    Object.assign(balao.style, { left: `${x}px`, top: `${y}px`, width: `${largura}px` });
  }

  function mostrar() {
    const passo = visiveis[i];
    achar(passo.alvo).scrollIntoView({ block: 'center', behavior: 'instant' });
    titulo.textContent = passo.titulo;
    texto.textContent = passo.texto;
    contador.textContent = `${i + 1} de ${visiveis.length}`;
    proximo.textContent = i === visiveis.length - 1 ? 'Bora jogar!' : 'Próximo';
    balao.classList.remove('tour-entra');
    void balao.offsetWidth;
    balao.classList.add('tour-entra');
    requestAnimationFrame(posicionar);
    proximo.focus({ preventScroll: true });
  }

  proximo.addEventListener('click', () => {
    tocar('clique');
    if (i === visiveis.length - 1) return fechar();
    i++;
    mostrar();
  });
  pular.addEventListener('click', fechar);
  document.addEventListener('keydown', teclas);
  window.addEventListener('resize', posicionar);
  paginaAtual().aoSair(() => { if (camada.isConnected) fechar(); });  // trocou de página no meio do tour
  document.body.append(camada);
  mostrar();
}

/* O roteiro da trilha. */
export function tourDaTrilha() {
  if (tourJaVisto()) return;
  iniciarTour([
    { alvo: '.no-atual, .faixa-ativa ~ * .no-liberado, .no-liberado', titulo: 'Sua trilha', texto: 'Cada bolinha é um desafio. Comece pelo que está brilhando: os fáceis vêm primeiro e liberam os próximos.' },
    { alvo: '.faixa-ativa .botao-guia, .botao-guia', titulo: 'O guia da sala', texto: 'Travou? O guia explica o conteúdo da sala com exemplos, antes ou durante os desafios.' },
    { alvo: '.mapa-mundo', titulo: 'Mapa do mundo', texto: 'Aqui estão todas as salas. Clique numa para ir até ela; a estrela marca onde você está.' },
    { alvo: '.missao-criatura', titulo: 'Seu ovo', texto: 'Ele choca quando você termina a primeira sala. A criatura que nasce depende do seu jeito de estudar. Qual será?' },
    { alvo: '.no-batalha, .no-final:not(.no-concluido)', titulo: 'O desafio final', texto: 'No fim de cada sala tem um treinador. Vença a batalha para abrir a porta da próxima arena.' },
    { alvo: 'a.menu-item[href="#loja"]', titulo: 'Lojinha', texto: 'Cada exercício novo que você acerta dá bytes. Use na lojinha para evoluir sua criatura.' },
    { alvo: 'a.menu-item[href="#arena"]', titulo: 'Arena', texto: 'Desafie colegas da turma em duelos ao vivo: quem acerta primeiro dá golpe crítico.' },
    { alvo: '.hud-nivel', titulo: 'Seu nível', texto: 'Seu nível e o XP que falta para o próximo. Ao lado ficam os dias seguidos de estudo e os seus bytes.' },
    { alvo: '.hud-acoes button[aria-pressed]', titulo: 'Som', texto: 'Os efeitos sonoros ligam e desligam aqui.' }
  ]);
}
