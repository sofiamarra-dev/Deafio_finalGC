/* Aba "Atividades": a biblioteca do professor (rascunhos e prontas), com criar do zero e importar JSON ou PDF.
   A biblioteca não é de turma nenhuma: a turma só entra na hora de publicar. */
import { el, irPara, plural, trocar } from '../../util.js';
import { api } from '../../api.js';
import { botaoConfirmar, quando, secao } from './comum.js';

const NOME_ESTADO = { rascunho: 'Rascunho', pronta: 'Pronta' };
const NOME_ORIGEM = { zero: 'criada do zero', json: 'importada de JSON', pdf: 'importada de PDF', ia: 'gerada por IA' };

function lerComoBase64(arquivo) {
  return new Promise((ok, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => falhou(new Error('Não consegui ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

function linhaAtividade(a, base, redesenhar) {
  return el('li', {},
    el('div', { className: 'turma-dados' },
      el('a', { href: `#${base}/edicao/${a.id}` }, el('strong', {}, a.titulo)),
      el('span', { className: 'selo-estado', 'data-estado': a.estado }, NOME_ESTADO[a.estado]),
      el('div', { className: 'turma-info' }, `${plural(a.questoes, 'questão', 'questões')} · ${a.xp_total} XP` +
        (a.itens > a.questoes ? ` · ${plural(a.itens - a.questoes, 'material', 'materiais')}` : '') +
        ` · ${NOME_ORIGEM[a.origem] || ''} · mudou ${quando(a.atualizada_em)}`)),
    el('div', { className: 'turma-codigo' },
      el('a', { className: 'botao secundario pequeno', href: `#${base}/edicao/${a.id}` }, 'Editar'),
      botaoConfirmar('Apagar', async () => { await api.apagarAtividade(a.id); redesenhar(); }, { pergunta: 'Tocar de novo para apagar' })));
}

function painelDaIa(a, base) {
  /* A IA respondeu com problemas: o professor vê o que veio e os erros antes de abrir o editor. */
  return el('div', { className: 'aviso' },
    el('strong', {}, a.ia.entendeu ? 'A IA gerou o rascunho, mas ele tem problemas para corrigir no editor:'
      : 'A IA não deu certo desta vez. O PDF foi lido do jeito normal, sem IA:'),
    el('ul', {}, a.ia.problemas.map(p => el('li', {}, p))),
    a.ia.resposta_bruta ? el('details', {}, el('summary', {}, 'Ver o que a IA mandou'),
      el('pre', { className: 'codigo-bloco' }, el('code', {}, a.ia.resposta_bruta))) : null,
    el('p', {}, el('a', { className: 'botao', href: `#${base}/edicao/${a.id}` }, 'Abrir o rascunho no editor')));
}

function formularioImportar(base, ia) {
  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const arquivo = el('input', { type: 'file', accept: '.pdf,.json,application/pdf,application/json', required: true });
  const titulo = el('input', { maxLength: 100, placeholder: 'Opcional: título (PDF)' });
  const importar = el('button', { className: 'botao', type: 'submit' }, 'Importar');
  const usarIa = ia.ligada ? el('input', { type: 'checkbox' }) : null;
  const resultadoIa = el('div', {});
  const form = el('form', { className: 'form-extras' },
    el('label', { className: 'campo' }, 'Arquivo (.json ou .pdf, até 10 MB)', arquivo),
    el('label', { className: 'campo' }, 'Título', titulo),
    usarIa ? el('label', { className: 'caixinha' }, usarIa, ` Gerar questões com IA (só PDF, até ${ia.maximo_paginas} páginas; `
      + `${ia.usadas_hoje} de ${ia.maximo_por_dia} usadas hoje). O resultado entra como rascunho para você revisar.`) : null,
    el('p', { className: 'texto-2' }, 'Envie só material seu ou que você tem direito de usar com a turma. '
      + (ia.ligada ? 'Com "Gerar questões com IA" marcado, o texto do PDF é enviado a um serviço de IA fora daqui: '
        + 'não mande material com dados de alunos.' : '')),
    importar);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    const f = arquivo.files[0];
    if (!f) return;
    aviso.hidden = true; trocar(resultadoIa); importar.disabled = true;
    importar.textContent = usarIa?.checked ? 'A IA está lendo o PDF…' : 'Importando…';
    try {
      if (f.size > 10 * 1024 * 1024) throw new Error('O arquivo passou de 10 MB.');
      const a = await api.importarAtividade({ nome_arquivo: f.name, titulo: titulo.value, conteudo_base64: await lerComoBase64(f),
        usar_ia: !!usarIa?.checked });
      if (a.ia && a.ia.problemas.length) {
        trocar(resultadoIa, painelDaIa(a, base));
        importar.disabled = false; importar.textContent = 'Importar';
        return;
      }
      irPara(`${base}/edicao/${a.id}`); // entra como rascunho: o professor revisa no editor
      return;
    } catch (e) {
      aviso.className = 'aviso erro';
      trocar(aviso, el('strong', {}, e.problemas.length > 1 ? 'O arquivo tem problemas. Nada foi importado:' : e.message),
        e.problemas.length > 1 ? el('ul', {}, e.problemas.map(p => el('li', {}, p))) : null);
    }
    aviso.hidden = false; importar.disabled = false; importar.textContent = 'Importar';
  });

  const exemplo = el('pre', { className: 'codigo-bloco', hidden: true });
  const verExemplo = el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
    if (!exemplo.textContent) exemplo.textContent = JSON.stringify(await api.exemploAtividade(), null, 2);
    exemplo.hidden = !exemplo.hidden;
  } }, 'Ver exemplo de JSON');
  return el('div', {},
    form, aviso, resultadoIa,
    el('details', { className: 'extras-ajuda' }, el('summary', {}, 'Como preparar o arquivo'),
      el('ul', {},
        el('li', {}, el('strong', {}, 'JSON: '), 'uma atividade com "formato": 1, "titulo", "xp_padrao" (opcional) e a lista "itens". ',
          'Cada item tem um "tipo": material, multipla_escolha, completar, montar, achar_erro ou programa. ',
          'Os campos são os mesmos dos exercícios da trilha. Datas, prazo e recompensas não vão no arquivo: são escolhidos ao publicar.'),
        el('li', {}, el('strong', {}, 'PDF: '), 'o texto vira um material, e as questões de múltipla escolha com gabarito viram questões. Formato:'),
        el('pre', { className: 'codigo-bloco' }, el('code', {}, '1) Qual comando mostra um texto na tela?\na) input\nb) print\nc) len\nResposta: b'))),
      verExemplo, exemplo));
}

const FILTROS = [['todas', 'Todas'], ['no_ar', 'No ar'], ['agendada', 'Agendadas'], ['encerrada', 'Encerradas'], ['arquivada', 'Arquivadas']];

async function publicacoesDaTurma(turma, base) {
  const pubs = await api.publicacoesDaTurma(turma.id).catch(() => []);
  const lista = el('ul', { className: 'lista-extras-professor' });
  const desenhar = filtro => {
    const escolhidas = pubs.filter(p => filtro === 'todas' || p.status === filtro);
    trocar(lista, ...(escolhidas.length ? escolhidas.map(p => el('li', {},
      el('div', { className: 'turma-dados' },
        el('a', { href: `#${base}/edicao/publicacao/${p.id}` }, el('strong', {}, p.titulo)),
        el('span', { className: 'selo-estado', 'data-estado': p.status }, p.rotulo_status),
        el('div', { className: 'turma-info' }, `${plural(p.questoes, 'questão', 'questões')} · ${p.xp_total} XP · `
          + plural(p.alunos_que_responderam, 'aluno respondeu', 'alunos responderam'))),
      el('div', { className: 'turma-codigo' },
        el('a', { className: 'botao secundario pequeno', href: `#${base}/edicao/publicacao/${p.id}` }, 'Acompanhar'))))
      : [el('li', { className: 'turma-vazio' }, pubs.length ? 'Nenhuma publicação com este status.'
        : 'Nada publicado nesta turma ainda. Abra uma atividade pronta da biblioteca e publique.')]));
  };
  const filtro = el('select', { 'aria-label': 'Filtrar por status', onchange: () => desenhar(filtro.value) },
    FILTROS.map(([valor, nome]) => el('option', { value: valor }, nome)));
  desenhar('todas');
  return secao(`Publicações em ${turma.nome}`, el('label', { className: 'campo filtro-publicacoes' }, 'Mostrar', filtro), lista);
}

export async function abaAtividades({ turma }) {
  const base = turma ? `professor/turma/${turma.id}` : 'professor';
  const lista = el('ul', { className: 'lista-extras-professor' });
  async function desenhar() {
    const atividades = await api.biblioteca().catch(() => []);
    trocar(lista, ...(atividades.length ? atividades.map(a => linhaAtividade(a, base, desenhar))
      : [el('li', { className: 'turma-vazio' }, 'Sua biblioteca está vazia. Crie uma atividade do zero ou importe um arquivo.')]));
  }
  await desenhar();
  const criar = el('button', { type: 'button', className: 'botao', onclick: async evento => {
    evento.target.disabled = true;
    try { const a = await api.criarAtividade(); irPara(`${base}/edicao/${a.id}`); }
    catch (erro) { evento.target.disabled = false; alert(erro.message); }
  } }, '+ Criar do zero');
  return el('div', { className: 'painel-turma' },
    turma ? await publicacoesDaTurma(turma, base) : null,
    secao('Biblioteca', el('p', { className: 'texto-2' }, 'Suas atividades, sem turma. Uma atividade pode ser usada em várias turmas.'),
      el('div', { className: 'acoes-biblioteca' }, criar), lista),
    secao('Importar JSON ou PDF', formularioImportar(base, await api.situacaoIa().catch(() => ({ ligada: false })))));
}
