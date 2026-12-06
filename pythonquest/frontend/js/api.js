/* Único lugar que fala com o servidor. As páginas chamam estas funções e nunca usam fetch direto.
   Consultas (GET) ficam presas à página que as pediu: se o usuário troca de página antes da resposta chegar,
   o pedido é cancelado e a promessa falha com erro.cancelado = true (veja ciclo.js). Pedidos que mudam algo
   (POST, PUT...) não são cancelados: uma resposta que o aluno mandou não pode sumir no meio do caminho.
   Enquanto um pedido demora, aparece a barra de carregamento no topo, e o botão clicado gira (componentes/carregamento.js).
   Consultas que se repetem sozinhas (Arena, duelo, saúde) são "silenciosas": não mostram nada. */
import { paginaAtual } from './ciclo.js';
import { esperar, esperarBotao } from './componentes/carregamento.js';

export class ErroApi extends Error {
  constructor(status, mensagem, problemas = [], cancelado = false) {
    super(mensagem); this.status = status; this.problemas = problemas; this.cancelado = cancelado;
  }
}

async function pedir(caminho, opcoes = {}) {
  const consulta = (opcoes.metodo || 'GET') === 'GET';
  const terminar = opcoes.silencioso ? () => {} : consulta ? esperar() : esperarBotao();
  try { return await fazerPedido(caminho, opcoes); } finally { terminar(); }
}

async function fazerPedido(caminho, { metodo = 'GET', corpo, sinal = metodo === 'GET' ? paginaAtual().sinal : undefined } = {}) {
  let resposta;
  try {
    resposta = await fetch('/api' + caminho, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: sinal
    });
  } catch (erro) {
    if (sinal?.aborted || erro?.name === 'AbortError') throw new ErroApi(0, 'Pedido cancelado: a página mudou.', [], true);
    throw new ErroApi(0, 'Sem conexão com o servidor. Ele está ligado?');
  }
  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => ({}));
  if (sinal?.aborted) throw new ErroApi(0, 'Pedido cancelado: a página mudou.', [], true);
  if (!resposta.ok) throw new ErroApi(resposta.status, mensagemDeErro(dados, resposta.status), problemasDoErro(dados));
  return dados;
}

/* O FastAPI devolve { detail: "texto" } ou, em erro de validação, { detail: [{ msg }] }. */
function mensagemDeErro(dados, status) {
  if (typeof dados.detail === 'string') return dados.detail;
  if (Array.isArray(dados.detail) && dados.detail.length) {
    return dados.detail.map(d => String(d.msg || '').replace(/^Value error, /, '')).join(' ');
  }
  if (status >= 500) return 'Erro no servidor. Veja a mensagem no terminal onde o servidor (uvicorn) está rodando.';
  return 'Algo deu errado. Tente de novo.';
}

/* Quando o servidor manda uma lista de problemas (ex.: validador de atividade), a tela mostra um por linha. */
function problemasDoErro(dados) {
  return Array.isArray(dados.detail) ? dados.detail.map(d => String(d.msg || '').replace(/^Value error, /, '')) : [];
}

export const api = {
  saude: () => pedir('/saude', { silencioso: true }),
  eu: () => pedir('/contas/eu'),
  entrar: (email, senha) => pedir('/contas/entrar', { metodo: 'POST', corpo: { email, senha } }),
  cadastrar: dados => pedir('/contas/cadastro', { metodo: 'POST', corpo: dados }),
  sair: () => pedir('/contas/sair', { metodo: 'POST' }),
  apagarConta: senha => pedir('/contas/apagar', { metodo: 'POST', corpo: { senha } }),
  contasTeste: () => pedir('/contas/teste'),
  esqueciSenha: email => pedir('/contas/esqueci-senha', { metodo: 'POST', corpo: { email } }),
  conferirLinkSenha: codigo => pedir(`/contas/nova-senha/${encodeURIComponent(codigo)}`),
  novaSenha: (codigo, senha) => pedir('/contas/nova-senha', { metodo: 'POST', corpo: { codigo, senha } }),
  trilha: () => pedir('/trilha'),
  perfil: () => pedir('/perfil'),
  evolucao: () => pedir('/evolucao'),
  revisao: () => pedir('/revisao'),
  painelTurma: id => pedir(`/professor/turmas/${encodeURIComponent(id)}/painel`),
  perfilDe: id => pedir(`/perfil/${encodeURIComponent(id)}`),
  editarPerfil: dados => pedir('/perfil', { metodo: 'PATCH', corpo: dados }),
  ranking: escopo => pedir(`/ranking?escopo=${encodeURIComponent(escopo)}`),
  loja: () => pedir('/loja'),
  comprar: itemId => pedir('/loja/comprar', { metodo: 'POST', corpo: { item_id: itemId } }),
  usarItem: (categoria, itemId) => pedir('/loja/usar', { metodo: 'POST', corpo: { categoria, item_id: itemId } }),
  batalha: moduloId => pedir(`/batalha/${encodeURIComponent(moduloId)}`),
  iniciarBatalha: moduloId => pedir(`/batalha/${encodeURIComponent(moduloId)}/iniciar`, { metodo: 'POST' }),
  responderBatalha: (moduloId, resposta) =>
    pedir(`/batalha/${encodeURIComponent(moduloId)}/responder`, { metodo: 'POST', corpo: { resposta } }),
  entrarNaTurma: codigo => pedir('/contas/turma', { metodo: 'POST', corpo: { codigo_turma: codigo } }),
  arena: () => pedir('/arena', { silencioso: true }),
  desafiar: alunoId => pedir('/arena/desafiar', { metodo: 'POST', corpo: { aluno_id: alunoId } }),
  duelo: id => pedir(`/arena/duelos/${id}`, { silencioso: true }),
  acaoDuelo: (id, acao) => pedir(`/arena/duelos/${id}/${acao}`, { metodo: 'POST' }),
  responderDuelo: (id, rodada, resposta) => pedir(`/arena/duelos/${id}/responder`, { metodo: 'POST', corpo: { rodada, resposta } }),
  turmasDoProfessor: () => pedir('/professor/turmas'),
  biblioteca: () => pedir('/professor/atividades'),
  exemploAtividade: () => pedir('/professor/atividades/exemplo'),
  tiposDeItem: () => pedir('/professor/atividades/tipos'),
  criarAtividade: () => pedir('/professor/atividades', { metodo: 'POST' }),
  importarAtividade: dados => pedir('/professor/atividades/importar', { metodo: 'POST', corpo: dados }),
  atividade: id => pedir(`/professor/atividades/${id}`),
  salvarAtividade: (id, conteudo) => pedir(`/professor/atividades/${id}`, { metodo: 'PUT', corpo: { conteudo } }),
  marcarPronta: id => pedir(`/professor/atividades/${id}/pronta`, { metodo: 'POST' }),
  apagarAtividade: id => pedir(`/professor/atividades/${id}`, { metodo: 'DELETE' }),
  publicar: (atividadeId, dados) => pedir(`/professor/atividades/${atividadeId}/publicar`, { metodo: 'POST', corpo: dados }),
  publicacoesDaTurma: turmaId => pedir(`/professor/turmas/${turmaId}/publicacoes`),
  publicacao: id => pedir(`/professor/publicacoes/${id}`),
  mudarDatas: (id, datas) => pedir(`/professor/publicacoes/${id}/datas`, { metodo: 'PATCH', corpo: datas }),
  salvarPublicacao: (id, conteudo) => pedir(`/professor/publicacoes/${id}/conteudo`, { metodo: 'PUT', corpo: { conteudo } }),
  publicacaoParaBiblioteca: id => pedir(`/professor/publicacoes/${id}/para-biblioteca`, { metodo: 'POST' }),
  arquivarPublicacao: id => pedir(`/professor/publicacoes/${id}/arquivar`, { metodo: 'POST' }),
  cancelarPublicacao: id => pedir(`/professor/publicacoes/${id}`, { metodo: 'DELETE' }),
  previaExclusao: id => pedir(`/professor/publicacoes/${id}/exclusao`),
  excluirPublicacao: (id, confirmacao) => pedir(`/professor/publicacoes/${id}/excluir`, { metodo: 'POST', corpo: { confirmacao } }),
  extras: () => pedir('/extras'),
  extra: id => pedir(`/extras/${id}`),
  verificarExtra: (id, itemId, resposta) => pedir(`/extras/${id}/itens/${itemId}/verificar`, { metodo: 'POST', corpo: { resposta } }),
  dicaExtra: (id, itemId) => pedir(`/extras/${id}/itens/${itemId}/dica`, { metodo: 'POST' }),
  tentarDeNovo: id => pedir(`/extras/${id}/tentativas`, { metodo: 'POST' }),
  terminarTentativa: id => pedir(`/extras/${id}/terminar`, { metodo: 'POST' }),
  verGabarito: id => pedir(`/extras/${id}/gabarito`, { metodo: 'POST' }),
  respostasDaPublicacao: id => pedir(`/professor/publicacoes/${id}/respostas`),
  trancarAluno: (id, alunoId) => pedir(`/professor/publicacoes/${id}/alunos/${alunoId}/trancar`, { metodo: 'POST' }),
  destrancarAluno: (id, alunoId) => pedir(`/professor/publicacoes/${id}/alunos/${alunoId}/destrancar`, { metodo: 'POST' }),
  liberarTentativa: (id, itemIds) => pedir(`/professor/publicacoes/${id}/liberar-tentativa`, { metodo: 'POST', corpo: { item_ids: itemIds } }),
  previaPublicacao: (atividadeId, dados) => pedir(`/professor/atividades/${atividadeId}/previa`, { metodo: 'POST', corpo: dados }),
  mudarRegras: (id, regras) => pedir(`/professor/publicacoes/${id}/regras`, { metodo: 'PATCH', corpo: regras }),
  meuXpDaTurma: () => pedir('/extras-xp'),
  conquistasProfessor: (arquivadas = false) => pedir(`/professor/conquistas${arquivadas ? '?arquivadas=true' : ''}`),
  criarConquista: dados => pedir('/professor/conquistas', { metodo: 'POST', corpo: dados }),
  editarConquista: (id, dados) => pedir(`/professor/conquistas/${id}`, { metodo: 'PUT', corpo: dados }),
  excluirConquista: id => pedir(`/professor/conquistas/${id}`, { metodo: 'DELETE' }),
  restaurarConquista: id => pedir(`/professor/conquistas/${id}/restaurar`, { metodo: 'POST' }),
  conquistasDaTurma: turmaId => pedir(`/professor/turmas/${turmaId}/conquistas`),
  ativarConquista: (turmaId, id) => pedir(`/professor/turmas/${turmaId}/conquistas/${id}`, { metodo: 'POST' }),
  desativarConquista: (turmaId, id, confirmar = false) => pedir(`/professor/turmas/${turmaId}/conquistas/${id}${confirmar ? '?confirmar=true' : ''}`, { metodo: 'DELETE' }),
  darConquista: (turmaId, alunoId, id) => pedir(`/professor/turmas/${turmaId}/alunos/${alunoId}/conquistas/${id}`, { metodo: 'POST' }),
  minhasConquistasDaTurma: () => pedir('/perfil/conquistas-turma'),
  escolherConquistasDaTurma: ids => pedir('/perfil/conquistas-turma', { metodo: 'PUT', corpo: { ids } }),
  situacaoIa: () => pedir('/professor/atividades/ia'),
  criarTurma: (nome, copiarConquistasDe = null) => pedir('/professor/turmas', { metodo: 'POST', corpo: { nome, copiar_conquistas_de: copiarConquistasDe } }),
  encerrarTurma: id => pedir(`/professor/turmas/${id}/encerrar`, { metodo: 'POST' }),
  alunoDaTurma: (turmaId, alunoId) => pedir(`/professor/turmas/${turmaId}/alunos/${alunoId}`),
  tirarDaTurma: (turmaId, alunoId) => pedir(`/professor/turmas/${turmaId}/alunos/${alunoId}`, { metodo: 'DELETE' }),
  guia: moduloId => pedir(`/modulos/${encodeURIComponent(moduloId)}/guia`),
  exercicio: id => pedir(`/exercicios/${encodeURIComponent(id)}`),
  dica: (id, contexto = {}) => pedir(`/exercicios/${encodeURIComponent(id)}/dicas`, { metodo: 'POST', corpo: contexto }),
  enviar: (id, resposta, aberturaId) =>
    pedir(`/exercicios/${encodeURIComponent(id)}/envios`, { metodo: 'POST', corpo: { resposta, abertura_id: aberturaId } })
};
