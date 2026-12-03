/* Publicar e acompanhar.
   - formularioPublicar(): dentro do editor da biblioteca, quando a atividade está pronta (turma, abre em, prazo).
   - telaPublicacao(): #professor/turma/3/edicao/publicacao/ID — status, datas, editar o conteúdo desta turma
     (com versões), arquivar, cancelar e, na área de perigo, excluir de vez.
   O servidor decide tudo; a tela só mostra o que ele devolve. */
import { el, irPara, plural, trocar } from '../../util.js';
import { api } from '../../api.js';
import { montarEditor } from './editor-itens.js';
import { confirmar, dataHora, paraCampoData, secao } from './comum.js';
import { caixaDescritivo, controlesDeRegras } from './regras.js';

function mostrarErro(aviso, erro, titulo) {
  aviso.className = 'aviso erro';
  const lista = erro.problemas?.length > 1 ? erro.problemas : [];
  trocar(aviso, el('strong', {}, lista.length ? titulo : erro.message),
    lista.length ? el('ul', {}, lista.map(p => el('li', {}, p))) : null);
  aviso.hidden = false;
}

function mostrarOk(aviso, texto) {
  aviso.className = 'aviso sucesso'; trocar(aviso, texto); aviso.hidden = false;
}

/* ---------- Publicar (a partir da biblioteca) ---------- */

export function formularioPublicar(atividadeId, turmas, turmaAtual) {
  const abertas = turmas.filter(t => !t.encerrada);
  if (!abertas.length) return el('p', { className: 'texto-2' }, 'Para publicar, crie uma turma (ou use uma que não esteja encerrada).');
  const raiz = el('div', {}, el('p', { className: 'texto-2' }, 'Carregando as opções…'));
  montarFormulario(raiz, atividadeId, abertas, turmaAtual);
  return raiz;
}

async function montarFormulario(raiz, atividadeId, abertas, turmaAtual) {
  let inicial;
  try { inicial = await api.previaPublicacao(atividadeId, {}); } catch (erro) { trocar(raiz, el('p', { className: 'aviso erro' }, erro.message)); return; }
  const turma = el('select', { required: true }, abertas.map(t =>
    el('option', { value: t.id, selected: t.id === turmaAtual?.id }, t.nome)));
  const abre = el('input', { type: 'datetime-local' });
  const fecha = el('input', { type: 'datetime-local' });
  const botao = el('button', { type: 'submit', className: 'botao' }, 'Publicar');
  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const total = el('p', { className: 'total-publicacao' });
  const previa = el('div', { className: 'previa-aluno' });
  let espera = null;
  const desenharPrevia = dados => {
    const t = dados.totais;
    trocar(total, el('strong', {}, `Total da atividade: ${t.total_base} XP`), ` (até ${t.maximo} acertando tudo de primeira)`);
    trocar(previa, el('p', { className: 'rotulo-previa' }, 'Como o aluno vai ver'), caixaDescritivo(dados.descritivo));
  };
  const regras = controlesDeRegras(inicial.padroes, {
    temPrazo: () => !!fecha.value,
    aoMudar: () => {
      clearTimeout(espera);
      espera = setTimeout(async () => {
        try { desenharPrevia(await api.previaPublicacao(atividadeId, { regras: regras.valores(), fecha_em: fecha.value || null })); aviso.hidden = true; }
        catch (erro) { mostrarErro(aviso, erro, 'Confira as opções:'); }
      }, 300);
    }
  });
  fecha.addEventListener('input', () => { regras.atualizar(); regras.elemento.dispatchEvent(new Event('input')); });
  const carregarConquistas = async () => {
    const lista = await api.conquistasDaTurma(Number(turma.value)).catch(() => []);
    regras.trocarConquistas(lista.filter(c => c.ativa));
    regras.elemento.dispatchEvent(new Event('input'));
  };
  turma.addEventListener('change', carregarConquistas);
  carregarConquistas();
  desenharPrevia(inicial);
  const form = el('form', { className: 'form-publicar-completo' },
    el('div', { className: 'form-publicar' },
      el('label', { className: 'campo' }, 'Turma', turma),
      el('label', { className: 'campo' }, 'Abre em (vazio = agora)', abre),
      el('label', { className: 'campo' }, 'Prazo (vazio = sem prazo)', fecha)),
    total,
    el('div', { className: 'publicar-colunas' }, regras.elemento, previa),
    botao);
  const atualizarRotulo = () => { botao.textContent = abre.value ? 'Agendar' : 'Publicar agora'; };
  abre.addEventListener('input', atualizarRotulo); atualizarRotulo();
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    botao.disabled = true; aviso.hidden = true;
    try {
      const pub = await api.publicar(atividadeId, { turma_id: Number(turma.value), abre_em: abre.value || null,
        fecha_em: fecha.value || null, regras: regras.valores() });
      irPara(`professor/turma/${pub.turma_id}/edicao/publicacao/${pub.id}`);
      return;
    } catch (erro) { mostrarErro(aviso, erro, 'Ainda não dá para publicar:'); }
    botao.disabled = false;
  });
  trocar(raiz,
    el('p', { className: 'texto-2' }, 'Publicar copia a atividade para a turma. Mudanças na biblioteca depois disso não mudam a publicação. ',
      'Os horários são de Brasília. Tudo aqui vale só para esta publicação. Clique em "?" para ver um exemplo.'),
    form, aviso);
}

/* ---------- Acompanhar uma publicação ---------- */

function secaoDatas(pub, redesenhar) {
  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const abre = el('input', { type: 'datetime-local', value: paraCampoData(pub.abre_em), disabled: pub.ja_abriu });
  const fecha = el('input', { type: 'datetime-local', value: paraCampoData(pub.fecha_em) });
  const salvar = el('button', { type: 'submit', className: 'botao secundario' }, 'Salvar datas');
  const form = el('form', { className: 'form-publicar' },
    el('label', { className: 'campo' }, 'Abre em', abre,
      pub.ja_abriu ? el('small', { className: 'campo-ajuda' }, 'Já abriu: a abertura não muda mais.') : null),
    el('label', { className: 'campo' }, 'Prazo (vazio = sem prazo)', fecha,
      el('small', { className: 'campo-ajuda' }, 'O prazo pode ser estendido a qualquer momento.')),
    salvar);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    salvar.disabled = true;
    const datas = { fecha_em: fecha.value || null };
    if (!pub.ja_abriu) datas.abre_em = abre.value || null;
    try { await api.mudarDatas(pub.id, datas); await redesenhar('Datas salvas.'); return; }
    catch (erro) { mostrarErro(aviso, erro, 'Não deu para salvar as datas:'); }
    salvar.disabled = false;
  });
  return secao('Datas', form, aviso);
}

function secaoConteudo(pub, redesenhar) {
  const doc = structuredClone(pub.conteudo);
  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const situacao = el('span', { className: 'texto-2 situacao-salvar', role: 'status' }, 'Sem mudanças');
  const editor = montarEditor(doc, { aoMudar: () => { situacao.textContent = 'Alterações não salvas'; }, temPdf: pub.tem_pdf, travados: pub.travas || {} });
  editor.atualizarProblemas([]); // o conteúdo publicado já passou no validador
  const respondidas = pub.itens.filter(i => i.alunos_que_responderam > 0);
  const titulos = Object.fromEntries((pub.conteudo.itens || []).map(i => [i.id, i.titulo || '(sem título)']));

  const salvar = el('button', { type: 'button', className: 'botao', onclick: async () => {
    salvar.disabled = true; aviso.hidden = true; situacao.textContent = 'Salvando…';
    try {
      const r = await api.salvarPublicacao(pub.id, doc);
      const versoes = r.novas_versoes || [];
      const mensagem = versoes.length
        ? el('div', {}, el('strong', {}, 'Salvo. A correção mudou nestas questões:'),
          el('ul', {}, versoes.map(v => el('li', {}, `${v.titulo}: versão ${v.versao}`,
            v.alunos_que_responderam ? ` (${plural(v.alunos_que_responderam, 'aluno já respondeu', 'alunos já responderam')}; as respostas antigas mantêm a nota)` : ''))),
          versoes.some(v => v.alunos_que_responderam) ? (() => { const a = el('div', { className: 'aviso', hidden: true });
            return el('div', {}, botaoLiberar(pub, versoes.map(v => v.item_id), a), a); })() : null)
        : 'Salvo. Vale na hora para a turma.';
      if (pub.atividade_id && await confirmar({ titulo: 'Aplicar esta correção também na biblioteca?', rotulo: 'Aplicar na biblioteca',
        texto: 'A atividade da biblioteca fica igual a esta publicação. Outras turmas não mudam.' })) {
        await api.publicacaoParaBiblioteca(pub.id);
      }
      await redesenhar(mensagem);
      return;
    } catch (erro) { mostrarErro(aviso, erro, 'Não deu para salvar:'); situacao.textContent = 'Não salvo'; }
    salvar.disabled = false;
  } }, 'Salvar mudanças');

  return secao('Conteúdo desta turma',
    el('p', { className: 'texto-2' }, 'Mudar enunciado, dicas ou explicação vale na hora. Mudar a correção (alternativas, casos de teste, ',
      'blocos ou tipo) cria uma versão nova da questão: só as próximas respostas usam a correção nova. ',
      'Apagar uma questão que já tem respostas só a esconde dos alunos.'),
    respondidas.length ? el('div', { className: 'aviso' }, el('strong', {}, 'Questões que já têm respostas:'),
      el('ul', {}, respondidas.map(i => el('li', {}, `${titulos[i.chave] || 'Questão'}: ${plural(i.alunos_que_responderam, 'aluno', 'alunos')} (versão ${i.versao})`)))) : null,
    el('div', { className: 'acoes-editor' }, el('div', { className: 'acoes-editor-esquerda' }, situacao),
      el('div', { className: 'acoes-editor-direita' }, salvar)),
    aviso, editor.elemento);
}

function secaoRegras(pub, redesenhar, conquistas) {
  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const travados = pub.regras.bonus_xp_travado != null ? { bonus_pct: 'Alguém já recebeu o bônus: a porcentagem não muda mais.' } : {};
  const regras = controlesDeRegras(pub.regras, { temPrazo: () => !!pub.fecha_em, travados, conquistas });
  const salvar = el('button', { type: 'button', className: 'botao secundario', onclick: async () => {
    salvar.disabled = true; aviso.hidden = true;
    const valores = regras.valores();
    if (travados.bonus_pct) delete valores.bonus_pct;
    try { await api.mudarRegras(pub.id, valores); await redesenhar('Regras salvas. O descritivo do aluno já mudou.'); return; }
    catch (erro) { mostrarErro(aviso, erro, 'Não deu para salvar as regras:'); }
    salvar.disabled = false;
  } }, 'Salvar regras');
  const t = pub.totais;
  return secao('XP e tentativas',
    el('p', {}, el('strong', {}, `Total da atividade: ${t.total_base} XP`), ` (até ${t.maximo} acertando tudo de primeira)`),
    el('div', { className: 'publicar-colunas' },
      el('div', {}, regras.elemento, salvar, aviso),
      el('div', { className: 'previa-aluno' }, el('p', { className: 'rotulo-previa' }, 'O que o aluno vê agora'), caixaDescritivo(pub.descritivo))),
    el('p', { className: 'campo-ajuda' }, 'Mudar as regras vale daqui para a frente. O XP que já foi pago não muda.'));
}

function secaoAcoes(pub, base, redesenhar) {
  const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
  const arquivar = pub.estado === 'publicada' ? el('button', { type: 'button', className: 'botao secundario', onclick: async () => {
    if (!await confirmar({ titulo: `Arquivar "${pub.titulo}"?`, rotulo: 'Arquivar',
      texto: 'Os alunos deixam de ver a atividade. As respostas continuam guardadas.' })) return;
    try { await api.arquivarPublicacao(pub.id); await redesenhar('Arquivada.'); } catch (erro) { mostrarErro(aviso, erro, ''); }
  } }, 'Arquivar') : null;
  const cancelar = pub.alunos_que_responderam === 0 ? el('button', { type: 'button', className: 'botao secundario', onclick: async () => {
    if (!await confirmar({ titulo: 'Cancelar a publicação?', rotulo: 'Cancelar publicação', perigo: true,
      texto: 'A publicação some desta turma. A atividade continua na biblioteca.' })) return;
    try { await api.cancelarPublicacao(pub.id); irPara(`${base}/atividades`); } catch (erro) { mostrarErro(aviso, erro, ''); }
  } }, 'Cancelar publicação') : null;
  return secao('Ações',
    el('div', { className: 'acoes-biblioteca' }, arquivar, cancelar,
      pub.tem_pdf ? el('a', { className: 'botao secundario', href: `/api/professor/publicacoes/${pub.id}/pdf`, target: '_blank', rel: 'noopener' }, 'Ver PDF') : null),
    pub.alunos_que_responderam ? el('p', { className: 'texto-2' }, 'Cancelar só dá enquanto nenhum aluno respondeu. Agora, use Arquivar.') : null,
    aviso);
}

function areaDePerigo(pub, base) {
  const corpo = el('div', {});
  const abrir = el('button', { type: 'button', className: 'botao perigo', onclick: async () => {
    abrir.disabled = true;
    const previa = await api.previaExclusao(pub.id);
    const campo = el('input', { placeholder: pub.titulo, 'aria-label': 'Nome da atividade' });
    const excluir = el('button', { type: 'button', className: 'botao perigo', disabled: true }, 'Excluir de vez');
    const aviso = el('div', { className: 'aviso', role: 'alert', hidden: true });
    campo.addEventListener('input', () => { excluir.disabled = campo.value.trim() !== pub.titulo.trim(); });
    excluir.addEventListener('click', async () => {
      excluir.disabled = true;
      try { await api.excluirPublicacao(pub.id, campo.value); irPara(`${base}/atividades`); }
      catch (erro) { mostrarErro(aviso, erro, ''); excluir.disabled = false; }
    });
    const linhas = [
      `${plural(previa.alunos_que_responderam, 'aluno perde', 'alunos perdem')} as respostas`
        + ` (${plural(previa.verificacoes, 'resposta', 'respostas')} no total).`,
      ...(previa.avisos || [])];
    trocar(corpo,
      el('p', {}, el('strong', {}, 'O que vai sumir:')), el('ul', {}, linhas.map(l => el('li', {}, l))),
      el('label', { className: 'campo' }, `Para confirmar, digite o nome da atividade: ${pub.titulo}`, campo),
      excluir, aviso);
  } }, 'Excluir de vez…');
  return el('section', { className: 'cartao area-perigo' },
    el('h2', {}, 'Área de perigo'),
    el('p', { className: 'texto-2' }, 'Excluir de vez apaga a publicação e todas as respostas dos alunos. Não tem como desfazer. ',
      'Use só para atividade criada por engano ou de teste.'),
    abrir, corpo);
}

export async function telaPublicacao(id, { turma }) {
  const base = `professor/turma/${turma.id}`;
  const raiz = el('div', { className: 'pagina-edicao' });
  async function desenhar(mensagem) {
    const pub = await api.publicacao(id);
    if (pub.turma_id !== turma.id) { irPara(`professor/turma/${pub.turma_id}/edicao/publicacao/${pub.id}`); return; }
    const aviso = el('div', { className: 'aviso', role: 'status', hidden: !mensagem });
    if (mensagem) mostrarOk(aviso, mensagem);
    trocar(raiz,
      el('a', { className: 'voltar', href: `#${base}/atividades` }, '← Atividades'),
      el('h1', {}, pub.titulo),
      el('p', {}, el('span', { className: 'selo-estado', 'data-estado': pub.status }, pub.rotulo_status), ' ',
        el('span', { className: 'texto-2' }, `${plural(pub.questoes, 'questão', 'questões')} · ${pub.xp_total} XP · `
          + `${plural(pub.alunos_que_responderam, 'aluno respondeu', 'alunos responderam')}`
          + (pub.fecha_em ? ` · prazo ${dataHora(pub.fecha_em)}` : ' · sem prazo'))),
      aviso,
      secaoAcoes(pub, base, desenhar),
      await secaoRespostas(pub),
      pub.estado === 'publicada' ? secaoDatas(pub, desenhar) : null,
      secaoRegras(pub, desenhar, (await api.conquistasDaTurma(pub.turma_id).catch(() => [])).filter(c => c.ativa || c.id === pub.regras.conquista_id)),
      secaoConteudo(pub, desenhar),
      areaDePerigo(pub, base));
  }
  await desenhar();
  return raiz;
}

/* ---------- Respostas dos alunos (fase 6) ---------- */

export function botaoTranca(linha, { trancar, destrancar, depois }) {
  if (!linha.trancada) {
    return el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
      if (!await confirmar({ titulo: `Trancar ${linha.nome || 'este aluno'}?`, rotulo: 'Trancar',
        texto: 'O aluno não envia mais "Verificar" nesta atividade. A tentativa em andamento termina. Você pode destrancar depois.' })) return;
      await trancar(); await depois();
    } }, 'Trancar');
  }
  return el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
    if (!await confirmar({ titulo: `Destrancar ${linha.nome || 'este aluno'}?`, rotulo: 'Destrancar',
      texto: (linha.viu_gabarito ? 'Atenção: este aluno já viu o gabarito. ' : '')
        + 'Destrancar dá ao aluno exatamente uma tentativa a mais.' })) return;
    await destrancar(); await depois();
  } }, 'Destrancar');
}

export function situacaoDoAluno(linha) {
  if (linha.trancada) return linha.viu_gabarito ? 'Viu o gabarito' : 'Trancado';
  if (linha.em_tentativa) return 'Fazendo';
  return linha.tentativas_usadas ? 'Parou' : 'Não começou';
}

export function tentativasEmTexto(linha) {
  return linha.tentativas_permitidas === null ? `${linha.tentativas_usadas}` : `${linha.tentativas_usadas} de ${linha.tentativas_permitidas}`;
}

async function secaoRespostas(pub) {
  const corpo = el('div', {});
  async function desenhar(dados) {
    dados = dados || await api.respostasDaPublicacao(pub.id);
    if (!dados.alunos.length) { trocar(corpo, el('p', { className: 'texto-2' }, 'A turma ainda não tem alunos.')); return; }
    trocar(corpo, el('div', { className: 'tabela-rolagem' }, el('table', { className: 'tabela-respostas' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Aluno'), el('th', {}, 'Certas'), el('th', {}, 'Tentativas'),
        dados.questoes.map((q, i) => el('th', { title: q.titulo }, `Q${i + 1}`)), el('th', {}, 'Situação'), el('th', {}, ''))),
      el('tbody', {}, dados.alunos.map(a => el('tr', {},
        el('td', {}, a.nome), el('td', { className: 'num' }, `${a.acertos}/${dados.questoes.length}`),
        el('td', { className: 'num' }, tentativasEmTexto(a)),
        a.verificar_por_questao.map(v => el('td', { className: 'num' + (v.certa ? ' certa' : ''),
          title: `${v.verificacoes} "Verificar"${v.certa ? ', certa' : ''}` }, v.verificacoes ? `${v.verificacoes}${v.certa ? ' ✓' : ''}` : '–')),
        el('td', {}, situacaoDoAluno(a)),
        el('td', {}, botaoTranca(a, { trancar: () => api.trancarAluno(pub.id, a.aluno_id),
          destrancar: () => api.destrancarAluno(pub.id, a.aluno_id), depois: () => desenhar() }))))))));
  }
  await desenhar();
  return secao('Respostas dos alunos',
    el('p', { className: 'texto-2' }, 'Cada número é quantos "Verificar" o aluno fez na questão (✓ = acertou). ',
      'Muitos "Verificar" numa questão de marcar pode ser chute: você pode trancar o aluno.'),
    corpo);
}

function botaoLiberar(pub, itemIds, aviso) {
  return el('button', { type: 'button', className: 'botao secundario', onclick: async evento => {
    evento.target.disabled = true;
    try {
      const r = await api.liberarTentativa(pub.id, itemIds);
      mostrarOk(aviso, r.alunos ? `${plural(r.alunos, 'aluno ganhou', 'alunos ganharam')} uma tentativa a mais.` : 'Ninguém tinha respondido ainda.');
    } catch (erro) { mostrarErro(aviso, erro, ''); evento.target.disabled = false; }
  } }, 'Liberar nova tentativa para quem já respondeu');
}
