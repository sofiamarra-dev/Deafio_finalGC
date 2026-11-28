/* Arena: a lista de treinadores (#batalha) e a batalha em si (#batalha/<sala>).
   A batalha é o desafio final de cada sala. Vida, dano e respostas vêm do servidor; aqui só desenhamos e animamos. */
import { el, irPara, textoRico } from '../util.js';
import { api } from '../api.js';
import { layoutApp } from '../componentes/layout.js';
import { criarCriatura } from '../componentes/criaturas.js';
import { icone } from '../componentes/icones.js';
import { soltarConfete } from '../componentes/confete.js';
import { animar, explosao, numeroFlutuante, pausaDeImpacto, poucoMovimento, tremerTela } from '../componentes/sentir.js';

const esperar = ms => new Promise(ok => setTimeout(ok, poucoMovimento() ? 0 : ms));

/* ---------- Aba Arena: um cartão por sala ---------- */

function cartaoArena(sala, bytesPorVitoria) {
  const t = sala.treinador;
  const situacao = !sala.aberta ? 'Trancada: conclua a sala anterior.'
    : sala.ja_venceu ? 'Treinador vencido! Lute de novo para treinar.'
    : sala.pronto ? `Pronto para lutar. A primeira vitória conclui a sala e dá ${bytesPorVitoria} bytes.`
    : 'Conclua os exercícios Fácil e Intermediário desta sala para lutar.';
  return el('li', { className: `cartao treinador-sala${sala.ja_venceu ? ' treinador-vencido' : ''}${!sala.aberta ? ' treinador-trancado' : ''}` },
    el('div', { className: 'treinador-retrato' }, t
      ? criarCriatura(t.especie, { forma: t.forma, rotulo: t.criatura })
      : criarCriatura('exploradora', { silhueta: true, rotulo: 'Treinador desconhecido' })),
    el('div', { className: 'treinador-info' },
      el('p', { className: 'faixa-rotulo' }, `Sala ${sala.modulo.ordem} · ${sala.modulo.titulo}`),
      el('h2', {}, t ? t.arena : '???'),
      t ? el('p', { className: 'treinador-nome' }, `${t.nome} e ${t.criatura} (${t.tipo})`) : null,
      el('p', { className: 'jogador-legenda' }, situacao),
      sala.ja_venceu ? el('span', { className: 'selo-item selo-uso' }, 'Vencido') : null),
    sala.aberta && (sala.pronto || sala.ja_venceu)
      ? el('a', { className: `botao ${sala.ja_venceu ? 'secundario' : ''}`, href: '#batalha/' + encodeURIComponent(sala.modulo.id) },
          icone('espadas', { tamanho: 20 }), sala.ja_venceu ? 'Revanche' : 'Batalhar')
      : null);
}

async function paginaArena() {
  let dados;
  try { dados = await api.arena(); } catch (erro) {
    if (erro.status === 401) { irPara('entrar'); return el('div'); }
    return layoutApp(el('p', { className: 'aviso erro' }, erro.message), { ativo: 'batalha' });
  }
  return layoutApp(el('div', { className: 'pagina-arena' },
    el('h1', {}, 'Arena'),
    el('p', { className: 'texto-2' }, 'Cada sala é uma arena, e o desafio final é vencer o treinador dela. ',
      'Acertar faz sua criatura atacar; errar deixa o treinador atacar. Responder rápido dá golpe crítico.'),
    el('p', { className: 'jogador-legenda' }, `Vitórias: ${dados.vitorias}`),
    el('ul', { className: 'lista-arenas' }, dados.salas.map(s => cartaoArena(s, dados.bytes_por_vitoria)))), { ativo: 'batalha' });
}

/* ---------- A batalha ---------- */

function barraDeVida(rotulo) {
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

function lutador(lado, { nome, sub, especie, forma }) {
  const vida = barraDeVida(`Vida de ${nome}`);
  const corpo = el('div', { className: 'lutador-corpo' }, criarCriatura(especie, { forma, rotulo: nome }));
  const caixa = el('div', { className: `lutador lutador-${lado}` },
    el('div', { className: 'lutador-placa' }, el('p', { className: 'lutador-nome' }, nome), el('p', { className: 'lutador-sub' }, sub), vida.caixa),
    el('div', { className: 'lutador-palco' }, corpo, el('div', { className: 'lutador-sombra' })));
  return { caixa, corpo, vida };
}

function telaDeAviso(titulo, texto, acoes) {
  return el('div', { className: 'tela-batalha' },
    el('header', { className: 'exercicio-topo' }, el('a', { className: 'fechar', href: '#trilha', 'aria-label': 'Voltar para a trilha' }, '✕')),
    el('main', { className: 'batalha-aviso cartao' }, el('h1', {}, titulo), el('p', {}, texto), el('div', { className: 'licao-acoes' }, acoes)));
}

async function paginaDaBatalha(moduloId) {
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

  const eu = lutador('eu', { nome: s.criatura.nome, sub: `Você · ${s.criatura.tipo}`, especie: s.criatura.especie, forma: s.criatura.forma });
  const ele = lutador('ele', { nome: t.criatura, sub: `${t.nome} · ${t.tipo}`, especie: t.especie, forma: t.forma });
  const fala = el('p', { className: 'batalha-fala', 'aria-live': 'polite' });
  const arena = el('section', { className: 'batalha-arena', style: `--sala:${(s.modulo.ordem - 1) % 6}` }, ele.caixa, eu.caixa, fala);
  const painel = el('section', { className: 'batalha-painel', 'aria-live': 'polite' });
  const tela = el('div', { className: 'tela-batalha' },
    el('header', { className: 'exercicio-topo' },
      el('a', { className: 'fechar', href: '#trilha', 'aria-label': 'Sair da batalha' }, '✕'),
      el('div', { className: 'exercicio-etiquetas' },
        el('span', { className: 'etiqueta etiqueta-final' }, 'Desafio final'),
        el('span', { className: 'etiqueta' }, t.arena))),
    el('main', { className: 'batalha-corpo' }, arena, painel));

  let ocupado = false, cronometro = null;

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
        el('li', {}, 'Cada turno é uma pergunta desta sala. Acertou: sua criatura ataca. Errou: o treinador ataca.'),
        el('li', {}, `Respondeu em até ${s.rapido_segundos || 12} segundos: golpe crítico (+50%).`),
        el('li', {}, `Seu tipo é ${s.criatura.tipo}; o de ${t.criatura} é ${t.tipo}. Quem tem vantagem de tipo bate 25% mais forte.`),
        el('li', {}, `Habilidade de ${s.criatura.nome}: ${s.criatura.efeito}`),
        el('li', {}, s.ja_venceu ? 'Você já venceu aqui. A revanche é para treinar.' : 'Vencer conclui a sala, dá XP e abre a porta.')),
      el('div', { className: 'licao-acoes' },
        el('a', { className: 'botao secundario', href: '#trilha' }, 'Agora não'),
        el('button', { type: 'button', className: 'botao', onclick: comecar }, icone('espadas', { tamanho: 20 }), 'Começar batalha'))));
  }

  async function comecar(evento) {
    evento.currentTarget.disabled = true;
    try { s = await api.iniciarBatalha(moduloId); } catch (erro) {
      painel.append(el('p', { className: 'aviso erro' }, erro.message));
      return;
    }
    animar(eu.corpo, 'entra-na-arena', 600);
    animar(ele.corpo, 'entra-na-arena', 600);
    turno();
  }

  function turno() {
    const b = s.batalha;
    mostrarVidas(b);
    const p = b.pergunta;
    falar(`Turno ${b.turno}. Vai, ${s.criatura.nome}!`);
    const limite = (b.rapido_segundos || 12) * 1000;
    const relogio = el('i');
    const opcoes = el('div', { className: 'opcoes-batalha' }, p.opcoes.map((o, i) =>
      el('button', { type: 'button', className: 'opcao-batalha', onclick: e => responder(o.id, e.currentTarget) },
        el('span', { className: 'alternativa-tecla' }, String(i + 1)),
        p.tipo === 'completar' ? el('code', {}, o.texto) : el('span', {}, o.texto))));
    painel.replaceChildren(el('div', { className: 'cartao batalha-pergunta' },
      el('div', { className: 'relogio-rapido', title: 'Responda antes da barra acabar para um golpe crítico' }, relogio),
      el('p', { className: 'faixa-rotulo' }, p.titulo),
      textoRico(p.enunciado),
      p.codigo ? el('pre', { className: 'codigo-bloco' }, el('code', {}, p.codigo.replace(/\n$/, ''))) : null,
      opcoes));
    animar(painel.firstChild, 'pergunta-entra', 450);
    relogio.style.transitionDuration = limite + 'ms';
    requestAnimationFrame(() => requestAnimationFrame(() => { relogio.style.width = '0%'; }));
    clearTimeout(cronometro);
    cronometro = setTimeout(() => relogio.parentElement?.classList.add('acabou'), limite);
    opcoes.querySelector('button')?.focus({ preventScroll: true });
  }

  async function golpe(atacante, alvo, dano, { critico, recebido }) {
    animar(atacante.corpo, recebido ? 'ataca-esquerda' : 'ataca-direita', 520);
    await esperar(220);
    await pausaDeImpacto(arena, critico ? 130 : 70);
    animar(alvo.corpo, 'levou-golpe', 500);
    explosao(alvo.corpo, { cores: recebido ? ['#ff7a59', '#f3f3f3'] : critico ? ['#f2b443', '#fde047', '#f3f3f3'] : ['#3ddc4f', '#f3f3f3'],
      quantidade: critico ? 26 : 16 });
    numeroFlutuante(alvo.caixa.querySelector('.lutador-palco'), `-${dano}`, recebido ? 'dano-recebido' : critico ? 'critico' : '');
    tremerTela(critico || recebido);
  }

  async function responder(resposta, botao) {
    if (ocupado) return;
    ocupado = true;
    clearTimeout(cronometro);
    painel.querySelectorAll('.opcao-batalha').forEach(b => { b.disabled = true; });
    let r;
    try { r = await api.responderBatalha(moduloId, resposta); } catch (erro) {
      ocupado = false;
      painel.querySelectorAll('.opcao-batalha').forEach(b => { b.disabled = false; });
      painel.append(el('p', { className: 'aviso erro' }, erro.message));
      return;
    }
    const ev = r.evento;
    botao.classList.add(ev.acertou ? 'opcao-certa' : 'opcao-errada');
    if (ev.acertou) {
      const extras = [ev.critico && 'CRÍTICO!', ev.vantagem && 'Vantagem de tipo!', ev.habilidade && ev.habilidade].filter(Boolean);
      falar(`${s.criatura.nome} acertou! ${extras.join(' ')}`, ev.critico ? 'fala-critico' : '');
      await golpe(eu, ele, ev.dano_causado, { critico: ev.critico });
    } else if (ev.dano_recebido) {
      falar(`Errou! ${t.criatura} contra-ataca.`, 'fala-erro');
      await golpe(ele, eu, ev.dano_recebido, { recebido: true });
    } else {
      falar(`Errou, mas ${s.criatura.habilidade} segurou o golpe!`, 'fala-critico');
      animar(eu.corpo, 'defendeu', 600);
      numeroFlutuante(eu.caixa.querySelector('.lutador-palco'), 'Defendeu!', 'critico texto-pequeno');
    }
    s = { ...s, ...r };
    mostrarVidas(r.batalha);
    await esperar(650);
    ocupado = false;
    if (r.batalha.estado === 'vencida') return vitoria(ev);
    if (r.batalha.estado === 'perdida') return derrota(ev);
    if (ev.acertou && !ev.explicacao) return turno();
    painel.append(el('div', { className: `batalha-retorno ${ev.acertou ? 'retorno-certo' : 'retorno-errado'}` },
      ev.explicacao ? el('p', {}, ev.explicacao) : null,
      el('button', { type: 'button', className: `botao ${ev.acertou ? '' : 'perigo'}`, onclick: turno }, 'Próximo turno')));
    painel.querySelector('.batalha-retorno .botao').focus({ preventScroll: true });
  }

  async function vitoria(ev) {
    animar(ele.corpo, 'desmaiou', 5000);
    ele.corpo.classList.add('fora-de-combate');
    animar(eu.corpo, 'comemora', 5000);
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
    falar(`${s.criatura.nome} precisa descansar. ${t.nome} venceu desta vez.`, 'fala-erro');
    painel.replaceChildren(el('div', { className: 'cartao batalha-fim' },
      el('h2', {}, 'Não foi dessa vez'),
      ev.explicacao ? el('p', {}, ev.explicacao) : null,
      el('p', { className: 'texto-2' }, 'Revise os exercícios da sala (as dicas e os conceitos ajudam) e tente de novo. Pode lutar quantas vezes quiser.'),
      el('div', { className: 'licao-acoes' },
        el('a', { className: 'botao secundario', href: '#trilha' }, 'Revisar na trilha'),
        el('button', { type: 'button', className: 'botao', onclick: e => {
          eu.corpo.classList.remove('fora-de-combate');
          comecar(e);
        } }, 'Tentar de novo'))));
  }

  if (s.batalha && s.batalha.estado === 'andamento') turno();
  else telaInicial();
  document.addEventListener('keydown', function teclas(e) {
    if (!tela.isConnected) { document.removeEventListener('keydown', teclas); return; }
    const n = Number(e.key);
    const botoes = painel.querySelectorAll('.opcao-batalha:not(:disabled)');
    if (n >= 1 && n <= botoes.length) botoes[n - 1].click();
  });
  return tela;
}

export function paginaBatalha(moduloId) {
  return moduloId ? paginaDaBatalha(moduloId) : paginaArena();
}
