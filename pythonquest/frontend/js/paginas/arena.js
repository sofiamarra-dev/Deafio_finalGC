/* Arena: duelos ao vivo entre colegas da turma.
   #arena          → colegas online, convites recebidos e enviado
   #arena/<duelo>  → o duelo. A tela pergunta o estado ao servidor a cada instante; quem decide tudo é o servidor. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { layoutApp } from '../componentes/layout.js';
import { criarCriatura, animarAtaque } from '../componentes/criaturas.js';
import { icone } from '../componentes/icones.js';
import { soltarConfete } from '../componentes/confete.js';
import { tocar } from '../componentes/som.js';
import { animar, explosao, numeroFlutuante, pausaDeImpacto, poucoMovimento, tremerTela } from '../componentes/sentir.js';
import { lutador } from './batalha.js';
import { vestirBatalha } from '../componentes/cenario.js';

const esperar = ms => new Promise(ok => setTimeout(ok, poucoMovimento() ? 0 : ms));
const segundos = ms => Math.max(0, Math.ceil(ms / 1000));

/* Repete uma consulta enquanto a página estiver na tela. */
function repetir(raiz, intervaloMs, funcao) {
  let parado = false;
  async function passo() {
    if (parado || !raiz.isConnected) return;
    try { await funcao(); } catch { /* sem conexão por um instante: tenta de novo no próximo passo */ }
    if (!parado && raiz.isConnected) setTimeout(passo, intervaloMs);
  }
  setTimeout(passo, 0);
  return () => { parado = true; };
}

/* ---------- Saguão ---------- */

function formularioTurma(aoEntrar) {
  const campo = el('input', { id: 'codigo-turma', maxLength: 12, autocomplete: 'off', placeholder: 'Ex.: ABC234' });
  const aviso = el('p', { className: 'aviso erro', hidden: true });
  return el('form', { className: 'cartao arena-turma', onsubmit: async e => {
    e.preventDefault();
    aviso.hidden = true;
    try {
      sessao.definir(await api.entrarNaTurma(campo.value));
      aoEntrar();
    } catch (erro) { aviso.textContent = erro.message; aviso.hidden = false; }
  } },
  el('h2', {}, 'Entre na sua turma'),
  el('p', { className: 'texto-2' }, 'Os duelos são entre colegas da mesma turma. Peça o código ao professor.'),
  el('label', { htmlFor: 'codigo-turma' }, 'Código da turma'),
  el('div', { className: 'arena-turma-linha' }, campo, el('button', { className: 'botao', type: 'submit' }, 'Entrar')),
  aviso);
}

function cartaoColega(c, dados, agir) {
  const motivo = !c.criatura ? 'A criatura ainda não nasceu'
    : !c.online ? 'Fora da Arena' : c.ocupado ? 'Em um duelo agora' : null;
  const podeDesafiar = !motivo && dados.criatura && !dados.enviado && !dados.duelo_em_andamento;
  return el('li', { className: `colega${c.online ? ' colega-online' : ''}` },
    el('div', { className: 'colega-retrato' }, c.criatura
      ? criarCriatura(c.criatura.especie, { forma: c.criatura.forma, rotulo: c.criatura.nome, raridade: c.criatura.raridade })
      : criarCriatura('exploradora', { silhueta: true, rotulo: 'Criatura que ainda não nasceu' })),
    el('div', { className: 'colega-info' },
      el('p', { className: 'colega-nome' }, el('span', { className: 'ponto-online', 'aria-hidden': 'true' }), c.nome),
      el('p', { className: 'jogador-legenda' }, c.criatura ? `${c.criatura.nome} · ${c.criatura.tipo}` : 'Ovo ainda chocando'),
      motivo ? el('p', { className: 'jogador-legenda' }, motivo) : null),
    el('button', { type: 'button', className: 'botao pequeno', disabled: !podeDesafiar,
      'aria-label': `Desafiar ${c.nome}`, onclick: () => agir(() => api.desafiar(c.id)) },
    icone('espadas', { tamanho: 18 }), 'Desafiar'));
}

function paginaSaguao() {
  const corpo = el('div', { className: 'pagina-arena' }, el('p', { className: 'carregando' }, 'Abrindo a Arena…'));
  const erro = el('p', { className: 'aviso erro', hidden: true, role: 'alert' });
  let ultimo = '';

  async function agir(acao) {
    erro.hidden = true;
    try {
      const r = await acao();
      if (r && r.estado === 'andamento') { irPara('arena/' + r.id); return; }
      await atualizar(true);
    } catch (e) { erro.textContent = e.message; erro.hidden = false; }
  }

  async function atualizar(forcar = false) {
    const d = await api.arena();
    if (d.duelo_em_andamento) { irPara('arena/' + d.duelo_em_andamento); return; }
    const chave = JSON.stringify({ ...d, convites: d.convites.map(c => c.id), enviado: d.enviado?.id || null });
    if (!forcar && chave === ultimo) {
      // só os relógios dos convites mudam: atualiza sem redesenhar (o foco não pula)
      corpo.querySelectorAll('[data-expira]').forEach(n => { n.textContent = `${segundos(Number(n.dataset.expira) - Date.now())} s`; });
      return;
    }
    ultimo = chave;
    const agora = Date.now();
    const p = d.placar;
    corpo.replaceChildren(...[
      el('h1', {}, 'Arena'),
      el('p', { className: 'texto-2' }, 'Corrida de digitação ao vivo com os colegas da turma: depois de 3, 2, 1, aparece a mesma linha de código ',
        'para os dois. Quem digitar certinho primeiro ataca, e quanto mais rápido, mais forte o golpe. A batalha contra os treinadores fica na trilha.'),
      el('div', { className: 'arena-placar' },
        d.criatura ? el('div', { className: 'arena-eu' }, criarCriatura(d.criatura.especie, { forma: d.criatura.forma, rotulo: d.criatura.nome, raridade: d.criatura.raridade }),
          el('div', {}, el('p', { className: 'colega-nome' }, d.criatura.nome), el('p', { className: 'jogador-legenda' }, `Tipo ${d.criatura.tipo}`))) : null,
        el('p', {}, el('b', {}, `${p.vitorias}`), ' vitórias · ', el('b', {}, `${p.derrotas}`), ' derrotas · ', el('b', {}, `${p.empates}`), ' empates')),
      erro,
      !d.criatura ? el('p', { className: 'aviso' }, 'Sua criatura nasce quando você termina os exercícios Fácil e Intermediário da Sala 1. Aí você pode duelar.') : null,
      ...d.convites.map(c => el('section', { className: 'cartao convite-duelo', role: 'alert' },
        icone('espadas', { tamanho: 32 }),
        el('div', { className: 'convite-texto' }, el('p', { className: 'colega-nome' }, `${c.de} desafiou você!`),
          el('p', { className: 'jogador-legenda' }, 'O convite vence em ', el('span', { 'data-expira': agora + c.expira_em_ms }, `${segundos(c.expira_em_ms)} s`))),
        el('div', { className: 'convite-acoes' },
          el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () => agir(() => api.acaoDuelo(c.id, 'recusar')) }, 'Recusar'),
          el('button', { type: 'button', className: 'botao pequeno', onclick: () => agir(() => api.acaoDuelo(c.id, 'aceitar')) }, 'Aceitar')))),
      d.enviado ? el('section', { className: 'cartao convite-duelo convite-enviado' },
        el('div', { className: 'esperando-pontos', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
        el('div', { className: 'convite-texto' }, el('p', { className: 'colega-nome' }, `Esperando ${d.enviado.para} aceitar…`),
          el('p', { className: 'jogador-legenda' }, 'O convite vence em ', el('span', { 'data-expira': agora + d.enviado.expira_em_ms }, `${segundos(d.enviado.expira_em_ms)} s`))),
        el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () => agir(() => api.acaoDuelo(d.enviado.id, 'cancelar')) }, 'Cancelar')) : null,
      d.tem_turma
        ? (d.colegas.length
          ? [el('h2', { className: 'arena-subtitulo' }, `Sua turma · ${d.colegas.filter(c => c.online).length} na Arena agora`),
            el('ul', { className: 'lista-colegas' }, d.colegas.map(c => cartaoColega(c, d, agir))),
            el('p', { className: 'jogador-legenda' }, 'Aparece como "na Arena" quem está com esta página aberta. ',
              el('a', { href: '#perfil' }, 'Trocar de turma'))]
          : el('p', { className: 'aviso' }, 'Você é o primeiro da turma por aqui. Quando os colegas entrarem, eles aparecem nesta lista. ',
            el('a', { href: '#perfil' }, 'Trocar de turma')))
        : formularioTurma(() => atualizar(true))].flat().filter(Boolean));
  }

  const pagina = layoutApp(corpo, { ativo: 'arena' });
  repetir(corpo, 2000, () => atualizar());
  return pagina;
}

/* ---------- Duelo ---------- */

function paginaDuelo(id) {
  const tela = el('div', { className: 'tela-batalha' }, el('p', { className: 'carregando' }, 'Entrando no duelo…'));
  let eu, rival, arena, painel, fala, contagem, relogio, sair;
  let rodadaMostrada = -1, resultadoMostrado = -1, animando = false, fim = false, ultimoEstado = null;

  function falar(texto, classe = '') {
    fala.textContent = texto;
    fala.className = `batalha-fala ${classe}`;
    animar(fala, 'fala-entra', 400);
  }

  function montar(d) {
    eu = lutador('eu', { nome: d.eu.criatura.nome, sub: `${d.eu.nome} (você) · ${d.eu.criatura.tipo}`, especie: d.eu.criatura.especie, forma: d.eu.criatura.forma, raridade: d.eu.criatura.raridade });
    rival = lutador('ele', { nome: d.rival.criatura.nome, sub: `${d.rival.nome} · ${d.rival.criatura.tipo}`, especie: d.rival.criatura.especie, forma: d.rival.criatura.forma, raridade: d.rival.criatura.raridade });
    fala = el('p', { className: 'batalha-fala', 'aria-live': 'polite' });
    contagem = el('div', { className: 'contagem', 'aria-live': 'assertive', hidden: true });
    arena = el('section', { className: 'batalha-arena' }, rival.caixa, eu.caixa, fala, contagem);
    vestirBatalha(arena, 1); // duelo: o campo gramado
    painel = el('section', { className: 'batalha-painel', 'aria-live': 'polite' });
    sair = el('button', { type: 'button', className: 'botao secundario pequeno', onclick: desistir }, 'Desistir');
    tela.replaceChildren(
      el('header', { className: 'exercicio-topo' },
        el('a', { className: 'fechar', href: '#arena', 'aria-label': 'Voltar para a Arena' }, '✕'),
        el('div', { className: 'exercicio-etiquetas' },
          el('span', { className: 'etiqueta etiqueta-final' }, 'Duelo ao vivo'),
          el('span', { className: 'etiqueta rodada-etiqueta' }, '')),
        el('div', { className: 'topo-direita' }, sair)),
      el('main', { className: 'batalha-corpo' }, arena, painel));
    animar(eu.corpo, 'entra-na-arena', 600);
    animar(rival.corpo, 'entra-na-arena', 600);
  }

  async function desistir() {
    if (!confirmarDesistencia()) return;
    try { mostrar(await api.acaoDuelo(id, 'desistir')); } catch (e) { painel.prepend(el('p', { className: 'aviso erro' }, e.message)); }
  }
  let pedindo = false;
  function confirmarDesistencia() {
    // sem janela do navegador: o primeiro toque pede confirmação, o segundo desiste
    if (pedindo) return true;
    pedindo = true;
    sair.textContent = 'Tocar de novo para desistir';
    setTimeout(() => { pedindo = false; if (sair.isConnected) sair.textContent = 'Desistir'; }, 3000);
    return false;
  }

  function vidas(d) {
    eu.vida.mudar(d.eu.vida, d.eu.vida_maxima);
    rival.vida.mudar(d.rival.vida, d.rival.vida_maxima);
    tela.querySelector('.rodada-etiqueta').textContent = `Rodada ${Math.min(d.rodada + 1, d.maximo_rodadas)} de ${d.maximo_rodadas}`;
  }

  async function golpe(atacante, alvo, j, recebido) {
    animar(atacante.corpo, recebido ? 'ataca-esquerda' : 'ataca-direita', 520);
    animarAtaque(atacante.corpo.querySelector('svg'));
    await esperar(220);
    await pausaDeImpacto(arena, j.critico ? 130 : 70);
    tocar(recebido ? 'dano' : j.critico ? 'critico' : 'golpe');
    animar(alvo.corpo, 'levou-golpe', 500);
    explosao(alvo.corpo, { cores: recebido ? ['#ff7a59', '#f3f3f3'] : j.critico ? ['#f2b443', '#fde047', '#f3f3f3'] : ['#3ddc4f', '#f3f3f3'],
      quantidade: j.critico ? 26 : 16 });
    numeroFlutuante(alvo.caixa.querySelector('.lutador-palco'), `-${j.dano}`, recebido ? 'dano-recebido' : j.critico ? 'critico' : '');
    tremerTela(j.critico);
    await esperar(450);
  }

  async function animarResultado(d) {
    const r = d.ultimo_resultado;
    animando = true;
    const meu = r.eu, dele = r.rival;
    const frase = meu.correta && meu.critico ? `Relâmpago! Você digitou em ${(meu.ms / 1000).toFixed(1)} s!`
      : meu.correta && !meu.venceu ? `${d.rival.nome} terminou primeiro e atacou.`
      : meu.correta ? 'Você terminou primeiro e atacou!'
      : dele.correta ? `${d.rival.nome} digitou certo${meu.respondeu ? ' e a sua linha saiu diferente' : ' e o seu tempo acabou'}.`
      : meu.respondeu ? 'Ninguém digitou a linha certinha.' : 'O tempo acabou e ninguém digitou a linha.';
    falar(frase, meu.correta && meu.critico ? 'fala-critico' : !meu.correta && dele.correta ? 'fala-erro' : '');
    painel.replaceChildren(el('div', { className: `cartao batalha-retorno-duelo ${meu.correta ? 'retorno-certo' : 'retorno-errado'}` },
      el('p', { className: 'faixa-rotulo' }, r.titulo),
      el('p', {}, 'A linha era: ', el('code', {}, r.certa)),
      r.explicacao ? el('p', { className: 'texto-2' }, r.explicacao) : null,
      el('p', { className: 'jogador-legenda' }, tempoDe('Você', meu), ' · ', tempoDe(d.rival.nome, dele))));
    animar(painel.firstChild, 'pergunta-entra', 450);
    // quem acertou primeiro bate primeiro
    const golpes = [[meu, eu, rival, false], [dele, rival, eu, true]].filter(g => g[0].dano > 0); // só o mais rápido bate
    for (const [j, atacante, alvo, recebido] of golpes) await golpe(atacante, alvo, j, recebido);
    vidas(d);
    animando = false;
  }

  function tempoDe(quem, j) {
    if (!j.respondeu) return `${quem}: não terminou`;
    if (j.correta && !j.venceu) return `${quem}: ${(j.ms / 1000).toFixed(1)} s, chegou depois`;
    return j.correta ? `${quem}: ${(j.ms / 1000).toFixed(1)} s, golpe ×${String(j.velocidade).replace('.', ',')}`
      : `${quem}: linha diferente`;
  }

  /* Corrida de digitação: a linha aparece letra por letra pintada (verde = certa, vermelha = errada). */
  function mostrarPergunta(d) {
    rodadaMostrada = d.rodada;
    const linha = d.pergunta.codigo;
    relogio = el('i');
    const status = el('p', { className: 'duelo-status' });
    const letras = [...linha].map(c => el('span', { className: 'letra-falta' }, c));
    const alvo = el('pre', { className: 'digitar-alvo', 'aria-label': 'Linha para digitar: ' + linha }, el('code', {}, letras));
    const campo = el('input', { type: 'text', className: 'digitar-campo', autocomplete: 'off', autocapitalize: 'off',
      spellcheck: false, 'aria-label': 'Digite a linha aqui', enterkeyhint: 'send' });
    let enviado = false;
    const enviar = () => {
      if (enviado || !campo.value.trim()) return;
      enviado = true; campo.disabled = true;
      responder(d.rodada, campo.value);
    };
    campo.addEventListener('paste', e => e.preventDefault());
    campo.addEventListener('drop', e => e.preventDefault());
    campo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } });
    campo.addEventListener('input', () => {
      const v = campo.value;
      letras.forEach((s, i) => { s.className = i >= v.length ? 'letra-falta' : v[i] === linha[i] ? 'letra-ok' : 'letra-erro'; });
      campo.classList.toggle('digitar-com-erro', [...v].some((c, i) => c !== linha[i]));
      if (v === linha) enviar(); // terminou certinho: manda na hora
    });
    painel.replaceChildren(el('div', { className: 'cartao batalha-pergunta digitar' },
      el('div', { className: 'relogio-rapido relogio-duelo' }, relogio),
      el('p', { className: 'faixa-rotulo' }, 'Digite a linha igualzinho'),
      alvo, campo,
      el('p', { className: 'jogador-legenda' }, 'Quem terminar certo primeiro ataca. Maiúsculas, aspas e símbolos contam. Enter envia.'),
      status));
    animar(painel.firstChild, 'pergunta-entra', 450);
    falar(`Rodada ${d.rodada + 1}! Digite rápido!`);
    const total = d.segundos_rodada * 1000;
    relogio.style.width = `${100 * d.restante_ms / total}%`;
    relogio.style.transitionDuration = d.restante_ms + 'ms';
    requestAnimationFrame(() => requestAnimationFrame(() => { relogio.style.width = '0%'; }));
    atualizarStatus(d);
    if (!d.ja_respondi) campo.focus({ preventScroll: true });
  }

  function atualizarStatus(d) {
    const status = painel.querySelector('.duelo-status');
    if (!status) return;
    const antes = status.dataset.rival;
    status.dataset.rival = String(d.rival_respondeu);
    status.replaceChildren(
      el('span', { className: d.ja_respondi ? 'feito' : '' }, d.ja_respondi ? 'Você terminou. ' : ''),
      el('span', { className: d.rival_respondeu ? 'rival-ja' : '' },
        d.rival_respondeu ? `${d.rival.nome} já terminou!` : `${d.rival.nome} está digitando…`),
      ...(d.rival.online ? [] : [el('span', { className: 'rival-fora' }, ` (${d.rival.nome} saiu da Arena)`)]));
    if (antes === 'false' && d.rival_respondeu && !d.ja_respondi) animar(status, 'soltou', 420);
    if (d.ja_respondi) painel.querySelectorAll('.digitar-campo').forEach(c => { c.disabled = true; });
  }

  async function responder(rodada, resposta) {
    try { mostrar(await api.responderDuelo(id, rodada, resposta)); } catch (e) {
      painel.querySelector('.duelo-status')?.replaceChildren(e.message);
      const campo = painel.querySelector('.digitar-campo');
      if (campo && /colar|Rápido demais/.test(e.message)) { campo.disabled = false; campo.value = ''; campo.dispatchEvent(new Event('input')); campo.focus(); }
    }
  }

  function telaFinal(d) {
    fim = true;
    sair.hidden = true;
    const venceu = d.vencedor === 'eu', empate = d.vencedor === 'empate';
    const perdedor = venceu ? rival : empate ? null : eu;
    if (perdedor) { animar(perdedor.corpo, 'desmaiou', 5000); perdedor.corpo.classList.add('fora-de-combate'); }
    if (venceu) { animar(eu.corpo, 'comemora', 5000); soltarConfete(90); }
    tocar(venceu ? 'vitoria' : empate ? 'moeda' : 'derrota');
    const titulo = venceu ? 'Você venceu o duelo!' : empate ? 'Empate!' : `${d.rival.nome} venceu o duelo`;
    const texto = d.desistencia === 'rival' ? `${d.rival.nome} desistiu.`
      : d.desistencia === 'eu' ? 'Você desistiu deste duelo.'
      : venceu ? `${d.eu.criatura.nome} foi mais rápido e mais certeiro.`
      : empate ? 'As duas criaturas terminaram com a mesma vida.' : 'Revise os exercícios e chame para uma revanche!';
    falar(titulo, venceu ? 'fala-critico' : empate ? '' : 'fala-erro');
    painel.replaceChildren(el('div', { className: `cartao batalha-fim${venceu ? ' batalha-venceu' : ''}` },
      el('h2', {}, titulo), el('p', {}, texto),
      el('div', { className: 'licao-acoes' }, el('a', { className: 'botao', href: '#arena' }, 'Voltar para a Arena'))));
    animar(painel.firstChild, 'pergunta-entra', 450);
  }

  async function mostrar(d) {
    ultimoEstado = d;
    if (animando || fim) return;
    if (!eu) montar(d);
    if (d.ultimo_resultado && d.ultimo_resultado.rodada > resultadoMostrado) {
      const primeiraVez = resultadoMostrado === -1 && rodadaMostrada === -1;
      resultadoMostrado = d.ultimo_resultado.rodada;
      if (!primeiraVez) { await animarResultado(d); return mostrar(ultimoEstado); }
    }
    vidas(d);
    if (d.estado === 'terminado') return telaFinal(d);
    if (d.estado !== 'andamento') { irPara('arena'); return; }
    if (d.comeca_em_ms > 0) {
      contagem.hidden = false;
      const n = String(segundos(d.comeca_em_ms));
      if (contagem.textContent !== n) { contagem.textContent = n; animar(contagem, 'contagem-pula', 500); tocar('tique'); }
      if (rodadaMostrada === -1 && !d.ultimo_resultado) falar(`Duelo contra ${d.rival.nome}! Prepare-se…`);
      return;
    }
    if (!contagem.hidden) { contagem.textContent = 'Já!'; animar(contagem, 'contagem-pula', 500); tocar('ja'); setTimeout(() => { contagem.hidden = true; }, 500); }
    if (d.pergunta && d.rodada !== rodadaMostrada) mostrarPergunta(d);
    else atualizarStatus(d);
  }

  repetir(tela, 700, async () => {
    let d;
    try { d = await api.duelo(id); } catch (e) {
      if (e.status === 404 || e.status === 403) {
        tela.replaceChildren(el('main', { className: 'batalha-aviso cartao' }, el('h1', {}, 'Duelo não encontrado'),
          el('a', { className: 'botao', href: '#arena' }, 'Voltar para a Arena')));
        fim = true;
      }
      throw e;
    }
    if (!fim) await mostrar(d);
  });
  return tela;
}

export function paginaArena(duelo) {
  if (duelo && /^\d+$/.test(duelo)) return paginaDuelo(Number(duelo));
  return paginaSaguao();
}
