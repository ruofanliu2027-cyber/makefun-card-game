// Tiny WebAudio synth: no audio files, every sound is an oscillator blip.
// Each suit has a pitch family so a played card can be heard as well as seen.

let context = null;
let muted = false;

const SUIT_NOTES = { ember: 196, tide: 262, stone: 147, gale: 330 };

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, start, length, type = 'sine', gain = 0.12) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const t = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

export function playCardSound(suit) {
  const base = SUIT_NOTES[suit] || 220;
  tone(base, 0, 0.22, 'triangle', 0.14);
  tone(base * 1.5, 0.06, 0.2, 'sine', 0.09);
}

export function playComboSound() {
  [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.07, 0.28, 'triangle', 0.1));
}

export function playHurtSound() {
  tone(110, 0, 0.3, 'sawtooth', 0.07);
  tone(82, 0.05, 0.34, 'sawtooth', 0.06);
}

export function playTurnSound() {
  tone(440, 0, 0.16, 'sine', 0.07);
  tone(660, 0.09, 0.2, 'sine', 0.07);
}

export function playEndSound(won) {
  const notes = won ? [523, 659, 784, 1047] : [392, 330, 262, 196];
  notes.forEach((f, i) => tone(f, i * 0.16, 0.5, 'triangle', 0.12));
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}
