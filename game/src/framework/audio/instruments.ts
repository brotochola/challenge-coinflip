/** The few things sounds are made of. Frequencies are in hertz, times in seconds, and gains from 0 to 1. */

type Tone = { frequency: number; gain: number; lasts: number; type?: OscillatorType; to?: number; attack?: number };

/** A note that starts at once and dies away. With `to`, it slides to that frequency. */
export function tone(context: BaseAudioContext, out: AudioNode, at: number, { frequency, gain, lasts, type = 'sine', to, attack = 0.003 }: Tone): void {
  const source = context.createOscillator();
  const volume = context.createGain();
  source.type = type;
  source.frequency.setValueAtTime(frequency, at);
  if (to !== undefined) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
  volume.gain.setValueAtTime(0, at);
  volume.gain.linearRampToValueAtTime(gain, at + attack);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
  source.connect(volume).connect(out);
  source.start(at);
  source.stop(at + lasts);
}

/** How a small disc of metal rings: not a note and its multiples, but these, and the high ones die first. */
const METAL = [{ ratio: 1, gain: 1 }, { ratio: 1.73, gain: 0.6 }, { ratio: 2.33, gain: 0.45 }, { ratio: 3.91, gain: 0.25 }];

export function ring(context: BaseAudioContext, out: AudioNode, at: number, { frequency, gain, lasts }: Tone): void {
  for (const partial of METAL) {
    tone(context, out, at, { frequency: frequency * partial.ratio, gain: gain * partial.gain, lasts: lasts / partial.ratio ** 0.7, attack: 0.001 });
  }
}

let noise: AudioBuffer | null = null;

/** A puff of noise with the treble taken off: grass, a hand, air. */
export function puff(context: BaseAudioContext, out: AudioNode, at: number, { frequency, gain, lasts, attack = 0.002 }: Tone): void {
  if (noise === null || noise.sampleRate !== context.sampleRate) {
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const volume = context.createGain();
  source.buffer = noise;
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  volume.gain.setValueAtTime(0, at);
  volume.gain.linearRampToValueAtTime(gain, at + attack);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
  source.connect(filter).connect(volume).connect(out);
  source.start(at, Math.random() * 0.5);
  source.stop(at + lasts);
}
