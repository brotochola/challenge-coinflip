import { puff, ring, tone } from '../framework/audio/instruments.ts';
import type { Sound } from '../framework/audio/SoundPlayer.ts';

/** The thumb, and the coin ringing. It flutters because each turn shows the ear one face and then the other. */
export const flick: Sound = (context, out, at) => {
  const flutter = context.createGain();
  const turns = context.createOscillator();
  const depth = context.createGain();
  flutter.gain.value = 0.65;
  depth.gain.value = 0.35;
  turns.frequency.value = 12;
  turns.connect(depth).connect(flutter.gain);
  turns.start(at);
  turns.stop(at + 1.2);
  flutter.connect(out);
  puff(context, out, at, { frequency: 3200, gain: 0.3, lasts: 0.035 });
  ring(context, flutter, at, { frequency: 2350, gain: 0.16, lasts: 1.1 });
};

/** On the grass: more thud than ring, and less of both in each bounce. */
export const land: Sound = (context, out, at, strength) => {
  tone(context, out, at, { frequency: 170, to: 55, gain: 0.75 * strength, lasts: 0.16 });
  puff(context, out, at, { frequency: 900, gain: 0.5 * strength, lasts: 0.09 });
  ring(context, out, at, { frequency: 1900 + 300 * (1 - strength), gain: 0.09 * strength, lasts: 0.28 });
};

/** Four notes up and coins on top, as long as the payout takes to count up. */
export const win: Sound = (context, out, at) => {
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
    const start = at + index * 0.1;
    const lasts = index === 3 ? 0.9 : 0.35;
    tone(context, out, start, { frequency, gain: 0.3, lasts, type: 'triangle' });
    tone(context, out, start, { frequency: frequency * 2, gain: 0.07, lasts });
  });
  for (let coin = 0; coin < 7; coin += 1) {
    ring(context, out, at + 0.32 + coin * 0.085 + Math.random() * 0.03, { frequency: 2000 + Math.random() * 1300, gain: 0.055, lasts: 0.3 });
  }
};

/** Two soft notes down. It happens half of the time, so it must not sound like a punishment. */
export const lose: Sound = (context, out, at) => {
  tone(context, out, at, { frequency: 329.63, gain: 0.2, lasts: 0.28, type: 'triangle', attack: 0.015 });
  tone(context, out, at + 0.15, { frequency: 246.94, gain: 0.2, lasts: 0.45, type: 'triangle', attack: 0.015 });
};
