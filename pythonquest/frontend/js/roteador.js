/* Rotas por #hash. Cada rota desenha a página inteira dentro de #conteudo.
   "acesso" só decide para onde mandar na interface; quem protege os dados é o servidor.

   Ciclo de vida (ciclo.js): cada página desenhada ganha um CicloDaPagina. Quando o usuário vai para outra página,
   o ciclo da anterior é encerrado: os pedidos ao servidor que ainda estavam no meio são cancelados,
   os temporizadores param, os eventos registrados saem e a página velha não consegue mais navegar.
   Sem isso, uma consulta da Arena que voltava depois da troca de página puxava o aluno de volta para o duelo. */
import { sessao } from './estado.js';
import { CicloDaPagina, trocarCiclo } from './ciclo.js';
import { esperar } from './componentes/carregamento.js';

const rotas = new Map();
let rotaPadrao = null;

export function registrarRota(nome, desenhar, { padrao = false, acesso = 'todos' } = {}) {
  rotas.set(nome, { desenhar, acesso });
  if (padrao) rotaPadrao = nome;
}

function rotaAtual() {
  const [nome, ...parametros] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return { nome: rotas.has(nome) ? nome : rotaPadrao, parametros };
}

function destinoInicial(usuario) {
  if (!usuario) return 'inicio';
  return usuario.papel === 'professor' ? 'professor' : 'trilha';
}

/* Quando uma página falha ao abrir, a tela diz o que houve (antes ficava em branco, com o erro só no console). */
function telaDeErro(erro) {
  const caixa = document.createElement('main');
  caixa.className = 'cartao aviso-pagina';
  const titulo = document.createElement('h1');
  titulo.textContent = 'Não deu para abrir esta página';
  const texto = document.createElement('p');
  texto.textContent = erro?.message || 'Algo deu errado.';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'botao';
  botao.textContent = 'Tentar de novo';
  botao.addEventListener('click', () => desenhar());
  caixa.append(titulo, texto, botao);
  return caixa;
}

async function desenhar() {
  const ciclo = trocarCiclo(new CicloDaPagina());  // a página anterior para tudo o que estava fazendo
  const principal = document.getElementById('conteudo');
  const { nome, parametros } = rotaAtual();
  const { desenhar: pagina, acesso } = rotas.get(nome);
  const usuario = sessao.usuario;

  if (acesso === 'visitante' && usuario) { location.replace('#' + destinoInicial(usuario)); return; }
  if ((acesso === 'aluno' || acesso === 'professor') && !usuario) { location.replace('#entrar'); return; }
  if ((acesso === 'aluno' || acesso === 'professor') && usuario.papel !== acesso) {
    location.replace('#' + destinoInicial(usuario)); return;
  }

  let conteudo;
  const terminar = esperar();  // a página velha fica na tela até a nova chegar: a barra no topo mostra que está vindo
  try {
    conteudo = await pagina(...parametros);
  } catch (erro) {
    if (!ciclo.ativo || erro?.cancelado) return;   // o usuário já foi para outra página
    console.error(erro);
    conteudo = telaDeErro(erro);
  } finally {
    terminar();
  }
  if (!ciclo.ativo) return; // o usuário já foi para outra página
  document.getElementById('camada-modal').replaceChildren();
  conteudo.classList?.add('pagina-entra');  // transição curta entre telas (desligada com "reduzir movimento")
  principal.replaceChildren(conteudo);
  window.scrollTo(0, 0);
  principal.focus({ preventScroll: true });
}

export function iniciarRoteador() {
  window.addEventListener('hashchange', desenhar);
  return desenhar();
}
