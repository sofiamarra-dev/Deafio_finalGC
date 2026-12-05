/* Minha evolução: o que o aluno fez nos últimos dias, onde está indo bem e onde precisa melhorar.
   Tudo vem de /api/evolucao, calculado no servidor a partir dos envios. */
import { el, irPara, plural } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { icone } from '../componentes/icones.js';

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

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/* Ficha do aventureiro: a taxa de acerto em destaque e os quatro números, num painel só. */
function ficha(ev) {
  const taxa = Math.round(100 * ev.acertos / ev.total_envios);
  const atributo = (valor, rotulo, nomeIcone, tipo) => el('div', { className: `evo-atributo evo-${tipo}` },
    el('span', { className: 'evo-atributo-icone' }, icone(nomeIcone, { pixel: 3 })),
    el('strong', {}, String(valor)), el('span', {}, rotulo));
  return el('section', { className: 'evo-ficha', 'aria-label': 'Resumo dos seus envios' },
    el('div', { className: 'evo-precisao' },
      el('span', { className: 'evo-precisao-rotulo' }, 'Taxa de acerto'),
      el('strong', { className: 'evo-precisao-valor' }, `${taxa}%`),
      el('div', { className: 'evo-barra', role: 'img', 'aria-label': `${taxa}% dos envios certos` }, el('i', { style: `width:${taxa}%` })),
      el('small', {}, `${plural(ev.acertos, 'envio certo', 'envios certos')} de ${ev.total_envios}`)),
    el('div', { className: 'evo-atributos' },
      atributo(ev.total_envios, 'envios', 'prancheta', 'envios'), atributo(ev.acertos, 'certos', 'certo', 'certos'),
      atributo(ev.erros, 'com erro', 'erro', 'erros'), atributo(ev.dicas, 'dicas abertas', 'dica', 'dicas')));
}

/* Calendário dos últimos 14 dias: um quadrado por dia, mais verde quanto mais envios. */
function calendario(dias) {
  const maximo = Math.max(1, ...dias.map(d => d.envios));
  const ativos = dias.filter(d => d.envios).length;
  const nivel = d => (d.envios ? Math.min(4, 1 + Math.floor(3 * d.envios / maximo)) : 0);
  // a data de hoje vem do relógio do computador (Windows ou Mac), no fuso de quem está usando
  const agora = new Date();
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  const quadros = dias.map(d => {
    const data = new Date(d.dia + 'T12:00:00');
    const ehHoje = d.dia === hoje;
    const erros = d.envios - d.acertos;
    const texto = d.envios
      ? `${data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}: ${plural(d.acertos, 'certo')}, ${erros} com erro`
      : `${data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}: sem envios`;
    return el('div', { className: `evo-dia evo-nivel-${nivel(d)}${ehHoje ? ' evo-hoje' : ''}`, title: ehHoje ? `Hoje, ${texto}` : texto, role: 'img', 'aria-label': ehHoje ? `Hoje, ${texto}` : texto },
      el('span', { className: 'evo-dia-nome' }, ehHoje ? 'hoje' : DIAS[data.getDay()]),
      el('span', { className: 'evo-dia-data' }, String(data.getDate())),
      el('b', { className: 'evo-dia-envios' }, d.envios ? String(d.envios) : '·'));
  });
  // o nome do mês (ou dos dois meses, quando as duas semanas passam de um para o outro), em português
  const mes = dia => new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const primeiro = mes(dias[0].dia), ultimo = mes(dias[dias.length - 1].dia);
  const nomeMes = primeiro === ultimo ? primeiro : `${primeiro.replace(/ de \d+$/, primeiro.slice(-4) === ultimo.slice(-4) ? '' : '$&')} – ${ultimo}`;
  return el('div', { className: 'evo-calendario' },
    el('p', { className: 'evo-mes' }, nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)),
    el('div', { className: 'evo-dias' }, quadros),
    el('div', { className: 'evo-calendario-rodape' },
      el('span', {}, el('strong', {}, String(ativos)), ' de ', el('strong', {}, '14'), ' dias com estudo'),
      el('span', { className: 'evo-legenda' }, 'menos', [0, 1, 2, 3, 4].map(n => el('i', { className: `evo-nivel-${n}` })), 'mais')));
}

/* Carta de um assunto: nome, porcentagem grande e barra lisa. */
function cartasDeAssuntos(itens, tipo) {
  return el('ul', { className: `evo-cartas evo-cartas-${tipo}` }, itens.map(a => el('li', { className: 'evo-carta' },
    el('p', { className: 'evo-carta-nome' }, a.nome),
    el('strong', { className: 'evo-carta-valor' }, `${a.taxa}%`),
    el('div', { className: 'evo-barra' }, el('i', { style: `width:${a.taxa}%` })),
    el('small', {}, `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}`))));
}

const secao = (titulo, ...filhos) => el('section', { className: 'evo-secao' }, el('h2', {}, titulo), ...filhos);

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
  partes.push(el('div', { className: 'evo-topo' }, ficha(ev), secao('Últimos 14 dias', calendario(ev.atividade))));

  const melhorar = secao('Onde preciso melhorar');
  if (!ev.melhorar.length && !ev.erros_comuns.length && !ev.exercicios_dificeis.length) {
    melhorar.append(el('p', { className: 'texto-2' }, 'Nada preocupante por enquanto. Continue assim!'));
  }
  if (ev.melhorar.length) {
    melhorar.append(el('p', { className: 'rotulo-campo' }, 'Assuntos com menos acertos'), cartasDeAssuntos(ev.melhorar, 'melhorar'),
      el('p', { className: 'campo-ajuda' }, 'Abra o Guia da sala na trilha para revisar esses assuntos.'));
  }
  const lado = [];
  if (ev.erros_comuns.length) {
    lado.push(el('div', { className: 'evo-bloco' }, el('p', { className: 'rotulo-campo' }, 'Seus erros mais comuns'),
      el('ul', { className: 'evo-erros' }, ev.erros_comuns.map(e => el('li', {},
        el('p', { className: 'evo-erro-titulo' }, el('span', {}, e.nome), el('b', {}, `${e.vezes}x`)),
        DICA_ERRO[e.tipo] ? el('p', { className: 'evo-erro-dica' }, DICA_ERRO[e.tipo]) : null)))));
  }
  if (ev.exercicios_dificeis.length) {
    lado.push(el('div', { className: 'evo-bloco' }, el('p', { className: 'rotulo-campo' }, 'Exercícios em que você mais errou'),
      el('ul', { className: 'evo-exercicios' }, ev.exercicios_dificeis.map(x => el('li', {},
        el('span', {}, x.titulo, el('small', {}, x.concluiram ? `${plural(x.erros, 'erro')} antes de acertar` : `ainda não concluído (${plural(x.erros, 'erro')})`)),
        el('a', { className: 'botao secundario pequeno', href: '#exercicio/' + encodeURIComponent(x.id) }, x.concluiram ? 'Praticar de novo' : 'Tentar')))),
      el('a', { className: 'botao espaco-acima', href: '#revisao' }, 'Revisar meus erros')));
  }
  if (lado.length) melhorar.append(el('div', { className: 'evo-duas' }, lado));
  partes.push(melhorar);

  if (ev.fortes.length) partes.push(secao('Seus pontos fortes', cartasDeAssuntos(ev.fortes, 'fortes')));
  const comDados = ev.assuntos.filter(a => a.envios >= 1);
  partes.push(el('section', { className: 'evo-secao' },
    el('details', { className: 'evo-todos' }, el('summary', {}, `Todos os assuntos (${comDados.length})`),
      cartasDeAssuntos([...comDados].sort((a, b) => a.nome.localeCompare(b.nome)), 'todos'))));

  return layoutApp(el('div', { className: 'pagina-evolucao evo' }, partes), { ativo: 'evolucao', jogador: trilha.jogador });
}
