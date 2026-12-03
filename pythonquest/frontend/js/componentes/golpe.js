/* O golpe das batalhas (Arena e treinador), em quatro tempos:
   1. a criatura se encolhe para trás (preparo);
   2. avança na direção do rival e solta uma bola de energia na cor do seu tipo, com rastro;
   3. impacto: pausa curtinha, corte em X com onda de choque, o rival pisca e é empurrado, faíscas e o número de dano;
   4. no crítico, a arena dá um clarão e aparece "CRÍTICO!".
   As posições são medidas na tela, então o golpe acerta o rival em qualquer tamanho de arena.
   O efeito do golpe comprado na loja (estrelas, fogo, raio, binário) muda a cor, o rastro e o caminho da bola. */
import { animarAtaque } from './criaturas.js';
import { explosao, numeroFlutuante, pausaDeImpacto, poucoMovimento, tremerTela } from './sentir.js';
import { tocar } from './som.js';

const COR_DO_TIPO = {
  'Água': ['#3b9dff', '#bfe6ff'], 'Fogo': ['#ff6a2b', '#ffd08a'], 'Planta': ['#2fcf45', '#c8f7b0'],
  'Sombra': ['#a855f7', '#ead6ff'], 'Elétrico': ['#facc15', '#fff7c2']
};

/* Estilos da loja: cor própria (senão usa a do tipo), quantos rastros, se o caminho faz zigue-zague e o texto do rastro. */
const ESTILOS = {
  estrelas: { cor: ['#facc15', '#fff7c2'], rastros: 6 },
  fogo: { cor: ['#ff5a1f', '#ffd27a'], rastros: 7 },
  raio: { cor: ['#60a5fa', '#f0f9ff'], rastros: 5, zigue: true },
  binario: { cor: ['#22c55e', '#bbf7d0'], rastros: 8, texto: true }
};

const esperar = ms => new Promise(ok => setTimeout(ok, ms));

function centro(elemento, base) {
  const r = elemento.getBoundingClientRect();
  return [r.left + r.width / 2 - base.left, r.top + r.height * 0.55 - base.top];
}

function efeito(arena, classe, x, y, cor, luz, duracao) {
  const n = document.createElement('div');
  n.className = classe;
  n.setAttribute('aria-hidden', 'true');
  n.style.left = `${x}px`; n.style.top = `${y}px`;
  n.style.setProperty('--cor', cor); n.style.setProperty('--luz', luz);
  arena.append(n);
  setTimeout(() => n.remove(), duracao);
  return n;
}

/* O caminho da bola: reto, ou em zigue-zague no raio. */
function caminhoDoGolpe([x0, y0], [x1, y1], critico, zigue) {
  const fim = { translate: `${x1 - x0}px ${y1 - y0}px`, scale: critico ? '1.5' : '1.15' };
  if (!zigue) return [{ translate: '0 0', scale: '.6' }, fim];
  const dx = x1 - x0, dy = y1 - y0, comprimento = Math.hypot(dx, dy) || 1;
  const nx = -dy / comprimento * 26, ny = dx / comprimento * 26;   // de lado, perpendicular ao caminho
  const passos = [0.2, 0.4, 0.6, 0.8].map((t, i) => {
    const lado = i % 2 ? -1 : 1;
    return { translate: `${dx * t + nx * lado}px ${dy * t + ny * lado}px`, scale: '.9', offset: t };
  });
  return [{ translate: '0 0', scale: '.6' }, ...passos, fim];
}

/* Bola de energia com rastro, do atacante até o alvo. */
async function projetil(arena, inicio, fim, cor, luz, critico, estilo) {
  const [x0, y0] = inicio;
  const e = ESTILOS[estilo] || {};
  const duracao = critico ? 230 : 280;
  const caminho = caminhoDoGolpe(inicio, fim, critico, e.zigue);
  const classe = estilo && ESTILOS[estilo] ? ` golpe-estilo-${estilo}` : '';
  const total = e.rastros || 4;
  for (let i = total; i >= 1; i--) {   // rastro: cópias menores que saem um pouco depois
    const rastro = efeito(arena, 'golpe-rastro' + classe, x0, y0, cor, luz, duracao + i * 40 + 60);
    rastro.style.opacity = String(Math.max(0.15, 0.75 - i * (0.6 / total)));
    if (e.texto) rastro.textContent = Math.random() < 0.5 ? '0' : '1';
    rastro.animate(caminho, { duration: duracao, delay: i * 35, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
  }
  const bola = efeito(arena, `golpe-projetil${critico ? ' golpe-projetil-critico' : ''}${classe}`, x0, y0, cor, luz, duracao + 40);
  await bola.animate(caminho, { duration: duracao, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }).finished.catch(() => {});
}

export async function golpear({ arena, atacante, alvo, dano, critico = false, recebido = false }) {
  const estilo = atacante.golpe;   // efeito comprado na loja (ou nenhum)
  const [cor, luz] = ESTILOS[estilo]?.cor || COR_DO_TIPO[atacante.tipo] || ['#f3f3f3', '#ffffff'];
  const palcoAlvo = alvo.caixa.querySelector('.lutador-palco');
  const numero = () => numeroFlutuante(palcoAlvo, `-${dano}`, recebido ? 'dano-recebido' : critico ? 'critico' : '');
  const som = () => tocar(recebido ? 'dano' : critico ? 'critico' : 'golpe');

  if (poucoMovimento()) {   // quem pediu menos movimento vê só o resultado
    som(); numero();
    return;
  }

  const base = arena.getBoundingClientRect();
  const inicio = centro(atacante.corpo, base), fim = centro(alvo.corpo, base);
  const dx = fim[0] - inicio[0], dy = fim[1] - inicio[1];

  // 1 e 2: preparo e avanço (a criatura volta sozinha no fim da animação)
  animarAtaque(atacante.corpo.querySelector('svg'));
  const avanco = atacante.corpo.animate([
    { translate: '0 0', scale: '1 1' },
    { translate: `${-dx * 0.06}px ${-dy * 0.06 + 6}px`, scale: '1.2 .8', offset: 0.3 },
    { translate: `${dx * 0.32}px ${dy * 0.32}px`, scale: '.85 1.18', offset: 0.5 },
    { translate: `${dx * 0.32}px ${dy * 0.32}px`, scale: '1.05 .95', offset: 0.75 },
    { translate: '0 0', scale: '1 1' }
  ], { duration: 900, easing: 'cubic-bezier(.45,0,.25,1)' });
  await esperar(270);
  if (!arena.isConnected) return;   // o aluno saiu da tela no meio do golpe: não toca som nem desenha mais nada
  await projetil(arena, [inicio[0] + dx * 0.3, inicio[1] + dy * 0.3], fim, cor, luz, critico, estilo);

  // 3: impacto
  await pausaDeImpacto(arena, critico ? 150 : 80);
  if (!arena.isConnected) return;
  som();
  efeito(arena, 'golpe-impacto', fim[0], fim[1], cor, luz, 600);
  efeito(arena, 'golpe-onda', fim[0], fim[1], cor, luz, 500);
  if (critico) {
    efeito(arena, 'golpe-clarao', 0, 0, cor, luz, 400);
    // em cima do alvo, mas sem encostar na borda da arena
    const texto = efeito(arena, 'golpe-critico', Math.min(Math.max(fim[0], 110), base.width - 110), Math.max(fim[1] - 70, 56), cor, luz, 1100);
    texto.textContent = 'CRÍTICO!';
  }
  const lado = Math.sign(dx) || 1;
  alvo.corpo.animate([
    { translate: '0 0', scale: '1 1' },
    { translate: `${lado * (critico ? 34 : 22)}px ${-6}px`, scale: '.82 1.14', offset: 0.18 },
    { translate: `${lado * -8}px 0`, offset: 0.45 },
    { translate: `${lado * 4}px 0`, offset: 0.7 },
    { translate: '0 0', scale: '1 1' }
  ], { duration: 520, easing: 'ease-out' });
  const svg = alvo.corpo.querySelector('svg');
  svg?.classList.remove('pisca-golpe'); void svg?.getBoundingClientRect(); svg?.classList.add('pisca-golpe');
  setTimeout(() => svg?.classList.remove('pisca-golpe'), 500);
  explosao(alvo.corpo, { cores: [cor, luz, '#ffffff'], quantidade: critico ? 30 : 18 });
  numero();
  tremerTela(critico || recebido);
  await avanco.finished.catch(() => {});
}
