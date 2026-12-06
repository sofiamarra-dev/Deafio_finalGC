/* A tela de um exercício: enunciado, exemplos, área de resposta, dicas, Executar (no navegador)
   e Verificar (correção oficial no servidor), com feedback de acerto ou erro. */
import { sessao } from '../estado.js';
import { el, irPara, textoRico, NOME_DIFICULDADE, NOME_TIPO, plural } from '../util.js';
import { api } from '../api.js';
import { executarExemplos } from '../python-local.js';
import { criarMultiplaEscolha } from '../exercicios/multipla-escolha.js';
import { criarCompletar } from '../exercicios/completar.js';
import { criarMontar } from '../exercicios/montar.js';
import { criarEditor } from '../exercicios/editor.js';
import { criarLicao } from '../exercicios/licao.js';
import { conceitosDoExercicio, cartoesDosAssuntos } from '../componentes/conceitos.js';
import { criarOvo, ESTAGIOS } from '../componentes/ovo.js';
import { abrirModal } from '../componentes/modal.js';
import { animar, tremerTela } from '../componentes/sentir.js';
import { tocar } from '../componentes/som.js';
import { icone } from '../componentes/icones.js';
import { proximoDaRevisao } from './revisao.js';
import { soltarConfete } from '../componentes/confete.js';
import { animarEclosao } from '../componentes/eclosao.js';

function descreverEntrada(exercicio, entrada) {
  if (exercicio.modo_teste === 'funcao') return `${exercicio.funcao}(${entrada.replace(/^\[|\]$/g, '')})`;
  if (exercicio.modo_teste === 'variavel') return `${exercicio.variavel} = ${entrada}`;
  return entrada === '' ? '(sem entrada)' : entrada;
}

/* Exemplos em cartões: "Exemplo 1 · Você digita 4 · Aparece na tela par". */
function tabelaExemplos(exercicio) {
  if (!exercicio.exemplos.length) return null;
  const rotuloEntrada = { funcao: 'Você chama', variavel: 'A variável vale' }[exercicio.modo_teste] || 'Você digita';
  const rotuloSaida = exercicio.modo_teste === 'funcao' ? 'Ela devolve' : 'Aparece na tela';
  const entrada = ex => ['funcao', 'variavel'].includes(exercicio.modo_teste) || ex.entrada !== '' ? descreverEntrada(exercicio, ex.entrada) : null;
  const linha = (classe, rotulo, valor) => el('div', { className: `exemplo-linha ${classe}` },
    el('span', { className: 'exemplo-rotulo' }, rotulo),
    valor === null ? el('span', { className: 'exemplo-vazio' }, 'nada, só rodar') : el('pre', {}, valor));
  const escondidos = exercicio.casos_escondidos;
  return el('section', { className: 'exemplos', 'aria-label': 'Exemplos' },
    el('h2', {}, 'Exemplos'),
    el('p', { className: 'exemplos-explica' }, 'Seu programa precisa fazer exatamente isso:'),
    el('ul', { className: 'exemplos-lista' }, exercicio.exemplos.map((ex, n) => el('li', { className: 'exemplo' },
      el('span', { className: 'exemplo-numero' }, `Exemplo ${n + 1}`),
      linha('exemplo-entra', rotuloEntrada, entrada(ex)),
      linha('exemplo-sai', rotuloSaida, ex.saida)))),
    escondidos
      ? el('p', { className: 'exemplos-nota' }, icone('cadeado', { tamanho: 16 }),
          `Na correção, entram também ${plural(escondidos, 'teste escondido parecido', 'testes escondidos parecidos')}.`)
      : null);
}

/* "Como responder": três passos curtos numa faixa, de acordo com o tipo do exercício. */
const PASSOS = {
  achar_erro: ['Leia o código', 'Compare com os exemplos', 'Corrija e clique em Verificar'],
  programa: ['Leia a missão', 'Escreva o código', 'Teste e clique em Verificar'],
  completar: ['Leia o código', 'Preencha as lacunas', 'Clique em Verificar'],
  montar: ['Veja os blocos', 'Coloque na ordem certa', 'Clique em Verificar'],
  multipla_escolha: ['Leia a pergunta', 'Escolha uma alternativa', 'Clique em Verificar'],
  conceito: ['Leia a pergunta', 'Escolha uma alternativa', 'Clique em Verificar']
};

function comoResponder(tipo) {
  const passos = PASSOS[tipo];
  if (!passos) return null;
  return el('section', { className: 'como-responder', 'aria-label': 'Como responder' },
    el('ol', {}, passos.map((p, i) => el('li', {}, el('span', { className: 'passo-n' }, String(i + 1)), el('span', {}, p)))));
}

/* Onde o aluno está: "Sala 2 · Condicionais", a posição do exercício e quanto da sala já foi feito. */
function ondeEstou(sala) {
  if (!sala) return null;
  const pct = Math.round(100 * sala.feitos / sala.total);
  return el('section', { className: 'exercicio-onde', 'aria-label': 'Onde você está na trilha' },
    el('div', { className: 'onde-cabeca' },
      el('span', { className: 'onde-sala' }, `Sala ${sala.numero}`),
      el('strong', {}, sala.titulo),
      el('span', { className: 'onde-posicao' }, `Exercício ${sala.posicao} de ${sala.total}`)),
    el('p', { className: 'onde-descricao' }, 'Nesta sala você aprende: ', sala.descricao),
    el('div', { className: 'onde-progresso' },
      el('div', { className: 'barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': sala.total, 'aria-valuenow': sala.feitos },
        el('i', { style: `width:${pct}%` })),
      el('small', {}, sala.feitos ? `Você já fez ${sala.feitos} de ${sala.total} desta sala` : 'Você ainda não fez nenhum exercício desta sala')));
}

function listaCasos(casos, exercicio) {
  return el('ol', { className: 'casos' }, casos.map((caso, i) => el('li', { className: caso.passou ? 'caso-ok' : 'caso-falhou' },
    el('span', { className: 'caso-marca', 'aria-hidden': 'true' }, caso.passou ? '✓' : '✗'),
    caso.visivel === false
      ? el('span', {}, `Teste escondido ${i + 1}: ${caso.passou ? 'passou' : 'falhou'}${caso.erro && !caso.passou ? ` (${caso.erro})` : ''}`)
      : el('div', { className: 'caso-detalhe' },
          el('span', {}, `${descreverEntrada(exercicio, caso.entrada)}`),
          el('span', {}, 'Esperado: ', el('code', {}, caso.esperado || '(vazio)')),
          el('span', {}, 'Obtido: ', el('code', {}, caso.obtido || '(nada)')),
          caso.erro ? el('span', { className: 'caso-erro' }, caso.erro) : null))));
}

/* O ovo chocou: animação do ovo tremendo e quebrando; o nome do CodeMon só aparece quando ele sai da casca. */
function mostrarEclosao(criatura) {
  const palco = el('div', { className: 'ovo-palco ovo-evoluindo' });
  const nome = el('p', { className: 'ovo-nome' }, '???');
  const frase = el('p', { className: 'eclosao-texto' }, 'Tem alguma coisa se mexendo aí dentro...');
  const extra = el('p', { className: 'texto-2 eclosao-extra' }, 'Agora ele luta com você: o desafio final da sala é a batalha contra o treinador. Com bytes, ele evolui na lojinha.');
  extra.style.visibility = 'hidden';   // guarda o espaço: a janela não pula quando o texto aparece
  const continuar = el('button', { className: 'botao', type: 'button', onclick: () => modal.fechar() }, 'Continuar');
  const modal = abrirModal({
    titulo: 'Seu ovo está chocando!',
    conteudo: el('div', { className: 'evolucao' }, palco, nome, frase, extra),
    acoes: [continuar]
  });
  const cor = sessao.usuario?.avatar;
  [0, 1000, 1950].forEach(ms => setTimeout(() => { if (palco.isConnected) tocar('casca'); }, ms));
  animarEclosao(palco, {
    cor, especie: criatura.especie, forma: criatura.forma,
    aoClarao: () => tremerTela(),
    aoNascer: () => {
      tocar('ovo'); soltarConfete(90);
      const titulo = palco.closest('[role="dialog"]')?.querySelector('h2');
      if (titulo) titulo.textContent = 'Seu ovo chocou!';
      nome.textContent = `Nasceu: ${criatura.nome}!`;
      nome.classList.add('eclosao-revela');
      frase.textContent = criatura.frase;
      extra.style.visibility = '';
    }
  });
}

function mostrarEvolucaoDoOvo(ovo, criatura = null) {
  if (criatura) { mostrarEclosao(criatura); return; }
  const estagio = Math.min(ovo.para, ESTAGIOS.length - 1);
  const palco = el('div', { className: 'ovo-palco ovo-evoluindo' }, criarOvo(ovo.de, { animar: false, cor: sessao.usuario?.avatar }));
  const modal = abrirModal({
    titulo: criatura ? 'Seu ovo chocou!' : 'Seu ovo mudou!',
    conteudo: el('div', { className: 'evolucao' }, palco,
      el('p', { className: 'ovo-nome' }, criatura ? `Nasceu: ${criatura.nome}!` : ESTAGIOS[estagio].nome),
      el('p', {}, criatura ? criatura.frase : ESTAGIOS[estagio].frase),
      criatura ? el('p', { className: 'texto-2' }, 'Agora ela luta com você: o desafio final da sala é a batalha contra o treinador. Com bytes, ela evolui na lojinha.') : null),
    acoes: [el('button', { className: 'botao', type: 'button', onclick: () => modal.fechar() }, 'Continuar')]
  });
  setTimeout(() => { palco.replaceChildren(criarOvo(ovo.para, { cor: sessao.usuario?.avatar, especie: criatura?.especie, forma: criatura?.forma })); palco.classList.add('ovo-mudou'); tocar('ovo'); soltarConfete(70); }, 900);
}

export async function paginaExercicio(id) {
  let exercicio;
  try {
    exercicio = await api.exercicio(id);
  } catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return el('div', { className: 'tela-exercicio' }, el('div', { className: 'exercicio-corpo' },
      el('p', { className: 'aviso erro' }, erro.message), el('a', { className: 'botao', href: '#trilha' }, 'Voltar para a trilha')));
  }

  const rotuloVerificar = () => ['Verificar', el('span', { className: 'so-pc' }, ' resposta')];
  const verificar = el('button', { className: 'botao', type: 'button', disabled: true }, rotuloVerificar());
  const aoMudar = () => { verificar.disabled = !resposta.pronta(); };
  const resposta = ['multipla_escolha', 'conceito'].includes(exercicio.tipo) ? criarMultiplaEscolha(exercicio, aoMudar)
    : exercicio.tipo === 'completar' ? criarCompletar(exercicio, aoMudar)
    : exercicio.tipo === 'montar' ? criarMontar(exercicio, aoMudar)
    : criarEditor(exercicio, aoMudar);

  /* Dicas: cada clique pede a próxima ao servidor (que registra quantas o aluno usou). */
  let ultimoErro = '';   // a última mensagem do corretor, para a dica da IA entender o que deu errado
  const listaDicas = el('ol', { className: 'dicas', 'aria-live': 'polite' }, exercicio.dicas.map(d => el('li', {}, d)));
  const botaoDica = el('button', { className: 'botao secundario pequeno', type: 'button' });
  function atualizarBotaoDica() {
    const vistas = listaDicas.children.length;
    botaoDica.textContent = vistas >= exercicio.total_dicas ? 'Sem mais dicas' : `Dica (${vistas + 1} de ${exercicio.total_dicas})`;
    botaoDica.disabled = vistas >= exercicio.total_dicas;
  }
  botaoDica.addEventListener('click', async () => {
    botaoDica.disabled = true;
    try {
      // Manda o código do editor e o último erro: se a IA estiver ligada no servidor, vem uma dica para o código do aluno.
      const codigo = typeof resposta.programa === 'function' ? resposta.programa() : '';
      const dica = await api.dica(exercicio.id, { codigo: codigo || '', erro: ultimoErro });
      const item = el('li', { className: 'dica-nova' }, dica.texto);
      listaDicas.append(item);
      if (dica.texto_ia) {
        item.append(el('p', { className: 'dica-ia' }, el('strong', {}, 'Olhando o seu código: '), dica.texto_ia));
      }
    } catch (erro) { listaDicas.append(el('li', {}, erro.message)); }
    atualizarBotaoDica();
  });
  atualizarBotaoDica();

  /* Executar: roda os exemplos no navegador, sem contar tentativa. */
  const saidaExecutar = el('div', { className: 'saida-executar', 'aria-live': 'polite', hidden: true });
  const executar = resposta.tipo === 'codigo' ? el('button', { className: 'botao secundario', type: 'button', onclick: async () => {
    executar.disabled = true;
    saidaExecutar.hidden = false;
    saidaExecutar.replaceChildren(el('p', {}, 'Rodando os exemplos…'));
    const resultados = await executarExemplos(exercicio, resposta.programa());
    saidaExecutar.replaceChildren(
      el('p', { className: 'saida-titulo' }, 'Teste com os exemplos (não conta como tentativa):'),
      listaCasos(resultados.map(r => ({ ...r, esperado: r.saida, passou: !r.erro && r.obtido === r.saida.trimEnd() })), exercicio));
    executar.disabled = false;
  }, title: 'Roda o seu código com os exemplos aqui no navegador. Não conta como tentativa.' }, 'Testar', el('span', { className: 'so-pc' }, ' com os exemplos')) : null;

  /* Feedback depois de verificar (painel que sobe do rodapé, verde ou laranja). */
  const painel = el('div', { className: 'painel-resultado', hidden: true, role: 'status', 'aria-live': 'assertive' });
  const areaResposta = el('div', { className: 'area-resposta' },
    el('h2', { className: 'area-resposta-titulo' }, resposta.tipo === 'codigo' ? 'Seu código' : 'Sua resposta',
      resposta.tipo === 'codigo' ? el('small', {}, 'escreva ou corrija aqui') : null),
    resposta.elemento);

  async function enviar() {
    verificar.disabled = true;
    verificar.textContent = 'Corrigindo…';
    let r;
    try {
      r = await api.enviar(exercicio.id, resposta.resposta(), exercicio.abertura_id);
    } catch (erro) {
      painel.className = 'painel-resultado painel-erro';
      painel.replaceChildren(el('div', { className: 'painel-conteudo' }, el('p', { className: 'painel-titulo' }, 'Não deu para corrigir'),
        el('p', {}, erro.message)));
      painel.hidden = false;
      verificar.replaceChildren(...rotuloVerificar());
      verificar.disabled = false;
      return;
    }
    verificar.replaceChildren(...rotuloVerificar());
    mostrarResultado(r);
  }

  function mostrarResultado(r) {
    const acertou = r.correto;
    ultimoErro = acertou ? '' : (r.mensagem || '');
    painel.className = `painel-resultado ${acertou ? 'painel-acerto' : 'painel-erro'}`;
    const naRevisao = proximoDaRevisao(id);
    const continuar = acertou && naRevisao !== undefined
      ? el('button', { className: 'botao', type: 'button', onclick: () => irPara(naRevisao ? 'exercicio/' + naRevisao : 'revisao') },
        naRevisao ? 'Próximo da revisão' : 'Ver minha revisão')
      : acertou
      ? (r.proxima_batalha
        ? el('button', { className: 'botao', type: 'button', onclick: () => irPara('batalha/' + r.proxima_batalha) }, 'Batalhar com o treinador')
        : el('button', { className: 'botao', type: 'button', onclick: () => irPara(r.proximo_exercicio ? 'exercicio/' + r.proximo_exercicio : 'trilha') },
          r.proximo_exercicio ? 'Próximo exercício' : 'Voltar para a trilha'))
      : el('button', { className: 'botao perigo', type: 'button', onclick: () => {
          painel.hidden = true; aoMudar(); resposta.focar?.();
        } }, 'Tentar de novo');
    const detalhes = [];
    if (!acertou && r.mensagem) detalhes.push(el('p', { className: 'painel-mensagem' }, r.mensagem));
    if (acertou && r.aviso) detalhes.push(el('p', { className: 'painel-aviso' }, r.aviso));
    if (r.explicacao) detalhes.push(el('p', { className: 'painel-explicacao' }, r.explicacao));
    if (!acertou && r.explicacao_em) detalhes.push(el('p', { className: 'painel-nota' },
      'Errou de novo? A explicação completa aparece no próximo erro. As dicas também ajudam.'));
    if (r.casos?.length && !['multipla_escolha', 'conceito'].includes(exercicio.tipo)) {
      detalhes.push(el('details', { className: 'painel-casos', open: !acertou },
        el('summary', {}, `${r.passados} de ${r.total} testes passaram`), listaCasos(r.casos, exercicio)));
    }
    const xp = r.xp?.ganho > 0 ? el('span', { className: 'xp-ganho', title: r.xp.partes.map(p => `${p.motivo}: ${p.xp > 0 ? '+' : ''}${p.xp}`).join('\n') },
      `+${r.xp.ganho} XP`) : null;
    if (r.xp?.ganho > 0) {
      detalhes.unshift(el('ul', { className: 'xp-partes' }, r.xp.partes.map(p =>
        el('li', { className: p.xp < 0 ? 'xp-menos' : '' }, `${p.xp > 0 ? '+' : ''}${p.xp} ${p.motivo.toLowerCase()}`))));
    }
    if (acertou && !r.primeira_conclusao) detalhes.unshift(el('p', { className: 'painel-nota' }, 'Refazer é ótimo para treinar, mas o XP só vem na primeira vez.'));
    if (r.xp?.subiu_de_nivel) detalhes.unshift(el('p', { className: 'subiu-nivel' }, `Subiu para o nível ${r.jogador.nivel}!`));
    painel.replaceChildren(el('div', { className: 'painel-conteudo' },
      el('div', { className: 'painel-texto' },
        el('p', { className: 'painel-titulo' }, acertou ? (r.primeira_conclusao ? 'Mandou bem!' : 'Certo de novo!') : 'Quase lá', xp),
        detalhes),
      el('div', { className: 'painel-acoes' }, continuar)));
    painel.hidden = false;
    continuar.focus({ preventScroll: true });
    if (acertou) {
      tocar(r.xp?.subiu_de_nivel ? 'nivel' : 'acerto');
      soltarConfete(r.xp?.subiu_de_nivel ? 90 : undefined);
      animar(painel.querySelector('.painel-titulo'), 'soltou', 420);
      if (r.ovo.para >= 6 && r.ovo.de < 6) mostrarEvolucaoDoOvo(r.ovo, r.criatura);
    } else {
      animar(areaResposta, 'tremer', 450);
      tremerTela();
      tocar('erro');
    }
  }
  verificar.addEventListener('click', enviar);

  /* Lição de conceitos: primeiro os cartões, depois a pergunta (e só então o rodapé com Verificar). */
  /* Nos exercícios de programar (ainda não feitos), cartões com os conceitos que o exercício usa vêm antes. */
  const aoChegarNoQuiz = () => {
    tela.querySelector('.parte-pergunta').hidden = false;
    tela.classList.remove('na-licao');
    tela.querySelector('.parte-pergunta').scrollIntoView({ block: 'start' });
    resposta.focar?.();
  };
  const cartoesAntes = ['completar', 'montar', 'achar_erro', 'programa'].includes(exercicio.tipo) && !exercicio.concluido
    ? cartoesDosAssuntos(exercicio.assuntos) : [];
  const licao = exercicio.tipo === 'conceito' ? criarLicao(exercicio, { aoChegarNoQuiz })
    : cartoesAntes.length ? criarLicao(exercicio, { aoChegarNoQuiz, cartoes: cartoesAntes, textoFinal: 'Começar o exercício', pular: true })
    : null;

  const tela = el('div', { className: `tela-exercicio${licao ? ' na-licao' : ''}` },
    el('header', { className: 'exercicio-topo' },
      el('a', { className: 'fechar', href: '#trilha', 'aria-label': 'Voltar para a trilha' }, '✕'),
      el('div', { className: 'exercicio-etiquetas' },
        el('span', { className: `etiqueta etiqueta-${exercicio.dificuldade}` }, NOME_DIFICULDADE[exercicio.dificuldade]),
        el('span', { className: 'etiqueta' }, NOME_TIPO[exercicio.tipo]),
        exercicio.desafio_final ? el('span', { className: 'etiqueta etiqueta-final' }, 'Desafio final') : null,
        exercicio.concluido ? el('span', { className: 'etiqueta etiqueta-feito' }, 'Já concluído') : null)),
    el('main', { className: 'exercicio-corpo' },
      ondeEstou(exercicio.sala),
      el('h1', {}, exercicio.titulo),
      licao,
      el('div', { className: 'parte-pergunta', hidden: Boolean(licao) },
        exercicio.tipo === 'conceito' ? el('p', { className: 'licao-contagem' }, 'Pergunta') : null,
        el('section', { className: 'missao missao-exercicio' },
          el('p', { className: 'missao-exercicio-rotulo' }, icone('prancheta', { tamanho: 18 }), 'Sua missão'),
          el('div', { className: 'enunciado' }, textoRico(exercicio.enunciado))),
        comoResponder(exercicio.tipo),
        tabelaExemplos(exercicio),
        exercicio.tipo === 'conceito' ? null : conceitosDoExercicio(exercicio.assuntos),
        areaResposta),
      saidaExecutar,
      el('section', { className: 'bloco-dicas', 'aria-label': 'Dicas' }, listaDicas)),
    el('footer', { className: 'exercicio-rodape' },
      el('div', { className: 'rodape-interno' }, el('div', { className: 'rodape-esquerda' }, botaoDica, executar), verificar)),
    painel);
  return tela;
}
