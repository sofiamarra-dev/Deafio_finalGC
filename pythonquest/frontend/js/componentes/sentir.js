/* "Peso" nas interações, no estilo dos jogos 2D: o que você toca amassa e volta esticando,
   solta poeirinha de pixel, e os golpes têm tremida de tela e uma pausa curtinha no impacto.
   Tudo some para quem pediu menos movimento no sistema (prefers-reduced-motion). */
const TOCAVEIS = '.botao, .no, .porta, .alternativa, .bloco, .menu-item, .botao-guia, .licao-pular, .opcao-batalha';
import { tocar } from './som.js';

const CORES_POEIRA = ['#f3f3f3', '#a9b0b7', '#3ddc4f'];

export const poucoMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Reinicia uma animação CSS que pode ser disparada várias vezes seguidas. */
export function animar(elemento, classe, duracaoMs = 500) {
  if (!elemento || poucoMovimento()) return;
  elemento.classList.remove(classe);
  void elemento.offsetWidth;
  elemento.classList.add(classe);
  clearTimeout(elemento[`_t_${classe}`]);
  elemento[`_t_${classe}`] = setTimeout(() => elemento.classList.remove(classe), duracaoMs);
}

/* Quadradinhos que saem de um ponto e caem com gravidade. */
export function poeira(x, y, { quantidade = 6, cores = CORES_POEIRA, forca = 1, tamanho = 4 } = {}) {
  if (poucoMovimento()) return;
  const camada = document.createElement('div');
  camada.className = 'poeira';
  camada.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < quantidade; i++) {
    const p = document.createElement('i');
    const angulo = Math.PI + Math.random() * Math.PI; // para cima e para os lados
    const velocidade = (18 + Math.random() * 30) * forca;
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.width = p.style.height = (tamanho + Math.round(Math.random() * 2)) + 'px';
    p.style.background = cores[i % cores.length];
    p.style.setProperty('--dx', Math.cos(angulo) * velocidade * 1.6 + 'px');
    p.style.setProperty('--dy', Math.sin(angulo) * velocidade + 'px');
    p.style.animationDuration = 380 + Math.random() * 260 + 'ms';
    camada.append(p);
  }
  document.body.append(camada);
  setTimeout(() => camada.remove(), 800);
}

/* Explosão a partir do centro de um elemento. */
export function explosao(elemento, opcoes = {}) {
  const r = elemento.getBoundingClientRect();
  poeira(r.left + r.width / 2, r.top + r.height / 2, { quantidade: 18, forca: 2.4, tamanho: 5, ...opcoes });
}

/* A tela inteira dá uma tremidinha (erro, golpe forte, porta abrindo). */
export function tremerTela(forte = false) {
  animar(document.getElementById('conteudo'), forte ? 'tela-treme-forte' : 'tela-treme', forte ? 420 : 260);
}

/* Pausa no impacto: congela as animações de um elemento por um instante, como nos jogos de luta. */
export function pausaDeImpacto(elemento, ms = 90) {
  if (!elemento || poucoMovimento()) return Promise.resolve();
  elemento.classList.add('congelado');
  return new Promise(ok => setTimeout(() => { elemento.classList.remove('congelado'); ok(); }, ms));
}

/* Número que salta e sobe (dano, XP). */
export function numeroFlutuante(alvo, texto, classe = '') {
  const n = document.createElement('span');
  n.className = `numero-flutuante ${classe}`;
  n.textContent = texto;
  n.setAttribute('aria-hidden', 'true');
  alvo.append(n);
  setTimeout(() => n.remove(), 1100);
}

/* Liga uma vez só: qualquer coisa tocável amassa ao apertar e estica ao soltar, com poeirinha. */
let ligado = false;
export function ligarSensacoes() {
  if (ligado) return;
  ligado = true;
  document.addEventListener('pointerdown', evento => {
    const alvo = evento.target.closest(TOCAVEIS);
    if (!alvo || alvo.disabled || poucoMovimento()) return;
    alvo.classList.remove('soltou');
    alvo.classList.add('apertou');
  });
  const soltar = evento => {
    document.querySelectorAll('.apertou').forEach(alvo => {
      alvo.classList.remove('apertou');
      if (evento.type === 'pointercancel') return;
      animar(alvo, 'soltou', 420);
      tocar('clique');
      const r = alvo.getBoundingClientRect();
      poeira(evento.clientX || r.left + r.width / 2, r.bottom - 2, { quantidade: 5 });
    });
  };
  document.addEventListener('pointerup', soltar);
  document.addEventListener('pointercancel', soltar);
}
