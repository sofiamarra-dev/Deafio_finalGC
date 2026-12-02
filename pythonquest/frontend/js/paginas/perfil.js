/* Perfil: o seu (com apelido e cor do ovo editáveis e seus números) ou o de um colega (só o que é público). */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { layoutApp } from '../componentes/layout.js';
import { criarOvo, criarCriatura, CRIATURAS, CORES_OVO, ESTAGIOS } from '../componentes/ovo.js';
import { icone } from '../componentes/icones.js';
import { cartaoJogador } from './trilha.js';

const NOME_COR = { verde: 'Verde', azul: 'Azul', roxo: 'Roxo', laranja: 'Laranja', rosa: 'Rosa', amarelo: 'Amarelo' };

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
  let cor = perfil.cor;
  const apelido = el('input', { type: 'text', id: 'apelido', maxLength: 30, value: perfil.apelido, placeholder: perfil.nome_exibido });
  const aviso = el('p', { className: 'aviso', hidden: true, role: 'status' });
  const cores = el('div', { className: 'escolha-cores', role: 'radiogroup', 'aria-label': 'Cor do ovo' },
    perfil.cores.map(c => {
      const b = el('button', { type: 'button', className: 'cor-ovo', role: 'radio', 'aria-checked': String(c === cor),
        'aria-label': NOME_COR[c] || c, style: `--cor:${CORES_OVO[c]}`, onclick: () => {
          cor = c; cores.querySelectorAll('.cor-ovo').forEach(x => x.setAttribute('aria-checked', String(x === b)));
        } });
      return b;
    }));
  const salvar = el('button', { className: 'botao', type: 'submit' }, 'Salvar');
  const form = el('form', { className: 'cartao form-perfil', onsubmit: async evento => {
    evento.preventDefault();
    salvar.disabled = true;
    try {
      const novo = await api.editarPerfil({ apelido: apelido.value, cor });
      if (sessao.usuario) sessao.usuario.avatar = novo.cor;
      aoSalvar(novo);
    } catch (erro) {
      aviso.hidden = false; aviso.className = 'aviso erro'; aviso.textContent = erro.message; salvar.disabled = false;
    }
  } },
    el('h2', {}, 'Como você aparece'),
    el('label', { htmlFor: 'apelido' }, 'Apelido no ranking'),
    apelido,
    el('p', { className: 'campo-ajuda' }, 'Deixe vazio para usar seu primeiro nome e a inicial do sobrenome. Seu e-mail nunca aparece.'),
    el('p', { className: 'rotulo-campo' }, 'Cor do seu ovo'),
    cores, aviso, salvar);
  return form;
}

/* Turmas do aluno: sair de uma e entrar em outra (a Arena e o ranking da turma usam isso). */
function secaoTurmas(perfil, recarregar) {
  const aviso = el('p', { className: 'aviso erro', hidden: true, role: 'alert' });
  const falhou = erro => { aviso.textContent = erro.message; aviso.hidden = false; };
  const lista = perfil.turmas.length
    ? el('ul', { className: 'turmas' }, perfil.turmas.map(t =>
      el('li', {},
        el('strong', {}, t.nome),
        el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async evento => {
          if (!confirm(`Sair da turma "${t.nome}"? Seu progresso continua. Para voltar, use o código da turma de novo.`)) return;
          evento.currentTarget.disabled = true;
          try { sessao.definir(await api.sairDaTurma(t.id)); await recarregar(); } catch (erro) { falhou(erro); }
        } }, 'Sair da turma'))))
    : el('p', { className: 'texto-2' }, 'Você não está em nenhuma turma.');
  const campo = el('input', { id: 'perfil-codigo-turma', maxLength: 12, autocomplete: 'off', placeholder: 'Ex.: ABC234',
    autocapitalize: 'characters' });
  const form = el('form', { className: 'arena-turma', onsubmit: async evento => {
    evento.preventDefault();
    aviso.hidden = true;
    try { sessao.definir(await api.entrarNaTurma(campo.value)); await recarregar(); } catch (erro) { falhou(erro); }
  } },
    el('label', { htmlFor: 'perfil-codigo-turma' }, perfil.turmas.length ? 'Entrar em outra turma' : 'Entrar em uma turma'),
    el('div', { className: 'arena-turma-linha' }, campo, el('button', { className: 'botao', type: 'submit' }, 'Entrar')),
    el('p', { className: 'campo-ajuda' }, 'Peça o código ao professor. Os duelos da Arena são com os colegas das suas turmas.'));
  return el('section', { className: 'secao-perfil' }, el('h2', {}, perfil.turmas.length > 1 ? 'Suas turmas' : 'Sua turma'),
    el('div', { className: 'cartao' }, lista, form, aviso));
}

function secaoCriatura(c, proprio) {
  const titulo = proprio ? 'Sua criatura' : 'Criatura';
  if (c.situacao === 'cedo') {
    return el('section', { className: 'secao-perfil' }, el('h2', {}, titulo),
      el('div', { className: 'cartao criatura-cartao' },
        el('div', { className: 'criatura-desenho misterio', 'aria-hidden': 'true' }, '?'),
        el('div', {}, el('p', { className: 'criatura-nome' }, 'Ainda é cedo'),
          el('p', { className: 'texto-2' }, `Depois de ${c.minimo} exercícios concluídos dá para ver que criatura está se formando. ` +
            'Ela depende do seu jeito de estudar, não só de quanto você estuda.'))));
  }
  const nasceu = c.situacao === 'nasceu';
  return el('section', { className: 'secao-perfil' }, el('h2', {}, titulo),
    el('div', { className: 'cartao criatura-cartao' },
      el('div', { className: `criatura-desenho${nasceu ? '' : ' em-formacao'}` }, criarCriatura(c.especie, { silhueta: !nasceu, forma: c.forma, raridade: c.raridade?.id })),
      el('div', { className: 'criatura-info' },
        el('p', { className: 'criatura-nome' }, nasceu ? c.nome : `Com cara de ${c.nome}`),
        el('div', { className: 'ficha' }, el('span', { className: 'tipo', style: `--tipo:${CRIATURAS[c.especie]?.corTipo || '#888'}` }, c.tipo),
          el('span', { className: 'habilidade' }, `Habilidade: ${c.habilidade}`),
          c.raridade ? el('span', { className: `selo-raridade selo-${c.raridade.id}` }, c.raridade.nome) : null),
        c.raridade ? el('p', { className: 'campo-ajuda' }, `${c.raridade.dias} ${c.raridade.dias === 1 ? 'dia' : 'dias'} de estudo. `,
          c.raridade.proxima ? `Faltam ${c.raridade.faltam_dias} para ficar ${c.raridade.proxima.toLowerCase()}.` : 'Raridade máxima!') : null,
        el('p', { className: 'texto-2' }, c.frase),
        nasceu ? el('p', { className: 'campo-ajuda' }, c.forma >= 3 ? 'Forma final! Não dá para evoluir mais.'
          : el('span', {}, `Forma ${c.forma} de 3. `, proprio ? el('a', { href: '#loja' }, 'Evoluir na lojinha') : null)) : null,
        nasceu ? null : el('p', { className: 'campo-ajuda' }, 'Ainda pode mudar: a espécie só fica definida quando o ovo choca, no fim da primeira sala.'),
        el('ul', { className: 'tracos' }, c.tracos.map(t =>
          el('li', { className: t.id === c.especie ? 'traco-forte' : '' },
            el('span', {}, t.nome),
            el('div', { className: 'barra', role: 'progressbar', 'aria-label': t.nome, 'aria-valuemin': 0, 'aria-valuemax': 100,
              'aria-valuenow': t.valor }, el('i', { style: `width:${t.valor}%` })),
            el('span', { className: 'traco-valor' }, String(t.valor))))))));
}

function montar(perfil, pagina) {
  const estagio = Math.min(perfil.ovo, ESTAGIOS.length - 1);
  const topo = el('section', { className: 'perfil-topo' },
    el('div', { className: 'perfil-ovo' }, criarOvo(perfil.ovo, { cor: perfil.cor, ninho: perfil.ninho, casca: perfil.casca, especie: perfil.criatura.especie, forma: perfil.criatura.forma, raridade: perfil.criatura.raridade?.id })),
    el('div', {},
      el('h1', { className: 'titulo-pagina' }, perfil.nome_exibido),
      el('p', { className: 'perfil-sub' }, `Nível ${perfil.jogador.nivel} · ${perfil.jogador.xp} XP · ${ESTAGIOS[estagio].nome}`),
      el('p', { className: 'perfil-sub' }, `Sequência: ${diasTexto(perfil.jogador.sequencia.dias)} · melhor: ${diasTexto(perfil.jogador.sequencia.melhor)}`)));
  const partes = [topo, secaoCriatura(perfil.criatura, perfil.proprio)];
  if (perfil.proprio && perfil.estatisticas) {
    partes.push(el('section', { className: 'secao-perfil' }, el('h2', {}, 'Seus números'), numeros(perfil.estatisticas)));
  }
  const ganhas = perfil.conquistas.filter(c => c.ganhou).length;
  partes.push(el('section', { className: 'secao-perfil' },
    el('h2', {}, `Conquistas (${ganhas} de ${perfil.conquistas.length})`), gradeConquistas(perfil.conquistas)));
  if (perfil.proprio && perfil.turmas) {
    partes.push(secaoTurmas(perfil, async () => pagina.replaceChildren(...montar(await api.perfil(), pagina))));
  }
  if (perfil.proprio && perfil.cores) {
    partes.push(formularioEdicao(perfil, novo => pagina.replaceChildren(...montar(novo, pagina))));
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
