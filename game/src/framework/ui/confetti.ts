import { createNode } from './UIElement.ts';

const PIECES = 60;
const COLORS = ['#ffc83d', '#ffe9a8', '#ae18ff', '#5228ff', '#2ee59d', '#fff'];
const STEPS = 14;

const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * Throws confetti from the middle of an element, and leaves nothing behind.
 *
 * Every path is worked out when it is thrown, and from then on the browser moves the pieces by
 * itself. Distances are relative to the element, so it fills a phone and a monitor alike. It is
 * only decoration, so it does not run on a phone set to reduce motion. ui.css says why only there.
 */
export function throwConfetti(stage: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce) and (pointer: coarse)').matches) return;
  const size = Math.min(stage.clientWidth, stage.clientHeight);
  for (let index = 0; index < PIECES; index += 1) {
    const piece = createNode('i', { class: 'confetti' });
    piece.style.background = COLORS[index % COLORS.length]!;
    stage.append(piece);

    // A throw like any other: an even sideways speed, and a fall that gets faster.
    const seconds = between(1.3, 2.1);
    const sideways = between(-0.75, 0.75) * size;
    const up = between(0.7, 1.75) * size;
    const gravity = 2.3 * size;
    const turns = between(360, 1080);
    const axis = `${between(-1, 1)}, ${between(-1, 1)}, ${between(-0.4, 0.4)}`;
    const path = Array.from({ length: STEPS + 1 }, (_, step) => {
      const time = (step / STEPS) * seconds;
      const y = (gravity * time ** 2) / 2 - up * time;
      return {
        transform: `translate(${sideways * time}px, ${y}px) rotate3d(${axis}, ${(step / STEPS) * turns}deg)`,
        opacity: step < STEPS - 3 ? 1 : (STEPS - step) / 3,
      };
    });
    piece.animate(path, { duration: seconds * 1000 }).onfinish = () => piece.remove();
  }
}
