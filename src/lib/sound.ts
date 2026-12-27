// Tiny WebAudio sound effects — no audio files needed.
let ctx: AudioContext | null = null;

function tone(freq: number, duration: number, type: OscillatorType, gain = 0.12, delay = 0) {
  if (typeof window === "undefined") return;
  try {
    ctx = ctx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(g).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  } catch {
    // audio not available
  }
}

export type SoundKind = "move" | "capture" | "check" | "castle" | "promote" | "illegal" | "win" | "lose" | "draw" | "select";

export function playSound(kind: SoundKind, enabled: boolean) {
  if (!enabled) return;
  switch (kind) {
    case "move": tone(220, 0.09, "sine", 0.14); break;
    case "select": tone(440, 0.05, "sine", 0.05); break;
    case "capture": tone(160, 0.12, "triangle", 0.18); tone(90, 0.14, "sine", 0.14, 0.02); break;
    case "check": tone(880, 0.14, "sine", 0.12); tone(880, 0.14, "sine", 0.12, 0.16); break;
    case "castle": tone(220, 0.09, "sine", 0.14); tone(220, 0.09, "sine", 0.14, 0.13); break;
    case "promote": tone(523, 0.12, "sine", 0.12); tone(784, 0.16, "sine", 0.12, 0.1); break;
    case "illegal": tone(140, 0.16, "sawtooth", 0.05); break;
    case "win": [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, "sine", 0.12, i * 0.13)); break;
    case "lose": [392, 330, 262].forEach((f, i) => tone(f, 0.26, "sine", 0.12, i * 0.16)); break;
    case "draw": tone(440, 0.2, "sine", 0.1); tone(440, 0.2, "sine", 0.1, 0.22); break;
  }
}
