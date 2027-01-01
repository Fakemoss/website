// Les bruits du combat, fabriqués sur place. Ils passent par le réglage commun des bruits (REST, dans room.ts).
import type { What } from './fight';
export type Cue = What | 'pick' | 'move';
export const buildSound = (ctx: AudioContext | undefined, out: AudioNode | undefined) => {
  if (!ctx || !out) return { play: (_: Cue, _power?: number, _side?: number) => {}, dispose: () => {} };
  const bus = ctx.createGain(); bus.gain.value = 0.34; bus.connect(out);
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const at = (side: number) => { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, side)); p.connect(bus); return p; };
  const noise = (to: AudioNode, type: BiquadFilterType, from: number, til: number, loud: number, long: number, q = 1, wait = 0) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + wait; s.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(til, t + long); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 0.5, long + 0.05); };
  const tone = (to: AudioNode, type: OscillatorType, from: number, til: number, loud: number, long: number, wait = 0) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + wait; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(til, t + long); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + long); o.connect(g).connect(to); o.start(t); o.stop(t + long + 0.02); };
  const play = (cue: Cue, power = 1, side = 0) => {
    const p = at(side);
    switch (cue) {
      case 'whoosh': noise(p, 'bandpass', 500, power > 1 ? 1500 : 2200, 0.22 * power, 0.13 + 0.05 * power, 1.4); break;
      case 'hit': noise(p, 'lowpass', 3600, 500, 0.8, 0.09); tone(p, 'sine', 190, 60, 0.8, 0.12); break;
      case 'heavy': noise(p, 'lowpass', 5200, 260, 1, 0.2); tone(p, 'sine', 150, 36, 1.1, 0.28); noise(p, 'highpass', 2600, 5000, 0.3, 0.06); break;
      case 'block': case 'armor': noise(p, 'bandpass', 1500, 700, 0.55, 0.09, 2.4); tone(p, 'triangle', 320, 180, 0.3, 0.08); break;
      case 'just': tone(p, 'sine', 1480, 1470, 0.3, 0.5); tone(p, 'sine', 2217, 2210, 0.16, 0.6); noise(p, 'bandpass', 1900, 900, 0.5, 0.08, 2); break;
      case 'shot': noise(p, 'bandpass', 300, 1800, 0.6, 0.3, 1.8); tone(p, 'sawtooth', 90, 240, 0.16, 0.24); break;
      case 'dive': noise(p, 'bandpass', 3000, 260, 0.6, 0.2, 1.2); break;
      case 'quake': tone(p, 'sine', 84, 22, 1.4, 0.8); noise(p, 'lowpass', 2400, 70, 1.1, 0.6); noise(p, 'bandpass', 900, 240, 0.4, 0.5, 1, 0.06); break;
      case 'super': tone(p, 'sawtooth', 55, 440, 0.24, 0.7); noise(p, 'bandpass', 200, 4200, 0.5, 0.75, 1.4); tone(p, 'sine', 90, 30, 1, 0.5, 0.02); break;
      case 'throw': case 'tech': noise(p, 'bandpass', 900, 400, 0.5, 0.12, 1.2); break;
      case 'jump': noise(p, 'bandpass', 400, 900, 0.16, 0.12); break;
      case 'land': noise(p, 'lowpass', 500, 120, 0.4, 0.09); break;
      case 'fall': noise(p, 'lowpass', 700, 90, 1, 0.24); tone(p, 'sine', 90, 34, 0.9, 0.2); break;
      case 'ko': tone(p, 'sine', 120, 24, 1.3, 1.1); noise(p, 'lowpass', 6000, 120, 1, 0.9); break;
      case 'round': tone(p, 'triangle', 196, 194, 0.24, 0.5); break;
      case 'go': case 'time': tone(p, 'triangle', 392, 388, 0.3, 0.5); noise(p, 'highpass', 3000, 6000, 0.16, 0.1); break;
      case 'pick': tone(p, 'triangle', 660, 990, 0.24, 0.16); break;
      case 'move': tone(p, 'triangle', 440, 420, 0.13, 0.06); break;
    }
  };
  return { play, dispose: () => bus.disconnect() };
};
