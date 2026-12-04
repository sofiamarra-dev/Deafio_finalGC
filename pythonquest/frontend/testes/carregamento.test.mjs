/* Testes de js/componentes/carregamento.js: barra no topo e botão girando enquanto o servidor responde.
   Rodar (sem dependências, Node 18+):  node --test pythonquest/frontend/testes/carregamento.test.mjs */
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

/* --- DOM mínimo: só o que carregamento.js usa --- */
class No {
  constructor(tag) { this.tagName = tag; this.atributos = {}; this.hidden = false; this.isConnected = true; this.classes = new Set(); }
  setAttribute(k, v) { this.atributos[k] = String(v); }
  removeAttribute(k) { delete this.atributos[k]; }
  get classList() {
    const c = this.classes;
    return { add: n => c.add(n), remove: n => c.delete(n), contains: n => c.has(n) };
  }
  set className(v) { this.classes = new Set(v.split(' ')); }
  closest() { return this; }
}
const ouvintes = {};
globalThis.document = {
  body: { append() {} },
  createElement: tag => new No(tag),
  addEventListener: (tipo, f) => { ouvintes[tipo] = f; }
};
mock.timers.enable({ apis: ['setTimeout', 'Date'] });
globalThis.performance = { now: () => Date.now() };

const { esperar, esperarBotao, observarCliques } = await import('../js/componentes/carregamento.js');
observarCliques();

let barraCriada;  // a barra só é criada na primeira espera: guardamos o elemento quando ele nasce
const criar = document.createElement;
document.createElement = tag => (barraCriada = criar(tag));

test('pedido rápido não mostra nada (sem piscar)', () => {
  const fim = esperar();
  mock.timers.tick(100);
  fim();
  mock.timers.tick(1000);
  assert.equal(barraCriada.hidden, true);
});

test('pedido demorado mostra a barra e esconde quando volta', () => {
  const fim = esperar();
  mock.timers.tick(300);
  assert.equal(barraCriada.hidden, false);
  fim();
  assert.equal(barraCriada.hidden, true);
});

test('a barra só some quando o último pedido volta; terminar duas vezes não estraga a conta', () => {
  const a = esperar(), b = esperar();
  mock.timers.tick(300);
  a(); a();
  assert.equal(barraCriada.hidden, false);
  b();
  assert.equal(barraCriada.hidden, true);
});

test('o botão clicado gira enquanto o pedido dele não volta', () => {
  const botao = new No('button');
  ouvintes.click({ target: botao });
  const fim = esperarBotao();
  mock.timers.tick(300);
  assert.ok(botao.classList.contains('botao-carregando'));
  assert.equal(botao.atributos['aria-busy'], 'true');
  fim();
  assert.ok(!botao.classList.contains('botao-carregando'));
  assert.equal(botao.atributos['aria-busy'], undefined);
});

test('pedido que sai muito depois do clique não faz o botão girar', () => {
  const botao = new No('button');
  ouvintes.click({ target: botao });
  mock.timers.tick(2000);
  const fim = esperarBotao();
  mock.timers.tick(300);
  assert.ok(!botao.classList.contains('botao-carregando'));
  fim();
});

test('o formulário enviado com Enter faz girar o botão de enviar', () => {
  const botao = new No('button');
  ouvintes.submit({ submitter: botao, target: {} });
  const fim = esperarBotao();
  mock.timers.tick(300);
  assert.ok(botao.classList.contains('botao-carregando'));
  fim();
});
