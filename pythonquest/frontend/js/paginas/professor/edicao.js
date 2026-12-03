/* Aba "Edição": o editor de uma atividade da biblioteca (#professor/turma/3/edicao/ID).
   O rascunho é salvo sozinho a cada pausa na digitação (e pelo botão "Salvar"), mesmo incompleto.
   "Marcar como pronta" pede ao servidor para passar no validador. */
import { el, irPara, trocar } from '../../util.js';
import { api } from '../../api.js';
import { montarEditor } from './editor-itens.js';
import { confirmar, quando, secao } from './comum.js';
import { formularioPublicar, telaPublicacao } from './publicacao.js';

const ESPERA_SALVAR_MS = 1500;
const NOME_ESTADO = { rascunho: 'Rascunho', pronta: 'Pronta' };

export async function abaEdicao({ turmas, turma, parametros }) {
  const base = turma ? `professor/turma/${turma.id}` : 'professor';
  if (parametros[0] === 'publicacao') { // acompanhar uma publicação (fase 5)
    if (!turma) return el('div', { className: 'cartao vazio' }, el('p', {}, 'Escolha uma turma no seletor do topo.'));
    return telaPublicacao(Number(parametros[1]), { turma });
  }
  const id = Number(parametros[0]);
  if (!id) {
    return el('div', { className: 'cartao vazio' },
      el('p', {}, 'Escolha uma atividade na aba Atividades para editar, ou crie uma nova lá.'),
      el('a', { className: 'botao', href: `#${base}/atividades` }, 'Ir para Atividades'));
  }
  const a = await api.atividade(id);
  const doc = structuredClone(a.conteudo);
  let estado = a.estado, timer = null, salvando = null, pendente = false;

  const selo = el('span', { className: 'selo-estado' });
  const situacao = el('span', { className: 'texto-2 situacao-salvar', role: 'status' }, `Salvo ${quando(a.atualizada_em)}`);
  const publicar = el('div', {});
  const desenharSelo = () => {
    selo.textContent = NOME_ESTADO[estado]; selo.dataset.estado = estado;
    trocar(publicar, estado === 'pronta' ? secao('Publicar numa turma', formularioPublicar(id, turmas, turma)) : null);
  };

  async function salvar() {
    clearTimeout(timer);
    if (salvando) { pendente = true; return salvando; }
    situacao.textContent = 'Salvando…';
    salvando = api.salvarAtividade(id, doc).then(r => {
      estado = r.estado; desenharSelo(); editor.atualizarProblemas(r.problemas);
      situacao.textContent = 'Tudo salvo';
    }).catch(erro => { situacao.textContent = `Não consegui salvar: ${erro.message}`; })
      .finally(() => { salvando = null; if (pendente) { pendente = false; salvar(); } });
    return salvando;
  }
  const agendar = () => { situacao.textContent = 'Alterações não salvas'; clearTimeout(timer); timer = setTimeout(salvar, ESPERA_SALVAR_MS); };
  window.addEventListener('beforeunload', evento => { if (timer || salvando) evento.preventDefault(); }, { once: true });

  const editor = montarEditor(doc, { aoMudar: agendar, temPdf: a.tem_pdf });
  editor.atualizarProblemas(a.problemas);
  desenharSelo();

  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const pronta = el('button', { type: 'button', className: 'botao', onclick: async () => {
    await salvar();
    aviso.hidden = true;
    try {
      const r = await api.marcarPronta(id);
      estado = r.estado; desenharSelo(); editor.atualizarProblemas(r.problemas);
      aviso.className = 'aviso sucesso'; aviso.textContent = 'Pronta! Ela passou no validador.';
    } catch (erro) {
      aviso.className = 'aviso erro';
      trocar(aviso, el('strong', {}, 'Ainda não dá para marcar como pronta:'),
        el('ul', {}, (erro.problemas.length ? erro.problemas : [erro.message]).map(p => el('li', {}, p))));
    }
    aviso.hidden = false;
  } }, 'Marcar como pronta');

  const apagar = el('button', { type: 'button', className: 'botao secundario', onclick: async () => {
    const ok = await confirmar({ titulo: `Apagar "${doc.titulo || 'esta atividade'}"?`, rotulo: 'Apagar', perigo: true,
      texto: 'A atividade sai da sua biblioteca. Não tem como desfazer.' });
    if (!ok) return;
    clearTimeout(timer);
    await api.apagarAtividade(id);
    irPara(`${base}/atividades`);
  } }, 'Apagar atividade');

  const acoes = el('div', { className: 'acoes-editor' },
    el('div', { className: 'acoes-editor-esquerda' }, selo, situacao),
    el('div', { className: 'acoes-editor-direita' },
      el('button', { type: 'button', className: 'botao secundario', onclick: salvar }, 'Salvar'),
      pronta,
      el('a', { className: 'botao secundario', href: `/api/professor/atividades/${id}/json`, download: '' }, 'Baixar JSON'),
      a.tem_pdf ? el('a', { className: 'botao secundario', href: `/api/professor/atividades/${id}/pdf`, target: '_blank', rel: 'noopener' }, 'Ver PDF') : null,
      apagar));

  return el('div', { className: 'pagina-edicao' },
    el('a', { className: 'voltar', href: `#${base}/atividades` }, '← Biblioteca'),
    acoes, aviso, editor.elemento, publicar);
}
