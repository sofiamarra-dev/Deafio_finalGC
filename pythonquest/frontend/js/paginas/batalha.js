/* Batalha contra o treinador da sala (#batalha/<sala>).
   A batalha é o desafio final de cada sala. Vida, dano e respostas vêm do servidor; aqui só desenhamos e animamos. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { paginaAtual } from '../ciclo.js';
import { layoutApp } from '../componentes/layout.js';
import { criarCriatura } from '../componentes/criaturas.js';
import { CORES_OVO } from '../componentes/ovo.js';
import { golpear } from '../componentes/golpe.js';
import { icone } from '../componentes/icones.js';
import { soltarConfete } from '../componentes/confete.js';
import { vestirBatalha } from '../componentes/cenario.js';
import { tocar } from '../componentes/som.js';
import { animar, numeroFlutuante, poucoMovimento } from '../componentes/sentir.js';

/* ---------- A batalha ---------- */

export function barraDeVida(rotulo) {
  const frente = el('i', { className: 'vida-frente' });
  const atras = el('i', { className: 'vida-atras' });
  const numero = el('span', { className: 'vida-numero' });
  const barra = el('div', { className: 'vida', role: 'progressbar', 'aria-label': rotulo, 'aria-valuemin': 0 }, atras, frente);
  return {
    caixa: el('div', { className: 'vida-caixa' }, barra, numero),
    mudar(vida, maxima) {
      const pct = Math.max(0, Math.round(100 * vida / maxima));
      frente.style.width = pct + '%';
      atras.style.width = pct + '%'; // a de trás desce devagar: dá para ver o tamanho do golpe
      barra.dataset.nivel = pct > 50 ? 'alta' : pct > 20 ? 'media' : 'baixa';
      barra.setAttribute('aria-valuemax', maxima);
      barra.setAttribute('aria-valuenow', vida);
      numero.textContent = `${vida}/${maxima}`;
    }
  };
}

export function lutador(lado, { nome, sub, especie, forma, tipo = null, pintura = null, golpe = null, comemoracao = null }) {
  const vida = barraDeVida(`Vida de ${nome}`);
  const corpo = el('div', { className: 'lutador-corpo' }, criarCriatura(especie, { forma, rotulo: nome, virado: lado === 'eu', pintura }));
  const caixa = el('div', { className: `lutador lutador-${lado}` },
    el('div', { className: 'lutador-placa' }, el('p', { className: 'lutador-nome' }, nome), el('p', { className: 'lutador-sub' }, sub), vida.caixa),
    el('div', { className: 'lutador-palco' }, corpo, el('div', { className: 'lutador-sombra' })));
  return { caixa, corpo, vida, tipo, golpe, comemoracao };
}

/* A frase de vitória comprada na loja: um balão em cima da criatura que venceu. */
export function comemorar(quem) {
  if (!quem.comemoracao) return;
  const balao = el('div', { className: 'balao-comemora balao-na-arena', 'aria-hidden': 'true' }, quem.comemoracao);
  quem.caixa.querySelector('.lutador-palco').append(balao);
}

function telaDeAviso(titulo, texto, acoes) {
  return el('div', { className: 'tela-batalha' },
    el('header', { className: 'exercicio-topo' }, el('a', { className: 'fechar', href: '#trilha', 'aria-label': 'Voltar para a trilha' }, '✕')),
    el('main', { className: 'batalha-aviso cartao' }, el('h1', {}, titulo), el('p', {}, texto), el('div', { className: 'licao-acoes' }, acoes)));
}

async function paginaDaBatalha(moduloId) {
  const ciclo = paginaAtual();   // ao sair da tela, contagem, cronômetro e animações param (ciclo.js)
  const esperar = ms => ciclo.esperar(poucoMovimento() ? 0 : ms);
  let s;
  try { s = await api.batalha(moduloId); } catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return telaDeAviso('Arena fechada', erro.message, [el('a', { className: 'botao', href: '#trilha' }, 'Voltar para a trilha')]);
  }
  const t = s.treinador;
  if (!s.criatura || (!s.pronto && !s.ja_venceu)) {
    return telaDeAviso(t.arena, `${t.nome} espera você no fim da sala. Conclua os exercícios Fácil e Intermediário de ${s.modulo.titulo} para lutar.`,
      [el('a', { className: 'botao', href: '#trilha' }, 'Voltar para a trilha')]);
  }

  const eu = lutador('eu', { nome: s.criatura.nome, sub: `Você · ${s.criatura.tipo}`, tipo: s.criatura.tipo, especie: s.criatura.especie, forma: s.criatura.forma, pintura: CORES_OVO[s.criatura.pintura], golpe: s.criatura.golpe, comemoracao: s.criatura.comemoracao });
  const ele = lutador('ele', { nome: t.criatura, sub: `${t.nome} · ${t.tipo}`, tipo: t.tipo, especie: t.especie, forma: t.forma });
  const fala = el('p', { className: 'batalha-fala', 'aria-live': 'polite' });
  const contagem = el('div', { className: 'contagem', 'aria-live': 'assertive', hidden: true });
  const arena = el('section', { className: 'batalha-arena' }, ele.caixa, eu.caixa, fala, contagem);
  vestirBatalha(arena, s.modulo.ordem);
  const painel = el('section', { className: 'batalha-painel', 'aria-live': 'polite' });
  const tela = el('div', { className: 'tela-batalha' },
    el('header', { className: 'exercicio-topo' },
      el('a', { className: 'fechar', href: '#trilha', 'aria-label': 'Sair da batalha' }, '✕'),
      el('div', { className: 'exercicio-etiquetas' },
        el('span', { className: 'etiqueta etiqueta-final' }, 'Desafio final'),
        el('span', { className: 'etiqueta' }, t.arena))),
    el('main', { className: 'batalha-corpo' }, arena, painel));

  let ocupado = false, cronometro = null, turnoMostrado = -1;

  function mostrarVidas(b) {
    eu.vida.mudar(b.vida_aluno, b.vida_maxima_aluno);
    ele.vida.mudar(b.vida_treinador, b.vida_maxima_treinador);
  }

  function falar(texto, classe = '') {
    fala.textContent = texto;
    fala.className = `batalha-fala ${classe}`;
    animar(fala, 'fala-entra', 400);
  }

  function telaInicial() {
    eu.vida.mudar(s.criatura.vida, s.criatura.vida);
    ele.vida.mudar(t.vida, t.vida);
    falar(`${t.nome}: "${t.frase}"`);
    painel.replaceChildren(el('div', { className: 'cartao batalha-regras' },
      el('h2', {}, `${t.arena}: desafio final`),
      el('ul', {},
        el('li', {}, 'Corrida de digitação! Depois de 3, 2, 1 aparece uma linha de código desta sala.'),
        el('li', {}, `Digite a linha igualzinho antes de ${t.nome} terminar (a barra mostra o tempo dele): sua criatura ataca. Errou ou foi mais devagar: o treinador ataca.`),
        el('li', {}, `Terminou bem antes dele: golpe relâmpago (+50%), com o grito de ${s.criatura.nome}: ${s.criatura.habilidade}! Colar não vale.`),
        el('li', {}, 'Todas as criaturas batem igual: o que conta é a sua digitação.'),
        el('li', {}, s.ja_venceu ? 'Você já venceu aqui. A revanche é para treinar.' : 'Vencer conclui a sala, dá XP e abre a porta.')),
      el('div', { className: 'licao-acoes' },
        el('a', { className: 'botao secundario', href: '#trilha' }, 'Agora não'),
        el('button', { type: 'button', className: 'botao', onclick: comecar }, icone('espadas', { tamanho: 20 }), 'Começar batalha'))));
  }

  async function comecar(evento) {
    evento.currentTarget.disabled = true;
    try { s = await api.iniciarBatalha(moduloId); } catch (erro) {
      if (ciclo.ativo) painel.append(el('p', { className: 'aviso erro' }, erro.message));
      return;
    }
    if (!ciclo.ativo) return;
    animar(eu.corpo, 'entra-na-arena', 600);
    animar(ele.corpo, 'entra-na-arena', 600);
    turno();
  }

  /* Contagem 3, 2, 1, Já! antes de cada linha. A linha só vem do servidor quando a contagem acaba. */
  async function turno() {
    const b = s.batalha;
    if (!b || b.estado !== 'andamento') return;
    if (!ciclo.ativo) return;
    mostrarVidas(b);
    const id = b.turno;
    turnoMostrado = id;
    painel.replaceChildren(el('div', { className: 'cartao batalha-pergunta digitar' },
      el('p', { className: 'faixa-rotulo' }, `Turno ${b.turno}`),
      el('p', { className: 'texto-2' }, 'Prepare os dedos… a linha aparece já já.')));
    falar(`Turno ${b.turno}. Prepare-se, ${s.criatura.nome}!`);
    let falta = b.pergunta.comeca_em_ms;
    const fimDaContagem = Date.now() + falta;
    while (falta > 0 && ciclo.ativo && turnoMostrado === id) {
      const n = String(Math.ceil(falta / 1000));
      if (contagem.hidden || contagem.textContent !== n) {
        contagem.hidden = false;
        contagem.textContent = n;
        animar(contagem, 'contagem-pula', 500);
        tocar('tique');
      }
      await ciclo.esperar(Math.min(falta, 100));
      falta = fimDaContagem - Date.now();
    }
    if (!ciclo.ativo || turnoMostrado !== id) return;
    let pergunta = b.pergunta.codigo ? b.pergunta : null;
    for (let i = 0; !pergunta && i < 20; i++) {
      try { s = await api.batalha(moduloId); } catch { /* sem conexão por um instante (ou a página saiu) */ }
      if (!ciclo.ativo) return;
      if (s.batalha?.pergunta?.codigo) pergunta = s.batalha.pergunta;
      else await ciclo.esperar(150);
    }
    if (!contagem.hidden) {
      contagem.textContent = 'Já!';
      animar(contagem, 'contagem-pula', 500);
      tocar('ja');
      ciclo.depois(500, () => { contagem.hidden = true; });
    }
    if (pergunta) mostrarLinha(pergunta);
  }

  /* A linha aparece pintada letra por letra (verde = certa, vermelha = errada); a barra é o treinador digitando. */
  function mostrarLinha(p) {
    const linha = p.codigo;
    const letras = [...linha].map(c => el('span', { className: 'letra-falta' }, c));
    const campo = el('input', { type: 'text', className: 'digitar-campo', autocomplete: 'off', autocapitalize: 'off',
      spellcheck: false, 'aria-label': 'Digite a linha aqui', enterkeyhint: 'send' });
    const barra = el('i');
    const aviso = el('p', { className: 'duelo-status' });
    let enviado = false;
    const enviar = () => {
      if (enviado) return;
      enviado = true; campo.disabled = true;
      responder(campo.value, campo, () => { enviado = false; });
    };
    campo.addEventListener('paste', e => e.preventDefault());
    campo.addEventListener('drop', e => e.preventDefault());
    campo.addEventListener('keydown', e => { if (e.key === 'Enter' && campo.value.trim()) { e.preventDefault(); enviar(); } });
    campo.addEventListener('input', () => {
      const v = campo.value;
      letras.forEach((l, i) => { l.className = i >= v.length ? 'letra-falta' : v[i] === linha[i] ? 'letra-ok' : 'letra-erro'; });
      campo.classList.toggle('digitar-com-erro', [...v].some((c, i) => c !== linha[i]));
      if (v === linha) enviar(); // terminou certinho: manda na hora
    });
    painel.replaceChildren(el('div', { className: 'cartao batalha-pergunta digitar' },
      el('p', { className: 'faixa-rotulo' }, 'Digite a linha igualzinho'),
      el('pre', { className: 'digitar-alvo', 'aria-label': 'Linha para digitar: ' + linha }, el('code', {}, letras)),
      campo,
      el('div', { className: 'treinador-digitando' },
        el('span', {}, `${t.nome} digitando…`),
        el('div', { className: 'barra-treinador', title: `Termine antes de ${t.nome}` }, barra)),
      el('p', { className: 'jogador-legenda' }, 'Maiúsculas, aspas e símbolos contam. Enter envia.'),
      aviso));
    animar(painel.firstChild, 'pergunta-entra', 450);
    falar('Já! Digite rápido!');
    const resta = Math.max(0, p.tempo_treinador_ms - (p.passou_ms || 0));
    barra.style.width = `${100 * (p.passou_ms || 0) / p.tempo_treinador_ms}%`;
    barra.style.transitionDuration = resta + 'ms';
    requestAnimationFrame(() => requestAnimationFrame(() => { barra.style.width = '100%'; }));
    clearTimeout(cronometro);
    // o treinador terminou: manda o que tiver digitado (o servidor decide quem ataca)
    cronometro = ciclo.depois(resta + 250, () => { if (!enviado) enviar(); });
    campo.focus({ preventScroll: true });
  }

  function golpe(atacante, alvo, dano, { critico, recebido }) {
    return golpear({ arena, atacante, alvo, dano, critico, recebido });
  }

  async function responder(resposta, campo, liberar) {
    if (ocupado) return;
    ocupado = true;
    let r;
    try { r = await api.responderBatalha(moduloId, resposta); } catch (erro) {
      ocupado = false;
      if (!ciclo.ativo) return;
      const aviso = painel.querySelector('.duelo-status');
      if (aviso) aviso.textContent = erro.message;
      if (/colar|Rápido demais/.test(erro.message)) { campo.value = ''; campo.dispatchEvent(new Event('input')); }
      campo.disabled = false; liberar(); campo.focus();
      return;
    }
    if (!ciclo.ativo) return;   // o resultado já está gravado no servidor; a tela é que não existe mais
    clearTimeout(cronometro);
    const barra = painel.querySelector('.barra-treinador i');
    if (barra) barra.style.width = getComputedStyle(barra).width; // congela a barra onde o treinador estava
    const ev = r.evento;
    const seg = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
    if (ev.acertou) {
      const extras = [ev.critico && 'RELÂMPAGO!', ev.habilidade && `${ev.habilidade}!`].filter(Boolean);
      falar(`Você digitou em ${seg(ev.ms)}, antes de ${t.nome}! ${extras.join(' ')}`, ev.critico ? 'fala-critico' : '');
      await golpe(eu, ele, ev.dano_causado, { critico: ev.critico });
    } else {
      const motivo = !ev.digitou_certo ? (resposta.trim() ? 'A linha saiu diferente' : 'O tempo acabou')
        : `${t.nome} foi mais rápido (${seg(ev.tempo_treinador_ms)})`;
      if (ev.dano_recebido) {
        falar(`${motivo}! ${t.criatura} ataca.`, 'fala-erro');
        await golpe(ele, eu, ev.dano_recebido, { recebido: true });
      } else {
        falar(`${motivo}, mas ${s.criatura.habilidade} segurou o golpe!`, 'fala-critico');
        animar(eu.corpo, 'defendeu', 600);
        numeroFlutuante(eu.caixa.querySelector('.lutador-palco'), 'Defendeu!', 'critico texto-pequeno');
      }
    }
    painel.append(el('div', { className: `batalha-retorno ${ev.acertou ? 'retorno-certo' : 'retorno-errado'}` },
      el('p', {}, 'A linha era: ', el('code', {}, ev.linha)),
      el('p', { className: 'jogador-legenda' },
        `Você: ${ev.digitou_certo ? seg(ev.ms) : 'linha diferente'} · ${t.nome}: ${seg(ev.tempo_treinador_ms)}`)));
    s = { ...s, ...r };
    mostrarVidas(r.batalha);
    await esperar(650);
    ocupado = false;
    if (r.batalha.estado === 'vencida') return vitoria(ev);
    if (r.batalha.estado === 'perdida') return derrota(ev);
    turno();
  }

  async function vitoria(ev) {
    animar(ele.corpo, 'desmaiou', 5000);
    ele.corpo.classList.add('fora-de-combate');
    animar(eu.corpo, 'comemora', 5000);
    comemorar(eu);
    tocar('vitoria');
    falar(`${t.criatura} não aguenta mais. Você venceu ${t.nome}!`, 'fala-critico');
    soltarConfete(90);
    const v = ev.vitoria || {};
    painel.replaceChildren(el('div', { className: 'cartao batalha-fim batalha-venceu' },
      el('h2', {}, `Você venceu a ${t.arena}!`),
      v.primeira ? el('p', {}, v.modulo_concluido ? 'Desafio final concluído! A porta para a próxima sala abriu.' : 'Desafio final concluído!')
        : el('p', {}, 'Boa revanche! Treinar aqui não dá XP de novo, mas deixa você mais rápido.'),
      v.xp ? el('ul', { className: 'xp-partes' }, v.partes.map(p => el('li', { className: p.xp < 0 ? 'xp-menos' : '' }, `${p.xp > 0 ? '+' : ''}${p.xp} XP ${p.motivo.toLowerCase()}`))) : null,
      ev.bytes_ganhos ? el('p', { className: 'bytes-ganhos' }, icone('moeda', { tamanho: 20 }), `+${ev.bytes_ganhos} bytes pela primeira vitória`) : null,
      el('div', { className: 'licao-acoes' },
        el('a', { className: 'botao', href: '#trilha' }, v.modulo_concluido ? 'Ver a porta abrindo' : 'Voltar para a trilha'))));
    animar(painel.firstChild, 'pergunta-entra', 450);
  }

  function derrota(ev) {
    animar(eu.corpo, 'desmaiou', 5000);
    eu.corpo.classList.add('fora-de-combate');
    tocar('derrota');
    falar(`${s.criatura.nome} precisa descansar. ${t.nome} venceu desta vez.`, 'fala-erro');
    painel.replaceChildren(el('div', { className: 'cartao batalha-fim' },
      el('h2', {}, 'Não foi dessa vez'),
      el('p', { className: 'texto-2' }, 'Treine digitando os códigos da sala e tente de novo. Pode lutar quantas vezes quiser.'),
      el('div', { className: 'licao-acoes' },
        el('a', { className: 'botao secundario', href: '#trilha' }, 'Revisar na trilha'),
        el('button', { type: 'button', className: 'botao', onclick: e => {
          eu.corpo.classList.remove('fora-de-combate');
          comecar(e);
        } }, 'Tentar de novo'))));
  }

  // voltando para uma batalha em andamento (ou recarregando a página): retoma depois que a tela entrar na página
  if (s.batalha && s.batalha.estado === 'andamento') ciclo.depois(0, turno);
  else telaInicial();
  return tela;
}

/* A batalha contra o treinador fica na trilha (#batalha/<sala>). A aba Arena será dos duelos entre colegas. */
export function paginaBatalha(moduloId) {
  if (!moduloId) { irPara('trilha'); return el('div'); }
  return paginaDaBatalha(moduloId);
}
