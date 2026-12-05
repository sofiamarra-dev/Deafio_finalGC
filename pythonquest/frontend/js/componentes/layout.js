/* As duas cascas de página: pública (início, entrar, cadastro) e do app (aluno logado).

   A casca do app é a de um jogo: uma barra de HUD no topo (marca, navegação e o progresso do jogador)
   e o conteúdo ocupando a largura da tela. No celular, a navegação desce para uma barra embaixo. */
import { criarCenaLogin } from './cena-login.js';
import { el, irPara } from '../util.js';
import { sessao } from '../estado.js';
import { api } from '../api.js';
import { icone } from './icones.js';
import { alternarSom, somLigado } from './som.js';
import { atualizarStatusServidor } from './status-servidor.js';

function marca() {
  return el('a', { className: 'marca', href: '#inicio', 'aria-label': 'PythonQuest, página inicial' },
    el('img', { src: 'img/marca/logo-gc-256.png', alt: 'Geração Caldeira', width: 40, height: 40 }),
    el('span', { className: 'marca-nome' }, 'Python', el('b', {}, 'Quest')));
}

export function layoutPublico(conteudo, { acoesTopo = [] } = {}) {
  const status = el('span', { className: 'status', role: 'status', 'data-estado': 'verificando' }, 'Verificando servidor…');
  atualizarStatusServidor(status);
  return el('div', { className: 'publico' },
    el('header', { className: 'topo' }, marca(), el('div', { className: 'acoes-topo' }, status, acoesTopo)),
    el('main', {}, conteudo),
    el('footer', { className: 'rodape' },
      el('img', { src: 'img/marca/logo-gc-256.png', alt: '', width: 24, height: 24 }),
      el('span', {}, 'Projeto do Geração Caldeira'),
      el('span', { className: 'rodape-credito' }, 'Criaturas: ', el('a', { href: 'https://scarloxy.itch.io/mpwsp01', target: '_blank', rel: 'noopener' }, 'MyPixelWorld #01, de Scarloxy'))));
}

/* ---------- HUD do jogador: nível, XP, bytes e sequência (tudo calculado no servidor) ---------- */

/* Guarda o último resumo do jogador por alguns segundos, para trocar de página sem pedir de novo. */
let ultimoJogador = null, pedidoEm = 0;
const VALIDADE_MS = 20000;

/** As páginas que já receberam o jogador do servidor avisam aqui (assim o HUD não pede de novo). */
export function lembrarJogador(jogador) {
  if (!jogador) return;
  ultimoJogador = { ...ultimoJogador, ...jogador };
  pedidoEm = Date.now();
}

function hudJogador(jogador) {
  const { xp, nivel, xp_inicio_nivel: inicio, xp_proximo_nivel: proximo, sequencia } = jogador;
  const pct = Math.max(0, Math.min(100, Math.round(100 * (xp - inicio) / (proximo - inicio))));
  const dias = sequencia?.dias ?? 0;
  return [
    el('div', { className: 'hud-nivel', title: `Nível ${nivel} · ${xp} XP · faltam ${proximo - xp} XP para o nível ${nivel + 1}` },
      el('span', { className: 'hud-selo', 'aria-hidden': 'true' }, String(nivel)),
      el('div', { className: 'hud-xp' },
        el('span', { className: 'hud-xp-texto' }, el('b', {}, `Nível ${nivel}`), ` ${xp - inicio}/${proximo - inicio} XP`),
        el('span', { className: 'hud-xp-barra', role: 'progressbar', 'aria-label': `XP até o nível ${nivel + 1}`,
          'aria-valuemin': inicio, 'aria-valuemax': proximo, 'aria-valuenow': xp }, el('i', { style: `width:${pct}%` })))),
    el('span', { className: `hud-chip hud-fogo${sequencia?.estudou_hoje ? ' hud-fogo-aceso' : ''}`,
      title: dias === 1 ? '1 dia seguido de estudo' : `${dias} dias seguidos de estudo` },
      icone('fogo', { pixel: 2 }), el('span', {}, String(dias)), el('span', { className: 'visualmente-oculto' }, ' dias seguidos')),
    jogador.bytes === undefined ? null : el('a', { className: 'hud-chip hud-bytes', href: '#loja', title: 'Seus bytes. Gaste na loja.' },
      icone('moeda', { pixel: 2 }), el('span', {}, String(jogador.bytes)), el('span', { className: 'visualmente-oculto' }, ' bytes'))
  ];
}

function preencherHud(caixa, jogador) {
  if (jogador) caixa.replaceChildren(...hudJogador(jogador).filter(Boolean));
}

let hudNaTela = null;

/** Atualiza o HUD que está na tela (ex.: depois de uma compra na loja, os bytes mudam). */
export function atualizarHud(jogador) {
  lembrarJogador(jogador);
  if (hudNaTela?.isConnected) preencherHud(hudNaTela, ultimoJogador);
}

function montarHud(jogador) {
  const caixa = el('div', { className: 'hud-jogador', 'aria-label': 'Seu progresso' });
  hudNaTela = caixa;
  if (jogador) { lembrarJogador(jogador); preencherHud(caixa, ultimoJogador); return caixa; }
  if (ultimoJogador && Date.now() - pedidoEm < VALIDADE_MS) { preencherHud(caixa, ultimoJogador); return caixa; }
  // a página não trouxe o jogador: pede o resumo (o mesmo da trilha) e preenche quando chegar
  if (ultimoJogador) preencherHud(caixa, ultimoJogador);
  api.trilha().then(t => { lembrarJogador(t.jogador); preencherHud(caixa, ultimoJogador); }).catch(() => {});
  return caixa;
}

/* ---------- Casca do app ---------- */

const PAGINAS_DO_ALUNO = [
  ['arena', 'duelo', 'Arena'], ['extras', 'prancheta', 'Atividades'], ['ranking', 'ranking', 'Ranking'],
  ['evolucao', 'evolucao', 'Evolução'], ['loja', 'lojinha', 'Loja'], ['perfil', 'perfil', 'Perfil']
];

/* jogador: o resumo que a página já tem (nível, XP, sequência, bytes). Sem ele, o HUD busca sozinho.
   largo: a página usa a largura toda (a arena, por exemplo). largo: 'mundo' tira também as margens: o cenário vai de
   uma borda à outra da tela (a trilha). */
/* Fundo de noite (céu, lua e estrelas, como na tela de início) atrás das páginas do jogo.
   É criado uma vez só, direto no body: as páginas são refeitas toda hora e o céu não pode piscar junto.
   O CSS esconde o céu na trilha (que tem o seu cenário) e nas páginas públicas. */
function garantirCeuNoturno() {
  if (!document.querySelector('body > .cena-noite')) document.body.prepend(criarCenaLogin({ noite: true }));
}

export function layoutApp(conteudo, { ativo = 'trilha', lateral = null, jogador = null, largo = false } = {}) {
  const aluno = sessao.usuario?.papel === 'aluno';
  const sair = el('button', { className: 'hud-botao', type: 'button', 'aria-label': 'Sair', title: 'Sair', onclick: async () => {
    await sessao.sair();
    irPara('entrar');
  } }, icone('sair', { pixel: 2 }));

  const som = el('button', { className: 'hud-botao', type: 'button', 'aria-pressed': String(somLigado()) });
  const desenharSom = () => {
    const ligado = somLigado();
    som.setAttribute('aria-pressed', String(ligado));
    som.setAttribute('aria-label', ligado ? 'Som ligado' : 'Som desligado');
    som.title = ligado ? 'Som ligado (clique para desligar)' : 'Som desligado (clique para ligar)';
    som.replaceChildren(icone(ligado ? 'som' : 'mudo', { pixel: 2 }));
  };
  som.addEventListener('click', () => { alternarSom(); desenharSom(); });
  desenharSom();

  const item = (rota, ic, nome) => el('a', { className: 'menu-item', href: '#' + rota, 'aria-current': ativo === rota ? 'page' : null, title: nome },
    el('span', { className: 'menu-icone' }, icone(ic, { pixel: 3 })), el('span', {}, nome));
  const menu = el('nav', { className: 'menu-topo', 'aria-label': 'Menu principal' },
    item('trilha', 'trilha', 'Aprender'),
    aluno ? PAGINAS_DO_ALUNO.map(([rota, ic, nome]) => item(rota, ic, nome)) : null);

  const hud = el('header', { className: 'hud-topo' },
    marca(), menu,
    el('div', { className: 'hud-direita' },   // logo à esquerda, menu no meio da tela, contadores à direita
      aluno ? montarHud(jogador) : el('span', { className: 'hud-quem' }, sessao.usuario?.nome || ''),
      el('div', { className: 'hud-acoes' }, som, sair)));

  garantirCeuNoturno();
  return el('div', { className: `app${largo ? ' app-largo' : ''}${largo === 'mundo' ? ' app-mundo' : ''}` }, hud,
    el('div', { className: `app-corpo${lateral ? ' app-com-lateral' : ''}` },
      el('main', { className: 'coluna-centro' }, conteudo),
      lateral ? el('aside', { className: 'coluna-direita', 'aria-label': 'Painel da missão' }, lateral) : null));
}
