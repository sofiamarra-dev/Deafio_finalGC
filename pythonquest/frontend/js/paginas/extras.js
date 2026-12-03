/* Atividades que o professor publicou para a turma do aluno.
   #extras       → a lista (só as que estão no ar ou encerradas; selo "nova" até o aluno abrir)
   #extras/<id>  → a atividade: materiais para ler e questões, cada uma com o seu "Verificar".
   Quem decide o que o aluno pode ver é o servidor: qualquer id escondido ou inexistente volta 404,
   e a tela de "não encontrada" sorteia uma frase (seção 7.2 do PAINEL-PROFESSOR.md). */
import { el, plural, textoRico, trocar } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { icone } from '../componentes/icones.js';
import { tocar } from '../componentes/som.js';
import { criarMultiplaEscolha } from '../exercicios/multipla-escolha.js';
import { criarCompletar } from '../exercicios/completar.js';
import { criarMontar } from '../exercicios/montar.js';
import { criarEditor } from '../exercicios/editor.js';
import { confirmar } from './professor/comum.js';
import { caixaDescritivo } from './professor/regras.js';
import { imagemConquista } from '../componentes/conquista-professor.js';

const FRASES_404 = [
  'O que você está fazendo aqui, espertinho?',
  'Tentando espiar a atividade antes da hora? Boa tentativa!',
  'Essa porta ainda está trancada. Volte pela trilha!',
  'Sua criatura farejou, farejou... e não achou nada por aqui.',
  'Erro 404: atividade não encontrada (ou muito bem escondida).'
];

function dataHora(iso) {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit',
    hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
}

function prazo(a) {
  if (a.status === 'encerrada') return 'Prazo encerrado';
  return a.fecha_em ? `Prazo: ${dataHora(a.fecha_em)}` : 'Sem prazo';
}

function telaNaoEncontrada() {
  const frase = FRASES_404[Math.floor(Math.random() * FRASES_404.length)];
  return layoutApp(el('div', { className: 'pagina-extras' },
    el('div', { className: 'cartao extra-404' },
      el('span', { className: 'extra-404-icone', 'aria-hidden': 'true' }, icone('cadeado', { tamanho: 48 })),
      el('h1', {}, frase),
      el('a', { className: 'botao', href: '#extras' }, 'Ver as atividades'))), { ativo: 'extras' });
}

async function paginaLista() {
  let lista, xp;
  try { [lista, xp] = await Promise.all([api.extras(), api.meuXpDaTurma()]); } catch (e) {
    return layoutApp(el('p', { className: 'aviso erro' }, e.message), { ativo: 'extras' });
  }
  const item = a => el('li', {},
    el('a', { className: `cartao extra-item${a.status === 'encerrada' ? ' extra-feita' : ''}`, href: '#extras/' + a.id },
      el('span', { className: 'extra-icone', 'aria-hidden': 'true' }, icone('prancheta', { tamanho: 22 })),
      el('span', { className: 'extra-texto' },
        el('strong', {}, a.titulo, a.nova ? el('span', { className: 'selo-nova' }, 'nova') : null),
        el('small', {}, `${plural(a.questoes, 'questão', 'questões')} · ${prazo(a)}`))));
  const conteudo = lista.length
    ? el('ul', { className: 'lista-extras' }, lista.map(item))
    : el('p', { className: 'aviso' }, 'Ainda não há atividades. Quando o seu professor publicar alguma para a sua turma, ela aparece aqui.');
  const extrato = xp.linhas.length ? el('details', { className: 'extrato-xp' },
    el('summary', {}, `Seu XP da turma: ${xp.total} XP`, el('span', { className: 'texto-2' }, ' (de onde veio)')),
    el('ul', {}, xp.linhas.map(l => el('li', {}, el('strong', {}, `+${l.xp}`), ` ${l.motivo}`))),
    el('p', { className: 'campo-ajuda' }, 'Esse XP conta só no ranking da sua turma. O nível e os bytes vêm da trilha.')) : null;
  return layoutApp(el('div', { className: 'pagina-extras' },
    el('h1', {}, 'Atividades da turma'),
    extrato,
    el('p', { className: 'texto-2' }, 'Materiais e exercícios que o seu professor publicou para a sua turma. Eles não mudam a trilha: são para praticar mais.'),
    conteudo), { ativo: 'extras' });
}

const DE_CODIGO = ['programa', 'achar_erro'];
const chaveRascunho = (pubId, itemId) => `pq-extra-${pubId}-${itemId}`;

function componenteDaQuestao(q, pubId, aoMudar) {
  if (q.tipo === 'multipla_escolha') return criarMultiplaEscolha(q, aoMudar, { teclas: false });
  if (q.tipo === 'completar') return criarCompletar(q, aoMudar);
  if (q.tipo === 'montar') return criarMontar(q, aoMudar);
  // programa e achar_erro: o que o aluno digitou fica guardado no navegador até ele verificar (só para não perder)
  const rascunho = localStorage.getItem(chaveRascunho(pubId, q.id));
  return criarEditor(rascunho === null ? q : { ...q, codigo_inicial: rascunho }, aoMudar);
}

function retornoDoVerificar(r) {
  const falhou = (r.casos || []).filter(c => !c.passou);
  const restantes = r.correto || r.verificar_restantes === null || r.verificar_restantes === undefined ? null
    : r.verificar_restantes > 0 ? `Você ainda pode verificar ${plural(r.verificar_restantes, 'vez', 'vezes')} nesta tentativa.`
      : 'Acabaram os "Verificar" desta questão nesta tentativa.';
  return el('div', { className: `batalha-retorno ${r.correto ? 'retorno-certo' : 'retorno-errado'}` },
    el('p', {}, el('strong', {}, r.correto ? 'Certo!' : 'Ainda não.')),
    r.total && (r.casos || []).length ? el('p', {}, `${r.passados} de ${r.total} testes passaram.`) : null,
    r.mensagem && !r.correto ? el('p', {}, r.mensagem) : null,
    r.aviso ? el('p', {}, r.aviso) : null,
    r.xp_turma ? el('p', { className: 'ganho-xp' }, `+${r.xp_turma} XP da turma${r.xp_atrasado ? ' (depois do prazo)' : ''}`) : null,
    r.bonus_xp ? el('p', { className: 'ganho-xp' }, `+${r.bonus_xp} XP de bônus por acertar todas!`) : null,
    r.xp_aviso ? el('p', {}, r.xp_aviso) : null,
    r.conquista ? el('div', { className: 'ganhou-conquista' }, imagemConquista(r.conquista, 48), `Você ganhou a conquista "${r.conquista.nome}"!`) : null,
    r.conquista_perdida ? el('p', {}, r.conquista_perdida) : null,
    r.explicacao ? el('p', {}, r.explicacao) : null,
    restantes ? el('p', { className: 'jogador-legenda' }, restantes) : null,
    ...falhou.map(c => el('p', { className: 'jogador-legenda' }, c.visivel === false
      ? `Um teste escondido falhou${c.erro ? ` (${c.erro})` : ''}.`
      : `Com a entrada "${c.entrada}" era para sair "${c.esperado}", saiu "${c.obtido || c.erro || '(nada)'}".`)));
}

function gabaritoDaQuestao(q) {
  const g = q.gabarito;
  if (!g) return null;
  const partes = [el('p', {}, el('strong', {}, 'Gabarito'))];
  if (q.tipo === 'multipla_escolha') {
    const certa = q.alternativas.find(a => a.id === g.alternativa);
    partes.push(el('p', {}, 'Resposta certa: ', el('strong', {}, certa ? certa.texto : '(sem alternativa certa)')));
    const explicacao = g.explicacoes?.[Number(g.alternativa)];
    if (explicacao) partes.push(el('p', {}, explicacao));
  } else if (g.solucao) {
    partes.push(el('p', {}, 'Uma solução:'), el('pre', { className: 'codigo-bloco' }, el('code', {}, g.solucao)));
  }
  if (g.explicacao) partes.push(el('p', {}, g.explicacao));
  return el('div', { className: 'extra-gabarito' }, partes);
}

function cartaoMaterial(m, pubId) {
  return el('article', { className: 'cartao extra-atividade' },
    el('p', { className: 'faixa-rotulo' }, 'Material'),
    m.titulo ? el('h2', {}, m.titulo) : null,
    m.pdf ? el('p', {}, el('a', { className: 'botao secundario', href: `/api/extras/${pubId}/pdf`, target: '_blank', rel: 'noopener' },
      icone('livro', { tamanho: 18 }), 'Abrir o PDF')) : null,
    m.texto ? el('div', { className: 'extra-material' }, textoRico(m.texto)) : null);
}

function cartaoQuestao(q, pub, numero, redesenhar) {
  const respondendo = pub.pode_mais && !q.fechada && ['comecar', 'em_andamento'].includes(pub.momento);
  const cabecalho = [
    el('p', { className: 'faixa-rotulo' }, `Questão ${numero} · ${q.nome_tipo} · ${q.xp} XP`,
      q.certa ? el('span', { className: 'selo-certa' }, icone('certo', { tamanho: 16 }),
        pub.xp_ganho.por_questao[q.id] !== undefined ? `Certa · +${pub.xp_ganho.por_questao[q.id]} XP` : 'Certa') : null),
    el('h2', {}, q.titulo),
    textoRico(q.enunciado),
    q.exemplos?.length ? el('div', { className: 'exemplos' }, q.exemplos.map(x => el('div', { className: 'exemplo' },
      el('p', { className: 'jogador-legenda' }, 'Entrada'), el('pre', { className: 'codigo-bloco' }, el('code', {}, x.entrada || '(nada)')),
      el('p', { className: 'jogador-legenda' }, 'Saída esperada'), el('pre', { className: 'codigo-bloco' }, el('code', {}, x.saida))))) : null,
    q.casos_escondidos ? el('p', { className: 'jogador-legenda' }, `E mais ${plural(q.casos_escondidos, 'teste escondido', 'testes escondidos')}.`) : null];

  if (!respondendo) {
    const nota = q.certa ? null
      : pub.momento === 'em_andamento' ? 'Acabaram os "Verificar" desta questão nesta tentativa.'
        : pub.momento === 'resumo' ? 'Você refaz esta questão se tentar de novo.' : null;
    return el('article', { className: `cartao extra-atividade${q.certa ? ' extra-certa' : ''}` }, ...cabecalho,
      nota ? el('p', { className: 'jogador-legenda' }, nota) : null, gabaritoDaQuestao(q));
  }

  const verificar = el('button', { type: 'button', className: 'botao', disabled: true }, 'Verificar');
  const pronta = () => DE_CODIGO.includes(q.tipo) ? resposta.resposta().trim() !== '' : resposta.pronta();
  const resposta = componenteDaQuestao(q, pub.id, () => {
    verificar.disabled = !pronta();
    if (DE_CODIGO.includes(q.tipo)) localStorage.setItem(chaveRascunho(pub.id, q.id), resposta.resposta());
  });
  verificar.disabled = !pronta();
  const retorno = el('div', { className: 'extra-retorno', 'aria-live': 'polite' });

  const listaDicas = el('ol', { className: 'dicas', 'aria-live': 'polite' }, q.dicas.map(d => el('li', {}, d)));
  const botaoDica = q.total_dicas ? el('button', { type: 'button', className: 'botao secundario pequeno' }) : null;
  const desenharDica = () => {
    if (!botaoDica) return;
    const vistas = listaDicas.children.length;
    botaoDica.textContent = vistas >= q.total_dicas ? 'Sem mais dicas' : `Dica (${vistas + 1} de ${q.total_dicas})`;
    botaoDica.disabled = vistas >= q.total_dicas;
  };
  botaoDica?.addEventListener('click', async () => {
    botaoDica.disabled = true;
    try { listaDicas.append(el('li', { className: 'dica-nova' }, (await api.dicaExtra(pub.id, q.id)).texto)); }
    catch (e) { trocar(retorno, el('p', { className: 'aviso erro' }, e.message)); }
    desenharDica();
  });
  desenharDica();

  verificar.addEventListener('click', async () => {
    verificar.disabled = true; verificar.textContent = DE_CODIGO.includes(q.tipo) ? 'Corrigindo…' : 'Verificando…';
    try {
      const r = await api.verificarExtra(pub.id, q.id, resposta.resposta() ?? '');
      tocar(r.correto ? 'golpe' : 'dano');
      if (r.correto) localStorage.removeItem(chaveRascunho(pub.id, q.id)); // errou: o código continua lá para consertar
      await redesenhar(q.id, r);
      return;
    } catch (e) {
      trocar(retorno, el('p', { className: 'aviso erro' }, e.message));
    }
    verificar.textContent = 'Verificar'; verificar.disabled = !pronta();
  });

  return el('article', { className: 'cartao extra-atividade' }, ...cabecalho,
    resposta.elemento, listaDicas,
    el('div', { className: 'licao-acoes' }, botaoDica, verificar),
    retorno);
}

function regrasEmPalavras(pub) {
  const partes = [];
  partes.push(pub.tentativas_permitidas === null ? 'Tentativas sem limite' : `${plural(pub.tentativas_permitidas, 'tentativa', 'tentativas')} ao todo`);
  if (!pub.tentar_na_hora) partes.push('um "Verificar" por questão em cada tentativa');
  else if (pub.limite_verificar) partes.push(`até ${pub.limite_verificar} "Verificar" por questão em cada tentativa`);
  return partes.join(' · ');
}

function cartaoResumo(pub, aoTentarDeNovo) {
  const r = pub.resumo;
  const podeDeNovo = pub.pode_mais && !pub.todas_certas;
  return el('section', { className: 'cartao extra-resumo' },
    el('h2', {}, `Resumo da tentativa ${r.numero}`),
    el('p', {}, el('strong', {}, `${r.acertos} de ${r.total}`), ' questões certas.',
      pub.xp_ganho.total ? ` Nesta atividade você já ganhou ${pub.xp_ganho.total} XP da turma${pub.xp_ganho.bonus ? `, com ${pub.xp_ganho.bonus} de bônus` : ''}.` : ''),
    el('ul', {}, r.questoes.map(q => el('li', {}, `${q.certa ? '✓' : '✗'} ${q.titulo}`,
      q.certa_antes ? ' (já estava certa)' : q.verificacoes ? ` (${plural(q.verificacoes, '"Verificar"', '"Verificar"')})` : ' (não respondida)'))),
    pub.todas_certas ? el('p', {}, 'Você acertou todas!')
      : podeDeNovo ? el('p', {}, pub.tentativas_sobrando === null ? 'Você pode tentar de novo as que errou.'
        : `Você ainda tem ${plural(pub.tentativas_sobrando, 'tentativa', 'tentativas')}. Na próxima, refaz só as que errou.`)
        : null,
    podeDeNovo ? el('button', { type: 'button', className: 'botao', onclick: aoTentarDeNovo }, 'Tentar de novo') : null);
}

async function paginaAtividade(id) {
  let pub;
  try { pub = await api.extra(id); } catch (e) {
    if (e.status === 404) return telaNaoEncontrada();
    return layoutApp(el('div', {}, el('p', { className: 'aviso erro' }, e.message),
      el('a', { className: 'botao', href: '#extras' }, 'Voltar')), { ativo: 'extras' });
  }
  const raiz = el('div', { className: 'pagina-extras' });
  const aviso = el('div', { className: 'aviso erro', role: 'alert', hidden: true });

  async function acao(chamada) {
    aviso.hidden = true;
    try { pub = await chamada(); desenhar(); }
    catch (e) { aviso.textContent = e.message; aviso.hidden = false; }
  }
  async function redesenhar(itemId, r) {
    pub = await api.extra(id);
    desenhar();
    const cartao = raiz.querySelector(`[data-item="${itemId}"]`);
    if (cartao && r) cartao.append(retornoDoVerificar(r));
    if (r?.tentativa_terminou) raiz.querySelector('.extra-resumo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function desenhar() {
    let numero = 0;
    const cartoes = pub.itens.map(i => {
      const c = i.tipo === 'material' ? cartaoMaterial(i, pub.id) : cartaoQuestao(i, pub, ++numero, redesenhar);
      c.dataset.item = i.id;
      return c;
    });
    const terminar = pub.momento === 'em_andamento' ? el('button', { type: 'button', className: 'botao secundario', onclick: async () => {
      const ok = await confirmar({ titulo: 'Terminar esta tentativa?', rotulo: 'Terminar',
        texto: 'As questões que você não verificou contam como não feitas nesta tentativa.' });
      if (ok) await acao(() => api.terminarTentativa(id));
    } }, 'Terminar tentativa') : null;
    const gabarito = pub.pode_mais && !pub.todas_certas ? el('button', { type: 'button', className: 'botao secundario', onclick: async () => {
      const ok = await confirmar({ titulo: 'Ver o gabarito?', rotulo: 'Ver gabarito', perigo: true,
        texto: 'Se você ver o gabarito, não vai poder enviar esta atividade de novo. O XP que você já ganhou continua seu.' });
      if (ok) await acao(() => api.verGabarito(id));
    } }, 'Ver gabarito') : null;
    trocar(raiz,
      el('p', {}, el('a', { href: '#extras' }, '← Atividades da turma')),
      el('h1', {}, pub.titulo),
      el('p', { className: 'texto-2' }, prazo(pub), ' · ', regrasEmPalavras(pub),
        pub.tentativa ? ` · você está na tentativa ${pub.tentativa}` : ''),
      aviso,
      el('details', { className: 'descritivo-dobra', open: !pub.tentativas_usadas }, el('summary', {}, 'Como funciona o XP desta atividade'),
        caixaDescritivo(pub.como_funciona, '')),
      pub.motivo ? el('p', { className: 'aviso' }, pub.motivo, ' As respostas certas aparecem em cada questão.') : null,
      pub.resumo && pub.momento !== 'em_andamento' ? cartaoResumo(pub, () => acao(() => api.tentarDeNovo(id))) : null,
      ...cartoes,
      terminar || gabarito ? el('div', { className: 'licao-acoes extra-rodape' }, terminar, gabarito) : null);
  }
  desenhar();
  return layoutApp(raiz, { ativo: 'extras' });
}

export function paginaExtras(id) {
  if (id === undefined || id === '') return paginaLista();
  return /^\d+$/.test(id) ? paginaAtividade(Number(id)) : telaNaoEncontrada();
}
