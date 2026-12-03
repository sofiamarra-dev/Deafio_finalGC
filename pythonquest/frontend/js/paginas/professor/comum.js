/* Pedacinhos usados por várias abas do painel do professor. */
import { el } from '../../util.js';
import { abrirModal } from '../../componentes/modal.js';

export function botaoCopiar(texto, rotulo = 'Copiar') {
  const botao = el('button', { className: 'botao secundario pequeno', type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(texto); botao.textContent = 'Copiado!'; }
    catch { botao.textContent = 'Selecione e copie'; }
    setTimeout(() => { botao.textContent = rotulo; }, 1800);
  } }, rotulo);
  return botao;
}

export function numero(valor, texto) {
  return el('div', { className: 'numero-perfil' }, el('strong', {}, String(valor)), el('span', {}, texto));
}

export function secao(titulo, ...conteudo) {
  return el('section', { className: 'cartao secao-painel' }, el('h2', {}, titulo), ...conteudo);
}

export function vazio(texto) {
  return el('p', { className: 'texto-2' }, texto);
}

/* "hoje", "ontem", "há 3 dias". */
export function quando(iso) {
  if (!iso) return 'nunca';
  const dias = Math.floor((Date.now() - new Date(iso)) / 86400000);
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
}

/* Data e hora no horário de Brasília (o servidor manda em UTC, com "Z"). */
export function dataHora(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit',
    hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
}

/* Botão que pede um segundo clique para confirmar (para ações pequenas e reversíveis). */
export function botaoConfirmar(rotulo, aoConfirmar, { classe = 'botao secundario pequeno', pergunta = 'Tocar de novo para confirmar' } = {}) {
  const botao = el('button', { type: 'button', className: classe }, rotulo);
  let pedindo = false;
  botao.addEventListener('click', async () => {
    if (!pedindo) {
      pedindo = true; botao.textContent = pergunta;
      setTimeout(() => { pedindo = false; botao.textContent = rotulo; }, 3000);
      return;
    }
    botao.disabled = true;
    try { await aoConfirmar(); } finally { botao.disabled = false; pedindo = false; botao.textContent = rotulo; }
  });
  return botao;
}

/* Janela de confirmação. Devolve true se a pessoa confirmou. */
export function confirmar({ titulo, texto, rotulo = 'Confirmar', perigo = false }) {
  return new Promise(responder => {
    let respondeu = false;
    const terminar = valor => { if (!respondeu) { respondeu = true; responder(valor); } };
    const sim = el('button', { type: 'button', className: 'botao' + (perigo ? ' perigo' : '') }, rotulo);
    const nao = el('button', { type: 'button', className: 'botao secundario' }, 'Cancelar');
    const modal = abrirModal({ titulo, conteudo: el('p', {}, texto), acoes: [nao, sim], aoFechar: () => terminar(false) });
    sim.addEventListener('click', () => { terminar(true); modal.fechar(); });
    nao.addEventListener('click', () => modal.fechar());
  });
}

/* Para um <input type="datetime-local">: o servidor manda UTC ("...Z"), o campo mostra Brasília (UTC-3, sem horário de verão). */
export function paraCampoData(iso) {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() - 3 * 3600000).toISOString().slice(0, 16);
}
