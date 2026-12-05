/* A trilha: módulos em sequência, cada um com seus exercícios como nós clicáveis em zigue-zague.
   Tudo o que aparece aqui (estados, progresso, ovo) vem de /api/trilha, calculado no servidor. */
import { sessao } from '../estado.js';
import { paginaAtual } from '../ciclo.js';
import { el, irPara, textoRico, NOME_DIFICULDADE, NOME_TIPO, plural } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { icone } from '../componentes/icones.js';
import { criarOvo } from '../componentes/ovo.js';
import { desenharPorta } from '../componentes/porta.js';
import { abrirModal } from '../componentes/modal.js';
import { colocarAvatar } from '../componentes/avatar-trilha.js';
import { vestirSala } from '../componentes/cenario.js';
import { tocar } from '../componentes/som.js';
import { tourDaTrilha } from '../componentes/tour.js';
import { animar, explosao, poeira, poucoMovimento, tremerTela } from '../componentes/sentir.js';

// forma do caminho: uma onda suave (seno em 12 passos), sem bicos
const DESLOCAMENTO = Array.from({ length: 12 }, (_, i) => Math.round(Math.sin(i * Math.PI / 6) * 150) / 100);

function iconeDoNo(exercicio) {
  if (exercicio.estado === 'concluido') return icone('certo', { tamanho: 30 });
  if (exercicio.estado === 'bloqueado') return icone('cadeado', { tamanho: 26 });
  if (exercicio.estado === 'batalha') return icone('espadas', { tamanho: 30 });
  if (exercicio.desafio_final) return icone('trofeu', { tamanho: 30 });
  if (exercicio.tipo === 'conceito') return icone('livro', { tamanho: 30 });
  return icone('estrela', { tamanho: 30 });
}

/* A sala corta o que passa da borda (overflow: hidden, por causa da pintura). Se o balão não cabe embaixo do nó
   (o último nó da sala, como a batalha), ele abre para cima. */
function posicionarBalao(balao) {
  balao.classList.remove('balao-acima');
  if (balao.hidden) return;
  const sala = balao.closest('.sala');
  if (!sala) return;
  const limite = sala.getBoundingClientRect().bottom - 8;
  if (balao.getBoundingClientRect().bottom > limite) balao.classList.add('balao-acima');
}

function fecharBaloes(exceto) {
  document.querySelectorAll('.balao-no').forEach(b => {
    if (b !== exceto) { b.hidden = true; b.parentElement.classList.remove('passo-aberto'); }
  });
  document.querySelectorAll('.no[aria-expanded="true"]').forEach(n => {
    if (!exceto || n.nextElementSibling !== exceto) n.setAttribute('aria-expanded', 'false');
  });
}

function criarNo(exercicio, indice, { atual, posicao, total, modulo }) {
  const rotuloEstado = { concluido: 'concluído', liberado: 'liberado', bloqueado: 'bloqueado', batalha: 'batalha contra o treinador' }[exercicio.estado];
  const balao = el('div', { className: 'balao-no', hidden: true, role: 'dialog', 'aria-label': exercicio.titulo });
  const no = el('button', {
    type: 'button',
    className: `no no-${exercicio.estado === 'batalha' ? 'liberado no-batalha' : exercicio.estado}${atual ? ' no-atual' : ''}${exercicio.desafio_final ? ' no-final' : ''}`,
    'aria-label': `${exercicio.titulo}, ${NOME_DIFICULDADE[exercicio.dificuldade]}, ${rotuloEstado}`,
    'aria-expanded': 'false'
  }, iconeDoNo(exercicio));

  if (exercicio.estado === 'bloqueado') {
    balao.append(el('p', { className: 'balao-titulo' }, exercicio.titulo),
      el('p', { className: 'balao-texto' }, 'Conclua os exercícios anteriores para desbloquear.'));
  } else if (exercicio.estado === 'batalha') {
    balao.append(
      el('p', { className: 'balao-titulo' }, 'Batalha contra o treinador'),
      el('p', { className: 'balao-texto' }, `Desafio final da ${modulo.arena}: vença o treinador numa corrida de digitação. Vencer abre a porta.`),
      el('a', { className: 'botao largo', href: '#batalha/' + encodeURIComponent(modulo.id) }, 'Batalhar'));
  } else if (exercicio.desafio_final) {
    balao.append(
      el('p', { className: 'balao-titulo' }, 'Treinador vencido!'),
      el('p', { className: 'balao-texto' }, `Você venceu o desafio final da ${modulo.arena}. Pode lutar de novo para treinar.`),
      el('a', { className: 'botao largo', href: '#batalha/' + encodeURIComponent(modulo.id) }, 'Revanche'),
      el('a', { className: 'link-balao', href: '#exercicio/' + encodeURIComponent(exercicio.id) }, `Praticar: ${exercicio.titulo}`));
  } else {
    balao.append(
      el('p', { className: 'balao-titulo' }, exercicio.titulo),
      el('p', { className: 'balao-texto' },
        `${NOME_TIPO[exercicio.tipo]} · ${NOME_DIFICULDADE[exercicio.dificuldade]} · ${posicao} de ${total}`),
      el('a', { className: 'botao largo', href: '#exercicio/' + encodeURIComponent(exercicio.id) },
        exercicio.estado === 'concluido' ? 'Praticar de novo' : 'Começar'));
  }

  no.addEventListener('click', evento => {
    evento.stopPropagation();
    const abrir = balao.hidden;
    fecharBaloes(balao);
    balao.hidden = !abrir;
    posicionarBalao(balao);
    no.parentElement.classList.toggle('passo-aberto', abrir); // o balão fica por cima dos próximos nós
    no.setAttribute('aria-expanded', String(abrir));
    if (exercicio.estado === 'bloqueado') { animar(no, 'tremer', 450); tremerTela(); tocar('bloqueado'); }
    if (abrir) (balao.querySelector('a') || no).focus({ preventScroll: true });
  });

  const desloc = DESLOCAMENTO[indice % DESLOCAMENTO.length];
  no.dataset.parada = exercicio.id; // ponto onde o ovo pode parar
  return el('li', { className: `passo${atual ? ' passo-com-ovo' : ''}`, style: `--desloc:${desloc}` }, no, balao);
}

/* A porta no fim de cada sala. Ela abre quando o módulo é concluído (estado vindo do servidor). */
function criarPorta(modulo, seguinte) {
  const aberta = modulo.estado === 'concluido';
  const balao = el('div', { className: 'balao-no', hidden: true, role: 'dialog', 'aria-label': 'Porta' });
  balao.append(
    el('p', { className: 'balao-titulo' }, aberta ? `Porta para: ${seguinte.titulo}` : 'Porta trancada'),
    el('p', { className: 'balao-texto' }, aberta
      ? (seguinte.estado === 'em_producao' ? 'A próxima sala ainda está em produção.' : 'Seu ovo já pode seguir para a próxima sala.')
      : `Conclua os exercícios Fácil e Intermediário e vença o treinador da ${modulo.arena} para abrir.`));
  const porta = el('button', {
    type: 'button', className: `porta ${aberta ? 'porta-aberta' : 'porta-trancada'}`,
    'aria-label': aberta ? `Porta aberta para ${seguinte.titulo}` : 'Porta trancada', 'aria-expanded': 'false'
  }, desenharPorta(aberta), aberta ? null : el('span', { className: 'porta-cadeado' }, icone('cadeado', { tamanho: 22 })));
  porta.dataset.parada = 'porta-' + modulo.id;
  porta.addEventListener('click', evento => {
    evento.stopPropagation();
    const abrir = balao.hidden;
    fecharBaloes(balao);
    balao.hidden = !abrir;
    posicionarBalao(balao);
    porta.parentElement.classList.toggle('passo-aberto', abrir);
    porta.setAttribute('aria-expanded', String(abrir));
    const r = porta.getBoundingClientRect();
    if (aberta) {
      animar(porta, 'porta-pulsa', 600);
      poeira(r.left + r.width / 2, r.top + r.height * 0.75, { quantidade: 10, cores: ['#3ddc4f', '#b9f6c0', '#f2b443'], forca: 1.6 });
    } else {
      animar(porta, 'tremer', 450);
      animar(porta, 'porta-chacoalha', 450);
      tocar('bloqueado');
      poeira(r.left + r.width / 2, r.top + 14, { quantidade: 8, cores: ['#9ca3af', '#6b7280'], forca: 0.8 });
      tremerTela();
    }
  });
  if (aberta) prepararAbertura(porta, modulo.id);
  return el('div', { className: 'passagem' }, porta, balao);
}

/* A primeira vez que o aluno vê uma porta aberta, ela abre na frente dele: treme, as correntes caem e a luz sai. */
const CHAVE_PORTAS = 'pq-portas-abertas';
function portasJaVistas() {
  try { return JSON.parse(localStorage.getItem(CHAVE_PORTAS) || '[]'); } catch { return []; }
}
function marcarPortaVista(id) {
  try { localStorage.setItem(CHAVE_PORTAS, JSON.stringify([...new Set([...portasJaVistas(), id])])); } catch { /* sem armazenamento: só anima de novo */ }
}

function prepararAbertura(porta, id) {
  if (poucoMovimento() || portasJaVistas().includes(id) || !('IntersectionObserver' in window)) return;
  const aberto = porta.querySelector('.porta-desenho');
  aberto.replaceWith(desenharPorta(false));
  const olhar = new IntersectionObserver(entradas => {
    if (!entradas.some(e => e.isIntersecting)) return;
    olhar.disconnect();
    setTimeout(() => abrirNaFrente(porta, aberto, id), 350);
  }, { threshold: 0.8 });
  olhar.observe(porta);
}

function abrirNaFrente(porta, desenhoAberto, id) {
  if (!porta.isConnected) return;
  const r = () => porta.getBoundingClientRect();
  porta.classList.add('porta-rangendo');
  [0, 220, 440].forEach(atraso => setTimeout(() => {
    const b = r();
    poeira(b.left + b.width / 2, b.top + 10, { quantidade: 6, cores: ['#9ca3af', '#6b7280'], forca: 0.7 });
  }, atraso));
  setTimeout(() => {
    porta.classList.remove('porta-rangendo');
    porta.querySelector('.porta-desenho').replaceWith(desenhoAberto);
    animar(porta, 'porta-abrindo', 700);
    explosao(porta, { cores: ['#3ddc4f', '#b9f6c0', '#f2b443', '#f3f3f3'] });
    tremerTela(true);
    tocar('porta');
    marcarPortaVista(id);
  }, 700);
}

function abrirGuia(modulo) {
  const corpo = el('div', { className: 'carregando' }, 'Carregando o guia…');
  abrirModal({
    titulo: `Guia: ${modulo.titulo}`,
    conteudo: corpo,
    acoes: [el('button', { className: 'botao', type: 'button', onclick: () => document.querySelector('.fundo-modal')?.click() }, 'Entendi')]
  });
  api.guia(modulo.id).then(g => corpo.replaceWith(el('div', { className: 'guia' }, textoRico(g.guia))))
    .catch(e => { corpo.textContent = e.message; });
}

function secaoModulo(modulo, proximo) {
  const classes = { concluido: 'faixa-concluida', liberado: 'faixa-ativa', bloqueado: 'faixa-bloqueada', em_producao: 'faixa-bloqueada' };
  // os avançados que não são o desafio final são extras: o módulo fica concluído sem eles (regra do servidor)
  const ehExtra = e => e.dificuldade === 'avancado' && !e.desafio_final;
  const extrasFaltando = modulo.exercicios.filter(e => ehExtra(e) && e.estado !== 'concluido').length;
  const subtitulo = {
    concluido: extrasFaltando
      ? `Módulo concluído · ${extrasFaltando} ${extrasFaltando === 1 ? 'extra' : 'extras'} para treinar`
      : 'Módulo concluído',
    liberado: `${modulo.concluidos} de ${modulo.total} exercícios`,
    bloqueado: 'Conclua o módulo anterior para liberar',
    em_producao: 'Conteúdo em produção'
  }[modulo.estado];

  // uma marca por exercício da sala, acesa quando ele foi concluído (estado vindo do servidor);
  // os extras aparecem só com o contorno enquanto não forem feitos, porque não contam para concluir o módulo
  const marcas = modulo.exercicios.length && modulo.estado !== 'bloqueado' && modulo.estado !== 'em_producao'
    ? el('p', { className: 'faixa-marcas', 'aria-hidden': 'true' },
      modulo.exercicios.map(e => el('i', { className: [
        e.estado === 'concluido' ? 'feita' : e.id === proximo ? 'atual' : '',
        ehExtra(e) ? 'extra' : ''].filter(Boolean).join(' ') })))
    : null;
  const faixa = el('header', { className: `faixa-modulo ${classes[modulo.estado]}` },
    el('div', { className: 'faixa-texto' },
      el('p', { className: 'faixa-rotulo' }, `Sala ${modulo.ordem} · ${subtitulo}`),
      el('h2', {}, modulo.arena || modulo.titulo),
      modulo.arena ? el('p', { className: 'faixa-materia' }, modulo.titulo) : null,
      marcas),
    modulo.tem_guia && modulo.estado !== 'bloqueado'
      ? el('button', { className: 'botao-guia', type: 'button', onclick: () => abrirGuia(modulo) }, icone('livro', { tamanho: 22 }), 'Guia')
      : null);

  const secao = el('section', {
    className: `modulo-trilha sala sala-${modulo.estado}`, style: `--sala:${(modulo.ordem - 1) % 6}`, id: `sala-${modulo.ordem}`,
    'aria-label': `Sala ${modulo.ordem}: ${modulo.arena || modulo.titulo}, ${modulo.titulo}`
  }, faixa);
  vestirSala(secao, modulo.ordem, { comParticulas: modulo.estado !== 'bloqueado' && modulo.estado !== 'em_producao' });
  if (!modulo.exercicios.length) return secao;

  let indice = 0;
  for (const dificuldade of ['facil', 'intermediario', 'avancado']) {
    const lista = modulo.exercicios.filter(e => e.dificuldade === dificuldade);
    if (!lista.length) continue;
    secao.append(el('p', { className: 'divisor-nivel' }, el('span', {}, NOME_DIFICULDADE[dificuldade])));
    secao.append(el('ol', { className: 'caminho' }, lista.map((ex, i) =>
      criarNo(ex, indice++, { atual: ex.id === proximo, posicao: i + 1, total: lista.length, modulo }))));
  }
  return secao;
}

/* O ovo coletivo da turma: aquece com as salas concluídas por todos. */
export function cartaoOvoTurma(ovo) {
  const falta = ovo.salas_para_proximo;
  return el('section', { className: 'painel-hud cartao-ovo-turma' },
    el('h2', {}, `Ovo da turma`),
    el('p', { className: 'turma-nome' }, ovo.turma),
    el('div', { className: 'ovo-turma-linha' },
      el('div', { className: 'ovo-turma-desenho' }, criarOvo(ovo.estagio, { cor: 'amarelo', especie: ovo.especie })),
      el('div', {},
        el('p', { className: 'jogador-titulo' }, `${plural(ovo.salas, 'sala somada', 'salas somadas')}`),
        el('p', { className: 'jogador-legenda' }, ovo.estagio >= 6 ? 'O ovo da turma eclodiu!'
          : `${falta === 1 ? 'Falta' : 'Faltam'} ${plural(falta, 'sala')} da turma para a próxima rachadura.`),
        ovo.nome_especie ? el('p', { className: 'jogador-legenda' }, `Lá dentro: algo com cara de ${ovo.nome_especie}.`) : null)));
}

/* O painel da missão, ao lado do mapa: só o próximo passo, com a criatura do jogador.
   Nível, XP, bytes e sequência ficam no HUD do topo; a criatura completa fica no perfil e o ovo da turma no ranking. */
function painelMissao(dados) {
  const { ovo } = dados;
  const todos = dados.modulos.flatMap(m => m.exercicios.map(e => ({ ...e, modulo: m })));
  const proximo = todos.find(e => e.id === dados.proximo_exercicio);
  const batalha = dados.proxima_batalha ? dados.modulos.find(m => m.id === dados.proxima_batalha) : null;
  const criatura = el('a', { className: 'missao-criatura', href: '#perfil', title: 'Ver sua criatura no perfil',
    'aria-label': dados.criatura.situacao === 'nasceu' ? `${dados.criatura.nome}: ver no perfil` : 'Seu ovo: ver no perfil' },
    criarOvo(ovo.estagio, { cor: sessao.usuario?.avatar, especie: dados.criatura.especie, forma: dados.criatura.forma }));
  const [rotulo, titulo, link, botao] = batalha
    ? ['Desafio final', `Treinador da ${batalha.arena}`, '#batalha/' + encodeURIComponent(batalha.id), 'Batalhar']
    : proximo
    ? ['Próxima missão', proximo.titulo, '#exercicio/' + encodeURIComponent(proximo.id), 'Continuar']
    : ['Jornada', 'Todas as salas abertas foram concluídas', null, null];
  // onde a missão fica: a sala, quantos desafios dela já foram feitos, o tipo e a dificuldade (tudo vindo do servidor)
  const sala = batalha || proximo?.modulo;
  const feitos = sala ? sala.exercicios.filter(e => e.estado === 'concluido').length : 0;
  const detalhes = proximo && !batalha
    ? el('p', { className: 'missao-etiquetas' },
      el('span', {}, NOME_TIPO[proximo.tipo]), el('span', { className: `etiqueta-${proximo.dificuldade}` }, NOME_DIFICULDADE[proximo.dificuldade]))
    : null;
  const progresso = sala
    ? el('div', { className: 'missao-progresso' },
      el('p', {}, el('span', {}, sala.arena || sala.titulo), el('span', {}, `${feitos}/${sala.exercicios.length}`)),
      el('div', { className: 'barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': sala.exercicios.length, 'aria-valuenow': feitos,
        'aria-label': `${feitos} de ${sala.exercicios.length} desafios da sala feitos` },
        el('i', { style: `width:${Math.round(100 * feitos / Math.max(1, sala.exercicios.length))}%` })))
    : null;
  return el('section', { className: `painel-hud missao${batalha ? ' missao-batalha' : ''}` },
    el('p', { className: 'missao-rotulo' }, icone(batalha ? 'espadas' : 'estrela', { tamanho: 16 }), rotulo),
    el('div', { className: 'missao-topo' }, criatura,
      el('div', {},
        el('p', { className: 'missao-titulo' }, titulo),
        detalhes)),
    progresso,
    link ? el('a', { className: 'botao largo', href: link }, botao) : null,
    dados.revisao_pendente
      ? el('a', { className: 'missao-revisar', href: '#revisao' }, icone('livro', { tamanho: 16 }), `Revisar ${plural(dados.revisao_pendente, 'erro')}`)
      : null);
}

/* Mapa do mundo (HUD à esquerda): todas as salas, com o estado de cada uma. Clicar leva até a sala. */
function mapaDoMundo(dados, trilha) {
  const salaAtual = dados.modulos.find(m => m.exercicios.some(e => e.id === dados.proximo_exercicio))?.ordem;
  const rotulo = { concluido: 'concluída', liberado: 'aberta', bloqueado: 'trancada', em_producao: 'em produção' };
  const itens = dados.modulos.map(m => {
    const marca = m.estado === 'concluido' ? icone('certo', { tamanho: 18 })
      : m.estado === 'liberado' ? icone('estrela', { tamanho: 18 }) : icone('cadeado', { tamanho: 16 });
    return el('li', {}, el('a', {
      className: `mapa-sala mapa-${m.estado}${m.ordem === salaAtual ? ' mapa-aqui' : ''}`, href: '#trilha',
      title: `Sala ${m.ordem}: ${m.arena || m.titulo} (${rotulo[m.estado]})`,
      'aria-label': `Ir para a sala ${m.ordem}: ${m.arena || m.titulo}, ${rotulo[m.estado]}${m.ordem === salaAtual ? ', você está aqui' : ''}`,
      onclick: evento => {
        evento.preventDefault();
        trilha.querySelector(`#sala-${m.ordem}`)?.scrollIntoView({ block: 'start', inline: 'nearest', behavior: poucoMovimento() ? 'auto' : 'smooth' });
      }
    },
      el('span', { className: 'mapa-numero' }, String(m.ordem)),
      el('span', { className: 'mapa-nome' }, m.arena || m.titulo,
        m.estado === 'liberado' || m.estado === 'concluido'
          ? el('small', {}, `${m.exercicios.filter(e => e.estado === 'concluido').length}/${m.exercicios.length}`) : null),
      el('span', { className: 'mapa-marca' }, marca)));
  });
  const lista = el('ol', { className: 'mapa-lista' }, itens);
  // a sala que está na tela fica marcada no mapa
  if ('IntersectionObserver' in window) {
    const olhar = new IntersectionObserver(entradas => {
      entradas.filter(e => e.isIntersecting).forEach(e => {
        lista.querySelectorAll('.mapa-sala').forEach((a, i) => a.classList.toggle('mapa-vendo', `sala-${i + 1}` === e.target.id));
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    requestAnimationFrame(() => trilha.querySelectorAll('.sala').forEach(s => olhar.observe(s)));
    paginaAtual().aoSair(() => olhar.disconnect());
  }
  const { resumo } = dados;
  const pct = resumo.exercicios_total ? Math.round(100 * resumo.exercicios_concluidos / resumo.exercicios_total) : 0;
  // recolher o mapa deixa só os números das salas (a escolha fica guardada neste navegador)
  const CHAVE = 'pq-mapa-recolhido';
  const painel = el('nav', { className: 'hud-painel mapa-mundo', 'aria-label': 'Mapa do mundo' });
  const recolher = el('button', { className: 'mapa-recolher', type: 'button' });
  const aplicar = recolhido => {
    painel.classList.toggle('mapa-recolhido', recolhido);
    recolher.setAttribute('aria-expanded', String(!recolhido));
    recolher.setAttribute('aria-label', recolhido ? 'Abrir o mapa do mundo' : 'Recolher o mapa do mundo');
    recolher.title = recolhido ? 'Abrir o mapa' : 'Recolher o mapa';
    recolher.textContent = recolhido ? '»' : '«';
  };
  recolher.addEventListener('click', () => {
    const recolhido = !painel.classList.contains('mapa-recolhido');
    aplicar(recolhido);
    try { localStorage.setItem(CHAVE, recolhido ? '1' : '0'); } catch { /* sem armazenamento: só não lembra */ }
  });
  let guardado = false;
  try { guardado = localStorage.getItem(CHAVE) === '1'; } catch { /* idem */ }
  aplicar(guardado);
  painel.append(
    el('div', { className: 'mapa-cabeca' },
      el('h2', { className: 'hud-painel-titulo' }, 'Mapa do mundo', el('span', { className: 'mapa-pct' }, `${pct}%`)),
      recolher),
    el('div', { className: 'barra mapa-barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': resumo.exercicios_total,
      'aria-valuenow': resumo.exercicios_concluidos, 'aria-label': `${resumo.exercicios_concluidos} de ${resumo.exercicios_total} exercícios concluídos` },
      el('i', { style: `width:${pct}%` })),
    lista);
  return painel;
}

export async function paginaTrilha() {
  const ciclo = paginaAtual();
  try { sessionStorage.removeItem('pq-revisao'); } catch { /* sem armazenamento */ } // saiu da revisão
  let dados;
  try {
    dados = await api.trilha();
  } catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return layoutApp(el('p', { className: 'aviso erro' }, erro.message));
  }
  const salas = [];
  dados.modulos.forEach((m, i) => {
    salas.push(secaoModulo(m, dados.proximo_exercicio));
    if (i < dados.modulos.length - 1) salas.push(criarPorta(m, dados.modulos[i + 1]));
  });
  const centro = el('div', { className: 'trilha' }, salas);
  centro.addEventListener('click', () => fecharBaloes());
  ciclo.ouvir(document, 'keydown', e => { if (e.key === 'Escape') fecharBaloes(); });
  // o mundo: as salas de ponta a ponta, com o mapa (esquerda) e a missão (direita) flutuando por cima
  const mundo = el('div', { className: 'mundo' }, centro, mapaDoMundo(dados, centro),
    el('aside', { className: 'painel-missao', 'aria-label': 'Sua missão' }, painelMissao(dados)));
  const pagina = layoutApp(mundo, { ativo: 'trilha', jogador: dados.jogador, largo: 'mundo' });
  requestAnimationFrame(() => colocarAvatar(centro, dados));
  if (sessao.usuario?.papel === 'aluno') ciclo.depois(700, () => tourDaTrilha());
  return pagina;
}
