/* Aba "Visão da turma": números gerais, quem precisa de atenção, onde a turma trava e o ranking da turma.
   Os gráficos ficam na aba Gráficos e a lista completa de alunos na aba Alunos. Tudo vem do servidor (servicos/painel.py). */
import { el, plural } from '../../util.js';
import { api } from '../../api.js';
import { criarOvo, ESTAGIOS } from '../../componentes/ovo.js';
import { botaoCopiar, numero, secao, vazio } from './comum.js';

function rankingDaTurma(p) {
  if (!p.ranking.length) return vazio('Nenhum aluno entrou nesta turma ainda. Passe o código de convite para eles.');
  return el('ol', { className: 'lista-simples ranking-prof' }, p.ranking.map(r => el('li', {},
    el('span', {}, el('strong', {}, `${r.posicao}º `), el('a', { href: `#professor/turma/${p.turma.id}/alunos/${r.id}` }, r.nome)),
    el('span', {}, el('strong', {}, `${r.xp} XP`), el('small', { className: 'texto-2' }, ` (trilha ${r.xp_trilha} + turma ${r.xp_turma})`)))));
}

export async function abaVisao({ turma }) {
  const p = await api.painelTurma(turma.id);
  const atencao = p.alunos.filter(a => a.atencao.length);
  const blocos = [
    p.turma.encerrada ? el('p', { className: 'aviso' }, 'Esta turma foi encerrada. Os dados abaixo continuam guardados.')
      : el('div', { className: 'turma-convite prof-convite' },
        el('div', {}, el('small', {}, 'Código de convite'), el('code', {}, p.turma.codigo_convite)),
        botaoCopiar(p.turma.codigo_convite)),
    el('div', { className: 'numeros-perfil' },
      numero(p.alunos.length, p.alunos.length === 1 ? 'aluno' : 'alunos'),
      numero(p.ativos_7_dias, 'estudaram nos últimos 7 dias'),
      numero(p.taxa === null ? '–' : p.taxa + '%', 'dos envios certos'),
      el('div', { className: 'numero-perfil numero-ovo' }, criarOvo(p.ovo.estagio, { animar: false, cor: 'amarelo', especie: p.ovo.especie }),
        el('span', {}, `Ovo da turma: ${ESTAGIOS[Math.min(p.ovo.estagio, 6)].nome}`)))
  ];
  if (atencao.length) {   // o mais importante primeiro: quem precisa de ajuda
    blocos.push(el('section', { className: 'cartao secao-painel painel-atencao' }, el('h2', {}, `Precisam de atenção (${atencao.length})`),
      el('ul', { className: 'lista-simples' }, atencao.map(a => el('li', {},
        el('a', { href: `#professor/turma/${p.turma.id}/alunos/${a.id}` }, el('strong', {}, a.nome)),
        el('span', { className: 'etiqueta-atencao' }, a.atencao.join(', ')))))));
  }
  blocos.push(el('div', { className: 'painel-duas-colunas' },
    secao('Ranking da turma', rankingDaTurma(p),
      el('p', { className: 'campo-ajuda' }, 'XP da trilha + XP da turma (das atividades publicadas).')),
    secao('Exercícios em que a turma mais trava',
      p.exercicios_dificeis.length ? el('ul', { className: 'lista-simples' }, p.exercicios_dificeis.map(x => el('li', {},
        el('span', {}, el('strong', {}, x.titulo), el('small', {}, ` · ${x.concluiram} de ${x.tentaram} concluíram · ${plural(x.erros, 'erro')}` +
          (x.media_tentativas ? ` · ${x.media_tentativas} tentativas em média` : ''))),
        x.travados ? el('span', { className: 'etiqueta-atencao' }, plural(x.travados, 'travado')) : null)))
        : vazio(p.total_envios ? 'Ninguém errou ainda.' : 'A turma ainda não enviou nenhuma resposta.'))));
  return el('div', { className: 'painel-turma' }, blocos);
}
