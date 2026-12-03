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
  let lista;
  try { lista = await api.extras(); } catch (e) {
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
  return layoutApp(el('div', { className: 'pagina-extras' },
    el('h1', {}, 'Atividades da turma'),
    el('p', { className: 'texto-2' }, 'Materiais e exercícios que o seu professor publicou para a sua turma. Eles não mudam a trilha: são para praticar mais.'),
    conteudo), { ativo: 'extras' });
}

function componenteDaQuestao(q, aoMudar) {
  if (q.tipo === 'multipla_escolha') return criarMultiplaEscolha(q, aoMudar, { teclas: false });
  if (q.tipo === 'completar') return criarCompletar(q, aoMudar);
  if (q.tipo === 'montar') return criarMontar(q, aoMudar);
  return criarEditor(q, aoMudar); // programa e achar_erro: o aluno escreve (ou conserta) o código
}

function retornoDoVerificar(r) {
  const falhou = (r.casos || []).filter(c => !c.passou);
  return el('div', { className: `batalha-retorno ${r.correto ? 'retorno-certo' : 'retorno-errado'}` },
    el('p', {}, el('strong', {}, r.correto ? 'Certo!' : 'Ainda não.')),
    r.total ? el('p', {}, `${r.passados} de ${r.total} testes passaram.`) : null,
    r.mensagem && !r.correto ? el('p', {}, r.mensagem) : null,
    r.aviso ? el('p', {}, r.aviso) : null,
    r.explicacao ? el('p', {}, r.explicacao) : null,
    ...falhou.map(c => el('p', { className: 'jogador-legenda' }, c.visivel === false
      ? `Um teste escondido falhou${c.erro ? ` (${c.erro})` : ''}.`
      : `Com a entrada "${c.entrada}" era para sair "${c.esperado}", saiu "${c.obtido || c.erro || '(nada)'}".`)));
}

function cartaoMaterial(m, pubId) {
  return el('article', { className: 'cartao extra-atividade' },
    el('p', { className: 'faixa-rotulo' }, 'Material'),
    m.titulo ? el('h2', {}, m.titulo) : null,
    m.pdf ? el('p', {}, el('a', { className: 'botao secundario', href: `/api/extras/${pubId}/pdf`, target: '_blank', rel: 'noopener' },
      icone('livro', { tamanho: 18 }), 'Abrir o PDF')) : null,
    m.texto ? el('div', { className: 'extra-material' }, textoRico(m.texto)) : null);
}

function cartaoQuestao(q, pub, numero) {
  const verificar = el('button', { type: 'button', className: 'botao', disabled: true }, 'Verificar');
  const resposta = componenteDaQuestao(q, () => { verificar.disabled = !resposta.pronta(); });
  const retorno = el('div', { className: 'extra-retorno', 'aria-live': 'polite' });
  const selo = el('span', { className: 'selo-certa', hidden: !q.certa }, icone('certo', { tamanho: 16 }), 'Você já acertou');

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
    catch (e) { retorno.replaceChildren(el('p', { className: 'aviso erro' }, e.message)); }
    desenharDica();
  });
  desenharDica();

  verificar.addEventListener('click', async () => {
    verificar.disabled = true; verificar.textContent = 'Verificando…';
    try {
      const r = await api.verificarExtra(pub.id, q.id, resposta.resposta() ?? '');
      tocar(r.correto ? 'golpe' : 'dano');
      if (r.correto) selo.hidden = false;
      trocar(retorno, retornoDoVerificar(r));
    } catch (e) {
      trocar(retorno, el('p', { className: 'aviso erro' }, e.message));
    }
    verificar.textContent = 'Verificar'; verificar.disabled = !resposta.pronta();
  });

  return el('article', { className: 'cartao extra-atividade' },
    el('p', { className: 'faixa-rotulo' }, `Questão ${numero} · ${q.nome_tipo}`, selo),
    el('h2', {}, q.titulo),
    textoRico(q.enunciado),
    q.exemplos?.length ? el('div', { className: 'exemplos' }, q.exemplos.map(x => el('div', { className: 'exemplo' },
      el('p', { className: 'jogador-legenda' }, 'Entrada'), el('pre', { className: 'codigo-bloco' }, el('code', {}, x.entrada || '(nada)')),
      el('p', { className: 'jogador-legenda' }, 'Saída esperada'), el('pre', { className: 'codigo-bloco' }, el('code', {}, x.saida))))) : null,
    q.casos_escondidos ? el('p', { className: 'jogador-legenda' }, `E mais ${plural(q.casos_escondidos, 'teste escondido', 'testes escondidos')}.`) : null,
    resposta.elemento,
    listaDicas,
    el('div', { className: 'licao-acoes' }, botaoDica, verificar),
    retorno);
}

async function paginaAtividade(id) {
  let pub;
  try { pub = await api.extra(id); } catch (e) {
    if (e.status === 404) return telaNaoEncontrada();
    return layoutApp(el('div', {}, el('p', { className: 'aviso erro' }, e.message),
      el('a', { className: 'botao', href: '#extras' }, 'Voltar')), { ativo: 'extras' });
  }
  let numero = 0;
  const cartoes = pub.itens.map(i => i.tipo === 'material' ? cartaoMaterial(i, pub.id) : cartaoQuestao(i, pub, ++numero));
  return layoutApp(el('div', { className: 'pagina-extras' },
    el('p', {}, el('a', { href: '#extras' }, '← Atividades da turma')),
    el('h1', {}, pub.titulo),
    el('p', { className: 'texto-2' }, prazo(pub)),
    ...cartoes), { ativo: 'extras' });
}

export function paginaExtras(id) {
  if (id === undefined || id === '') return paginaLista();
  return /^\d+$/.test(id) ? paginaAtividade(Number(id)) : telaNaoEncontrada();
}
