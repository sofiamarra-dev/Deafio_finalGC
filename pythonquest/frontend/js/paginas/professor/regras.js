/* Controles das regras de uma publicação (seção 10 do PAINEL-PROFESSOR.md): tentativas, bônus, atraso, redução por erro
   e dicas. Cada um tem um "?" com uma explicação curta e um exemplo em números. Serve para publicar e para mudar
   depois. Os valores de verdade (limites, contas) são do servidor: aqui só se escolhe. */
import { el } from '../../util.js';

const AJUDA = {
  bonus_pct: 'Bônus por completar: quem acerta todas as questões numa mesma tentativa ganha esta porcentagem da soma das questões. '
    + 'Exemplo: 10% numa atividade de 550 XP = 55 XP de bônus. 0% = sem bônus.',
  tentativas: 'Quantas vezes o aluno pode fazer a atividade. Em cada tentativa nova, ele refaz só as que errou. '
    + 'Exemplo: 3 = uma tentativa e mais duas chances. Vazio = sem limite.',
  tentar_na_hora: 'Se marcado, o aluno que errou pode clicar em "Verificar" de novo na mesma hora. '
    + 'Se desmarcado, é um "Verificar" por questão em cada tentativa (bom para prova).',
  limite_verificar: 'Com "tentar de novo na hora", quantos "Verificar" cada questão aceita em cada tentativa. '
    + 'Exemplo: 3. Vazio = sem limite.',
  reducao_erro_pct: 'Quanto cada "Verificar" errado tira do XP da questão. Exemplo com 10%: uma questão de 100 XP vale 150 '
    + 'se o aluno acertar de primeira, 90 na 2ª vez e 80 na 3ª. Nunca vale menos de 40%. 0% desliga.',
  dicas_tiram_xp: 'Se marcado, cada dica aberta tira 15% do XP da questão. Exemplo: acertou na 2ª vez com 1 dica = 75 em vez de 90.',
  aceita_atrasada: 'Se desmarcado, depois do prazo ninguém responde mais (o aluno passa a ver o gabarito). '
    + 'Se marcado, dá para responder depois do prazo, valendo menos.',
  conquista_id: 'Conquista dada sozinha a quem completar todas as questões. Só aparecem as conquistas ativas nesta turma '
    + '(ative na Visão da turma). Ela não dá bytes nem títulos.',
  conquista_so_no_prazo: 'Se marcado, quem completar depois do prazo ganha o XP (reduzido), mas não a conquista.',
  atraso_pct: 'Quanto vale um acerto depois do prazo. Exemplo com 40%: uma questão que valeria 90 vale 36. '
    + '0% = pode fazer atrasado, só para treinar.'
};

function campoComAjuda(rotulo, chave, controle, extra = null) {
  const ajuda = el('p', { className: 'campo-ajuda ajuda-regra', hidden: true }, AJUDA[chave]);
  const botao = el('button', { type: 'button', className: 'botao-ajuda', 'aria-label': `O que é "${rotulo}"?`,
    'aria-expanded': 'false', onclick: () => { ajuda.hidden = !ajuda.hidden; botao.setAttribute('aria-expanded', String(!ajuda.hidden)); } }, '?');
  return el('div', { className: 'campo campo-regra' },
    el('div', { className: 'rotulo-regra' }, el('span', {}, rotulo), botao), controle, extra, ajuda);
}

const numero = (valor, { min = 0, max = 100, placeholder = '' } = {}) =>
  el('input', { type: 'number', min, max, step: 1, value: valor ?? '', placeholder, inputMode: 'numeric' });
const caixa = valor => el('input', { type: 'checkbox', checked: !!valor });

/* regras: os valores atuais (ou os padrões do servidor). temPrazo(): se há prazo escolhido.
   Devolve { elemento, valores(), atualizar() }. */
export function controlesDeRegras(regras, { aoMudar = () => {}, temPrazo = () => false, travados = {}, conquistas = [] } = {}) {
  const c = {
    tentativas: numero(regras.tentativas, { min: 1, max: 50, placeholder: 'sem limite' }),
    tentar_na_hora: caixa(regras.tentar_na_hora),
    limite_verificar: numero(regras.limite_verificar, { min: 1, max: 50, placeholder: 'sem limite' }),
    bonus_pct: numero(regras.bonus_pct),
    reducao_erro_pct: numero(regras.reducao_erro_pct),
    dicas_tiram_xp: caixa(regras.dicas_tiram_xp),
    aceita_atrasada: caixa(regras.aceita_atrasada),
    atraso_pct: numero(regras.atraso_pct),
    conquista_id: el('select', {}),
    conquista_so_no_prazo: caixa(regras.conquista_so_no_prazo)
  };
  function opcoesDeConquista(lista) {
    const atual = c.conquista_id.value || (regras.conquista_id != null ? String(regras.conquista_id) : '');
    c.conquista_id.replaceChildren(el('option', { value: '' }, 'Nenhuma'),
      ...lista.map(x => el('option', { value: x.id, selected: String(x.id) === atual }, x.nome)));
  }
  opcoesDeConquista(conquistas);
  const linhaConquista = campoComAjuda('Conquista da atividade', 'conquista_id', c.conquista_id);
  const linhaSoNoPrazo = campoComAjuda('Conquista só para quem completar no prazo?', 'conquista_so_no_prazo',
    el('label', { className: 'caixinha' }, c.conquista_so_no_prazo, ' Sim'));
  if (travados.bonus_pct) { c.bonus_pct.disabled = true; c.bonus_pct.title = travados.bonus_pct; }
  const linhaLimite = campoComAjuda('Limite de "Verificar" por questão', 'limite_verificar', c.limite_verificar);
  const linhaAceita = campoComAjuda('Aceita depois do prazo?', 'aceita_atrasada', el('label', { className: 'caixinha' }, c.aceita_atrasada, ' Sim'));
  const linhaAtraso = campoComAjuda('Recompensa depois do prazo (%)', 'atraso_pct', c.atraso_pct);

  function atualizar() {
    linhaLimite.hidden = !c.tentar_na_hora.checked;
    linhaAceita.hidden = !temPrazo();          // sem prazo, os controles de atraso ficam escondidos
    linhaAtraso.hidden = !temPrazo() || !c.aceita_atrasada.checked;
    linhaSoNoPrazo.hidden = !temPrazo() || !c.conquista_id.value; // aparece se tiver prazo e conquista
  }
  const elemento = el('div', { className: 'grade-regras' },
    campoComAjuda('Número de tentativas', 'tentativas', c.tentativas),
    campoComAjuda('Tentar de novo na hora?', 'tentar_na_hora', el('label', { className: 'caixinha' }, c.tentar_na_hora, ' Sim')),
    linhaLimite,
    campoComAjuda('Bônus por completar (%)', 'bonus_pct', c.bonus_pct,
      travados.bonus_pct ? el('small', { className: 'campo-ajuda' }, travados.bonus_pct) : null),
    campoComAjuda('Redução por erro (%)', 'reducao_erro_pct', c.reducao_erro_pct),
    campoComAjuda('Dicas tiram XP?', 'dicas_tiram_xp', el('label', { className: 'caixinha' }, c.dicas_tiram_xp, ' Sim')),
    linhaAceita, linhaAtraso, linhaConquista, linhaSoNoPrazo);
  elemento.addEventListener('input', () => { atualizar(); aoMudar(); });
  elemento.addEventListener('change', () => { atualizar(); aoMudar(); });
  atualizar();

  const inteiro = campo => campo.value === '' ? null : Number(campo.value);
  function valores() {
    return {
      tentativas: inteiro(c.tentativas), tentar_na_hora: c.tentar_na_hora.checked, limite_verificar: inteiro(c.limite_verificar),
      bonus_pct: inteiro(c.bonus_pct) ?? 0, reducao_erro_pct: inteiro(c.reducao_erro_pct) ?? 0,
      dicas_tiram_xp: c.dicas_tiram_xp.checked, aceita_atrasada: c.aceita_atrasada.checked, atraso_pct: inteiro(c.atraso_pct) ?? 0,
      conquista_id: c.conquista_id.value ? Number(c.conquista_id.value) : null,
      conquista_so_no_prazo: !!c.conquista_id.value && temPrazo() && c.conquista_so_no_prazo.checked
    };
  }
  const trocarConquistas = lista => { opcoesDeConquista(lista); atualizar(); };
  return { elemento, valores, atualizar, trocarConquistas };
}

/* "Como funciona o XP desta atividade": as linhas vêm prontas do servidor. */
export function caixaDescritivo(linhas, titulo = 'Como funciona o XP desta atividade') {
  return el('div', { className: 'descritivo-xp' }, titulo ? el('strong', {}, titulo) : null, el('ul', {}, linhas.map(l => el('li', {}, l))));
}
