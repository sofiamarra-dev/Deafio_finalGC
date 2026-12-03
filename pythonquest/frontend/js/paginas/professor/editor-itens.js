/* Editor do conteúdo de uma atividade: título, XP padrão e a lista de itens (questões de todos os tipos e materiais).
   Edita um documento no formato JSON da importação (servicos/biblioteca.py). Quem valida e salva é o servidor:
   aqui só se monta o documento e se mostra o que o servidor disse que falta.
   Uma parte por tipo (PARTES_DO_TIPO): tipo novo = uma função nova lá. */
import { el, plural, trocar } from '../../util.js';

const NOME_TIPO = { material: 'Material', multipla_escolha: 'Múltipla escolha', completar: 'Completar código',
  montar: 'Montar o programa', achar_erro: 'Encontrar o erro', programa: 'Escrever programa' };
const EH_QUESTAO = tipo => tipo !== 'material';
let contador = 0;
const novoNome = prefixo => `${prefixo}-${++contador}`;

/* ---------- Campos pequenos (cada um escreve direto no objeto e avisa que mudou) ---------- */

function campoTexto(rotulo, obj, chave, mudou, { multilinha = false, codigo = false, ajuda = '', max = 20000, linhas = 4, placeholder = '' } = {}) {
  const atributos = { value: obj[chave] ?? '', maxLength: max, placeholder, spellcheck: !codigo,
    className: codigo ? 'entrada-codigo' : '', oninput: e => { obj[chave] = e.target.value; mudou(); } };
  const entrada = multilinha ? el('textarea', { ...atributos, rows: linhas }) : el('input', atributos);
  return el('label', { className: 'campo' }, rotulo, entrada, ajuda ? el('small', { className: 'campo-ajuda' }, ajuda) : null);
}

function listaDeTextos(rotulo, obj, chave, mudou, { codigo = false, rotuloNovo = 'Adicionar', max = 2000, limite = 10, ajuda = '' } = {}) {
  const caixa = el('div', { className: 'campo lista-editor' });
  const desenhar = () => {
    obj[chave] = obj[chave] || [];
    trocar(caixa, el('span', {}, rotulo), ajuda ? el('small', { className: 'campo-ajuda' }, ajuda) : null,
      ...obj[chave].map((valor, i) => el('div', { className: 'linha-editor' },
        el('input', { value: valor, maxLength: max, className: codigo ? 'entrada-codigo' : '', spellcheck: !codigo,
          'aria-label': `${rotulo} ${i + 1}`, oninput: e => { obj[chave][i] = e.target.value; mudou(); } }),
        el('button', { type: 'button', className: 'botao secundario pequeno', 'aria-label': 'Remover',
          onclick: () => { obj[chave].splice(i, 1); desenhar(); mudou(); } }, '✕'))),
      obj[chave].length < limite ? el('button', { type: 'button', className: 'botao secundario pequeno',
        onclick: () => { obj[chave].push(''); desenhar(); mudou(); caixa.querySelector('.linha-editor:last-of-type input')?.focus(); } }, rotuloNovo) : null);
  };
  desenhar();
  return caixa;
}

function editorAlternativas(item, mudou) {
  const caixa = el('fieldset', { className: 'campo lista-editor' });
  const grupo = novoNome('certa');
  const desenhar = () => {
    item.alternativas = item.alternativas || [];
    trocar(caixa, el('legend', {}, 'Alternativas (marque a certa)'),
      ...item.alternativas.map((a, i) => el('div', { className: 'alternativa-editor' },
        el('label', { className: 'marcar-certa', title: 'Esta é a certa' },
          el('input', { type: 'radio', name: grupo, checked: !!a.correta, onchange: () => {
            item.alternativas.forEach((x, j) => { x.correta = j === i; }); mudou();
          } }), 'Certa'),
        el('input', { value: a.texto || '', placeholder: `Alternativa ${i + 1}`, maxLength: 1000, 'aria-label': `Texto da alternativa ${i + 1}`,
          oninput: e => { a.texto = e.target.value; mudou(); } }),
        el('input', { value: a.explicacao || '', placeholder: 'Explicação (aparece depois de responder)', maxLength: 2000,
          'aria-label': `Explicação da alternativa ${i + 1}`, oninput: e => { a.explicacao = e.target.value; mudou(); } }),
        el('button', { type: 'button', className: 'botao secundario pequeno', 'aria-label': 'Remover alternativa',
          onclick: () => { item.alternativas.splice(i, 1); desenhar(); mudou(); } }, '✕'))),
      item.alternativas.length < 6 ? el('button', { type: 'button', className: 'botao secundario pequeno',
        onclick: () => { item.alternativas.push({ texto: '', correta: false, explicacao: '' }); desenhar(); mudou(); } }, '+ Alternativa') : null);
  };
  desenhar();
  return caixa;
}

function editorCasos(item, mudou) {
  const caixa = el('fieldset', { className: 'campo lista-editor' });
  const desenhar = () => {
    item.casos = item.casos || [];
    const modo = item.modo_teste || 'stdin';
    const rotuloEntrada = modo === 'funcao' ? 'Argumentos (lista Python)' : modo === 'variavel' ? 'Valor da variável' : 'Entrada (o que é digitado)';
    const rotuloSaida = modo === 'funcao' ? 'Valor devolvido' : 'Saída esperada';
    trocar(caixa, el('legend', {}, 'Casos de teste'),
      el('small', { className: 'campo-ajuda' }, 'O programa do aluno roda com cada entrada e precisa dar a saída esperada. Os visíveis viram exemplos na tela do aluno.'),
      ...item.casos.map((c, i) => el('div', { className: 'caso-editor' },
        el('label', { className: 'campo' }, rotuloEntrada, el('textarea', { rows: 2, className: 'entrada-codigo', value: c.entrada || '', spellcheck: false,
          oninput: e => { c.entrada = e.target.value; mudou(); } })),
        el('label', { className: 'campo' }, rotuloSaida, el('textarea', { rows: 2, className: 'entrada-codigo', value: c.saida || '', spellcheck: false,
          oninput: e => { c.saida = e.target.value; mudou(); } })),
        el('label', { className: 'marcar-certa' }, el('input', { type: 'checkbox', checked: !!c.visivel,
          onchange: e => { c.visivel = e.target.checked; mudou(); } }), 'Visível'),
        el('button', { type: 'button', className: 'botao secundario pequeno', 'aria-label': 'Remover caso',
          onclick: () => { item.casos.splice(i, 1); desenhar(); mudou(); } }, '✕'))),
      item.casos.length < 20 ? el('button', { type: 'button', className: 'botao secundario pequeno',
        onclick: () => { item.casos.push({ entrada: '', saida: '', visivel: !item.casos.length }); desenhar(); mudou(); } }, '+ Caso de teste') : null);
  };
  desenhar();
  caixa.redesenhar = desenhar;
  return caixa;
}

function editorModo(item, mudou, casos) {
  item.modo_teste = item.modo_teste || 'stdin';
  const nome = el('div');
  const desenharNome = () => trocar(nome, ...[
    item.modo_teste === 'funcao' ? campoTexto('Nome da função', item, 'funcao', mudou, { max: 60, placeholder: 'ex.: dobro' })
      : item.modo_teste === 'variavel' ? campoTexto('Nome da variável', item, 'variavel', mudou, { max: 60, placeholder: 'ex.: idade' }) : null
  ].filter(Boolean));
  const select = el('select', { onchange: e => { item.modo_teste = e.target.value; desenharNome(); casos.redesenhar(); mudou(); } },
    [['stdin', 'Entrada digitada (input)'], ['funcao', 'Chama uma função'], ['variavel', 'Troca o valor de uma variável']]
      .map(([v, t]) => el('option', { value: v, selected: item.modo_teste === v }, t)));
  desenharNome();
  return el('div', { className: 'editor-duas' }, el('label', { className: 'campo' }, 'Como testar', select), nome);
}

/* ---------- Partes de cada tipo ---------- */

const PARTES_DO_TIPO = {
  material: (item, mudou, { temPdf }) => [
    campoTexto('Texto do material', item, 'texto', mudou, { multilinha: true, linhas: 10, max: 100000,
      ajuda: 'Use ``` em volta de código e **...** para destacar.' }),
    temPdf ? el('label', { className: 'marcar-certa' }, el('input', { type: 'checkbox', checked: !!item.pdf,
      onchange: e => { item.pdf = e.target.checked; mudou(); } }), 'Mostrar o PDF original para o aluno') : null],
  multipla_escolha: (item, mudou) => [editorAlternativas(item, mudou)],
  completar: (item, mudou) => {
    const casos = editorCasos(item, mudou);
    return [campoTexto('Código com a lacuna ___', item, 'codigo_inicial', mudou, { multilinha: true, codigo: true, max: 5000,
      ajuda: 'Escreva ___ (três sublinhados) onde o aluno completa. Uma lacuna só.' }),
      listaDeTextos('Sugestões para a lacuna', item, 'blocos', mudou, { codigo: true, rotuloNovo: '+ Sugestão', max: 500,
        ajuda: 'Opcional. Aparecem como botões para o aluno tocar.' }),
      editorModo(item, mudou, casos), casos];
  },
  montar: (item, mudou) => {
    const casos = editorCasos(item, mudou);
    return [campoTexto('Solução (cada linha vira uma peça)', item, 'solucao', mudou, { multilinha: true, codigo: true, max: 5000,
      ajuda: 'O aluno recebe as linhas embaralhadas. Pelo menos 3 linhas. O recuo conta.' }),
      listaDeTextos('Peças falsas', item, 'distratores', mudou, { codigo: true, rotuloNovo: '+ Peça falsa', max: 500,
        ajuda: 'Opcional. Linhas que não servem, para o aluno não montar só por eliminação.' }),
      editorModo(item, mudou, casos), casos];
  },
  achar_erro: (item, mudou) => {
    const casos = editorCasos(item, mudou);
    return [campoTexto('Código com o erro', item, 'codigo_inicial', mudou, { multilinha: true, codigo: true, max: 5000,
      ajuda: 'O aluno começa por este código e precisa consertar.' }),
      campoTexto('Solução (só para você)', item, 'solucao', mudou, { multilinha: true, codigo: true, max: 5000,
        ajuda: 'Opcional. O aluno só vê depois, no gabarito.' }),
      editorModo(item, mudou, casos), casos];
  },
  programa: (item, mudou) => {
    const casos = editorCasos(item, mudou);
    return [campoTexto('Código inicial', item, 'codigo_inicial', mudou, { multilinha: true, codigo: true, max: 5000,
      ajuda: 'Opcional. O que já vem escrito no editor do aluno.' }),
      campoTexto('Solução (só para você)', item, 'solucao', mudou, { multilinha: true, codigo: true, max: 5000,
        ajuda: 'Opcional. O aluno só vê depois, no gabarito.' }),
      editorModo(item, mudou, casos), casos];
  }
};

function itemNovo(tipo) {
  const base = { tipo, titulo: '' };
  if (tipo === 'material') return { ...base, texto: '', pdf: false };
  const questao = { ...base, enunciado: '', dicas: [], explicacao: '', xp: null };
  if (tipo === 'multipla_escolha') return { ...questao, alternativas: [{ texto: '', correta: true, explicacao: '' }, { texto: '', correta: false, explicacao: '' }] };
  return { ...questao, codigo_inicial: tipo === 'completar' ? '___' : '', solucao: '', modo_teste: 'stdin', funcao: '', variavel: '',
    blocos: [], distratores: [], casos: [{ entrada: '', saida: '', visivel: true }] };
}

/* ---------- O editor ---------- */

/* doc: o documento (é alterado no lugar). aoMudar(): chamado a cada mudança. temPdf: a atividade veio de um PDF.
   Devolve { elemento, atualizarProblemas(lista) }. */
export function montarEditor(doc, { aoMudar, temPdf = false, travados = {} } = {}) {
  doc.itens = doc.itens || [];
  const total = el('strong');
  const xpDe = item => (item.xp ?? null) !== null && item.xp !== '' ? Number(item.xp) || 0 : Number(doc.xp_padrao) || 0;
  const atualizarTotal = () => {
    const questoes = doc.itens.filter(i => EH_QUESTAO(i.tipo));
    total.textContent = `${questoes.reduce((s, i) => s + xpDe(i), 0)} XP em ${plural(questoes.length, 'questão', 'questões')}`;
    document.querySelectorAll('.campo-xp input').forEach(c => { c.placeholder = `${doc.xp_padrao || 0} (padrão)`; });
  };
  const mudou = () => { atualizarTotal(); aoMudar?.(); };
  const lista = el('ol', { className: 'itens-editor' });

  function cartaoItem(item, i) {
    const eQuestao = EH_QUESTAO(item.tipo);
    const mover = (de, para) => { const [x] = doc.itens.splice(de, 1); doc.itens.splice(para, 0, x); desenharItens(); mudou(); };
    const partes = PARTES_DO_TIPO[item.tipo];
    const travado = travados[item.id];
    const corpo = partes ? [
      campoTexto('Título', item, 'titulo', mudou, { max: 100 }),
      eQuestao ? campoTexto('Enunciado', item, 'enunciado', mudou, { multilinha: true, linhas: 5,
        ajuda: 'Use ``` em volta de código e **...** para destacar o que o aluno precisa fazer.' }) : null,
      ...partes(item, mudou, { temPdf }),
      eQuestao ? listaDeTextos('Dicas', item, 'dicas', mudou, { rotuloNovo: '+ Dica', limite: 5,
        ajuda: 'O aluno abre uma por vez.' }) : null,
      eQuestao ? campoTexto('Explicação', item, 'explicacao', mudou, { multilinha: true, linhas: 3, max: 5000,
        ajuda: 'Aparece quando o aluno acerta ou quando não pode mais tentar.' }) : null,
      eQuestao ? el('label', { className: 'campo campo-xp' }, 'XP desta questão',
        el('input', { type: 'number', min: 1, max: 1000, value: item.xp ?? '', placeholder: `${doc.xp_padrao || 0} (padrão)`,
          disabled: !!travado, title: travado || '',
          oninput: e => { item.xp = e.target.value === '' ? null : Number(e.target.value); mudou(); } }),
        el('small', { className: 'campo-ajuda' }, travado || 'Vazio = usa o XP padrão da atividade.')) : null
    ] : [el('p', { className: 'aviso erro' }, `Tipo "${item.tipo}" desconhecido. Apague este item e crie outro.`)];
    return el('li', { className: 'cartao item-editor', id: `item-${i + 1}` },
      el('header', { className: 'item-editor-topo' },
        el('strong', {}, `${eQuestao ? 'Questão' : 'Material'} ${i + 1} · ${NOME_TIPO[item.tipo] || item.tipo}`),
        el('div', { className: 'item-editor-acoes' },
          el('button', { type: 'button', className: 'botao secundario pequeno', disabled: i === 0, 'aria-label': 'Subir', onclick: () => mover(i, i - 1) }, '↑'),
          el('button', { type: 'button', className: 'botao secundario pequeno', disabled: i === doc.itens.length - 1, 'aria-label': 'Descer', onclick: () => mover(i, i + 1) }, '↓'),
          el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () => {
            doc.itens.splice(i, 1); desenharItens(); mudou();
          } }, 'Apagar'))),
      ...corpo);
  }

  function desenharItens() {
    trocar(lista, ...(doc.itens.length ? doc.itens.map(cartaoItem)
      : [el('li', { className: 'cartao vazio' }, el('p', {}, 'Nenhum item ainda. Adicione uma questão ou um material abaixo.'))]));
    atualizarTotal();
  }

  const tipoNovo = el('select', { 'aria-label': 'Tipo do item novo' }, Object.entries(NOME_TIPO).map(([v, t]) => el('option', { value: v }, t)));
  const adicionar = el('div', { className: 'adicionar-item' }, tipoNovo,
    el('button', { type: 'button', className: 'botao', onclick: () => {
      doc.itens.push(itemNovo(tipoNovo.value)); desenharItens(); mudou();
      lista.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      lista.lastElementChild?.querySelector('input')?.focus({ preventScroll: true });
    } }, '+ Adicionar item'));

  const problemas = el('div', { className: 'problemas-editor', role: 'status' });
  const atualizarProblemas = lista => {
    trocar(problemas, ...(lista.length
      ? [el('strong', {}, `Falta para ficar pronta (${lista.length}):`), el('ul', {}, lista.map(p => el('li', {}, p)))]
      : [el('strong', { className: 'tudo-certo' }, '✓ Tudo certo: a atividade passa no validador.')]));
  };

  const cabecalho = el('section', { className: 'cartao cabecalho-editor' },
    el('div', { className: 'editor-duas' },
      campoTexto('Título da atividade', doc, 'titulo', mudou, { max: 100 }),
      el('label', { className: 'campo' }, 'XP padrão das questões',
        el('input', { type: 'number', min: 1, max: 1000, value: doc.xp_padrao ?? 100, disabled: !!travados._padrao, title: travados._padrao || '',
          oninput: e => { doc.xp_padrao = e.target.value === '' ? null : Number(e.target.value); mudou(); } }),
        el('small', { className: 'campo-ajuda' }, travados._padrao || 'Vale para as questões sem valor próprio. Mudou aqui, elas acompanham.'))),
    el('p', { className: 'total-editor' }, 'Total: ', total, el('small', { className: 'texto-2' }, ' (o valor que vale é calculado pelo servidor)')));

  desenharItens();
  return { elemento: el('div', { className: 'editor-atividade' }, cabecalho, problemas, lista, adicionar), atualizarProblemas };
}
