/* As duas cascas de página: pública (início, entrar, cadastro) e do app (aluno logado). */
import { el, irPara } from '../util.js';
import { sessao } from '../estado.js';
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

export function layoutApp(conteudo, { ativo = 'trilha', lateral = null } = {}) {
  const sair = el('button', { className: 'menu-item', type: 'button', onclick: async () => {
    await sessao.sair();
    irPara('entrar');
  } }, icone('sair'), el('span', {}, 'Sair'));

  const som = el('button', { className: 'menu-item', type: 'button', 'aria-pressed': String(somLigado()) });
  const desenharSom = () => {
    const ligado = somLigado();
    som.setAttribute('aria-pressed', String(ligado));
    som.replaceChildren(icone(ligado ? 'som' : 'mudo'), el('span', {}, ligado ? 'Som ligado' : 'Som desligado'));
  };
  som.addEventListener('click', () => { alternarSom(); desenharSom(); });
  desenharSom();

  const menu = el('nav', { className: 'menu-lateral', 'aria-label': 'Menu principal' },
    marca(),
    el('a', { className: 'menu-item', href: '#trilha', 'aria-current': ativo === 'trilha' ? 'page' : null },
      icone('trilha'), el('span', {}, 'Aprender')),
    sessao.usuario?.papel === 'aluno' ? [
      el('a', { className: 'menu-item', href: '#arena', 'aria-current': ativo === 'arena' ? 'page' : null },
        icone('duelo'), el('span', {}, 'Arena')),
      el('a', { className: 'menu-item', href: '#extras', 'aria-current': ativo === 'extras' ? 'page' : null },
        icone('prancheta'), el('span', {}, 'Atividades')),
      el('a', { className: 'menu-item', href: '#ranking', 'aria-current': ativo === 'ranking' ? 'page' : null },
        icone('trofeu'), el('span', {}, 'Ranking')),
      el('a', { className: 'menu-item', href: '#evolucao', 'aria-current': ativo === 'evolucao' ? 'page' : null },
        icone('evolucao'), el('span', {}, 'Evolução')),
      el('a', { className: 'menu-item', href: '#loja', 'aria-current': ativo === 'loja' ? 'page' : null },
        icone('lojinha'), el('span', {}, 'Loja')),
      el('a', { className: 'menu-item', href: '#perfil', 'aria-current': ativo === 'perfil' ? 'page' : null },
        icone('pessoa'), el('span', {}, 'Perfil'))] : null,
    el('div', { className: 'rodape-menu' },
      el('span', { className: 'quem' }, sessao.usuario ? sessao.usuario.nome : ''), som, sair));

  return el('div', { className: 'app' }, menu,
    el('header', { className: 'topo-celular' }, marca()),
    el('div', { className: 'app-corpo' },
      el('main', { className: 'coluna-centro' }, conteudo),
      lateral ? el('aside', { className: 'coluna-direita', 'aria-label': 'Seu progresso' }, lateral) : null));
}
