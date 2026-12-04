/* Mostra que o site está trabalhando quando o servidor demora (correção no Docker, internet lenta no celular...).
   Vale para o site todo, sem mexer em cada página:
   - barra no topo da tela: aparece quando um pedido ou a troca de página passa de ESPERA_MS;
   - botão girando: o botão que o usuário acabou de clicar (ou o que enviou o formulário) gira enquanto o pedido
     que ele disparou (POST, PUT...) não volta. Consultas (GET) só usam a barra.
   Pedidos rápidos não mostram nada, para a tela não ficar piscando. */

const ESPERA_MS = 250;        // antes disso, nada aparece
const CLIQUE_VALE_MS = 1000;  // um pedido que sai até 1 s depois do clique é "daquele botão"

let pendentes = 0;
let temporizador = null;
let barra = null;
let ultimoBotao = null;
let ultimoClique = 0;
const giros = new WeakMap();  // botão → quantos pedidos dele ainda não voltaram

function criarBarra() {
  barra = document.createElement('div');
  barra.className = 'barra-carregando';
  barra.setAttribute('role', 'progressbar');
  barra.setAttribute('aria-label', 'Carregando');
  barra.hidden = true;
  document.body.append(barra);
}

/* Começa uma espera; devolve a função que a termina (pode ser chamada mais de uma vez sem problema). */
export function esperar() {
  if (!barra) criarBarra();
  pendentes++;
  if (pendentes === 1) {
    temporizador = setTimeout(() => { barra.hidden = false; }, ESPERA_MS);
  }
  let terminou = false;
  return () => {
    if (terminou) return;
    terminou = true;
    pendentes--;
    if (pendentes === 0) { clearTimeout(temporizador); barra.hidden = true; }
  };
}

/* O botão que disparou o pedido, se o clique foi agora há pouco. */
function botaoDoClique() {
  if (!ultimoBotao || !ultimoBotao.isConnected || performance.now() - ultimoClique > CLIQUE_VALE_MS) return null;
  return ultimoBotao;
}

/* Para pedidos que mudam algo: barra no topo e o botão clicado girando. Devolve a função que termina. */
export function esperarBotao() {
  const fimBarra = esperar();
  const botao = botaoDoClique();
  if (!botao) return fimBarra;
  giros.set(botao, (giros.get(botao) || 0) + 1);
  const ligar = setTimeout(() => { botao.classList.add('botao-carregando'); botao.setAttribute('aria-busy', 'true'); }, ESPERA_MS);
  let terminou = false;
  return () => {
    if (terminou) return;
    terminou = true;
    fimBarra();
    clearTimeout(ligar);
    const resta = (giros.get(botao) || 1) - 1;
    giros.set(botao, resta);
    if (resta === 0) { botao.classList.remove('botao-carregando'); botao.removeAttribute('aria-busy'); }
  };
}

/* Guarda qual botão foi clicado. Fase de captura: roda antes do código da página, que é quem faz o pedido. */
export function observarCliques() {
  const guardar = botao => { if (botao) { ultimoBotao = botao; ultimoClique = performance.now(); } };
  document.addEventListener('click', evento => guardar(evento.target.closest?.('button')), true);
  document.addEventListener('submit', evento => guardar(evento.submitter || evento.target.querySelector('button[type="submit"], button:not([type])')), true);
}
