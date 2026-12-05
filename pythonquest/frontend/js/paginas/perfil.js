/* Perfil como um aparelho CodeDex em pixel art (abre como um livro, em duas metades).
   Página da esquerda: a ficha do treinador (criatura, nome, título, nível, sequência, turma e apelido).
   Página da direita: abas Resumo, CodeDex (a enciclopédia das criaturas, como uma Pokédex) e Conquistas.
   No perfil de um colega aparece só o que é público. */
import { estadoTutorial, continuarTutorial, recomecarTutorial } from '../componentes/guia/tutorial.js';
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { avisarNaTelaDeEntrar } from './conta.js';
import { layoutApp } from '../componentes/layout.js';
import { criarOvo, criarCriatura, CRIATURAS, ESTAGIOS } from '../componentes/ovo.js';
import { criarHabitat } from '../componentes/habitat.js';
import { icone } from '../componentes/icones.js';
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

function gradeConquistas(lista) {
  return el('ul', { className: 'conquistas' }, lista.map(c =>
    el('li', { className: `conquista${c.ganhou ? ' conquista-ganha' : ''}` },
      el('span', { className: 'conquista-icone', 'aria-hidden': 'true' }, icone(c.ganhou ? 'trofeu' : 'cadeado', { tamanho: 26 })),
      el('div', {},
        el('p', { className: 'conquista-titulo' }, c.titulo),
        el('p', { className: 'conquista-texto' }, c.descricao),
        c.ganhou ? null : el('p', { className: 'conquista-progresso' }, `${c.progresso} de ${c.meta}`)))));
}

const diasTexto = n => n === 1 ? '1 dia' : `${n} dias`;

/* ---------- página da esquerda: a ficha ---------- */

/* Uma faixa da ficha: "Nível ........ 4" (como as fitas de um cartão de jogador). */
const faixa = (rotulo, valor, classe = '') => el('div', { className: `livro-faixa ${classe}` }, el('span', {}, rotulo), el('strong', {}, valor));

function formularioApelido(perfil, aoSalvar) {
  const apelido = el('input', { type: 'text', id: 'apelido', maxLength: 30, value: perfil.apelido || '', placeholder: perfil.nome_exibido });
  const aviso = el('p', { className: 'aviso erro', hidden: true, role: 'status' });
  const salvar = el('button', { className: 'botao pequeno', type: 'submit' }, 'Salvar');
  return el('form', { className: 'livro-apelido', onsubmit: async evento => {
    evento.preventDefault();
    salvar.disabled = true;
    try { aoSalvar(await api.editarPerfil({ apelido: apelido.value })); }
    catch (erro) { aviso.hidden = false; aviso.textContent = erro.message; salvar.disabled = false; }
  } },
    el('label', { htmlFor: 'apelido' }, 'Apelido no ranking'),
    el('div', { className: 'livro-apelido-linha' }, apelido, salvar),
    el('p', { className: 'campo-ajuda' }, 'Vazio: seu primeiro nome e a inicial do sobrenome. Seu e-mail nunca aparece.'),
    aviso);
}

/* Turma do aluno (uma só). Para trocar, o professor tira o aluno da turma; aí o campo do código volta a aparecer. */
function blocoTurma(perfil, recarregar) {
  if (perfil.turmas.length) {
    return el('div', { className: 'livro-bloco' }, el('h3', {}, 'Turma'),
      el('p', { className: 'livro-turma' }, perfil.turmas.map(t => t.nome).join(', ')),
      el('p', { className: 'campo-ajuda' }, 'Para trocar de turma, peça ao professor para te tirar desta.'));
  }
  const aviso = el('p', { className: 'aviso erro', hidden: true, role: 'alert' });
  const campo = el('input', { id: 'perfil-codigo-turma', maxLength: 12, autocomplete: 'off', placeholder: 'Ex.: ABC234', autocapitalize: 'characters' });
  const form = el('form', { className: 'livro-apelido', onsubmit: async evento => {
    evento.preventDefault();
    aviso.hidden = true;
    try { sessao.definir(await api.entrarNaTurma(campo.value)); await recarregar(); }
    catch (erro) { aviso.textContent = erro.message; aviso.hidden = false; }
  } },
    el('label', { htmlFor: 'perfil-codigo-turma' }, 'Você não está em nenhuma turma. Código da turma:'),
    el('div', { className: 'livro-apelido-linha' }, campo, el('button', { className: 'botao pequeno', type: 'submit' }, 'Entrar')),
    el('p', { className: 'campo-ajuda' }, 'Peça o código ao professor. Os duelos da Arena são com os colegas da sua turma.'), aviso);
  return el('div', { className: 'livro-bloco' }, el('h3', {}, 'Turma'), form);
}

function paginaFicha(perfil, recarregarCom) {
  const estagio = Math.min(perfil.ovo, ESTAGIOS.length - 1);
  const { titulo, moldura } = perfil.visual || {};   // comprados na loja
  const j = perfil.jogador;
  const pct = Math.round(100 * (j.xp - j.xp_inicio_nivel) / (j.xp_proximo_nivel - j.xp_inicio_nivel));
  // a criatura no habitat do tipo dela (caverna, vulcão, clareira, lago ou tempestade), descansando num ninho de palha
  const nasceu = estagio >= ESTAGIOS.length - 1;
  const banner = el('div', { className: 'livro-banner' },
    criarHabitat(criarOvo(perfil.ovo, { cor: perfil.cor, especie: perfil.criatura.especie, forma: perfil.criatura.forma }),
      { especie: perfil.criatura.especie, nasceu }));
  // metade esquerda do aparelho: lente e luzes em cima, e a ficha dentro da tela
  return el('section', { className: 'livro-pagina livro-esquerda', 'aria-label': 'Ficha do treinador' },
    el('div', { className: 'dex-topo', 'aria-hidden': 'true' },
      el('i', { className: 'dex-lente' }), el('i', { className: 'dex-led dex-led-r' }), el('i', { className: 'dex-led dex-led-a' }), el('i', { className: 'dex-led dex-led-v' })),
    el('div', { className: 'dex-moldura' }, el('div', { className: `dex-visor${moldura ? ' moldura-' + moldura : ''}` },
    banner,
    el('h1', { className: 'livro-nome' }, perfil.nome_exibido),
    titulo ? el('p', { className: 'livro-titulo-jogador' }, titulo) : null,
    el('div', { className: 'livro-faixas' },
      faixa('Nível', String(j.nivel), 'faixa-nivel'),
      el('div', { className: 'livro-xp' },
        el('span', { className: 'livro-barra', role: 'progressbar', 'aria-label': 'XP até o próximo nível',
          'aria-valuemin': j.xp_inicio_nivel, 'aria-valuemax': j.xp_proximo_nivel, 'aria-valuenow': j.xp }, el('i', { style: `width:${pct}%` })),
        el('small', {}, `${j.xp} XP · faltam ${j.xp_proximo_nivel - j.xp} para o nível ${j.nivel + 1}`)),
      // ovo e sequências lado a lado, numa linha só, para a ficha caber na tela
      el('div', { className: 'livro-atributos livro-atributos-ficha' },
        faixa('Ovo', ESTAGIOS[estagio].nome),
        faixa('Sequência', diasTexto(j.sequencia.dias)),
        faixa('Melhor sequência', diasTexto(j.sequencia.melhor)))),
    // turma e apelido ficam na aba Resumo, do lado direito
    perfil.proprio ? null : el('a', { className: 'botao secundario pequeno livro-voltar', href: '#ranking' }, 'Voltar para o ranking'))),
    el('div', { className: 'dex-grade-som', 'aria-hidden': 'true' }));
}

/* ---------- página da direita: abas ---------- */

function cartaoCriatura(c, proprio) {
  if (c.situacao === 'cedo') {
    return el('div', { className: 'livro-criatura' },
      el('div', { className: 'livro-criatura-desenho misterio', 'aria-hidden': 'true' }, '?'),
      el('div', {}, el('p', { className: 'livro-criatura-nome' }, 'Ainda é cedo'),
        el('p', {}, `Depois de ${c.minimo} exercícios concluídos dá para ver que criatura está se formando (${proprio ? 'você fez' : 'já fez'} ${c.feitos}). ` +
          'Ela depende do jeito de estudar, comparado com o da turma.')));
  }
  const nasceu = c.situacao === 'nasceu';
  return el('div', { className: 'livro-criatura', style: `--tipo:${CRIATURAS[c.especie]?.corTipo || '#888'}` },
    el('div', { className: 'livro-criatura-desenho' }, criarCriatura(c.especie, { silhueta: !nasceu, forma: c.forma })),
    el('div', {},
      el('p', { className: 'livro-criatura-nome' }, nasceu ? c.nome : `Com cara de ${c.nome}`),
      el('p', { className: 'livro-etiquetas' }, el('span', { className: 'livro-tipo' }, c.tipo), el('span', {}, `Habilidade: ${c.habilidade}`)),
      el('p', {}, c.frase),
      nasceu ? el('p', { className: 'campo-ajuda' }, c.forma >= 3 ? 'Forma final! Não dá para evoluir mais.'
        : el('span', {}, `Forma ${c.forma} de 3. `, proprio ? el('a', { href: '#loja' }, 'Evoluir na lojinha') : null))
        : el('p', { className: 'campo-ajuda' }, 'Ainda pode mudar: a espécie só fica definida quando o ovo choca, no fim da primeira sala.')));
}

/* Ajuste do tutorial com o Richard: continuar de onde parou (se parou no meio) ou recomeçar do zero. */
function blocoTutorial() {
  const { estado } = estadoTutorial();
  return el('div', { className: 'livro-bloco' }, el('h3', {}, 'Tutorial'),
    el('p', { className: 'campo-ajuda' }, estado === 'andamento' ? 'Você parou o tutorial no meio.' : 'O Richard mostra de novo como o jogo funciona.'),
    el('div', { className: 'livro-bloco-acoes' },
      estado === 'andamento' ? el('button', { type: 'button', className: 'botao pequeno', onclick: continuarTutorial }, 'Continuar o tutorial') : null,
      el('button', { type: 'button', className: `botao pequeno${estado === 'andamento' ? ' secundario' : ''}`, onclick: recomecarTutorial }, 'Recomeçar o tutorial')));
}

function abaResumo(perfil, recarregarCom) {
  const ganhas = perfil.conquistas.filter(c => c.ganhou).length;
  const e = perfil.estatisticas;
  const medalha = (ic, rotulo, valor) => el('div', { className: 'livro-medalha' },
    el('span', { className: 'livro-medalha-icone', 'aria-hidden': 'true' }, icone(ic, { tamanho: 30 })),
    el('div', {}, el('small', {}, rotulo), el('strong', {}, valor)));
  return [
    el('div', { className: 'livro-medalhas' },
      medalha('trofeu', 'Conquistas', `${ganhas} de ${perfil.conquistas.length}`),
      e ? medalha('certo', 'Exercícios concluídos', String(e.exercicios_concluidos)) : medalha('estrela', 'Nível', String(perfil.jogador.nivel))),
    el('h3', { className: 'livro-subtitulo' }, perfil.proprio ? 'Sua criatura' : 'Criatura'),
    cartaoCriatura(perfil.criatura, perfil.proprio),
    e ? el('h3', { className: 'livro-subtitulo' }, 'Atributos') : null,
    e ? el('div', { className: 'livro-atributos' },
      faixa('Envios certos', String(e.acertos)),
      faixa('Envios com erro', String(e.erros)),
      faixa('Taxa de acerto', e.taxa_acerto === null ? 'sem envios ainda' : e.taxa_acerto + '%')) : null,
    // só no seu próprio perfil: a turma e o apelido que aparece no ranking, lado a lado
    perfil.proprio ? el('div', { className: 'livro-ajustes' },
      perfil.turmas ? blocoTurma(perfil, async () => recarregarCom(await api.perfil())) : null,
      el('div', { className: 'livro-bloco' }, el('h3', {}, 'Como você aparece'), formularioApelido(perfil, recarregarCom)),
      blocoTutorial()) : null,
    perfil.proprio && sessao.usuario?.papel === 'aluno' ? secaoApagarConta() : null
  ];
}

/* CodeDex: a enciclopédia das criaturas, como uma Pokédex. Só a criatura que nasceu fica descoberta, com as formas
   que já alcançou; as outras ficam como sombra e "???". De propósito não diz que jeito de estudar dá cada uma. */
function abaCodeDex(perfil) {
  const c = perfil.criatura;
  const minha = c.situacao === 'nasceu' ? c.especie : null;
  const ids = Object.keys(CRIATURAS);
  const detalhe = el('div', { className: 'dex-detalhe', 'aria-live': 'polite' });
  const botoes = ids.map((id, n) => el('button', { type: 'button', className: `dex-item${id === minha ? ' dex-achada' : ''}`,
    style: `--tipo:${CRIATURAS[id].corTipo}`, 'aria-pressed': 'false', onclick: () => escolher(n) },
    el('span', { className: 'dex-numero' }, `#${String(n + 1).padStart(3, '0')}`),
    el('span', { className: 'dex-desenho', 'aria-hidden': 'true' }, criarCriatura(id, { silhueta: id !== minha })),
    el('span', { className: 'dex-nome' }, id === minha ? CRIATURAS[id].nome : '???')));
  function escolher(n) {
    botoes.forEach((b, k) => b.setAttribute('aria-pressed', String(k === n)));
    const id = ids[n], cr = CRIATURAS[id], achou = id === minha;
    detalhe.style.setProperty('--tipo', cr.corTipo);
    detalhe.replaceChildren(
      el('div', { className: 'dex-tela' }, criarCriatura(id, { silhueta: !achou, forma: achou ? c.forma : 1 })),
      el('div', { className: 'dex-info' },
        el('p', { className: 'dex-titulo' }, el('span', { className: 'dex-numero' }, `#${String(n + 1).padStart(3, '0')}`), achou ? c.nome : '???'),
        achou ? el('p', { className: 'livro-etiquetas' }, el('span', { className: 'livro-tipo' }, cr.tipo), el('span', {}, `Habilidade: ${cr.habilidade}`)) : null,
        el('p', {}, achou ? cr.tema : 'Ainda não descoberta. Cada criatura nasce de um jeito diferente de estudar. Qual é qual? Descubra!'),
        achou ? el('div', { className: 'dex-formas' }, cr.nomes.map((nome, f) => el('div', { className: `dex-forma${f < c.forma ? '' : ' dex-forma-falta'}` },
          criarCriatura(id, { silhueta: f >= c.forma, forma: f + 1 }),
          el('small', {}, f < c.forma ? nome : `Forma ${f + 1}: ???`)))) : null));
  }
  escolher(Math.max(0, ids.indexOf(minha)));
  return [
    el('p', { className: 'dex-contagem' }, `${minha ? 1 : 0} de ${ids.length} criaturas descobertas`),
    el('div', { className: 'dex-lista' }, botoes),
    detalhe
  ];
}

function abaConquistas(perfil) {
  const ganhas = perfil.conquistas.filter(c => c.ganhou).length;
  return [el('p', { className: 'dex-contagem' }, `${ganhas} de ${perfil.conquistas.length} conquistas`),
    gradeConquistas(perfil.conquistas), secaoConquistasDaTurma(perfil)];
}

let abaGuardada = 'resumo';
function paginaAbas(perfil, recarregarCom) {
  const ABAS = [['resumo', 'Resumo', abaResumo], ['codedex', 'CodeDex', abaCodeDex], ['conquistas', 'Conquistas', abaConquistas]];
  const conteudo = el('div', { className: 'livro-conteudo', role: 'tabpanel' });
  const botoes = ABAS.map(([id, nome]) => el('button', { type: 'button', role: 'tab', className: 'livro-aba', 'data-aba': id, onclick: () => trocar(id) }, nome));
  function trocar(id) {
    abaGuardada = id;
    ABAS.forEach(([a], k) => botoes[k].setAttribute('aria-selected', String(a === id)));
    conteudo.replaceChildren(...ABAS.find(([a]) => a === id)[2](perfil, recarregarCom).filter(Boolean));
  }
  trocar(abaGuardada);
  // metade direita: o visor com o nome do aparelho, as abas como botões azuis e a tela grande
  return el('section', { className: 'livro-pagina livro-direita', 'aria-label': 'Detalhes' },
    el('div', { className: 'dex-letreiro' }, el('span', {}, 'CodeDex'), el('small', {}, perfil.nome_exibido)),
    el('div', { className: 'livro-abas', role: 'tablist' }, botoes),
    el('div', { className: 'dex-moldura' }, el('div', { className: 'dex-visor' }, conteudo)));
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
  return el('div', { className: 'livro-bloco area-perigo' }, el('h3', {}, 'Apagar minha conta'),
    el('p', { className: 'campo-ajuda' }, 'Você pode apagar sua conta e todos os seus dados quando quiser.'),
    abrir, form);
}

function montar(perfil, pagina) {
  const recarregarCom = novo => pagina.replaceChildren(...montar(novo, pagina));
  return [el('div', { className: 'livro' },
    paginaFicha(perfil, recarregarCom),
    el('div', { className: 'livro-lombada', 'aria-hidden': 'true' }),
    paginaAbas(perfil, recarregarCom))];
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
  return layoutApp(pagina, { ativo: perfil.proprio ? 'perfil' : 'ranking', largo: true, jogador: perfil.proprio ? perfil.jogador : null });
}
