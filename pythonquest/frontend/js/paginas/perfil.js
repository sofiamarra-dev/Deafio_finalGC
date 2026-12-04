/* Perfil: o seu (com apelido e cor do ovo editáveis e seus números) ou o de um colega (só o que é público). */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { avisarNaTelaDeEntrar } from './conta.js';
import { layoutApp } from '../componentes/layout.js';
import { criarOvo, criarCriatura, CRIATURAS, CORES_OVO, ESTAGIOS } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { cartaoJogador } from './trilha.js';
import { cartaoConquista } from '../componentes/conquista-professor.js';

/* Conquistas que o professor deu: parte própria, fora do "x de 7" (não dão bytes nem títulos).
   No próprio perfil o aluno escolhe até 3 para os colegas verem; no perfil de um colega aparecem só as escolhidas. */
function secaoConquistasDaTurma(perfil) {
  const lista = perfil.conquistas_turma || [];
  if (!perfil.proprio) {
    return lista.length ? el('section', { className: 'secao-perfil' }, el('h2', {}, 'Conquistas da turma'),
      el('div', { className: 'grade-conquistas-prof' }, lista.map(c => cartaoConquista(c)))) : null;
  }
  if (!lista.length) return null;
  const aviso = el('p', { className: 'campo-ajuda', role: 'status' }, 'Marque até 3 para os colegas verem no seu perfil.');
  const caixas = lista.map(c => el('input', { type: 'checkbox', checked: c.em_destaque, value: c.id }));
  const salvar = async () => {
    const ids = caixas.filter(x => x.checked).map(x => Number(x.value));
    if (ids.length > 3) { aviso.textContent = 'Só dá para mostrar até 3.'; return false; }
    try { await api.escolherConquistasDaTurma(ids); aviso.textContent = 'Pronto! Os colegas veem as que você marcou.'; return true; }
    catch (erro) { aviso.textContent = erro.message; return false; }
  };
  caixas.forEach(x => x.addEventListener('change', async () => { if (!await salvar()) x.checked = !x.checked; }));
  return el('section', { className: 'secao-perfil' }, el('h2', {}, `Conquistas da turma (${lista.length})`),
    el('p', { className: 'texto-2' }, 'Conquistas que o seu professor deu. Elas não contam nas conquistas acima.'),
    el('div', { className: 'grade-conquistas-prof' }, lista.map((c, i) => cartaoConquista(c,
      el('div', { className: 'conquista-destaque' }, el('label', {}, caixas[i], 'Mostrar no perfil'))))),
    aviso);
}

const NOME_COR = { original: 'Original (sem cor)', verde: 'Verde', azul: 'Azul', roxo: 'Roxo', laranja: 'Laranja', rosa: 'Rosa', amarelo: 'Amarelo' };

function gradeConquistas(lista) {
  return el('ul', { className: 'conquistas' }, lista.map(c =>
    el('li', { className: `conquista${c.ganhou ? ' conquista-ganha' : ''}` },
      el('span', { className: 'conquista-icone', 'aria-hidden': 'true' }, icone(c.ganhou ? 'trofeu' : 'cadeado', { tamanho: 26 })),
      el('div', {},
        el('p', { className: 'conquista-titulo' }, c.titulo),
        el('p', { className: 'conquista-texto' }, c.descricao),
        c.ganhou ? null : el('p', { className: 'conquista-progresso' }, `${c.progresso} de ${c.meta}`)))));
}

function numeros(e) {
  const item = (valor, rotulo) => el('div', { className: 'numero-perfil' }, el('strong', {}, String(valor)), el('span', {}, rotulo));
  return el('div', { className: 'numeros-perfil' },
    item(e.exercicios_concluidos, 'exercícios concluídos'),
    item(e.acertos, 'envios certos'),
    item(e.erros, 'envios com erro'),
    item(e.taxa_acerto === null ? '–' : e.taxa_acerto + '%', 'de acerto'));
}

function formularioEdicao(perfil, aoSalvar) {
  // "original" (a primeira bolinha) é o padrão: criatura com as cores do desenho. As outras pintam a criatura.
  let cor = perfil.pintura ? perfil.cor : 'original', mexeuNaCor = false;
  const apelido = el('input', { type: 'text', id: 'apelido', maxLength: 30, value: perfil.apelido, placeholder: perfil.nome_exibido });
  const aviso = el('p', { className: 'aviso', hidden: true, role: 'status' });
  const cores = el('div', { className: 'escolha-cores', role: 'radiogroup', 'aria-label': 'Cor do ovo' },
    ['original', ...perfil.cores].map(c => {
      const b = el('button', { type: 'button', className: c === 'original' ? 'cor-ovo cor-original' : 'cor-ovo', role: 'radio',
        'aria-checked': String(c === cor), 'aria-label': NOME_COR[c] || c, title: NOME_COR[c] || c,
        style: c === 'original' ? '' : `--cor:${CORES_OVO[c]}`, onclick: () => {
          cor = c; mexeuNaCor = true; cores.querySelectorAll('.cor-ovo').forEach(x => x.setAttribute('aria-checked', String(x === b)));
        } });
      return b;
    }));
  const salvar = el('button', { className: 'botao', type: 'submit' }, 'Salvar');
  const form = el('form', { className: 'cartao form-perfil', onsubmit: async evento => {
    evento.preventDefault();
    salvar.disabled = true;
    try {
      const novo = await api.editarPerfil({ apelido: apelido.value, ...(mexeuNaCor ? { cor } : {}) });
      if (sessao.usuario) Object.assign(sessao.usuario, { avatar: novo.cor, pintura: novo.pintura });
      aoSalvar(novo);
    } catch (erro) {
      aviso.hidden = false; aviso.className = 'aviso erro'; aviso.textContent = erro.message; salvar.disabled = false;
    }
  } },
    el('h2', {}, 'Como você aparece'),
    el('label', { htmlFor: 'apelido' }, 'Apelido no ranking'),
    apelido,
    el('p', { className: 'campo-ajuda' }, 'Deixe vazio para usar seu primeiro nome e a inicial do sobrenome. Seu e-mail nunca aparece.'),
    el('p', { className: 'rotulo-campo' }, 'Cor do seu ovo e da sua criatura'),
    el('p', { className: 'campo-ajuda' }, 'A primeira é a original: a criatura fica com as cores dela. Escolha outra para pintar.'),
    cores, aviso, salvar);
  return form;
}

/* Turma do aluno (uma só). Para trocar, o professor tira o aluno da turma; aí o campo do código volta a aparecer. */
function secaoTurmas(perfil, recarregar) {
  if (perfil.turmas.length) {
    return el('section', { className: 'secao-perfil' }, el('h2', {}, 'Sua turma'),
      el('div', { className: 'cartao' },
        el('ul', { className: 'turmas' }, perfil.turmas.map(t => el('li', {}, el('strong', {}, t.nome)))),
        el('p', { className: 'campo-ajuda' }, 'Para trocar de turma, peça ao professor para te tirar desta.')));
  }
  const aviso = el('p', { className: 'aviso erro', hidden: true, role: 'alert' });
  const falhou = erro => { aviso.textContent = erro.message; aviso.hidden = false; };
  const lista = el('p', { className: 'texto-2' }, 'Você não está em nenhuma turma.');
  const campo = el('input', { id: 'perfil-codigo-turma', maxLength: 12, autocomplete: 'off', placeholder: 'Ex.: ABC234',
    autocapitalize: 'characters' });
  const form = el('form', { className: 'arena-turma', onsubmit: async evento => {
    evento.preventDefault();
    aviso.hidden = true;
    try { sessao.definir(await api.entrarNaTurma(campo.value)); await recarregar(); } catch (erro) { falhou(erro); }
  } },
    el('label', { htmlFor: 'perfil-codigo-turma' }, 'Entrar em uma turma'),
    el('div', { className: 'arena-turma-linha' }, campo, el('button', { className: 'botao', type: 'submit' }, 'Entrar')),
    el('p', { className: 'campo-ajuda' }, 'Peça o código ao professor. Os duelos da Arena são com os colegas da sua turma.'));
  return el('section', { className: 'secao-perfil' }, el('h2', {}, 'Sua turma'),
    el('div', { className: 'cartao' }, lista, form, aviso));
}

function secaoCriatura(c, proprio, pintura = null) {
  const titulo = proprio ? 'Sua criatura' : 'Criatura';
  if (c.situacao === 'cedo') {
    return el('section', { className: 'secao-perfil' }, el('h2', {}, titulo),
      el('div', { className: 'cartao criatura-cartao' },
        el('div', { className: 'criatura-desenho misterio', 'aria-hidden': 'true' }, '?'),
        el('div', {}, el('p', { className: 'criatura-nome' }, 'Ainda é cedo'),
          el('p', { className: 'texto-2' }, `Depois de ${c.minimo} exercícios concluídos dá para ver que criatura está se formando ` +
            `(você fez ${c.feitos}). Ela depende do seu jeito de estudar, comparado com o da sua turma.`))));
  }
  const nasceu = c.situacao === 'nasceu';
  return el('section', { className: 'secao-perfil' }, el('h2', {}, titulo),
    el('div', { className: 'cartao criatura-cartao' },
      el('div', { className: `criatura-desenho${nasceu ? '' : ' em-formacao'}` }, criarCriatura(c.especie, { silhueta: !nasceu, forma: c.forma, pintura: nasceu ? CORES_OVO[pintura] : null })),
      el('div', { className: 'criatura-info' },
        el('p', { className: 'criatura-nome' }, nasceu ? c.nome : `Com cara de ${c.nome}`),
        el('div', { className: 'ficha' }, el('span', { className: 'tipo', style: `--tipo:${CRIATURAS[c.especie]?.corTipo || '#888'}` }, c.tipo),
          el('span', { className: 'habilidade' }, `Habilidade: ${c.habilidade}`)),
        el('p', { className: 'texto-2' }, c.frase),
        nasceu ? el('p', { className: 'campo-ajuda' }, c.forma >= 3 ? 'Forma final! Não dá para evoluir mais.'
          : el('span', {}, `Forma ${c.forma} de 3. `, proprio ? el('a', { href: '#loja' }, 'Evoluir na lojinha') : null)) : null,
        nasceu ? null : el('p', { className: 'campo-ajuda' }, 'Ainda pode mudar: a espécie só fica definida quando o ovo choca, no fim da primeira sala.'),
        proprio ? colecao(nasceu ? c.especie : null) : null)));
}

/* Coleção, como uma enciclopédia de criaturas: só a sua aparece; as outras ficam como sombra e "???".
   De propósito não diz que jeito de estudar dá cada uma: o aluno descobre estudando. */
function colecao(minha) {
  return el('div', { className: 'colecao' },
    el('p', { className: 'colecao-titulo' }, `Coleção: ${minha ? 1 : 0} de ${Object.keys(CRIATURAS).length} descobertas`),
    el('ul', { className: 'colecao-lista' }, Object.keys(CRIATURAS).map(id => {
      const achou = id === minha;
      return el('li', { className: achou ? 'colecao-achada' : '', style: `--tipo:${CRIATURAS[id].corTipo}` },
        el('span', { className: 'colecao-desenho', 'aria-hidden': 'true' }, criarCriatura(id, { silhueta: !achou })),
        el('span', {}, achou ? CRIATURAS[id].nome : '???'));
    })),
    el('p', { className: 'campo-ajuda' }, 'Cada criatura nasce de um jeito diferente de estudar. Qual é qual? Descubra!'));
}

/* Apagar a conta (LGPD). Fica escondido atrás de um botão e pede a senha: não tem volta. */
function secaoApagarConta() {
  const senha = el('input', { type: 'password', id: 'senha-apagar', autocomplete: 'current-password', maxLength: 128 });
  const aviso = el('p', { className: 'aviso erro', hidden: true, role: 'alert' });
  const confirmar = el('button', { className: 'botao perigo', type: 'submit' }, 'Apagar minha conta para sempre');
  const form = el('form', { hidden: true, onsubmit: async evento => {
    evento.preventDefault();
    aviso.hidden = true; confirmar.disabled = true;
    try {
      await api.apagarConta(senha.value);
      sessao.definir(null);
      avisarNaTelaDeEntrar('Sua conta foi apagada, junto com todos os seus dados. Obrigado por ter jogado o PythonQuest!');
      irPara('entrar');
    } catch (erro) {
      aviso.textContent = erro.message; aviso.hidden = false; confirmar.disabled = false;
    }
  } },
    el('p', {}, 'Isso apaga tudo: seu progresso na trilha, seus exercícios, sua criatura, suas compras, ',
      'seus duelos e suas atividades da turma. Não dá para desfazer.'),
    el('label', { htmlFor: 'senha-apagar' }, 'Digite sua senha para confirmar'),
    senha, aviso, confirmar);
  const abrir = el('button', { className: 'botao secundario', type: 'button', onclick: () => {
    form.hidden = false; abrir.hidden = true; senha.focus();
  } }, 'Quero apagar minha conta');
  return el('section', { className: 'secao-perfil' },
    el('div', { className: 'cartao area-perigo' }, el('h2', {}, 'Apagar minha conta'),
      el('p', { className: 'campo-ajuda' }, 'Você pode apagar sua conta e todos os seus dados quando quiser.'),
      abrir, form));
}

function montar(perfil, pagina) {
  const estagio = Math.min(perfil.ovo, ESTAGIOS.length - 1);
  const { titulo, moldura } = perfil.visual || {};   // comprados na loja
  const topo = el('section', { className: `perfil-topo${moldura ? ' moldura-' + moldura : ''}` },
    el('div', { className: 'perfil-ovo' }, criarOvo(perfil.ovo, { cor: perfil.cor, pintura: perfil.pintura, especie: perfil.criatura.especie, forma: perfil.criatura.forma })),
    el('div', {},
      el('h1', { className: 'titulo-pagina' }, perfil.nome_exibido),
      titulo ? el('p', { className: 'titulo-jogador' }, titulo) : null,
      el('p', { className: 'perfil-sub' }, `Nível ${perfil.jogador.nivel} · ${perfil.jogador.xp} XP · ${ESTAGIOS[estagio].nome}`),
      el('p', { className: 'perfil-sub' }, `Sequência: ${diasTexto(perfil.jogador.sequencia.dias)} · melhor: ${diasTexto(perfil.jogador.sequencia.melhor)}`)));
  const partes = [topo, secaoCriatura(perfil.criatura, perfil.proprio, perfil.pintura)];
  if (perfil.proprio && perfil.estatisticas) {
    partes.push(el('section', { className: 'secao-perfil' }, el('h2', {}, 'Seus números'), numeros(perfil.estatisticas)));
  }
  const ganhas = perfil.conquistas.filter(c => c.ganhou).length;
  partes.push(el('section', { className: 'secao-perfil' },
    el('h2', {}, `Conquistas (${ganhas} de ${perfil.conquistas.length})`), gradeConquistas(perfil.conquistas)));
  const daTurma = secaoConquistasDaTurma(perfil);
  if (daTurma) partes.push(daTurma);
  if (perfil.proprio && perfil.turmas) {
    partes.push(secaoTurmas(perfil, async () => pagina.replaceChildren(...montar(await api.perfil(), pagina))));
  }
  if (perfil.proprio && perfil.cores) {
    partes.push(formularioEdicao(perfil, novo => pagina.replaceChildren(...montar(novo, pagina))));
    if (sessao.usuario?.papel === 'aluno') partes.push(secaoApagarConta());
  } else {
    partes.push(el('a', { className: 'botao secundario', href: '#ranking' }, 'Voltar para o ranking'));
  }
  return partes;
}

export async function paginaPerfil(id) {
  let perfil;
  try { perfil = await (id ? api.perfilDe(id) : api.perfil()); }
  catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return layoutApp(el('p', { className: 'aviso erro' }, erro.message), { ativo: 'perfil' });
  }
  const pagina = el('div', { className: 'pagina-perfil' });
  pagina.append(...montar(perfil, pagina));
  return layoutApp(pagina, { ativo: perfil.proprio ? 'perfil' : 'ranking', lateral: [cartaoJogador(perfil.jogador)] });
}

function diasTexto(n) {
  return n === 1 ? '1 dia' : `${n} dias`;
}
