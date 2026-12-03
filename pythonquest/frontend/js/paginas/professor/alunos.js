/* Aba "Alunos": a lista da turma e, para cada aluno (#professor/turma/3/alunos/ID), o histórico de questões,
   o progresso na trilha e nas extras. Tudo vem do servidor; o professor só vê alunos das próprias turmas. */
import { el, irPara, plural, NOME_TIPO } from '../../util.js';
import { api } from '../../api.js';
import { graficoAtividade, barrasPorcentagem } from '../../componentes/graficos.js';
import { confirmar, numero, quando, secao, vazio } from './comum.js';
import { botaoTranca, situacaoDoAluno, tentativasEmTexto } from './publicacao.js';
import { cartaoConquista } from '../../componentes/conquista-professor.js';

/* Conquistas do professor que o aluno tem, e "Dar conquista" (só as ativas na turma). */
async function secaoConquistas(turma, d, depois) {
  const ativas = (await api.conquistasDaTurma(turma.id)).filter(c => c.ativa && !d.conquistas_turma.some(t => t.id === c.id));
  const aviso = el('div', { className: 'aviso erro', role: 'alert', hidden: true });
  let dar = null;
  if (!turma.encerrada && ativas.length) {
    const escolha = el('select', { 'aria-label': 'Conquista para dar' }, ativas.map(c => el('option', { value: c.id }, c.nome)));
    dar = el('div', { className: 'acoes-biblioteca' }, escolha, el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
      try { await api.darConquista(turma.id, d.aluno.id, Number(escolha.value)); depois(); }
      catch (erro) { aviso.textContent = erro.message; aviso.hidden = false; }
    } }, 'Dar conquista'));
  }
  return secao(`Conquistas da turma (${d.conquistas_turma.length})`,
    d.conquistas_turma.length ? el('div', { className: 'grade-conquistas-prof' }, d.conquistas_turma.map(c => cartaoConquista(c)))
      : vazio('Este aluno ainda não ganhou conquistas suas.'),
    dar || el('p', { className: 'campo-ajuda' }, ativas.length || turma.encerrada ? '' : 'Para dar uma conquista, ative alguma nesta turma (Visão da turma).'),
    aviso);
}

/* Em cada publicação da turma: certas, tentativas, quantos "Verificar" em cada questão (proteção contra chute) e trancar. */
function tabelaPublicacoes(d, depois) {
  if (!d.publicacoes.length) return vazio('Nenhuma atividade publicada nesta turma ainda.');
  return el('div', { className: 'tabela-rolagem' }, el('table', { className: 'tabela-respostas' },
    el('thead', {}, el('tr', {}, el('th', {}, 'Atividade'), el('th', {}, 'Certas'), el('th', {}, 'Tentativas'),
      el('th', {}, '"Verificar" por questão'), el('th', {}, 'Situação'), el('th', {}, ''))),
    el('tbody', {}, d.publicacoes.map(p => el('tr', {},
      el('td', {}, p.titulo, el('div', { className: 'campo-ajuda' }, p.rotulo_status)),
      el('td', { className: 'num' }, `${p.acertos}/${p.questoes}`),
      el('td', { className: 'num' }, tentativasEmTexto(p)),
      el('td', {}, p.verificar_por_questao.map((v, i) => el('span', { className: 'chip-verificar' + (v.certa ? ' certa' : ''), title: v.titulo },
        `Q${i + 1}: ${v.verificacoes}${v.certa ? ' ✓' : ''}`))),
      el('td', {}, situacaoDoAluno({ ...p, em_tentativa: false })),
      el('td', {}, botaoTranca({ ...p, nome: d.aluno.nome }, { trancar: () => api.trancarAluno(p.id, d.aluno.id),
        destrancar: () => api.destrancarAluno(p.id, d.aluno.id), depois })))))));
}

function botaoTirar(turma, aluno, depois) {
  return el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async evento => {
    const ok = await confirmar({ titulo: `Tirar ${aluno.nome} da turma?`, rotulo: 'Tirar da turma', perigo: true,
      texto: 'O aluno sai da turma e do ranking dela, e fica livre para entrar em outra com um código. ' +
        'O que ele já ganhou continua guardado.' });
    if (!ok) return;
    evento.target.disabled = true;
    try { await api.tirarDaTurma(turma.id, aluno.id); irPara(depois); }
    catch (erro) { evento.target.disabled = false; alert(erro.message); }
  } }, 'Tirar da turma');
}

function tabelaAlunos(alunos, turma) {
  if (!alunos.length) return vazio('Nenhum aluno entrou nesta turma ainda. Passe o código de convite para eles.');
  const ordem = { 'nome': (a, b) => a.nome.localeCompare(b.nome), 'xp': (a, b) => b.xp - a.xp,
    'taxa': (a, b) => (a.taxa ?? 101) - (b.taxa ?? 101) };
  const corpo = el('tbody');
  const desenhar = chave => corpo.replaceChildren(...[...alunos].sort(ordem[chave]).map(a => el('tr', { className: a.atencao.length ? 'linha-atencao' : '' },
    el('td', {}, el('a', { href: `#professor/turma/${turma.id}/alunos/${a.id}` }, el('strong', {}, a.nome)),
      a.apelido !== a.nome ? el('small', {}, ` (${a.apelido})`) : null,
      a.atencao.length ? el('div', { className: 'etiqueta-atencao' }, '⚠ ' + a.atencao.join(', ')) : null),
    el('td', {}, String(a.nivel)), el('td', {}, String(a.xp)), el('td', {}, String(a.salas)), el('td', {}, String(a.exercicios)),
    el('td', {}, a.taxa === null ? '–' : a.taxa + '%'), el('td', {}, quando(a.ultimo_envio)),
    el('td', {}, el('a', { className: 'botao secundario pequeno', href: `#professor/turma/${turma.id}/alunos/${a.id}` }, 'Ver')))));
  const cab = (texto, chave) => el('th', {}, chave ? el('button', { type: 'button', className: 'ordenar', onclick: () => desenhar(chave) }, texto) : texto);
  desenhar('nome');
  return el('div', { className: 'tabela-rolagem' }, el('table', { className: 'tabela-alunos' },
    el('thead', {}, el('tr', {}, cab('Aluno', 'nome'), cab('Nível'), cab('XP', 'xp'), cab('Salas'), cab('Exercícios'),
      cab('Acerto', 'taxa'), cab('Último envio'), cab(''))), corpo));
}

function tempo(segundos) {
  if (segundos === null || segundos === undefined) return '–';
  if (segundos < 60) return `${segundos} s`;
  const minutos = Math.round(segundos / 60);
  return minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

function tabelaHistorico(historico) {
  if (!historico.length) return vazio('Este aluno ainda não enviou nenhuma resposta na trilha.');
  return el('div', { className: 'tabela-rolagem' }, el('table', { className: 'tabela-alunos tabela-historico' },
    el('thead', {}, el('tr', {}, ['Exercício', 'Envios', 'Certos', 'Erros', 'Acertou no', 'Tipo de erro', 'Dicas', 'Tempo até acertar']
      .map(t => el('th', {}, t)))),
    el('tbody', {}, historico.map(h => el('tr', { className: !h.concluido ? 'linha-atencao' : '' },
      el('td', {}, el('strong', {}, h.titulo), el('small', { className: 'texto-2' }, `${h.sala} · ${NOME_TIPO[h.tipo] || h.tipo}`)),
      el('td', {}, String(h.envios)), el('td', {}, String(h.acertos)), el('td', {}, String(h.erros)),
      el('td', {}, h.concluido ? `${h.envios_ate_acertar}º envio` : 'ainda não'),
      el('td', {}, h.tipos_de_erro.length ? h.tipos_de_erro.map(t => `${t.nome} (${t.vezes}x)`).join('; ') : '–'),
      el('td', {}, String(h.dicas)), el('td', {}, h.concluido ? tempo(h.segundos_ate_acertar) : '–'))))));
}

async function detalheDoAluno(turma, alunoId) {
  const d = await api.alunoDaTurma(turma.id, alunoId);
  const ev = d.evolucao;
  const totalQuestoes = d.publicacoes.reduce((t, p) => t + p.questoes, 0);
  const totalCertas = d.publicacoes.reduce((t, p) => t + p.acertos, 0);
  const voltar = el('a', { className: 'voltar', href: `#professor/turma/${turma.id}/alunos` }, '← Todos os alunos');
  const topo = el('header', { className: 'prof-topo' },
    el('div', {}, el('h2', { className: 'titulo-aluno' }, d.aluno.nome),
      d.aluno.apelido !== d.aluno.nome ? el('p', { className: 'texto-2' }, `Aparece no ranking como ${d.aluno.apelido}`) : null),
    turma.encerrada ? null : botaoTirar(turma, d.aluno, `professor/turma/${turma.id}/alunos`));
  const partes = [voltar, topo,
    el('div', { className: 'numeros-perfil' },
      numero(d.aluno.nivel, 'nível'), numero(d.aluno.xp, 'XP da trilha'),
      numero(`${d.trilha.salas}/${d.trilha.total_salas}`, 'salas concluídas'),
      numero(totalQuestoes ? `${totalCertas}/${totalQuestoes}` : '–', 'questões certas nas atividades'))];
  if (!ev.total_envios) {
    partes.push(el('div', { className: 'cartao vazio secao-painel' }, el('p', {}, 'Ainda não há dados: este aluno não enviou nenhuma resposta.')));
  } else {
    partes.push(
      el('div', { className: 'numeros-perfil' },
        numero(ev.total_envios, 'envios'), numero(ev.acertos, 'certos'), numero(ev.erros, 'com erro'), numero(ev.dicas, 'dicas abertas')),
      secao('Atividade (14 dias)', graficoAtividade(ev.atividade)),
      el('div', { className: 'painel-duas-colunas' },
        secao('Assuntos com menos acertos',
          ev.melhorar.length ? barrasPorcentagem(ev.melhorar, { rotulo: a => a.nome, valor: a => a.taxa,
            detalhe: a => `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}` }) : vazio('Nada preocupante por enquanto.')),
        secao('Erros mais comuns',
          ev.erros_comuns.length ? el('ul', { className: 'lista-simples' }, ev.erros_comuns.map(e =>
            el('li', {}, el('span', {}, e.nome), el('strong', {}, `${e.vezes}x`)))) : vazio('Nenhum erro registrado.'))));
  }
  partes.push(
    secao('Progresso na trilha', barrasPorcentagem(d.trilha.salas_lista, { rotulo: s => s.titulo + (s.concluida ? ' ✓' : ''),
      valor: s => s.total ? Math.round(100 * s.feitos / s.total) : 0, detalhe: s => `${s.feitos} de ${plural(s.total, 'exercício')}` })),
    secao(`XP da turma: ${d.xp_turma.total} XP`, d.xp_turma.linhas.length
      ? el('ul', { className: 'lista-simples' }, d.xp_turma.linhas.map(l => el('li', {}, el('span', {}, l.motivo), el('strong', {}, `+${l.xp}`))))
      : vazio('Este aluno ainda não ganhou XP da turma.')),
    await secaoConquistas(turma, d, () => irPara(`professor/turma/${turma.id}/alunos/${alunoId}`)),
    secao('Atividades da turma', tabelaPublicacoes(d, () => irPara(`professor/turma/${turma.id}/alunos/${alunoId}`))),
    secao(`Histórico de questões (${d.historico.length})`, tabelaHistorico(d.historico),
      el('p', { className: 'campo-ajuda' }, 'Tempo até acertar: da abertura do exercício até o envio certo. "Acertou no": em qual envio acertou.')));
  return el('div', { className: 'painel-turma' }, partes);
}

export async function abaAlunos({ turma, parametros }) {
  if (parametros[0]) return detalheDoAluno(turma, Number(parametros[0]));
  const p = await api.painelTurma(turma.id);
  return el('div', { className: 'painel-turma' }, secao(`Alunos (${p.alunos.length})`, tabelaAlunos(p.alunos, turma),
    el('p', { className: 'campo-ajuda' }, 'Clique no nome para ver o histórico do aluno. Clique nos títulos das colunas para ordenar.')));
}
