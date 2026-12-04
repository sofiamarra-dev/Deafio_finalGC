/* Ciclo de vida das páginas (usado pelo roteador, pela api e pelas páginas).
   Cada página desenhada ganha um CicloDaPagina. Quando o usuário vai para outra página, o ciclo da anterior é
   encerrado: os pedidos ao servidor que ainda estavam no meio são cancelados, os temporizadores param, os eventos
   registrados saem e a página velha não consegue mais navegar. */
import { irPara } from './util.js';

export class CicloDaPagina {
  constructor() { this.controle = new AbortController(); }

  /** Sinal que é abortado quando a página sai (para fetch e addEventListener). */
  get sinal() { return this.controle.signal; }

  /** A página ainda é a que está na tela? */
  get ativo() { return !this.controle.signal.aborted; }

  /** Roda fn quando a página sair (ou já, se ela já saiu). */
  aoSair(fn) {
    if (!this.ativo) { fn(); return; }
    this.sinal.addEventListener('abort', () => fn(), { once: true });
  }

  /** setTimeout que é cancelado quando a página sai. */
  depois(ms, fn) {
    const id = setTimeout(() => { if (this.ativo) fn(); }, ms);
    this.aoSair(() => clearTimeout(id));
    return id;
  }

  /** Espera ms. Se a página sair no meio, a promessa nunca termina: o código depois do await simplesmente não roda. */
  esperar(ms) {
    return new Promise(ok => this.depois(ms, ok));
  }

  /** addEventListener que sai sozinho quando a página sai. */
  ouvir(alvo, evento, fn, opcoes = {}) {
    alvo.addEventListener(evento, fn, { ...opcoes, signal: this.sinal });
  }

  /** Repete uma tarefa assíncrona a cada intervaloMs (contando depois que ela termina), enquanto a página estiver
      na tela. Devolve uma função que para a repetição antes da hora. */
  repetir(intervaloMs, tarefa) {
    let parado = false;
    const passo = async () => {
      if (parado || !this.ativo) return;
      try { await tarefa(); } catch (erro) {
        if (!erro?.cancelado) console.warn(erro); // sem conexão por um instante: tenta de novo no próximo passo
      }
      if (!parado) this.depois(intervaloMs, passo);
    };
    this.depois(0, passo);
    return () => { parado = true; };
  }

  /** Navega só se esta página ainda for a atual (pedidos que voltam atrasados não mudam a tela de ninguém). */
  irPara(rota) {
    if (this.ativo) irPara(rota);
  }

  encerrar() { this.controle.abort(); }
}

let cicloAtual = new CicloDaPagina();

/** O ciclo da página que está sendo desenhada agora. As páginas pegam o seu logo no começo (antes de qualquer await). */
export function paginaAtual() {
  return cicloAtual;
}

/** Encerra o ciclo da página que estava na tela e passa a usar o novo (só o roteador chama). */
export function trocarCiclo(novo) {
  cicloAtual.encerrar();
  cicloAtual = novo;
  return novo;
}
