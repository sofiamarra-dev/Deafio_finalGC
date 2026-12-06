/* Aba "Turmas": as turmas do professor (com o código de convite e o ovo da turma) e a criação de turma nova. */
import { el, irPara, plural } from '../../util.js';
import { api } from '../../api.js';
import { criarOvo, ESTAGIOS } from '../../componentes/ovo.js';
import { botaoCopiar, confirmar, numero } from './comum.js';

let destacar = null; // turma recém-criada: o cartão dela entra com animação

function botaoEncerrar(turma) {
  return el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async evento => {
    const ok = await confirmar({ titulo: `Encerrar a turma ${turma.nome}?`, rotulo: 'Encerrar turma', perigo: true,
      texto: 'Use no fim do semestre. Os alunos ficam livres para entrar em outra turma e não dá mais para mandar ' +
        'atividades para esta. Os dados dos alunos nesta turma ficam guardados por mais 6 meses e depois são apagados. ' +
        'Não tem como reabrir.' });
    if (!ok) return;
    evento.target.disabled = true;
    try { await api.encerrarTurma(turma.id); irPara(`professor/turma/${turma.id}/turmas`); }
    catch (erro) { evento.target.disabled = false; alert(erro.message); }
  } }, 'Encerrar turma');
}

function cartaoTurma(turma) {
  const estagio = Math.min(turma.ovo?.estagio || 0, 6);
  return el('li', { className: 'cartao turma-cartao' + (turma.id === destacar ? ' turma-nova' : '') + (turma.encerrada ? ' turma-encerrada' : '') },
    el('div', { className: 'turma-cabeca' },
      el('div', { className: 'turma-ovo', title: 'Ovo da turma' }, criarOvo(estagio, { animar: false, cor: 'amarelo', especie: turma.ovo?.especie })),
      el('div', { className: 'turma-dados' },
        el('strong', {}, turma.nome, turma.encerrada ? el('span', { className: 'selo-encerrada' }, 'Encerrada') : null),
        el('div', { className: 'turma-info' }, `${plural(turma.alunos, 'aluno')} · ${plural(turma.ovo?.salas || 0, 'sala concluída', 'salas concluídas')}`),
        el('div', { className: 'turma-info' }, `Ovo: ${ESTAGIOS[estagio].nome}` + (turma.ovo?.nome_especie ? ` · ${turma.ovo.nome_especie}` : '')))),
    turma.encerrada ? el('p', { className: 'turma-info' }, turma.dados_apagados
      ? 'Turma encerrada há mais de 6 meses: os dados dos alunos foram apagados.'
      : 'Turma encerrada: os alunos já podem entrar em outra. Os dados deles ficam guardados por 6 meses.')
      : el('div', { className: 'turma-convite' },
        el('div', {}, el('small', {}, 'Código de convite'), el('code', {}, turma.codigo_convite)),
        botaoCopiar(turma.codigo_convite)),
    el('a', { className: 'botao largo', href: `#professor/turma/${turma.id}/visao` }, 'Ver painel da turma'),
    turma.encerrada ? null : botaoEncerrar(turma));
}

function cartaoNovaTurma(turmas) {
  const erro = el('p', { className: 'aviso erro', role: 'alert', hidden: true });
  const nome = el('input', { name: 'nome', required: true, minLength: 2, maxLength: 60, placeholder: 'Ex.: 3º ano B, manhã' });
  const criar = el('button', { className: 'botao largo', type: 'submit' }, 'Criar turma');
  // "Usar as mesmas conquistas da turma X": só aparece quando já existe outra turma.
  const copiar = turmas.length ? el('select', { name: 'copiar_conquistas_de' },
    el('option', { value: '' }, 'Nenhuma (escolho depois)'),
    ...turmas.map(t => el('option', { value: String(t.id) }, t.nome + (t.encerrada ? ' (encerrada)' : '')))) : null;
  const form = el('form', { className: 'form-turma' }, el('label', { className: 'campo' }, 'Nome da turma', nome),
    copiar ? el('label', { className: 'campo' }, 'Usar as mesmas conquistas ativas da turma', copiar) : null, criar, erro);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    erro.hidden = true; criar.disabled = true;
    try {
      const turma = await api.criarTurma(nome.value, copiar?.value ? Number(copiar.value) : null);
      destacar = turma.id;
      irPara(`professor/turma/${turma.id}/turmas`); // o seletor de turma também passa a ter a turma nova
    } catch (falha) { erro.textContent = falha.message; erro.hidden = false; }
    criar.disabled = false;
  });
  return el('li', { className: 'cartao turma-cartao turma-nova-cartao' }, el('h3', {}, '+ Nova turma'),
    el('p', { className: 'turma-info' }, 'Cada turma ganha um código para os alunos entrarem.'), form);
}

export function abaTurmas({ turmas }) {
  const alunos = turmas.reduce((s, t) => s + (t.alunos || 0), 0);
  const salas = turmas.reduce((s, t) => s + (t.ovo?.salas || 0), 0);
  const passos = alunos ? null : el('ol', { className: 'prof-passos' },
    [['Crie uma turma', 'Dê um nome, como "3º ano B".'],
     ['Passe o código', 'Os alunos colocam o código em "Código da turma" ao criar a conta.'],
     ['Acompanhe', 'Na aba "Visão da turma" você vê quem estudou, os acertos e onde a turma trava.']]
      .map(([titulo, texto], i) => el('li', {}, el('span', { className: 'prof-passo-num' }, String(i + 1)),
        el('div', {}, el('strong', {}, titulo), el('p', {}, texto)))));
  const conteudo = el('div', { className: 'prof' },
    el('div', { className: 'numeros-perfil prof-numeros' },
      numero(turmas.length, turmas.length === 1 ? 'turma' : 'turmas'), numero(alunos, alunos === 1 ? 'aluno' : 'alunos'),
      numero(salas, salas === 1 ? 'sala concluída' : 'salas concluídas')),
    passos,
    el('section', {}, el('h2', { className: 'prof-titulo-secao' }, 'Suas turmas'),
      el('ul', { className: 'turmas-grade' }, ...turmas.map(cartaoTurma), cartaoNovaTurma(turmas))));
  destacar = null;
  return conteudo;
}
