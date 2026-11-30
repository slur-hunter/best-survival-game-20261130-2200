// Tiny WebAudio synth: every sound is an oscillator blip, no audio files, no network.
// The context is created lazily on first user input (browsers block audio before a gesture);
// headless shot captures never need it, so a missing context is silently fine.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (ctx || muted) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { muted = true; return; }
    ctx = new AC();
  } catch {
    muted = true;
  }
}

function blip(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // Sound is juice, never a crash: ignore audio failures.
  }
}

export const sfx = {
  chop() { blip(180, 0.09, 'square', 0.12, 90); },
  pickup() { blip(660, 0.08, 'sine', 0.14, 990); },
  craft() { blip(440, 0.12, 'triangle', 0.14, 660); blip(880, 0.1, 'sine', 0.08, 880); },
  hit() { blip(220, 0.08, 'sawtooth', 0.16, 110); },
  hurt() { blip(140, 0.22, 'sawtooth', 0.2, 60); },
  howl() { blip(520, 0.7, 'sine', 0.1, 780); blip(780, 0.7, 'sine', 0.06, 1040); },
  eat() { blip(500, 0.07, 'sine', 0.12, 700); },
  fire() { blip(90, 0.3, 'triangle', 0.08, 60); },
  dawn() { blip(392, 0.25, 'sine', 0.12, 523); blip(523, 0.3, 'sine', 0.1, 659); },
  gameover() { blip(220, 0.5, 'sawtooth', 0.14, 55); },
  win() { blip(523, 0.2, 'triangle', 0.14, 523); blip(659, 0.2, 'triangle', 0.14, 659); blip(784, 0.4, 'triangle', 0.14, 784); },
};
