/* Sons 8-bit feitos na hora com Web Audio (ondas quadradas e ruído), sem arquivos de áudio.
   O aluno liga e desliga no menu; a escolha fica guardada neste navegador. */
const CHAVE = 'pq-som';
let contexto = null;
let ruidoBuffer = null;

export function somLigado() {
  try { return localStorage.getItem(CHAVE) !== 'desligado'; } catch { return true; }
}

export function alternarSom() {
  const ligar = !somLigado();
  try { localStorage.setItem(CHAVE, ligar ? 'ligado' : 'desligado'); } catch { /* sem armazenamento: só nesta visita */ }
  if (ligar) tocar('clique');
  return ligar;
}

function audio() {
  if (!contexto) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    contexto = new Ctx();
  }
  if (contexto.state === 'suspended') contexto.resume();
  return contexto;
}

/* Uma nota: frequência que pode deslizar até "ate", com volume que cai até sumir. */
function nota(ctx, { freq, ate = freq, inicio = 0, dur = 0.1, onda = 'square', vol = 0.08 }) {
  const t = ctx.currentTime + inicio;
  const osc = ctx.createOscillator();
  const ganho = ctx.createGain();
  osc.type = onda;
  osc.frequency.setValueAtTime(freq, t);
  if (ate !== freq) osc.frequency.exponentialRampToValueAtTime(ate, t + dur);
  ganho.gain.setValueAtTime(vol, t);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(ganho).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/* Chiado curto, para golpes e explosões. */
function ruido(ctx, { inicio = 0, dur = 0.15, vol = 0.12, corte = 1800 }) {
  if (!ruidoBuffer) {
    ruidoBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const dados = ruidoBuffer.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + inicio;
  const fonte = ctx.createBufferSource();
  const filtro = ctx.createBiquadFilter();
  const ganho = ctx.createGain();
  fonte.buffer = ruidoBuffer;
  filtro.type = 'lowpass';
  filtro.frequency.setValueAtTime(corte, t);
  ganho.gain.setValueAtTime(vol, t);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  fonte.connect(filtro).connect(ganho).connect(ctx.destination);
  fonte.start(t);
  fonte.stop(t + dur + 0.02);
}

const arpejo = (ctx, notas, passo, dur = passo * 1.4, vol) =>
  notas.forEach((freq, i) => nota(ctx, { freq, inicio: i * passo, dur, vol }));

const SONS = {
  clique: ctx => nota(ctx, { freq: 660, ate: 520, dur: 0.04, vol: 0.035 }),
  acerto: ctx => arpejo(ctx, [523, 659, 784, 1047], 0.07),
  nivel: ctx => { arpejo(ctx, [523, 659, 784, 1047, 784, 1047, 1319], 0.08); nota(ctx, { freq: 1568, inicio: 0.56, dur: 0.35, vol: 0.06 }); },
  erro: ctx => { nota(ctx, { freq: 220, ate: 150, dur: 0.16, onda: 'sawtooth', vol: 0.06 }); nota(ctx, { freq: 165, ate: 110, inicio: 0.14, dur: 0.22, onda: 'sawtooth', vol: 0.06 }); },
  bloqueado: ctx => { nota(ctx, { freq: 140, dur: 0.06, vol: 0.06 }); nota(ctx, { freq: 120, inicio: 0.08, dur: 0.08, vol: 0.06 }); },
  golpe: ctx => { ruido(ctx, { dur: 0.12, corte: 2400 }); nota(ctx, { freq: 320, ate: 90, dur: 0.12, vol: 0.07 }); },
  critico: ctx => { ruido(ctx, { dur: 0.2, vol: 0.16, corte: 3600 }); nota(ctx, { freq: 880, ate: 110, dur: 0.22, vol: 0.08 }); nota(ctx, { freq: 1320, inicio: 0.05, dur: 0.08, vol: 0.04 }); },
  dano: ctx => { ruido(ctx, { dur: 0.16, corte: 900 }); nota(ctx, { freq: 200, ate: 60, dur: 0.2, onda: 'sawtooth', vol: 0.06 }); },
  porta: ctx => { ruido(ctx, { dur: 0.5, vol: 0.08, corte: 500 }); arpejo(ctx, [392, 523, 659, 784], 0.1, 0.18, 0.06); },
  vitoria: ctx => { arpejo(ctx, [523, 523, 523, 659], 0.1, 0.09); arpejo(ctx, [784, 659, 784, 1047], 0.12, 0.2); },
  derrota: ctx => arpejo(ctx, [392, 349, 311, 262], 0.16, 0.24, 0.06),
  moeda: ctx => { nota(ctx, { freq: 988, dur: 0.07, vol: 0.06 }); nota(ctx, { freq: 1319, inicio: 0.07, dur: 0.25, vol: 0.06 }); },
  tique: ctx => nota(ctx, { freq: 880, dur: 0.06, vol: 0.05 }),
  ja: ctx => nota(ctx, { freq: 1320, dur: 0.22, vol: 0.06 }),
  elixir: ctx => { [0, 0.16, 0.32].forEach(t => nota(ctx, { freq: 260, ate: 480, inicio: t, dur: 0.1, onda: 'triangle', vol: 0.07 })); arpejo(ctx, [784, 988, 1175, 1568], 0.06, 0.5, 0.04); },
  casca: ctx => { ruido(ctx, { dur: 0.05, vol: 0.1, corte: 1800 }); nota(ctx, { freq: 300, ate: 210, dur: 0.06, vol: 0.04 }); },
  ovo: ctx => { ruido(ctx, { dur: 0.08, corte: 3000 }); arpejo(ctx, [659, 784, 988, 1319, 1568], 0.09, 0.2); }
};

/* Toca um efeito pelo nome. Nunca quebra a página: sem áudio, só fica em silêncio. */
export function tocar(nome) {
  if (!somLigado() || !SONS[nome]) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // o navegador só deixa tocar depois do primeiro clique
  try {
    const ctx = audio();
    if (ctx) SONS[nome](ctx);
  } catch { /* navegador sem Web Audio */ }
}
