/* Aba "Visão da turma": números gerais, quem precisa de atenção, o desempenho e a lista de alunos da turma
   escolhida no seletor. Tudo vem calculado do servidor (servicos/painel.py). */
import { el, plural } from '../../util.js';
import { api } from '../../api.js';
import { criarOvo, ESTAGIOS } from '../../componentes/ovo.js';
import { graficoAtividade, barrasPorcentagem } from '../../componentes/graficos.js';
import { botaoCopiar, confirmar, numero, quando, secao, vazio } from './comum.js';
import { irPara } from '../../util.js';

function botaoTirar(turma, aluno) {
  return el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async evento => {
    const ok = await confirmar({ titulo: `Tirar ${aluno.nome} da turma?`, rotulo: 'Tirar da turma', perigo: true,
      texto: 'O aluno sai da turma e do ranking dela, e fica livre para entrar em outra com um código. ' +
        'O progresso dele na trilha continua.' });
    if (!ok) return;
    evento.target.disabled = true;
    try { await api.tirarDaTurma(turma.id, aluno.id); irPara(`professor/turma/${turma.id}/visao`); }
    catch (erro) { evento.target.disabled = false; alert(erro.message); }
  } }, 'Tirar da turma');
}

function tabelaAlunos(alunos, turma) {
  if (!alunos.length) return vazio('Nenhum aluno entrou nesta turma ainda. Passe o código de convite para eles.');
  const ordem = { 'nome': (a, b) => a.nome.localeCompare(b.nome), 'xp': (a, b) => b.xp - a.xp,
    'taxa': (a, b) => (a.taxa ?? 101) - (b.taxa ?? 101) };
  const corpo = el('tbody');
  const desenhar = chave => corpo.replaceChildren(...[...alunos].sort(ordem[chave]).map(a => el('tr', { className: a.atencao.length ? 'linha-atencao' : '' },
    el('td', {}, el('strong', {}, a.nome), a.apelido !== a.nome ? el('small', {}, ` (${a.apelido})`) : null,
      a.atencao.length ? el('div', { className: 'etiqueta-atencao' }, '⚠ ' + a.atencao.join(', ')) : null),
    el('td', {}, String(a.nivel)), el('td', {}, String(a.xp)), el('td', {}, String(a.salas)), el('td', {}, String(a.exercicios)),
    el('td', {}, a.taxa === null ? '–' : a.taxa + '%'), el('td', {}, quando(a.ultimo_envio)),
    el('td', {}, botaoTirar(turma, a)))));
  const cab = (texto, chave) => el('th', {}, chave ? el('button', { type: 'button', className: 'ordenar', onclick: () => desenhar(chave) }, texto) : texto);
  desenhar('nome');
  return el('div', { className: 'tabela-rolagem' }, el('table', { className: 'tabela-alunos' },
    el('thead', {}, el('tr', {}, cab('Aluno', 'nome'), cab('Nível'), cab('XP', 'xp'), cab('Salas'), cab('Exercícios'),
      cab('Acerto', 'taxa'), cab('Último envio'), cab(''))), corpo));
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
      numero(p.alunos.length, 'alunos'),
      numero(p.ativos_7_dias, 'estudaram nos últimos 7 dias'),
      numero(p.taxa === null ? '–' : p.taxa + '%', 'dos envios certos'),
      el('div', { className: 'numero-perfil numero-ovo' }, criarOvo(p.ovo.estagio, { animar: false, cor: 'amarelo', especie: p.ovo.especie }),
        el('span', {}, `Ovo da turma: ${ESTAGIOS[Math.min(p.ovo.estagio, 6)].nome}`)))
  ];
  if (atencao.length) {   // o mais importante primeiro: quem precisa de ajuda
    blocos.push(el('section', { className: 'cartao secao-painel painel-atencao' }, el('h2', {}, `Precisam de atenção (${atencao.length})`),
      el('ul', { className: 'lista-simples' }, atencao.map(a => el('li', {}, el('strong', {}, a.nome), el('span', { className: 'etiqueta-atencao' }, a.atencao.join(', ')))))));
  }
  if (!p.total_envios) {
    blocos.push(el('div', { className: 'cartao vazio secao-painel' }, el('p', {}, 'A turma ainda não enviou nenhuma resposta. Os gráficos aparecem assim que os alunos começarem.')));
  } else {
    const assuntos = p.assuntos.filter(a => a.envios >= 3).slice(0, 6);
    blocos.push(
      secao('Atividade da turma (14 dias)', graficoAtividade(p.atividade)),
      el('div', { className: 'painel-duas-colunas' },
        secao('Assuntos com menos acertos',
          assuntos.length ? barrasPorcentagem(assuntos, { rotulo: a => a.nome, valor: a => a.taxa,
            detalhe: a => `${plural(a.acertos, 'certo')} em ${plural(a.envios, 'envio')}` })
            : vazio('Ainda não há assuntos com envios suficientes.'),
          el('p', { className: 'campo-ajuda' }, 'Só aparecem assuntos com pelo menos 3 envios.')),
        secao('Erros mais comuns',
          p.erros_comuns.length ? el('ul', { className: 'lista-simples' }, p.erros_comuns.map(e =>
            el('li', {}, el('span', {}, e.nome), el('strong', {}, `${e.vezes}x`)))) : vazio('Nenhum erro registrado.'))),
      secao('Exercícios em que a turma mais trava',
        p.exercicios_dificeis.length ? el('ul', { className: 'lista-simples' }, p.exercicios_dificeis.map(x => el('li', {},
          el('span', {}, el('strong', {}, x.titulo), el('small', {}, ` · ${x.concluiram} de ${x.tentaram} concluíram · ${plural(x.erros, 'erro')}` +
            (x.media_tentativas ? ` · ${x.media_tentativas} tentativas em média` : ''))),
          x.travados ? el('span', { className: 'etiqueta-atencao' }, plural(x.travados, 'travado')) : null))) : vazio('Ninguém errou ainda.')));
  }
  blocos.push(secao(`Alunos (${p.alunos.length})`, tabelaAlunos(p.alunos, p.turma)));
  return el('div', { className: 'painel-turma' }, blocos);
}
