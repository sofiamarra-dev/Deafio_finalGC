/* Atividades extras que o professor da turma importou (PDF ou JSON).
   #extras       → a lista
   #extras/<id>  → a atividade: material (ler e marcar como feito), múltipla escolha ou programa (corrigido no servidor) */
import { el, textoRico } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { criarEditor } from '../exercicios/editor.js';
import { icone } from '../componentes/icones.js';
import { tocar } from '../componentes/som.js';

const NOME_TIPO = { material: 'Material', multipla_escolha: 'Múltipla escolha', programa: 'Programa' };

async function paginaLista() {
  let lista;
  try { lista = await api.extras(); } catch (e) {
    return layoutApp(el('p', { className: 'aviso erro' }, e.message), { ativo: 'extras' });
  }
  const feitas = lista.filter(a => a.feita).length;
  const item = a => el('li', {},
    el('a', { className: `cartao extra-item${a.feita ? ' extra-feita' : ''}`, href: '#extras/' + a.id },
      el('span', { className: 'extra-icone', 'aria-hidden': 'true' },
        icone(a.feita ? 'certo' : a.tipo === 'material' ? 'livro' : 'estrela', { tamanho: 22 })),
      el('span', { className: 'extra-texto' },
        el('strong', {}, a.titulo),
        el('small', {}, NOME_TIPO[a.tipo] + (a.tem_pdf ? ' · PDF' : '') + (a.feita ? ' · feita' : '')))));
  const conteudo = lista.length
    ? [el('p', { className: 'jogador-legenda' }, `${feitas} de ${lista.length} feitas`), el('ul', { className: 'lista-extras' }, lista.map(item))]
    : [el('p', { className: 'aviso' }, 'Ainda não há atividades extras. Quando o professor importar alguma, ela aparece aqui.')];
  return layoutApp(el('div', { className: 'pagina-extras' },
    el('h1', {}, 'Atividades extras'),
    el('p', { className: 'texto-2' }, 'Materiais e exercícios que o seu professor colocou para a sua turma. Eles não mudam a trilha: são para praticar mais.'),
    ...conteudo), { ativo: 'extras' });
}

async function paginaAtividade(id) {
  let a;
  try { a = await api.extra(id); } catch (e) {
    return layoutApp(el('div', {}, el('p', { className: 'aviso erro' }, e.message),
      el('a', { className: 'botao', href: '#extras' }, 'Voltar')), { ativo: 'extras' });
  }
  const retorno = el('div', { className: 'extra-retorno', 'aria-live': 'polite' });
  const enviar = el('button', { type: 'button', className: 'botao' });
  let resposta = () => '';

  const corpo = [];
  if (a.tipo === 'material') {
    corpo.push(a.tem_pdf ? el('p', {}, el('a', { className: 'botao secundario', href: `/api/extras/${a.id}/pdf`, target: '_blank', rel: 'noopener' },
      icone('livro', { tamanho: 18 }), 'Abrir o PDF')) : null);
    corpo.push(el('div', { className: 'extra-material' }, textoRico(a.enunciado || '(O PDF não tem texto para mostrar aqui. Abra o PDF.)')));
    enviar.textContent = a.feita ? 'Já marcado como feito' : 'Marcar como feito';
    enviar.disabled = a.feita;
  } else if (a.tipo === 'multipla_escolha') {
    corpo.push(textoRico(a.enunciado));
    let escolhida = null;
    const opcoes = el('div', { className: 'opcoes-extra', role: 'radiogroup' }, a.alternativas.map((o, i) =>
      el('button', { type: 'button', className: 'opcao-batalha', role: 'radio', 'aria-checked': 'false', onclick: e => {
        escolhida = o.id;
        opcoes.querySelectorAll('button').forEach(b => { b.setAttribute('aria-checked', String(b === e.currentTarget)); b.classList.toggle('opcao-escolhida', b === e.currentTarget); });
      } }, el('span', { className: 'alternativa-tecla' }, String.fromCharCode(97 + i)), el('span', {}, o.texto))));
    corpo.push(opcoes);
    resposta = () => escolhida;
    enviar.textContent = 'Conferir';
  } else {
    corpo.push(textoRico(a.enunciado));
    if (a.exemplos.length) corpo.push(el('div', { className: 'exemplos' }, a.exemplos.map(x => el('div', { className: 'exemplo' },
      el('p', { className: 'jogador-legenda' }, 'Entrada'), el('pre', { className: 'codigo-bloco' }, el('code', {}, x.entrada || '(nada)')),
      el('p', { className: 'jogador-legenda' }, 'Saída esperada'), el('pre', { className: 'codigo-bloco' }, el('code', {}, x.saida))))));
    if (a.casos_escondidos) corpo.push(el('p', { className: 'jogador-legenda' }, `E mais ${a.casos_escondidos} teste(s) escondido(s).`));
    const editor = criarEditor({ codigo_inicial: a.codigo_inicial }, () => {});
    corpo.push(editor.elemento);
    resposta = () => editor.resposta();
    enviar.textContent = 'Enviar código';
  }
  if (a.dicas?.length) corpo.push(el('details', { className: 'extra-dicas' }, el('summary', {}, 'Ver dicas'),
    el('ul', {}, a.dicas.map(d => el('li', {}, d)))));

  enviar.addEventListener('click', async () => {
    const r = resposta();
    if (a.tipo === 'multipla_escolha' && r === null) { retorno.replaceChildren(el('p', { className: 'aviso' }, 'Escolha uma alternativa.')); return; }
    enviar.disabled = true;
    try {
      const res = await api.responderExtra(a.id, r || '');
      tocar(res.correto ? 'golpe' : 'dano');
      const casos = (res.casos || []).filter(c => !c.passou);
      retorno.replaceChildren(el('div', { className: `batalha-retorno ${res.correto ? 'retorno-certo' : 'retorno-errado'}` },
        el('p', {}, el('strong', {}, res.correto ? (a.tipo === 'material' ? 'Feito!' : 'Certo!') : 'Ainda não.')),
        res.total ? el('p', {}, `${res.passados} de ${res.total} testes passaram.`) : null,
        res.mensagem && !res.correto ? el('p', {}, res.mensagem) : null,
        res.aviso ? el('p', {}, res.aviso) : null,
        res.explicacao ? el('p', {}, res.explicacao) : null,
        ...casos.map(c => el('p', { className: 'jogador-legenda' }, `Com a entrada "${c.entrada}" era para sair "${c.esperado}", saiu "${c.obtido || c.erro}".`))));
      enviar.disabled = a.tipo === 'material';
      if (a.tipo === 'material') enviar.textContent = 'Já marcado como feito';
    } catch (e) {
      retorno.replaceChildren(el('p', { className: 'aviso erro' }, e.message));
      enviar.disabled = false;
    }
  });

  return layoutApp(el('div', { className: 'pagina-extras' },
    el('p', {}, el('a', { href: '#extras' }, '← Atividades extras')),
    el('article', { className: 'cartao extra-atividade' },
      el('p', { className: 'faixa-rotulo' }, NOME_TIPO[a.tipo] + (a.feita ? ' · feita' : '')),
      el('h1', {}, a.titulo),
      ...corpo.filter(Boolean),
      el('div', { className: 'licao-acoes' }, enviar),
      retorno)), { ativo: 'extras' });
}

export function paginaExtras(id) {
  return id && /^\d+$/.test(id) ? paginaAtividade(Number(id)) : paginaLista();
}
