/* Aba "Atividades extras" (versão antiga, de antes da biblioteca): o professor importa um PDF ou um JSON
   para uma das turmas. Será trocada pela aba "Atividades" (biblioteca e publicação). */
import { el, plural } from '../../util.js';
import { api } from '../../api.js';

const NOME_TIPO = { material: 'Material', multipla_escolha: 'Múltipla escolha', programa: 'Programa' };

function lerComoBase64(arquivo) {
  return new Promise((ok, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => falhou(new Error('Não consegui ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

export async function abaExtrasAntigas({ turmas, turma: atual }) {
  const secao = el('section', { className: 'cartao extras-professor' });
  const nomeTurma = Object.fromEntries(turmas.map(t => [t.id, t.nome]));
  const listaExtras = el('ul', { className: 'lista-extras-professor' });
  const aviso = el('p', { className: 'aviso', role: 'status', hidden: true });

  async function desenharLista() {
    const extras = await api.extrasDoProfessor().catch(() => []);
    listaExtras.replaceChildren(...(extras.length ? extras.map(x => {
      const apagar = el('button', { type: 'button', className: 'botao secundario pequeno' }, 'Apagar');
      let pedindo = false;
      apagar.addEventListener('click', async () => {
        if (!pedindo) { pedindo = true; apagar.textContent = 'Tocar de novo para apagar'; setTimeout(() => { pedindo = false; apagar.textContent = 'Apagar'; }, 3000); return; }
        await api.apagarExtra(x.id).catch(() => null);
        desenharLista();
      });
      return el('li', {},
        el('div', { className: 'turma-dados' }, el('strong', {}, x.titulo),
          el('div', { className: 'turma-info' }, `${NOME_TIPO[x.tipo]} · ${nomeTurma[x.turma_id] || 'turma'} · ${plural(x.alunos_que_fizeram, 'aluno fez', 'alunos fizeram')}`)),
        el('div', { className: 'turma-codigo' },
          x.tem_pdf ? el('a', { className: 'botao secundario pequeno', href: `/api/extras/${x.id}/pdf`, target: '_blank', rel: 'noopener' }, 'Ver PDF') : null,
          apagar));
    }) : [el('li', { className: 'turma-vazio' }, 'Nenhuma atividade extra ainda.')]));
  }

  const turma = el('select', { required: true }, turmas.map(t => el('option', { value: t.id, selected: t.id === atual.id }, t.nome)));
  const arquivo = el('input', { type: 'file', accept: '.pdf,.json,application/pdf,application/json', required: true });
  const titulo = el('input', { maxLength: 100, placeholder: 'Opcional: nome do material (PDF)' });
  const importar = el('button', { className: 'botao', type: 'submit' }, 'Importar');
  const form = el('form', { className: 'form-extras' },
    el('label', { className: 'campo' }, 'Para a turma', turma),
    el('label', { className: 'campo' }, 'Arquivo (.pdf ou .json, até 10 MB)', arquivo),
    el('label', { className: 'campo' }, 'Título', titulo),
    importar);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    const f = arquivo.files[0];
    if (!f) return;
    aviso.hidden = true; importar.disabled = true; importar.textContent = 'Importando…';
    try {
      if (f.size > 10 * 1024 * 1024) throw new Error('O arquivo passou de 10 MB.');
      const r = await api.importarExtras({ turma_id: Number(turma.value), nome_arquivo: f.name, titulo: titulo.value,
        conteudo_base64: await lerComoBase64(f) });
      const n = r.criadas.length, questoes = r.criadas.filter(c => c.tipo === 'multipla_escolha').length;
      aviso.className = 'aviso sucesso';
      aviso.textContent = `${plural(n, 'atividade importada', 'atividades importadas')} para ${nomeTurma[turma.value]}.` +
        (f.name.toLowerCase().endsWith('.pdf') ? (questoes ? ` Achei ${plural(questoes, 'questão', 'questões')} com gabarito no PDF.` : ' Nenhuma questão com gabarito foi achada: o PDF ficou como material.') : '');
      form.reset();
      desenharLista();
    } catch (e) { aviso.className = 'aviso erro'; aviso.textContent = e.message; }
    aviso.hidden = false; importar.disabled = false; importar.textContent = 'Importar';
  });

  const exemplo = el('pre', { className: 'codigo-bloco', hidden: true });
  const verExemplo = el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
    if (!exemplo.textContent) exemplo.textContent = JSON.stringify(await api.exemploExtras(), null, 2);
    exemplo.hidden = !exemplo.hidden;
  } }, 'Ver exemplo de JSON');

  secao.append(
    el('h2', {}, 'Atividades extras'),
    el('p', {}, 'Importe materiais e exercícios para uma turma. Só os alunos dela veem, na aba "Extras". Não mudam a trilha.'),
    el('details', { className: 'extras-ajuda' }, el('summary', {}, 'Como preparar o arquivo'),
      el('ul', {},
        el('li', {}, el('strong', {}, 'PDF: '), 'vira um material para leitura, e o aluno pode abrir o PDF original. ',
          'Se o PDF tiver questões de múltipla escolha com gabarito, cada uma vira uma questão corrigida automaticamente. Formato:'),
        el('pre', { className: 'codigo-bloco' }, el('code', {}, '1) Qual comando mostra um texto na tela?\na) input\nb) print\nc) len\nResposta: b')),
        el('li', {}, el('strong', {}, 'JSON: '), 'uma lista de atividades de três tipos: material (texto), multipla_escolha (alternativas) ',
          'e programa (código Python corrigido pelos casos de teste).')),
      verExemplo, exemplo),
    form, aviso,
    el('h3', {}, 'Já importadas'), listaExtras);
  await desenharLista();
  return secao;
}
