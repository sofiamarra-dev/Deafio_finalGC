/* Minha evolução: o que o aluno fez nos últimos dias, onde está indo bem e onde precisa melhorar.
   Tudo vem de /api/evolucao, calculado no servidor a partir dos envios. */
import { el, irPara, plural } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { icone } from '../componentes/icones.js';
import { graficoAtividade, barrasPorcentagem } from '../componentes/graficos.js';

const DICA_ERRO = {
  TypeError: 'Confira se você converteu o input() com int() ou float() antes de fazer conta.',
  SyntaxError: 'Leia a linha do erro com calma: falta dois-pontos depois do if? Parênteses ou aspas abertos?',
  IndentationError: 'Use 4 espaços para cada nível dentro do if, for ou def.',
  NameError: 'Veja se a variável foi criada antes e se o nome está escrito igual (maiúsculas contam).',
  saida_errada: 'Compare letra por letra com a saída esperada: espaços, acentos e pontuação contam.',
  tempo_esgotado: 'Confira se o laço muda a variável da condição, senão ele nunca para.',
  alternativa_errada: 'Leia a explicação que aparece depois de errar: ela diz por que aquela opção não serve.',
  ValueError: 'O valor digitado não estava no formato que o int() ou float() espera.'
};

/* cartão de número com um ícone de pixel art à esquerda; a cor muda conforme o tipo (envios, certos, erros, dicas) */
function numero(valor, rotulo, nomeIcone, tipo) {
  return el('div', { className: `numero-perfil numero-com-icone numero-${tipo}` },
    el('span', { className: 'numero-icone' }, icone(nomeIcone, { pixel: 3 })),
    el('strong', {}, String(valor)), el('span', { className: 'numero-rotulo' }, rotulo));
}

export async function paginaEvolucao() {
  let ev, trilha;
  try { [ev, trilha] = await Promise.all([api.evolucao(), api.trilha()]); }
  catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return layoutApp(el('p', { className: 'aviso erro' }, erro.message), { ativo: 'evolucao' });
  }
  const partes = [el('h1', { className: 'titulo-pagina' }, 'Minha evolução')];
  if (!ev.total_envios) {
    partes.push(el('div', { className: 'cartao vazio' },
      el('p', {}, 'Ainda não há envios para mostrar.'),
      el('p', { className: 'texto-2' }, 'Resolva alguns exercícios na trilha e volte aqui para ver seus acertos, erros e onde melhorar.'),
      el('a', { className: 'botao', href: '#trilha' }, 'Ir para a trilha')));
    return layoutApp(el('div', { className: 'pagina-evolucao' }, partes), { ativo: 'evolucao', jogador: trilha.jogador });
  }
  partes.push(el('div', { className: 'numeros-perfil' },
    numero(ev.total_envios, 'envios', 'prancheta', 'envios'), numero(ev.acertos, 'certos', 'certo', 'certos'),
    numero(ev.erros, 'com erro', 'erro', 'erros'), numero(ev.dicas, 'dicas abertas', 'dica', 'dicas')));

  partes.push(el('section', { className: 'secao-perfil' }, el('h2', {}, 'Últimos 14 dias'), graficoAtividade(ev.atividade)));

  const melhorar = el('section', { className: 'secao-perfil secao-melhorar' }, el('h2', {}, 'Onde preciso melhorar'));
  if (!ev.melhorar.length && !ev.erros_comuns.length && !ev.exercicios_dificeis.length) {
    melhorar.append(el('p', { className: 'texto-2' }, 'Nada preocupante por enquanto. Continue assim!'));
  }
  if (ev.melhorar.length) {
    melhorar.append(el('p', { className: 'rotulo-campo' }, 'Assuntos com menos acertos'),
      barrasPorcentagem(ev.melhorar, { rotulo: a => a.nome, valor: a => a.taxa,
        detalhe: a => `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}` }),
      el('p', { className: 'campo-ajuda' }, 'Abra o Guia da sala na trilha para revisar esses assuntos.'));
  }
  if (ev.erros_comuns.length) {
    melhorar.append(el('p', { className: 'rotulo-campo' }, 'Seus erros mais comuns'),
      el('ul', { className: 'erros-comuns' }, ev.erros_comuns.map(e => el('li', { className: 'cartao' },
        el('p', { className: 'conquista-titulo' }, `${e.nome} · ${e.vezes}x`),
        DICA_ERRO[e.tipo] ? el('p', { className: 'conquista-texto' }, DICA_ERRO[e.tipo]) : null))));
  }
  if (ev.exercicios_dificeis.length) {
    melhorar.append(el('p', { className: 'rotulo-campo' }, 'Exercícios em que você mais errou'),
      el('ul', { className: 'lista-simples' }, ev.exercicios_dificeis.map(x => el('li', {},
        el('span', {}, x.titulo, el('small', {}, x.concluiram ? ` · ${plural(x.erros, 'erro')} antes de acertar` : ` · ainda não concluído (${plural(x.erros, 'erro')})`)),
        el('a', { className: 'botao secundario pequeno', href: '#exercicio/' + encodeURIComponent(x.id) }, x.concluiram ? 'Praticar de novo' : 'Tentar')))),
      el('a', { className: 'botao espaco-acima', href: '#revisao' }, 'Revisar meus erros'));
  }
  partes.push(melhorar);

  if (ev.fortes.length) {
    partes.push(el('section', { className: 'secao-perfil' }, el('h2', {}, 'Seus pontos fortes'),
      barrasPorcentagem(ev.fortes, { rotulo: a => a.nome, valor: a => a.taxa, detalhe: a => `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}` })));
  }
  const comDados = ev.assuntos.filter(a => a.envios >= 1);
  partes.push(el('section', { className: 'secao-perfil' },
    el('details', {}, el('summary', {}, `Todos os assuntos (${comDados.length})`),
      barrasPorcentagem([...comDados].sort((a, b) => a.nome.localeCompare(b.nome)), { rotulo: a => a.nome, valor: a => a.taxa,
        detalhe: a => `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}` }))));

  return layoutApp(el('div', { className: 'pagina-evolucao' }, partes), { ativo: 'evolucao', jogador: trilha.jogador });
}
