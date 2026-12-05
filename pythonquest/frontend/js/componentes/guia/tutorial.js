/* Tutorial com o Richard: ele recebe o jogador e apresenta o mundo, tela por tela.

   - Aparece sozinho para quem nunca viu; depois de concluído ou pulado, não aparece mais sozinho.
   - O progresso fica salvo neste navegador (etapa atual). Se o jogador sair no meio (trocar de página, Esc),
     da próxima vez que abrir a trilha o Richard continua de onde parou.
   - Dá para recomeçar no perfil (Ajustes) ou no painel da missão ("Rever o tutorial").

   Cada etapa: rota (a página), alvo (seletor do elemento explicado; sem alvo, o Richard fala no meio da tela),
   pose (aceno, fala, aponta, pensa, surpresa, comemora), titulo e texto (curto, no jeito dele).
   Os componentes: guia/personagem.js (Richard e animações), guia/dialogo.js (caixa de fala), guia/destaque.js. */
import { el, irPara } from '../../util.js';
import { tocar } from '../som.js';
import { criarPersonagem } from './personagem.js';
import { criarDialogo } from './dialogo.js';
import { criarDestaque } from './destaque.js';

const CHAVE = 'pq-guia';
const CHAVE_ANTIGA = 'pq-tour-visto';   // o tour antigo: quem já viu conta como concluído

const temCriatura = () => !!document.querySelector('.missao-criatura svg.criatura');
const aba = id => () => document.querySelector(`.livro-aba[data-aba="${id}"]`)?.click();

export const ETAPAS = [
  { rota: 'trilha', alvo: null, pose: 'aceno', texto: 'Ei, aventureiro! Bem-vindo ao PythonQuest! Eu sou o Richard, o lojista daqui.' },
  { rota: 'trilha', alvo: null, pose: 'fala', texto: 'Vou te mostrar como funciona esse mundo. Preparado?' },
  { rota: 'trilha', alvo: '.menu-topo', pose: 'aponta', titulo: 'Menu principal',
    texto: 'Aqui em cima ficam as áreas do jogo: a trilha, a Arena, o ranking, a sua evolução, a minha lojinha e o seu perfil.' },
  { rota: 'trilha', alvo: '.no-atual, .no-liberado', pose: 'aponta', titulo: 'Desafios',
    texto: 'Está vendo essas bolinhas? Cada uma é um desafio de programação. Clique na que está brilhando para resolver.' },
  { rota: 'trilha', alvo: '.faixa-ativa .botao-guia, .botao-guia', pose: 'pensa', titulo: 'O guia da sala',
    texto: 'Travou? Abra o guia da sala. Tem explicação e exemplo de tudo, sem pressa.' },
  { rota: 'trilha', alvo: '.missao-criatura', pose: 'surpresa', titulo: 'Ovos',
    texto: () => (temCriatura()
      ? 'Olha a sua criatura! Ela nasceu do seu ovo. Cuida bem dela, que ela luta do seu lado!'
      : 'Olha só, o seu ovo! Ele choca quando você termina a primeira sala. O que nasce? Surpresa! Pode ser qualquer CodeMon.') },
  { rota: 'trilha', alvo: '.no-batalha, .no-final:not(.no-concluido), .no-final', pose: 'surpresa', titulo: 'O treinador',
    texto: 'No fim de cada sala tem um treinador esperando! Vença a batalha de digitação para abrir a próxima arena.' },
  { rota: 'trilha', alvo: '.hud-nivel', pose: 'aponta', titulo: 'Nível e XP',
    texto: 'Cada desafio novo que você acerta dá XP. Juntou XP, sobe de nível. Simples assim!' },
  { rota: 'perfil', antes: aba('resumo'), alvo: '.livro-esquerda', pose: 'fala', titulo: 'Seu perfil',
    texto: 'Esse é o seu perfil: o seu nível, o XP que falta para o próximo e como a sua criatura está evoluindo.' },
  { rota: 'perfil', antes: aba('codedex'), alvo: '.livro-direita', pose: 'aponta', titulo: 'CodeMons',
    texto: 'Aqui na CodeDex ficam os CodeMons. Cada criatura que você descobre entra na coleção. Será que você pega todas?' },
  { rota: 'perfil', antes: aba('conquistas'), alvo: '.livro-direita', pose: 'comemora', titulo: 'Conquistas',
    texto: 'E aqui ficam as conquistas! Cumpra os desafios do jogo para desbloquear cada uma e mostrar no seu perfil.' },
  { rota: 'ranking', alvo: '.ranking-painel', pose: 'aponta', titulo: 'Ranking',
    texto: 'No ranking você vê quem mais estudou. Dá para olhar o geral, só a semana ou só a sua turma.' },
  { rota: 'evolucao', alvo: '.evo-ficha, .pagina-evolucao .cartao', pose: 'pensa', titulo: 'Seu progresso',
    texto: 'Em Minha evolução você acompanha seus acertos, seus dias de estudo e onde ainda precisa melhorar.' },
  { rota: 'loja', alvo: '.loja-saldo', pose: 'comemora', titulo: 'A minha lojinha',
    texto: 'E essa é a minha lojinha! Os bytes que você ganha viram elixires, escudos e enfeites. Preço justo, palavra de Richard!' },
  { rota: 'trilha', alvo: null, pose: 'comemora', texto: 'Mandou bem! Agora é com você. Cada desafio te deixa mais perto de evoluir. Bora?' }
];

const RETOMADA = { alvo: null, pose: 'aceno', texto: 'E aí, voltou! Bora continuar de onde a gente parou?' };

/* ---------- progresso salvo ---------- */

export function estadoTutorial() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (salvo && typeof salvo.passo === 'number') return salvo;
    if (localStorage.getItem(CHAVE_ANTIGA) === 'sim') return { estado: 'concluido', passo: ETAPAS.length };
  } catch { /* sem armazenamento: trata como novo */ }
  return { estado: 'novo', passo: 0 };
}
function salvar(estado, passo) {
  try { localStorage.setItem(CHAVE, JSON.stringify({ estado, passo })); } catch { /* sem armazenamento */ }
}

/* ---------- ajudantes ---------- */

const rotaAtual = () => location.hash.replace(/^#\/?/, '').split('/')[0];
const achar = seletor => seletor.split(',').map(s => document.querySelector(s.trim())).find(Boolean);
const esperar = ms => new Promise(ok => setTimeout(ok, ms));
async function esperarElemento(seletor, ms = 6000) {
  for (let t = 0; t < ms; t += 100) {
    const alvo = achar(seletor);
    if (alvo && alvo.getBoundingClientRect().width) return alvo;
    await esperar(100);
  }
  return null;
}

/* ---------- o tutorial na tela ---------- */

let ativo = null;   // o tutorial que está na tela (só um por vez)

function abrir(inicio, { retomando = false } = {}) {
  if (ativo) return;
  const etapas = retomando && inicio > 0 ? [RETOMADA, ...ETAPAS.slice(inicio)] : ETAPAS.slice(inicio);
  const deslocamento = retomando && inicio > 0 ? inicio - 1 : inicio;   // número real da etapa (para salvar)
  let i = 0, fechado = false, esperandoRota = null, alvoAtual = null, aoContinuar = null;

  const richard = criarPersonagem({ pixel: 4 });
  richard.elemento.classList.add('guia-solto');
  const destaque = criarDestaque();
  const dialogo = criarDialogo({ nome: 'Richard', aoContinuar: () => aoContinuar?.(), aoPular: pular });
  const camada = el('div', { className: 'guia-camada' }, ...destaque.elementos, richard.elemento, dialogo.elemento);
  // clicar no Richard durante o tutorial também avança
  richard.elemento.addEventListener('click', () => aoContinuar?.());

  const etapaReal = () => Math.max(0, deslocamento + i);

  function fechar() {
    if (fechado) return;
    fechado = true;
    richard.destruir(); dialogo.destruir(); camada.remove();
    window.removeEventListener('resize', reposicionar);
    window.removeEventListener('scroll', reposicionar, true);
    window.removeEventListener('hashchange', aoTrocarPagina);
    document.removeEventListener('keydown', teclas);
    ativo = null;
  }
  function pausar() { salvar('andamento', etapaReal()); fechar(); }
  function pular() { tocar('clique'); salvar('pulado', etapaReal()); fechar(); }
  function teclas(e) { if (e.key === 'Escape') pausar(); }
  // o jogador foi para outra página por conta própria: o tutorial pausa e continua depois
  function aoTrocarPagina() {
    const r = rotaAtual();
    if (esperandoRota && r === esperandoRota) return;
    if (etapas[i]?.rota && r !== etapas[i].rota) pausar();
  }

  /* onde ficam o Richard e a caixa de fala: ao lado do alvo, sem cobrir o alvo e sem sair da tela */
  function lugares(alvo) {
    const L = window.innerWidth, A = window.innerHeight;
    const RL = richard.largura, RA = richard.altura, folga = destaque.FOLGA, gap = folga + 18;
    const bl = Math.min(430, L - 32), ba = dialogo.elemento.offsetHeight || 210;
    const dentroX = x => Math.min(Math.max(8, x), L - RL - 8);
    const dentroY = y => Math.min(Math.max(8, y), A - RA - 8);
    if (!alvo) {   // sem alvo: no meio da tela, com a fala em cima
      const rx = dentroX(L / 2 - RL / 2), ry = dentroY(A / 2 - RA / 2 + ba / 2 + 20);
      return { rx, ry, lado: 'esq', bx: Math.min(Math.max(16, rx + RL / 2 - bl / 2), L - bl - 16), by: ry - ba - 22, bl, emCima: true };
    }
    const r = alvo.getBoundingClientRect();
    let rx, lado;
    if (r.right + gap + RL <= L - 8) { rx = r.right + gap; lado = 'esq'; }
    else if (r.left - gap - RL >= 8) { rx = r.left - gap - RL; lado = 'dir'; }
    else { rx = dentroX(r.left + r.width / 2 - RL / 2); lado = 'esq'; }
    const doLado = rx >= r.right || rx + RL <= r.left;
    const ry = doLado ? dentroY(Math.max(r.top + r.height / 2 - RA / 2, 16 + ba + 22)) : dentroY(r.bottom + gap);
    const cx = rx + RL / 2;
    let bx = Math.min(Math.max(16, cx - bl / 2), L - bl - 16), by = ry - ba - 22, emCima = true;
    const tapa = (x, y) => x < r.right + folga && x + bl > r.left - folga && y < r.bottom + folga && y + ba > r.top - folga;
    if (by < 8 || tapa(bx, by)) {   // em cima ele taparia o alvo: a fala vai para o lado do Richard, longe do alvo
      emCima = false;
      by = Math.min(Math.max(8, ry), A - ba - 8);
      // primeiro tenta o lado longe do alvo; o outro lado só serve se não tapar o alvo
      const cabe = x => Math.min(Math.max(8, x), L - bl - 8);
      const longe = cabe(lado === 'esq' ? rx + RL + 14 : rx - bl - 14);
      const perto = cabe(lado === 'esq' ? rx - bl - 14 : rx + RL + 14);
      bx = !tapa(longe, by) || tapa(perto, by) ? longe : perto;
    }
    return { rx, ry, lado, bx, by, bl, emCima, r };
  }

  function colocarDialogo(p) {
    Object.assign(dialogo.elemento.style, { left: `${Math.round(p.bx)}px`, top: `${Math.round(p.by)}px`, width: `${p.bl}px` });
    dialogo.elemento.classList.toggle('guia-dialogo-lado', !p.emCima);
    const cx = p.rx + richard.largura / 2;
    dialogo.elemento.style.setProperty('--rabinho', `${Math.round(Math.min(Math.max(22, cx - p.bx - 14), p.bl - 46))}px`);
  }

  /* página rolou ou mudou de tamanho: tudo acompanha na hora, sem andar */
  function reposicionar() {
    if (fechado) return;
    const p = lugares(alvoAtual);
    destaque.mostrar(p.r || null);
    richard.moverPara(p.rx, p.ry, { andar: false });
    colocarDialogo(p);
  }

  async function mostrar(primeira) {
    const etapa = etapas[i];
    // outra página: o Richard leva o jogador até lá
    if (etapa.rota && rotaAtual() !== etapa.rota) {
      esperandoRota = etapa.rota;
      dialogo.elemento.classList.add('escondido');
      irPara(etapa.rota);
      await esperarElemento('.app', 6000);
      await esperar(350);
      esperandoRota = null;
      if (fechado) return;
    }
    etapa.antes?.();
    alvoAtual = etapa.alvo ? await esperarElemento(etapa.alvo) : null;
    if (fechado) return;
    if (etapa.alvo && !alvoAtual) { return avancar(); }   // o elemento não existe para este jogador: pula a etapa
    if (alvoAtual) { alvoAtual.scrollIntoView({ block: 'center', behavior: 'instant' }); await esperar(120); }
    dialogo.elemento.classList.remove('escondido');
    const texto = typeof etapa.texto === 'function' ? etapa.texto() : etapa.texto;
    // a fala começa a ser escrita escondida só para medir a altura da caixa antes de posicionar
    const escrita = dialogo.escrever(etapa.titulo, texto, { passo: `${etapaReal() + 1} de ${ETAPAS.length}`, ultimo: i === etapas.length - 1 });
    const p = lugares(alvoAtual);
    destaque.mostrar(p.r || null);
    colocarDialogo(p);
    if (primeira) await richard.entrar(p.rx, p.ry);
    else await richard.moverPara(p.rx, p.ry);
    if (fechado) return;
    richard.pose(etapa.pose, p.lado);
    richard.falar(true);
    await escrita;
    richard.falar(false);
    dialogo.focar();
  }

  async function avancar() {
    i++;
    if (i >= etapas.length) { salvar('concluido', ETAPAS.length); fechar(); return; }
    salvar('andamento', etapaReal());
    await mostrar(false);
  }

  aoContinuar = () => {
    if (fechado) return;
    if (dialogo.digitando) { dialogo.terminar(); return; }   // ainda falando: mostra a frase inteira
    tocar('clique');
    richard.pulinho();   // fim da etapa: um pulinho de alegria
    avancar();
  };

  window.addEventListener('resize', reposicionar);
  window.addEventListener('scroll', reposicionar, true);
  window.addEventListener('hashchange', aoTrocarPagina);
  document.addEventListener('keydown', teclas);
  document.body.append(camada);
  ativo = { fechar };
  salvar('andamento', etapaReal());
  mostrar(true);
}

/* ---------- o que as páginas usam ---------- */

/* Chamado quando a trilha abre: começa para quem é novo, continua para quem parou no meio. */
export function tutorialAutomatico() {
  if (ativo) return;
  const { estado, passo } = estadoTutorial();
  if (estado === 'novo') abrir(0);
  else if (estado === 'andamento') abrir(Math.min(passo, ETAPAS.length - 1), { retomando: true });
}

/* Recomeçar do zero (perfil, painel da missão). */
export function recomecarTutorial() {
  ativo?.fechar();
  salvar('andamento', 0);
  if (rotaAtual() === 'trilha') abrir(0);
  else irPara('trilha');   // a trilha abre e chama tutorialAutomatico
}

/* Continuar de onde parou (perfil). */
export function continuarTutorial() {
  if (ativo) return;
  if (rotaAtual() === 'trilha') tutorialAutomatico();
  else irPara('trilha');
}

export function tutorialAtivo() { return !!ativo; }
