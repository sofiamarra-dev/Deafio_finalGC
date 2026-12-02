/* Área do professor: as turmas dele (com o código de convite e o ovo da turma), o formulário de turma nova
   e o painel de cada turma (#professor/turma/ID), com o desempenho calculado no servidor. */
import { el, irPara, plural } from '../util.js';
import { sessao } from '../estado.js';
import { api } from '../api.js';
import { layoutPublico } from '../componentes/layout.js';
import { criarOvo, ESTAGIOS } from '../componentes/ovo.js';
import { graficoAtividade, barrasPorcentagem } from '../componentes/graficos.js';

function botaoCopiar(texto, rotulo = 'Copiar') {
  const botao = el('button', { className: 'botao secundario pequeno', type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(texto); botao.textContent = 'Copiado!'; }
    catch { botao.textContent = 'Selecione e copie'; }
    setTimeout(() => { botao.textContent = rotulo; }, 1800);
  } }, rotulo);
  return botao;
}

/* Cartão de uma turma: ovo e números em cima, o código de convite bem visível no meio e o painel embaixo. */
function cartaoTurma(turma) {
  const estagio = Math.min(turma.ovo?.estagio || 0, 6);
  return el('li', { className: 'cartao turma-cartao' },
    el('div', { className: 'turma-cabeca' },
      el('div', { className: 'turma-ovo', title: 'Ovo da turma' }, criarOvo(estagio, { animar: false, cor: 'amarelo', especie: turma.ovo?.especie })),
      el('div', { className: 'turma-dados' },
        el('strong', {}, turma.nome),
        el('div', { className: 'turma-info' }, `${plural(turma.alunos, 'aluno')} · ${plural(turma.ovo?.salas || 0, 'sala concluída', 'salas concluídas')}`),
        el('div', { className: 'turma-info' }, `Ovo: ${ESTAGIOS[estagio].nome}` + (turma.ovo?.nome_especie ? ` · ${turma.ovo.nome_especie}` : '')))),
    el('div', { className: 'turma-convite' },
      el('div', {}, el('small', {}, 'Código de convite'), el('code', {}, turma.codigo_convite)),
      botaoCopiar(turma.codigo_convite)),
    el('a', { className: 'botao largo', href: '#professor/turma/' + turma.id }, 'Ver painel da turma'));
}

function cartaoNovaTurma(aoCriar) {
  const erro = el('p', { className: 'aviso erro', role: 'alert', hidden: true });
  const nome = el('input', { name: 'nome', required: true, minLength: 2, maxLength: 60, placeholder: 'Ex.: 3º ano B, manhã' });
  const criar = el('button', { className: 'botao largo', type: 'submit' }, 'Criar turma');
  const form = el('form', { className: 'form-turma' }, el('label', { className: 'campo' }, 'Nome da turma', nome), criar, erro);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    erro.hidden = true; criar.disabled = true;
    try { aoCriar(await api.criarTurma(nome.value)); nome.value = ''; }
    catch (falha) { erro.textContent = falha.message; erro.hidden = false; }
    criar.disabled = false;
  });
  return el('li', { className: 'cartao turma-cartao turma-nova-cartao' }, el('h3', {}, '+ Nova turma'),
    el('p', { className: 'turma-info' }, 'Cada turma ganha um código para os alunos entrarem.'), form);
}

function numero(valor, texto) {
  return el('div', { className: 'numero-perfil' }, el('strong', {}, String(valor)), el('span', {}, texto));
}

export async function paginaProfessor(secao, id) {
  if (secao === 'turma' && id) return paginaPainelTurma(id);
  const turmas = await api.turmasDoProfessor().catch(() => []);
  const alunos = turmas.reduce((s, t) => s + (t.alunos || 0), 0);
  const salas = turmas.reduce((s, t) => s + (t.ovo?.salas || 0), 0);

  const grade = el('ul', { className: 'turmas-grade' });
  const numeroTurmas = numero(turmas.length, 'turmas');
  grade.append(...turmas.map(cartaoTurma), cartaoNovaTurma(turma => {
    const cartao = cartaoTurma(turma);
    cartao.classList.add('turma-nova');
    grade.prepend(cartao);
    turmas.push(turma);
    numeroTurmas.querySelector('strong').textContent = String(turmas.length);
  }));

  const sair = el('button', { className: 'botao secundario', type: 'button', onclick: async () => {
    await sessao.sair(); irPara('entrar');
  } }, 'Sair');

  const passos = alunos ? null : el('ol', { className: 'prof-passos' },
    [['Crie uma turma', 'Dê um nome, como "3º ano B".'],
     ['Passe o código', 'Os alunos colocam o código em "Código da turma" ao criar a conta.'],
     ['Acompanhe', 'No painel da turma você vê quem estudou, os acertos e onde a turma trava.']]
      .map(([titulo, texto], i) => el('li', {}, el('span', { className: 'prof-passo-num' }, String(i + 1)),
        el('div', {}, el('strong', {}, titulo), el('p', {}, texto)))));

  return layoutPublico(el('div', { className: 'prof' },
    el('header', { className: 'prof-topo' },
      el('div', {}, el('h1', { className: 'titulo-pagina' }, `Olá, ${sessao.usuario.nome}`),
        el('p', { className: 'texto-2' }, 'Acompanhe suas turmas e importe atividades extras para elas.')),
      sair),
    el('div', { className: 'numeros-perfil prof-numeros' },
      numeroTurmas, numero(alunos, alunos === 1 ? 'aluno' : 'alunos'), numero(salas, salas === 1 ? 'sala concluída' : 'salas concluídas')),
    passos,
    el('div', { className: 'prof-colunas' },
      el('section', {}, el('h2', { className: 'prof-titulo-secao' }, 'Suas turmas'), grade),
      await secaoExtras(turmas))));
}

/* Atividades extras: o professor importa um PDF ou um JSON para uma das turmas. */
const NOME_TIPO = { material: 'Material', multipla_escolha: 'Múltipla escolha', programa: 'Programa' };

function lerComoBase64(arquivo) {
  return new Promise((ok, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => falhou(new Error('Não consegui ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

async function secaoExtras(turmas) {
  const secao = el('section', { className: 'cartao extras-professor' });
  if (!turmas.length) {
    secao.append(el('h2', {}, 'Atividades extras'), el('p', { className: 'texto-2' }, 'Crie uma turma para poder importar atividades extras para ela.'));
    return secao;
  }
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

  const turma = el('select', { required: true }, turmas.map(t => el('option', { value: t.id }, t.nome)));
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

function quando(iso) {
  if (!iso) return 'nunca';
  const dias = Math.floor((Date.now() - new Date(iso)) / 86400000);
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
}

function tabelaAlunos(alunos) {
  if (!alunos.length) return el('p', { className: 'texto-2' }, 'Nenhum aluno entrou nesta turma ainda. Passe o código de convite para eles.');
  const ordem = { 'nome': (a, b) => a.nome.localeCompare(b.nome), 'xp': (a, b) => b.xp - a.xp,
    'taxa': (a, b) => (a.taxa ?? 101) - (b.taxa ?? 101) };
  const corpo = el('tbody');
  const desenhar = chave => corpo.replaceChildren(...[...alunos].sort(ordem[chave]).map(a => el('tr', { className: a.atencao.length ? 'linha-atencao' : '' },
    el('td', {}, el('strong', {}, a.nome), a.apelido !== a.nome ? el('small', {}, ` (${a.apelido})`) : null,
      a.atencao.length ? el('div', { className: 'etiqueta-atencao' }, '⚠ ' + a.atencao.join(', ')) : null),
    el('td', {}, String(a.nivel)), el('td', {}, String(a.xp)), el('td', {}, String(a.salas)), el('td', {}, String(a.exercicios)),
    el('td', {}, a.taxa === null ? '–' : a.taxa + '%'), el('td', {}, quando(a.ultimo_envio)))));
  const cab = (texto, chave) => el('th', {}, chave ? el('button', { type: 'button', className: 'ordenar', onclick: () => desenhar(chave) }, texto) : texto);
  desenhar('nome');
  return el('div', { className: 'tabela-rolagem' }, el('table', { className: 'tabela-alunos' },
    el('thead', {}, el('tr', {}, cab('Aluno', 'nome'), cab('Nível'), cab('XP', 'xp'), cab('Salas'), cab('Exercícios'),
      cab('Acerto', 'taxa'), cab('Último envio'))), corpo));
}

async function paginaPainelTurma(id) {
  let p;
  try { p = await api.painelTurma(id); }
  catch (erro) {
    return layoutPublico(el('section', { className: 'cartao' }, el('p', { className: 'aviso erro' }, erro.message),
      el('a', { className: 'botao secundario', href: '#professor' }, 'Voltar')));
  }
  const atencao = p.alunos.filter(a => a.atencao.length);
  const secao = (titulo, ...conteudo) => el('section', { className: 'cartao secao-painel' }, el('h2', {}, titulo), ...conteudo);
  const blocos = [
    el('a', { className: 'voltar', href: '#professor' }, '← Suas turmas'),
    el('header', { className: 'prof-topo' },
      el('h1', { className: 'titulo-pagina' }, p.turma.nome),
      el('div', { className: 'turma-convite' },
        el('div', {}, el('small', {}, 'Código de convite'), el('code', {}, p.turma.codigo_convite)),
        botaoCopiar(p.turma.codigo_convite))),
    el('div', { className: 'numeros-perfil' },
      el('div', { className: 'numero-perfil' }, el('strong', {}, String(p.alunos.length)), el('span', {}, 'alunos')),
      el('div', { className: 'numero-perfil' }, el('strong', {}, String(p.ativos_7_dias)), el('span', {}, 'estudaram nos últimos 7 dias')),
      el('div', { className: 'numero-perfil' }, el('strong', {}, p.taxa === null ? '–' : p.taxa + '%'), el('span', {}, 'dos envios certos')),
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
            : el('p', { className: 'texto-2' }, 'Ainda não há assuntos com envios suficientes.'),
          el('p', { className: 'campo-ajuda' }, 'Só aparecem assuntos com pelo menos 3 envios.')),
        secao('Erros mais comuns',
          p.erros_comuns.length ? el('ul', { className: 'lista-simples' }, p.erros_comuns.map(e =>
            el('li', {}, el('span', {}, e.nome), el('strong', {}, `${e.vezes}x`)))) : el('p', { className: 'texto-2' }, 'Nenhum erro registrado.'))),
      secao('Exercícios em que a turma mais trava',
        p.exercicios_dificeis.length ? el('ul', { className: 'lista-simples' }, p.exercicios_dificeis.map(x => el('li', {},
          el('span', {}, el('strong', {}, x.titulo), el('small', {}, ` · ${x.concluiram} de ${x.tentaram} concluíram · ${plural(x.erros, 'erro')}` +
            (x.media_tentativas ? ` · ${x.media_tentativas} tentativas em média` : ''))),
          x.travados ? el('span', { className: 'etiqueta-atencao' }, plural(x.travados, 'travado')) : null))) : el('p', { className: 'texto-2' }, 'Ninguém errou ainda.')));
  }
  blocos.push(secao(`Alunos (${p.alunos.length})`, tabelaAlunos(p.alunos)));
  return layoutPublico(el('div', { className: 'painel-turma' }, blocos));
}
