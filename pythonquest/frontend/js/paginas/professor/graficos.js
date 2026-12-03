/* Aba "Gráficos": dados da turma no jeito de "Minha evolução" (barras em HTML e CSS de componentes/graficos.js).
   Atividade por dia, taxa de acerto por assunto, erros mais comuns e progresso na trilha. Sem dados, diz que não há. */
import { el, plural } from '../../util.js';
import { api } from '../../api.js';
import { graficoAtividade, barrasPorcentagem } from '../../componentes/graficos.js';
import { secao, vazio } from './comum.js';

const MINIMO_ENVIOS = 3; // assunto com menos envios que isso ainda não diz nada

export async function abaGraficos({ turma }) {
  const p = await api.painelTurma(turma.id);
  const trilha = secao('Progresso na trilha',
    p.alunos.length
      ? barrasPorcentagem(p.trilha, { rotulo: s => s.titulo, valor: s => s.porcentagem,
        detalhe: s => `${s.concluiram} de ${plural(s.alunos, 'aluno')} concluíram esta sala` })
      : vazio('Nenhum aluno nesta turma ainda.'),
    el('p', { className: 'campo-ajuda' }, 'Porcentagem dos alunos da turma que já concluíram cada sala.'));
  if (!p.total_envios) {
    return el('div', { className: 'painel-turma' },
      el('div', { className: 'cartao vazio secao-painel' }, el('p', {}, 'Ainda não há dados: a turma ainda não enviou nenhuma resposta.')),
      trilha);
  }
  const assuntos = p.assuntos.filter(a => a.envios >= MINIMO_ENVIOS);
  return el('div', { className: 'painel-turma' },
    secao('Atividade da turma (14 dias)', graficoAtividade(p.atividade)),
    el('div', { className: 'painel-duas-colunas' },
      secao('Taxa de acerto por assunto',
        assuntos.length ? barrasPorcentagem(assuntos, { rotulo: a => a.nome, valor: a => a.taxa,
          detalhe: a => `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}` })
          : vazio('Ainda não há assuntos com envios suficientes.'),
        el('p', { className: 'campo-ajuda' }, `Do pior para o melhor. Só aparecem assuntos com pelo menos ${MINIMO_ENVIOS} envios.`)),
      secao('Erros mais comuns',
        p.erros_comuns.length ? el('ul', { className: 'lista-simples' }, p.erros_comuns.map(e =>
          el('li', {}, el('span', {}, e.nome), el('strong', {}, `${e.vezes}x`)))) : vazio('Nenhum erro registrado.'))),
    trilha);
}
