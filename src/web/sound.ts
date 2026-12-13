let ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function gain(ac: AudioContext, value: number): GainNode {
  const g = ac.createGain();
  g.gain.value = value;
  g.connect(ac.destination);
  return g;
}

export function playWalk() {
  const ac = getCtx();
  const g = gain(ac, 0.18);
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(520, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(320, ac.currentTime + 0.12);
  g.gain.setValueAtTime(0.18, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
  osc.connect(g);
  osc.start();
  osc.stop(ac.currentTime + 0.13);
}

export function playAttack() {
  const ac = getCtx();
  const g1 = gain(ac, 0.5);
  const osc = ac.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(180, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(60, ac.currentTime + 0.15);
  g1.gain.setValueAtTime(0.5, ac.currentTime);
  g1.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15);
  osc.connect(g1);
  osc.start();
  osc.stop(ac.currentTime + 0.16);

  const bufLen = ac.sampleRate * 0.06;
  const buf = ac.createBuffer(1, bufLen, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  const g2 = gain(ac, 0.25);
  g2.gain.setValueAtTime(0.25, ac.currentTime);
  g2.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.06);
  noise.connect(g2);
  noise.start();
}

export function playSelect() {
  const ac = getCtx();
  const g = gain(ac, 0.1);
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(900, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(1100, ac.currentTime + 0.05);
  g.gain.setValueAtTime(0.1, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.06);
  osc.connect(g);
  osc.start();
  osc.stop(ac.currentTime + 0.07);
}

export function playSupport() {
  const ac = getCtx();
  const g = gain(ac, 0.15);
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(440, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(660, ac.currentTime + 0.1);
  g.gain.setValueAtTime(0.15, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
  osc.connect(g);
  osc.start();
  osc.stop(ac.currentTime + 0.13);
}

export function playHexType() {
  const ac = getCtx();
  const g = gain(ac, 0.3);
  const osc = ac.createOscillator();
  osc.type = "square";
  osc.frequency.setValueAtTime(120, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(50, ac.currentTime + 0.2);
  g.gain.setValueAtTime(0.3, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.2);
  osc.connect(g);
  osc.start();
  osc.stop(ac.currentTime + 0.21);
}

export function playEndTurn() {
  const ac = getCtx();
  [
    [440, 0],
    [330, 0.08],
  ].forEach(([freq, delay]) => {
    const g = gain(ac, 0.12);
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.12, ac.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + delay + 0.1);
    osc.connect(g);
    osc.start(ac.currentTime + delay);
    osc.stop(ac.currentTime + delay + 0.11);
  });
}

export function playWin() {
  const ac = getCtx();
  const freqs = [523, 659, 784, 1047];
  freqs.forEach((freq, i) => {
    const t = ac.currentTime + i * 0.13;
    const g = gain(ac, 0);
    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.3);
  });
}

/** Anything appears (a piece or a mana pickup): a single bubble pop, a sine gliding up from 300 to 900 Hz. */
export function playSpawn() {
  const ac = getCtx();
  const t = ac.currentTime;
  const g = gain(ac, 0);
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(300, t);
  osc.frequency.exponentialRampToValueAtTime(900, t + 0.12);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.22, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(g);
  osc.start(t);
  osc.stop(t + 0.13);
}
