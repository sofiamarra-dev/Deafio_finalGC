/* Testes de criarCriatura (js/componentes/criaturas.js), focados na opção `virado`
   que substituiu o sprite de costas: o bicho do aluno agora é o mesmo sprite de frente,
   espelhado na horizontal, inteiro e animado.

   Rodar (sem dependências, Node 18+):  node --test pythonquest/frontend/testes/ */
import { test } from 'node:test';
import assert from 'node:assert/strict';

/* --- DOM mínimo: só o que criaturas.js usa --- */
class No {
  constructor(tag) { this.tagName = tag; this.atributos = {}; this.filhos = []; this.parentNode = null; this.style = {}; }
  setAttribute(k, v) { this.atributos[k] = String(v); }
  getAttribute(k) { return k in this.atributos ? this.atributos[k] : null; }
  appendChild(n) { n.parentNode = this; this.filhos.push(n); return n; }
  get classList() {
    const no = this;
    const lista = () => (no.atributos.class || '').split(/\s+/).filter(Boolean);
    return {
      add: (...cs) => { no.atributos.class = [...new Set([...lista(), ...cs])].join(' '); },
      contains: (c) => lista().includes(c),
    };
  }
  *descendentes() { for (const f of this.filhos) { yield f; yield* f.descendentes(); } }
  querySelectorAll(sel) {
    const casa = sel.startsWith('.') ? (n) => n.classList.contains(sel.slice(1)) : (n) => n.tagName === sel;
    return [...this.descendentes()].filter(casa);
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
globalThis.document = { createElementNS: (_ns, tag) => new No(tag) };
globalThis.window = { matchMedia: () => ({ matches: false }) };

const { criarCriatura, CRIATURAS } = await import('../js/componentes/criaturas.js');

/* Pega os números de scale(sx sy) do grupo da arte. */
function escalaDaArte(svg) {
  const t = svg.querySelector('.criatura-arte').getAttribute('transform');
  const m = t.match(/scale\(([-\d.]+) ([-\d.]+)\)/);
  assert.ok(m, `transform sem scale(x y): ${t}`);
  return [Number(m[1]), Number(m[2])];
}

test('sem virado, a arte não é espelhada', () => {
  assert.deepEqual(escalaDaArte(criarCriatura('exploradora', { forma: 2 })), [1, 1]);
});

test('virado espelha só na horizontal', () => {
  assert.deepEqual(escalaDaArte(criarCriatura('exploradora', { forma: 2, virado: true })), [-1, 1]);
});

test('virado mantém o transform completo, ancorado no pé e no meio do sprite', () => {
  // exploradora-2: pé 74, x de 12 a 77 -> meio 44.5
  const t = criarCriatura('exploradora', { forma: 2, virado: true }).querySelector('.criatura-arte').getAttribute('transform');
  assert.equal(t, 'translate(48 92) scale(-1 1) translate(-44.5 -74)');
});

test('virado respeita a escala das espécies que crescem por forma', () => {
  const [escala] = CRIATURAS.independente.escalas.slice(2);
  assert.deepEqual(escalaDaArte(criarCriatura('independente', { forma: 3, virado: true })), [-escala, escala]);
  assert.deepEqual(escalaDaArte(criarCriatura('independente', { forma: 3 })), [escala, escala]);
});

test('o bicho virado é inteiro: sombra, tira parada animada e tira de ataque escondida', () => {
  for (const especie of Object.keys(CRIATURAS)) {
    const svg = criarCriatura(especie, { virado: true });
    assert.equal(svg.querySelectorAll('ellipse').length, 1, `${especie}: falta a sombra no chão`);

    const parado = svg.querySelector('.criatura-parado');
    const ataque = svg.querySelector('.criatura-ataque');
    assert.ok(parado && ataque, `${especie}: faltam as tiras de parado/ataque`);
    assert.match(parado.getAttribute('href'), new RegExp(`${especie}-\\d-parado\\.png$`));
    assert.equal(parado.querySelectorAll('animate').length, 1, `${especie}: o bicho virado deveria estar animado`);
    assert.equal(ataque.parentNode.style.display, 'none');

    // nada mais aponta para o sprite antigo de costas (arquivo inteiro de 192 px)
    const imagens = svg.querySelectorAll('image').map((i) => i.getAttribute('href'));
    assert.ok(imagens.every((h) => /-(parado|ataque)\.png$/.test(h)), `${especie}: imagem inesperada ${imagens}`);
  }
});

test('a opção antiga `costas` não tem mais efeito', () => {
  assert.deepEqual(escalaDaArte(criarCriatura('certeira', { costas: true })), [1, 1]);
});
